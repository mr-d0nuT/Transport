/* ===========================================================================
   timeline.js — la regla de llegadas: colocar, arrastrar y pellizcar
   ---------------------------------------------------------------------------
   El HTML lo escribe app.js (timelineHTML): las pastillas salen sin sitio,
   con su minuto en data-min. Aquí se hace lo que no se puede hacer con una
   plantilla: MEDIR cada pastilla y repartirlas para que no se pisen.

   Por qué no vale el reparto en porcentajes que había antes: «Regional 42'»
   mide el triple que «R11 9'», así que dos pastillas separadas un 17% se
   solapaban igual. Ahora el reparto se hace en píxeles reales.

   La escala (píxeles por minuto) la decide la densidad: se busca la más
   holgada que quepa en tres filas. Si siguen apelotonadas, el usuario manda:
     · un dedo  → arrastrar a izquierda y derecha (scroll nativo)
     · dos dedos→ pellizcar para cambiar la escala de tiempo
     · ratón    → arrastrar, y rueda con Ctrl/⌘ para la escala
   =========================================================================== */
/* v248: este módulo se llamaba window.Linea, igual que el registro de
   geometría de linea.js, que se carga antes. El último en cargar ganaba:
   mientras timeline.js no había llegado (va el último del index),
   window.Linea era el de geometría y app.js petaba cada segundo con
   «window.Linea.reloj is not a function». Y al revés, el respaldo
   «window.SobreLinea || window.Linea» de network.js y viaje.js podía
   acabar con esta cinta en vez del registro. Nombre propio, sin pelea. */
