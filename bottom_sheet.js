/* ============================================================================
   HOJA INFERIOR — el mapa manda
   ----------------------------------------------------------------------------
   El mapa es la pantalla. La hoja vive encima en tres alturas:

     reposo  (peek)  solo el asa y el buscador  → el mapa casi entero
     media   (half)  la info de lo seleccionado → medio mapa
     entera  (full)  la ficha completa

   Arranca en reposo. Al seleccionar algo sube sola a media; al tocar el mapa
   vuelve a reposo. Se arrastra con el dedo, con inercia: un gesto rápido salta
   de altura aunque haya recorrido poco, y uno lento va a la altura más cercana.

   Publica Sheet.to / Sheet.reveal / Sheet.collapse y la variable CSS
   --sheet-visible (px de hoja a la vista) para que el resto de la interfaz
   sepa cuánto mapa le queda.
   ========================================================================== */
(function () {
    'use strict';

    const ALTURA = 0.92;        // alto total de la hoja, en fracción de pantalla
    const MEDIA = 0.46;         // visible en la altura media
    const UMBRAL_V = 0.45;      // px/ms a partir de los cuales el gesto es un impulso
    const ESCAPE = 28;          // px de arrastre que ya cuentan como intención

    const sheet = document.getElementById('bottomSheet');
    if (!sheet) return;

    const asa = sheet.querySelector('.sheet-drag-handle');
    const cuerpo = sheet.querySelector('.sheet-content');

    const esEscritorio = () => window.matchMedia('(min-width: 700px)').matches;
    // LA FICHA VA SIEMPRE A LA DERECHA. Nada de ocupar la mitad de abajo:
    // lo que se selecciona está en el mapa, y taparlo con la info es perder
    // justo lo que se quiere ver. El panel se queda a un lado y el mapa
    // entero queda a la vista en la otra mitad, en el móvil y en la pantalla
    // grande. Lo de abajo (las tres alturas, el arrastre) ya no se usa.
    sheet.dataset.lado = 'dreta';
    const deLado = () => true;
    const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vh = () => window.innerHeight;

    let estado = 'peek';
    let y = 0;                  // translateY actual
    let altoHoja = 0;
    let arrastrando = false, capturado = false;
    let y0 = 0, yInicio = 0, tUltimo = 0, yUltimo = 0, velocidad = 0;

    // --- alturas ------------------------------------------------------------
    // El reposo no es un número a ojo: se mide hasta el borde inferior del
    // buscador, así que si cambia el diseño la hoja sigue enseñando justo eso.
    function alturaReposo() {
        const barra = cuerpo && cuerpo.querySelector('.search-bar');
        const base = barra ? barra.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top : 104;
        const seguro = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--saib')) || 0;
        return Math.max(104, Math.min(vh() * 0.4, base + 20 + seguro));
    }

    function topes() {
        altoHoja = vh() * ALTURA;
        const reposo = alturaReposo();
        return {
            full: 0,
            half: Math.max(0, altoHoja - vh() * MEDIA),
            peek: Math.max(0, altoHoja - reposo)
        };
    }

    // --- pintado ------------------------------------------------------------
    function sitúa(nuevaY, animar) {
        if (esEscritorio() || deLado()) {
            sheet.style.transform = '';
            document.documentElement.style.setProperty('--sheet-visible', '0px');
            document.documentElement.style.setProperty('--sheet-scrim', '0');
            return;
        }
        y = nuevaY;
        sheet.style.transition = (animar && !sinMovimiento())
            ? 'transform .42s cubic-bezier(.22,1,.26,1)' : 'none';
        sheet.style.transform = `translate3d(0,${nuevaY}px,0)`;
        const visible = Math.max(0, altoHoja - nuevaY);
        document.documentElement.style.setProperty('--sheet-visible', visible + 'px');
        // El velo sobre el mapa aparece solo cuando la hoja pasa de la media:
        // a media altura el mapa se sigue leyendo entero.
        const t = topes();
        const p = t.half > 0 ? Math.min(1, Math.max(0, (t.half - nuevaY) / t.half)) : 0;
        document.documentElement.style.setProperty('--sheet-scrim', (p * 0.38).toFixed(3));
    }

    function to(nombre, animar = true) {
        // Al recoger la hoja se vuelve al modo de siempre.
        if (nombre === 'peek' && deLado()) Sheet.lateral(false);
        if (esEscritorio()) { estado = 'full'; return; }
        if (deLado()) {
            estado = 'full';
            sheet.dataset.estado = 'full';
            sitúa(0, false);
            return;
        }
        const t = topes();
        if (!(nombre in t)) nombre = 'half';
        estado = nombre;
        sheet.dataset.estado = nombre;
        sitúa(t[nombre], animar);
        if (nombre === 'peek' && cuerpo) cuerpo.scrollTop = 0;
        sheet.style.pointerEvents = '';
        window.dispatchEvent(new CustomEvent('sheetsnap', { detail: { estado: nombre, visible: altoHoja - t[nombre] } }));
    }

    // --- gesto --------------------------------------------------------------
    function deDonde(e) { return e.touches ? e.touches[0].clientY : e.clientY; }

    function empieza(e) {
        if (esEscritorio() || deLado()) return;
        const enAsa = !!(e.target.closest && e.target.closest('.sheet-drag-handle'));
        // Desde el contenido solo se arrastra si está arriba del todo; si no,
        // el dedo está leyendo la lista, no moviendo la hoja.
        if (!enAsa && cuerpo && cuerpo.scrollTop > 0) return;
        if (!enAsa && e.target.closest && e.target.closest('input, textarea, select, button, a, .dest-suggestions')) return;

        arrastrando = true; capturado = enAsa;
        y0 = deDonde(e); yInicio = y;
        yUltimo = y0; tUltimo = performance.now(); velocidad = 0;
        sheet.style.transition = 'none';
    }

    function mueve(e) {
        if (!arrastrando || esEscritorio() || deLado()) return;
        const py = deDonde(e);
        const dy = py - y0;

        if (!capturado) {
            if (Math.abs(dy) < 6) return;         // todavía puede ser un toque
            // Hacia arriba estando ya entera: eso es scroll del contenido.
            if (dy < 0 && yInicio <= 0) { arrastrando = false; return; }
            capturado = true;
        }

        const ahora = performance.now();
        const dt = ahora - tUltimo;
        if (dt > 0) { velocidad = (py - yUltimo) / dt; tUltimo = ahora; yUltimo = py; }

        if (e.cancelable) e.preventDefault();

        const t = topes();
        let nueva = yInicio + dy;
        if (nueva < t.full) nueva = t.full - (t.full - nueva) * 0.22;   // gomas en los extremos
        if (nueva > t.peek) nueva = t.peek + (nueva - t.peek) * 0.22;
        sitúa(nueva, false);
    }

    function acaba() {
        if (!arrastrando || esEscritorio()) return;
        const movido = Math.abs(y - yInicio);
        arrastrando = false;
        if (!capturado || movido < 3) { if (movido < 3) sitúa(yInicio, true); return; }

        const t = topes();
        const orden = ['full', 'half', 'peek'];
        const i = orden.indexOf(estado);

        // Impulso: salta una altura en el sentido del dedo, haya recorrido lo
        // que haya. Es lo que hace que el gesto se sienta vivo.
        if (Math.abs(velocidad) > UMBRAL_V && movido > ESCAPE) {
            const j = velocidad > 0 ? Math.min(orden.length - 1, i + 1) : Math.max(0, i - 1);
            to(orden[j]);
            return;
        }
        // Si no, a la altura más cercana.
        let mejor = 'half', d = Infinity;
        for (const k of orden) { const dd = Math.abs(y - t[k]); if (dd < d) { d = dd; mejor = k; } }
        to(mejor);
    }

    sheet.addEventListener('touchstart', empieza, { passive: true });
    sheet.addEventListener('touchmove', mueve, { passive: false });
    sheet.addEventListener('touchend', acaba);
    sheet.addEventListener('touchcancel', acaba);
    sheet.addEventListener('mousedown', empieza);
    window.addEventListener('mousemove', mueve, { passive: false });
    window.addEventListener('mouseup', acaba);

    // Tocar el asa: sube a media, y de media a entera; estando entera, se guarda.
    if (asa) {
        asa.addEventListener('click', () => {
            if (esEscritorio()) return;
            to(estado === 'peek' ? 'half' : estado === 'half' ? 'full' : 'peek');
        });
        asa.style.cursor = 'pointer';
        asa.setAttribute('role', 'button');
        asa.setAttribute('tabindex', '0');
        asa.setAttribute('aria-label', typeof window.t === 'function' ? window.t('Desplegar o recoger el panel') : 'Desplegar o recoger el panel');
        asa.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); asa.click(); }
        });
    }

    // Con la hoja recogida, tocarla en cualquier sitio que no sea un control
    // la vuelve a levantar: no hay que acertarle al asa.
    sheet.addEventListener('click', e => {
        if (esEscritorio() || estado !== 'peek') return;
        if (e.target.closest('input, textarea, select, button, a, .dest-suggestions, .sheet-drag-handle')) return;
        to('half');
    });

    // Escribir en el buscador necesita sitio: la hoja sube sola.
    const dest = document.getElementById('destInput');
    if (dest) dest.addEventListener('focus', () => { if (estado === 'peek') to('half'); });

    window.addEventListener('resize', () => {
        if (esEscritorio()) { sheet.style.transform = ''; return; }
        to(estado, false);
    });

    // --- API ----------------------------------------------------------------
    const Sheet = {
        get estado() { return estado; },
        to,
        // Hay algo que enseñar: sube a media, pero sin bajar al que ya la subió.
        reveal() { if (!esEscritorio() && estado === 'peek') to('half'); },
        collapse() { if (!esEscritorio() && estado !== 'peek') to('peek'); },
        // Alto de mapa que queda a la vista, para centrar en él lo que importa.
        mapaVisible() {
            if (esEscritorio() || deLado()) return vh();
            return Math.max(0, vh() - (altoHoja - y));
        },
        // La ficha ya no se va abajo: está siempre al lado. Se deja la
        // función porque medio app.js la llama, pero no mueve nada.
        lateral() { },
        get deLado() { return deLado(); },
        // El centro del trozo de mapa que no tapa nada: es ahí donde tiene que
        // quedar lo que se selecciona.
        centro() {
            const W = window.innerWidth, H = vh();
            if (deLado() || esEscritorio()) {
                const r = sheet.getBoundingClientRect();
                // El panel puede estar a la derecha (móvil) o a la izquierda
                // (escritorio): el mapa libre es el lado contrario.
                const izquierda = r.left <= W - r.right;
                const x = izquierda ? (r.right + W) / 2 : Math.max(60, r.left) / 2;
                return { x, y: H / 2 };
            }
            return { x: W / 2, y: this.mapaVisible() / 2 };
        },
        // Centra un punto en la franja de mapa que se ve, no en la pantalla
        // entera: si no, lo seleccionado se esconde detrás de la hoja.
        focus(lat, lon, zoom) {
            const m = window.map;
            if (!m || typeof lat !== 'number') return;
            const c = this.centro();
            const z = zoom || m.getZoom();
            const p = m.project([lat, lon], z)
                .add([window.innerWidth / 2 - c.x, vh() / 2 - c.y]);
            m.setView(m.unproject(p, z), z, { animate: !sinMovimiento() });
        }
    };
    window.Sheet = Sheet;

    // --- el panel solo existe cuando hay algo que enseñar --------------------
    // Al arrancar la app, y al tocar el mapa fuera de una parada, no tiene
    // sentido un cuadro blanco con los créditos y una frase: queda solo el
    // buscador flotando sobre el mapa, y el mapa entero para moverte. En
    // cuanto hay parada, aviso, ruta o favoritas, el panel aparece.
    const BLOQUES = '#homeRow,#misAvisos,#commuteCard,#journeySection,#homeCard,'
                  + '#favSection,#errorBox,#loading,#stopSection';
    function hayAlgo() {
        return [...sheet.querySelectorAll(BLOQUES)].some(el => {
            if (el.id === 'stopSection') return el.classList.contains('on');
            if (el.offsetParent === null) return false;      // oculto
            return !!el.textContent.trim() || !!el.children.length;
        });
    }
    let repaso = null;
    function repasa() {
        clearTimeout(repaso);
        repaso = setTimeout(() => sheet.classList.toggle('vacia', !hayAlgo()), 30);
    }
    // Quien enseña y esconde esos bloques es app.js, cada uno a su manera
    // (display, clases, innerHTML): en vez de perseguirlos uno a uno, se mira
    // lo que de verdad hay puesto.
    if (cuerpo && window.MutationObserver) {
        new MutationObserver(repasa).observe(cuerpo, {
            subtree: true, childList: true,
            attributes: true, attributeFilter: ['style', 'class']
        });
    }
    repasa();

    // --- arranque -----------------------------------------------------------
    sheet.style.height = (ALTURA * 100) + 'vh';
    requestAnimationFrame(() => {
        topes();
        to('peek', false);
        // Medir otra vez cuando las fuentes estén: el buscador cambia de alto.
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => to(estado, false));
    });
})();
