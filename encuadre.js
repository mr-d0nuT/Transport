/* Encuadre de las fichas emergentes.
   ---------------------------------------------------------------------------
   Una ficha que se sale de la pantalla no sirve de nada. Al abrir cualquiera
   —una parada, un metro, un bus, un tren— el mapa se coloca solo para que la
   ficha entera quepa en la franja de mapa que se ve (la hoja de abajo tapa
   una parte), con su punto justo debajo.

   Y si ese punto se mueve, el mapa lo acompaña: la ficha se queda quieta en
   la pantalla y es el mapa el que pasa por detrás. En cuanto el usuario
   arrastra el mapa con el dedo, deja de seguirlo: manda él. */
(function () {
    'use strict';

    const esMapa = m => !!m && typeof m.getZoom === 'function' && typeof m.on === 'function';
    /* OJO: el navegador publica cualquier elemento con id como variable
     * global, y el contenedor del mapa es <div id="map">, así que window.map
     * ES EL DIV hasta que app.js asigna el mapa de verdad. Sin comprobar que
     * sepa hacer de mapa, los módulos recibían el div, pasaban el «ya
     * existe» y reventaban al llamarle addControl/on/getZoom dentro de su
     * setInterval de espera; como el fallo saltaba antes del clearInterval,
     * reintentaban cada 400 ms para siempre y la pantalla quedaba a medias:
     * sin menú de capas, sin vehículos en vivo y con las paradas
     * apareciendo y desapareciendo. */
    const elMapa = () => {
        /* SOLO window.map, y comprobado. El atajo «o la variable global map»
         * que había aquí se saltaba el portero de la intro: app.js declara
         * map en el ámbito del script, así que los módulos lo encontraban
         * por detrás y se ponían a cargar datos encima de la animación.
         * Una sola puerta, que es la que app.js abre cuando toca. */
        const m = window.map;
        return esMapa(m) ? m : null;
    };

    const ARRIBA = 56;   // lo que ocupa el buscador por encima del mapa
    const MARGEN = 12;   // aire mínimo contra los bordes
    const PEGADO = 0.6;  // menos de medio píxel no se mueve nadie
    const INTERVALO_SIGUE = 100; // ms entre comprobaciones al acompañar un vehículo (~10 Hz)

    let siguiendo = null;   // la ficha que el mapa acompaña
    let latido = 0;
    let repinta = 0;        // mientras seguimos, las paradas se repintan a ritmo lento
    let ultimoSeguimiento = 0;
    let medidaCache = null; // { popup, ancho, alto, esVeh } medida fuera del rAF

    const esPopupVehiculo = popup => {
        if (!popup) return false;
        const cn = popup.options && popup.options.className;
        if (typeof cn === 'string' && /\bveh-popup\b/.test(cn)) return true;
        const el = typeof popup.getElement === 'function' ? popup.getElement() : null;
        return !!(el && el.classList && el.classList.contains('veh-popup'));
    };

    function midePopup(popup) {
        const el = typeof popup.getElement === 'function' ? popup.getElement() : null;
        const esVeh = esPopupVehiculo(popup);
        const caja = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        medidaCache = {
            popup,
            esVeh,
            alto: caja && caja.height ? caja.height : 96,
            ancho: caja && caja.width ? caja.width : 190
        };
        return medidaCache;
    }

    // La franja de mapa que de verdad se ve, sin lo que tapa la hoja.
    function franja(m) {
        const alto = m.getSize().y;
        const libre = window.Sheet && typeof window.Sheet.mapaVisible === 'function'
            ? window.Sheet.mapaVisible() : alto;
        return Math.max(140, Math.min(alto, libre));
    }

    // Dónde queremos ver, en pantalla, el punto al que apunta la ficha: lo más
    // abajo que podamos sin que a la ficha le falte sitio por arriba.
    function sitio(m, popup, usarCache) {
        const med = (usarCache && medidaCache && medidaCache.popup === popup)
            ? medidaCache : midePopup(popup);
        const esVeh = med.esVeh;
        const altoFicha = med.alto;
        const anchoFicha = med.ancho;
        const visible = franja(m);
        const minima = ARRIBA + MARGEN + altoFicha + (esVeh ? 56 : 14);
        const maxima = Math.max(ARRIBA + 60, visible - MARGEN - 20);
        // En horizontal, el centro del mapa libre. Como el globo de vehículo
        // sale desplazado a la derecha del icono (+22 px), movemos el punto
        // medio ancho de globo a la izquierda para que quepan icono y globo.
        const centro = window.Sheet && typeof window.Sheet.centro === 'function'
            ? window.Sheet.centro() : null;
        const baseX = centro && centro.x > 40 ? centro.x : m.getSize().x / 2;
        const x = esVeh ? Math.max(38, baseX - Math.round((anchoFicha + 12) / 2)) : baseX;
        return { x, y: Math.max(ARRIBA + 60, Math.min(maxima, minima)) };
    }

    function coloca(popup, animado, usarCache) {
        const m = elMapa();
        if (!m || !popup || !popup.getLatLng) return;
        const ll = popup.getLatLng();
        if (!ll) return;
        const d = sitio(m, popup, usarCache);
        const p = m.latLngToContainerPoint(ll);
        const dx = p.x - d.x, dy = p.y - d.y;
        if (Math.abs(dx) < PEGADO && Math.abs(dy) < PEGADO) return;
        const suave = animado && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        m.panBy([dx, dy], suave ? { animate: true, duration: .3 } : { animate: false, noMoveStart: true });
    }

    // Que la ficha no sea nunca más ancha que el mapa.
    function estrecha(m, popup) {
        const el = popup.getElement();
        if (!el) return;
        const dentro = el.querySelector('.leaflet-popup-content');
        // Ancho del mapa que queda libre: con el panel de una parada abierto
        // a la derecha, la ficha tiene menos sitio del que parece.
        const centro = window.Sheet && typeof window.Sheet.centro === 'function'
            ? window.Sheet.centro() : null;
        const libre = centro && centro.x > 40 ? Math.min(m.getSize().x, centro.x * 2) : m.getSize().x;
        if (dentro) dentro.style.maxWidth = Math.max(150, libre - 2 * MARGEN - 16) + 'px';
    }

    function late(ts) {
        latido = 0;
        if (!siguiendo) return;
        if (!siguiendo.isOpen || !siguiendo.isOpen()) { suelta(); return; }
        if (!(typeof document !== 'undefined' && document.hidden)) {
            const ahora = typeof ts === 'number' ? ts : Date.now();
            if (ahora - ultimoSeguimiento >= INTERVALO_SIGUE) {
                ultimoSeguimiento = ahora;
                coloca(siguiendo, false, true);
            }
        }
        latido = requestAnimationFrame(late);
    }

    function sigue(popup) {
        siguiendo = popup;
        midePopup(popup);
        ultimoSeguimiento = 0;
        if (!latido && typeof requestAnimationFrame === 'function') latido = requestAnimationFrame(late);
        // Mientras el mapa viaja detrás del vehículo, las paradas y los demás
        // vehículos se quedarían congelados: se les da un repaso cada tanto.
        if (!repinta) repinta = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            if (window.Paradas && typeof window.Paradas.pinta === 'function') window.Paradas.pinta();
        }, 2500);
    }

    function suelta() {
        const habia = siguiendo;
        siguiendo = null;
        medidaCache = null;
        if (latido) { cancelAnimationFrame(latido); latido = 0; }
        if (repinta) { clearInterval(repinta); repinta = 0; }
        // Al soltarlo, una última pasada: ya manda otra vez lo que se ve.
        if (habia) {
            if (window.Paradas && window.Paradas.refresca) window.Paradas.refresca();
            const m = elMapa();
            if (m) m.fire('moveend');
        }
    }

    function enciende() {
        const m = elMapa();
        if (!m) return;
        m.on('popupopen', e => {
            const popup = e.popup;
            estrecha(m, popup);
            // Dos pasadas: la primera con el alto que ya tiene, la segunda
            // cuando el navegador ha terminado de medirla de verdad.
            coloca(popup, true, false);
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => { estrecha(m, popup); coloca(popup, true, false); });
            }
            // Solo los vehículos en movimiento necesitan seguimiento continuo;
            // las paradas fijas (metro, bus, Bicing, taxi) no gastan rAF.
            if (esPopupVehiculo(popup)) {
                setTimeout(() => { if (popup.isOpen && popup.isOpen()) sigue(popup); }, 340);
            }
        });
        m.on('popupclose', e => {
            if (siguiendo === e.popup) suelta();
            else if (medidaCache && medidaCache.popup === e.popup) medidaCache = null;
        });
        // El dedo manda: si arrastra el mapa, dejamos de perseguir nada.
        m.on('dragstart', suelta);
        // Al cambiar la hoja de altura, la franja visible es otra.
        window.addEventListener('resize', () => { if (siguiendo) { midePopup(siguiendo); coloca(siguiendo, false, true); } });
    }

    window.Encuadre = { coloca, sigue, suelta, get siguiendo() { return siguiendo; },
        _test: { esPopupVehiculo, midePopup, enciende } };

    /* Mismo patrón que capas.js: tope de espera, el clearInterval DESPUÉS
     * de arrancar, y un fallo al arrancar no se traga en silencio. */
    let intentosArranque = 0;
    const espera = setInterval(() => {
        if (++intentosArranque > 150) {
            clearInterval(espera);
            console.warn('encuadre.js: el mapa no ha aparecido');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            enciende();
            clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('encuadre.js: no se ha podido arrancar', e);
        }
    }, 400);
})();