window.Timeline = (function () {
    'use strict';

    const PAD = 16;     // aire a la izquierda del "ahora"
    const HUECO = 8;    // separación mínima entre dos pastillas de la misma fila
    const FILA = 22;    // alto de cada fila de pastillas
    const BASE = 26;    // eje + números de abajo
    const META = 3;     // filas que se consideran "sin apelotonar"

    let escala = null;  // px por minuto
    let sello = '';     // a qué parada pertenece la escala guardada
    let scroll = 0;     // dónde la había dejado el usuario
    let pellizco = null;

    const lim = (v, a, b) => Math.max(a, Math.min(b, v));
    const texto = (s, v) => (window.t ? window.t(s, v) : (v ? s.replace(/\{(\w+)\}/g, (m,k)=>v[k]!=null?v[k]:m) : s));

    // --- reparto en filas, midiendo de verdad -------------------------------
    function reparte(mins, anchos, ppm) {
        const fin = [];            // x del borde derecho de la última de cada fila
        const filas = [];
        let ancho = 0;
        for (let k = 0; k < mins.length; k++) {
            const x = PAD + mins[k] * ppm;
            const izq = x - anchos[k] / 2;
            let f = fin.findIndex(e => izq - e >= HUECO);
            if (f === -1) { fin.push(izq); f = fin.length - 1; }
            fin[f] = x + anchos[k] / 2;
            filas[k] = f;
            if (fin[f] > ancho) ancho = fin[f];
        }
        return { filas, nFilas: fin.length, ancho };
    }

    // --- cada cuántos minutos se pone un número en el eje -------------------
    const PASOS = [1, 2, 3, 5, 10, 15, 20, 30, 60];
    function paso(ppm) {
        for (const p of PASOS) if (p * ppm >= 46) return p;
        return 60;
    }

    function dibuja(tl) {
        const vp = tl.querySelector('.tl-vp');
        const track = tl.querySelector('.tl-track');
        if (!vp || !track) return;
        const deps = Array.prototype.slice.call(track.querySelectorAll('.tl-dep'));
        if (!deps.length) return;

        const W = vp.clientWidth || 300;
        const mins = deps.map(b => parseFloat(b.dataset.min) || 0);
        const anchos = deps.map(b => b.offsetWidth || 54);
        const ultimo = Math.max.apply(null, mins);

        // Techos y suelos: nunca más de hora y media de un vistazo, ni menos
        // de tres minutos (pellizcando se puede apurar algo más).
        const MIN = Math.max(0.8, W / 95);
        const MAX = Math.min(70, W / 3);

        if (escala == null) {
            // la más holgada (menos px/min) que ya no apelotone
            let p = MIN, elegida = MAX;
            while (p <= MAX) {
                if (reparte(mins, anchos, p).nFilas <= META) { elegida = p; break; }
                p *= 1.1;
            }
            // y que lo que hay llene la vista, no se quede en una esquina
            escala = lim(Math.max(elegida, W / Math.max(10, ultimo + 3)), MIN, MAX);
        }
        const ppm = escala;

        const r = reparte(mins, anchos, ppm);
        const alto = BASE + r.nFilas * FILA;
        const largo = Math.max(W, r.ancho + PAD, PAD + (ultimo + 2) * ppm);

        track.style.width = largo + 'px';
        track.style.height = alto + 'px';
        tl.style.setProperty('--tl-h', alto + 'px');

        deps.forEach((b, k) => {
            const arriba = 4 + r.filas[k] * FILA;
            const rabo = alto - 12 - arriba - 18;
            b.style.left = (PAD + mins[k] * ppm) + 'px';
            b.style.top = arriba + 'px';
            b.style.setProperty('--stem', Math.max(6, rabo) + 'px');
        });

        // el eje, con los números cada tantos minutos según la escala
        const p = paso(ppm);
        const hasta = (largo - PAD) / ppm;
        let marcas = '';
        for (let m = p; m <= hasta; m += p) {
            marcas += '<span class="tl-tick" style="left:' + (PAD + m * ppm) + 'px">' + Math.round(m) + "'</span>";
        }
        const eje = tl.querySelector('.tl-marcas');
        if (eje && eje.dataset.sello !== ppm.toFixed(2) + '|' + largo) {
            eje.dataset.sello = ppm.toFixed(2) + '|' + largo;
            eje.innerHTML = marcas;
        }

        // la franja de lo que tardas en llegar andando
        const andar = parseFloat(tl.dataset.andar || '0');
        const franja = tl.querySelector('.tl-walk');
        const tag = tl.querySelector('.tl-walk-tag');
        if (franja) franja.style.width = (PAD + andar * ppm) + 'px';
        if (tag) tag.style.left = (PAD + andar * ppm) + 'px';

        const ahora = tl.querySelector('.tl-now');
        if (ahora) ahora.style.left = PAD + 'px';

        pie(tl, ppm, W);
    }

    function pie(tl, ppm, W) {
        const leyenda = tl.querySelector('.tl-legend');
        if (!leyenda) return;
        const ventana = Math.round((W - PAD) / ppm);
        const andar = parseFloat(tl.dataset.andar || '0');
        const aviso = andar > 1
            ? texto('La zona rayada es lo que tardas en llegar a la parada')
            : (window.t ? window.t('Próximos {n} minutos', { n: ventana })
                        : 'Próximos ' + ventana + ' minutos');
        const pista = texto('arrastra · pellizca para la escala');
        leyenda.innerHTML = '<span>' + aviso + '</span><span class="tl-pista">' + pista + '</span>';
    }

    // --- gestos --------------------------------------------------------------
    const dist = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);

    function zoom(tl, vp, nuevo, anclaX) {
        const W = vp.clientWidth || 300;
        const MIN = Math.max(0.6, W / 120);
        const MAX = Math.min(90, W / 2);
        const antes = escala;
        escala = lim(nuevo, MIN, MAX);
        if (escala === antes) return;
        const minAncla = (vp.scrollLeft + anclaX - PAD) / antes;
        dibuja(tl);
        vp.scrollLeft = PAD + minAncla * escala - anclaX;
        scroll = vp.scrollLeft;
    }

    function ata(tl) {
        const vp = tl.querySelector('.tl-vp');
        if (!vp || vp._atado) return;
        vp._atado = true;

        vp.addEventListener('scroll', () => { scroll = vp.scrollLeft; }, { passive: true });

        // dos dedos: cambiar la escala de tiempo
        vp.addEventListener('touchstart', e => {
            if (e.touches.length !== 2) return;
            const c = vp.getBoundingClientRect();
            pellizco = {
                d0: dist(e.touches), p0: escala,
                x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - c.left
            };
            e.preventDefault();
        }, { passive: false });

        vp.addEventListener('touchmove', e => {
            if (!pellizco || e.touches.length !== 2) return;
            e.preventDefault();
            const d = dist(e.touches);
            if (!d || !pellizco.d0) return;
            zoom(tl, vp, pellizco.p0 * (d / pellizco.d0), pellizco.x);
        }, { passive: false });

        const suelta = () => { pellizco = null; };
        vp.addEventListener('touchend', suelta);
        vp.addEventListener('touchcancel', suelta);

        // rueda: horizontal mueve, con Ctrl/⌘ (o el pellizco del trackpad) escala
        vp.addEventListener('wheel', e => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const c = vp.getBoundingClientRect();
                zoom(tl, vp, escala * Math.pow(0.995, e.deltaY), e.clientX - c.left);
            } else if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
                e.preventDefault();
                vp.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        // ratón: arrastrar como con el dedo (sin estropear el clic)
        let raton = null;
        vp.addEventListener('pointerdown', e => {
            if (e.pointerType === 'touch') return;
            raton = { x: e.clientX, s: vp.scrollLeft, movido: false };
        });
        vp.addEventListener('pointermove', e => {
            if (!raton) return;
            const dx = e.clientX - raton.x;
            if (!raton.movido && Math.abs(dx) < 4) return;
            raton.movido = true;
            vp.classList.add('arrastrando');
            vp.scrollLeft = raton.s - dx;
        });
        const fin = () => {
            if (raton && raton.movido) vp.classList.remove('arrastrando');
            raton = null;
        };
        vp.addEventListener('pointerup', fin);
        vp.addEventListener('pointercancel', fin);
        vp.addEventListener('pointerleave', fin);
        // un arrastre no debe abrir el itinerario de la pastilla de debajo
        vp.addEventListener('click', e => {
            if (vp.classList.contains('arrastrando')) { e.stopPropagation(); e.preventDefault(); }
        }, true);
    }

    // --- montaje tras cada repintado ----------------------------------------
    function monta(raiz) {
        const tl = (raiz || document).querySelector('.timeline');
        if (!tl) return;
        if (tl.dataset.parada !== sello) {      // parada nueva: escala nueva
            sello = tl.dataset.parada || '';
            escala = null; scroll = 0;
        }
        ata(tl);
        dibuja(tl);
        const vp = tl.querySelector('.tl-vp');
        if (vp && scroll) vp.scrollLeft = scroll;
    }

    // --- la cuenta atrás, segundo a segundo ---------------------------------
    function reloj() {
        const tl = document.querySelector('.timeline');
        if (!tl || !tl.isConnected) return;
        const ahora = Date.now();
        let vivas = 0;
        tl.querySelectorAll('.tl-dep[data-arrive]').forEach(b => {
            const min = (parseInt(b.dataset.arrive, 10) - ahora) / 60000;
            b.dataset.min = min.toFixed(3);
            if (min > -1.2) vivas++;
            b.classList.toggle('ido', min < -0.6);
            const s = b.querySelector('small');
            if (!s) return;
            const txt = min < 1 ? texto('ya') : Math.round(min) + "'";
            if (s.textContent !== txt) s.textContent = txt;
        });
        if (vivas) dibuja(tl);
    }

    return { monta, reloj, dibuja, get escala() { return escala; } };
})();
