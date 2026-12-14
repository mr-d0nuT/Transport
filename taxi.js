/* Paradas de taxi de Barcelona.
 *
 * De taxi-parades.json, que compila scripts/build_taxi.py del portal de datos
 * abiertos del Ayuntamiento y se regenera solo el día 2 de cada mes. Aquí no
 * hay nada en vivo que pedir: nadie publica cuántos taxis hay esperando en
 * cada parada. Lo que sí es cierto y útil es dónde están, y eso es lo que se
 * pinta: a las tres de la mañana, cuando ya no hay metro, saber que tienes una
 * parada a sesenta metros vale más que cualquier horario.
 *
 * Botón de encendido/apagado y nada más: no hay líneas que elegir.
 */
(function () {
    'use strict';

    const FICHERO = 'taxi-parades.json';
    // Más cerca que el Bicing: son 292 en una ciudad, y de lejos no te sirve
    // saber que hay una parada, porque lo que quieres es la de al lado.
    const ZOOM_MIN = 16;

    let capa = null;
    let mapa = null;
    let paradas = null;
    let pidiendo = false;

    const T = s => (typeof t === 'function' ? t(s) : s);

    function encendida() {
        if (window.Capas && window.Capas.on && !window.Capas.on('taxi')) return false;
        if (window.Capas && window.Capas.verParadas && !window.Capas.verParadas()) return false;
        return true;
    }

    async function carga() {
        if (paradas || pidiendo) return paradas;
        pidiendo = true;
        try {
            const v = (window.VERSION_DATOS || '');
            const r = await fetch(FICHERO + (v ? '?v=' + v : ''), { cache: 'force-cache' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json();
            paradas = (j.p || []).map(x => ({ nom: x[0], lat: x[1], lon: x[2] }));
        } catch (e) {
            if (window.console) console.warn('Paradas de taxi:', e.message);
            paradas = null;
        } finally { pidiendo = false; }
        return paradas;
    }

    function icono() {
        return L.divIcon({
            className: 'taxi-pin',
            html: '<span class="taxi-caja">'
                + (window.Logos ? window.Logos.marca('taxi', '#101010', 'taxi-ico') : '🚕')
                + '</span>',
            iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -11]
        });
    }

    function ficha(p) {
        const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        let h = '<div class="taxi-pop"><div class="taxi-pop-cab">'
              + (window.Logos ? window.Logos.insignia('taxi', null, 'Taxi') : '')
              + '<b>' + esc(T('Parada de taxi')) + '</b></div>'
              + '<div class="taxi-pop-dir">' + esc(p.nom) + '</div>';
        // Lo honesto: se sabe dónde está la parada, no si hay taxis en ella.
        h += '<div class="taxi-pop-pie">' + esc(T('Ubicación del Ayuntamiento de Barcelona'))
           + ' · ' + esc(T('no se sabe cuántos taxis hay ahora')) + '</div>';
        return h + '</div>';
    }

    function pinta() {
        if (!mapa || !capa) return;
        capa.clearLayers();
        if (!encendida() || mapa.getZoom() < ZOOM_MIN || !paradas) return;
        const vista = mapa.getBounds().pad(0.15);
        let n = 0;
        for (const p of paradas) {
            if (n >= 120) break;
            if (!vista.contains([p.lat, p.lon])) continue;
            n++;
            const m = L.marker([p.lat, p.lon], { icon: icono(), zIndexOffset: -220 });
            m.bindPopup(ficha(p), { className: 'taxi-popup', maxWidth: 240 });
            capa.addLayer(m);
        }
    }

    async function refresca() {
        if (!encendida() || !mapa || mapa.getZoom() < ZOOM_MIN) return;
        await carga();
        pinta();
    }

    function init(m) {
        mapa = m;
        capa = L.layerGroup().addTo(m);
        m.on('moveend zoomend', () => { if (!encendida()) capa.clearLayers(); else refresca(); });
        window.addEventListener('capaschange', () => { if (!encendida()) capa.clearLayers(); else refresca(); });
        if (encendida()) refresca();
    }

    window.Taxi = { init, refresca,
        _test: { ficha, get capa() { return capa; }, get paradas() { return paradas; } } };

    // Mismo arranque que paradas.js: no hay un evento de «mapa listo», así
    // que se espera a que exista.
    let intentos = 0;
    const espera = setInterval(() => {
        const m = window.map || (typeof map !== 'undefined' ? map : null);
        if (m && window.L) { clearInterval(espera); init(m); }
        else if (++intentos > 75) clearInterval(espera);   // 30 s y basta
    }, 400);
})();
