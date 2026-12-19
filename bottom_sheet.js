/* ============================================================================
   PANEL LATERAL — el mapa manda
   ----------------------------------------------------------------------------
   La ficha vive siempre a la derecha (data-lado="dreta") para dejar el mapa y
   la parada seleccionada a la vista en la otra mitad, tanto en móvil como en
   escritorio.

   Cuando no hay parada, ruta, aviso ni estado que enseñar, el panel toma la
   clase `.vacia` y desaparece del todo: queda el mapa a pantalla completa.
   Las favoritas se muestran al desplegar la lupa (`body.buscando`) para que no
   mantengan el panel abierto en reposo.
   ========================================================================== */
(function () {
    'use strict';

    const sheet = document.getElementById('bottomSheet');
    if (!sheet) return;

    const cuerpo = sheet.querySelector('.sheet-content');
    const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vh = () => window.innerHeight;

    sheet.dataset.lado = 'dreta';
    sheet.dataset.estado = 'full';
    document.documentElement.style.setProperty('--sheet-visible', '0px');
    document.documentElement.style.setProperty('--sheet-scrim', '0');

    // --- ¿hay algo visible en el panel? (mirando estilo/clases propios, ya que
    //     bajo .vacia el CSS fuerza display:none !important en los hijos) ---
    // Lo único que cuenta es lo que ocupa sitio de verdad. Preguntar por el
    // style inline mentía en los dos sentidos: un bloque vacío con
    // display:block contaba, y uno escondido por una regla CSS también.
    function visiblePorEstilo(el) {
        if (!el) return false;
        // Dos condiciones, y hacen falta las dos. Con contenido pero escondido
        // por una regla CSS, el panel se abría vacío. Y vacío pero con
        // display:block, su relleno basta para ocupar alto: también abría el
        // panel, que es lo que salía de barra blanca al arrancar la app y
        // empujaba la columna de botones del mapa.
        if (!el.textContent.trim() && !el.children.length) return false;
        return el.getBoundingClientRect().height > 0;
    }

    function hayAlgo() {
        const stopSec = document.getElementById('stopSection');
        if (stopSec && (stopSec.classList.contains('on') || visiblePorEstilo(stopSec.querySelector('.welcome')))) {
            return true;
        }
        // Al abrir la lupa, si hay favoritas guardadas o el selector de casa,
        // el panel las envuelve debajo del buscador
        if (document.body.classList.contains('buscando')) {
            const dentro = id => {
                const el = document.getElementById(id);
                return !!el && cuerpo && cuerpo.contains(el) && visiblePorEstilo(el);
            };
            if (dentro('favSection')) return true;
            if (dentro('homeRow')) return true;
        }
        // #errorBox y #loading ya no cuentan: flotan centrados en la pantalla,
        // fuera del panel, así que no son motivo para abrirlo ni para apartar
        // los botones del mapa.
        const ids = ['homeRow', 'misAvisos', 'commuteCard', 'journeySection', 'homeCard'];
        // Solo cuenta lo que sigue DENTRO del panel: la casa se muda a su
        // ventana centrada, y desde allí no debe abrir el panel ni apartar
        // los botones del mapa.
        return ids.some(id => {
            const el = document.getElementById(id);
            return !!el && cuerpo && cuerpo.contains(el) && visiblePorEstilo(el);
        });
    }

    let repaso = null;
    function repasa() {
        clearTimeout(repaso);
        repaso = setTimeout(() => {
            sheet.classList.toggle('vacia', !hayAlgo());
        }, 16);
    }

    if (window.MutationObserver) {
        if (cuerpo) {
            new MutationObserver(repasa).observe(cuerpo, {
                subtree: true, childList: true,
                attributes: true, attributeFilter: ['style', 'class']
            });
        }
        new MutationObserver(repasa).observe(document.body, {
            attributes: true, attributeFilter: ['class']
        });
    }
    repasa();

    // --- API pública (compatible con app.js, paradas.js y encuadre.js) ------
    const Sheet = {
        get estado() { return sheet.classList.contains('vacia') ? 'peek' : 'full'; },
        get deLado() { return true; },
        to() { repasa(); },
        reveal() { repasa(); },
        collapse() { repasa(); },
        lateral() { },
        repasa,
        mapaVisible() { return vh(); },
        // Centro de la zona de mapa libre. Si el panel está vacío (.vacia),
        // el mapa libre es la pantalla entera.
        centro() {
            const W = window.innerWidth, H = vh();
            if (sheet.classList.contains('vacia')) {
                return { x: W / 2, y: H / 2 };
            }
            const r = sheet.getBoundingClientRect();
            if (!r.width) return { x: W / 2, y: H / 2 };
            const izquierda = r.left <= W - r.right;
            const x = izquierda ? (r.right + W) / 2 : Math.max(60, r.left) / 2;
            return { x, y: H / 2 };
        },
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
})();
