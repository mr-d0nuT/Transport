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

    const pines = new Map();     // «lat,lon» -> su marcador

    /* Igual que en el Bicing: los marcadores se reutilizan en vez de
     * rehacerse. Antes, cualquier arrastre del mapa reconstruía la capa y
     * te cerraba la ficha que estabas leyendo. Aquí los pines ni siquiera
     * cambian de aspecto (una parada de taxi es siempre la misma), así que
     * solo se crean los que entran en pantalla y se quitan los que salen. */
    const distAproxM = (lat1, lon1, lat2, lon2) => {
        const cos = Math.cos(((lat1 + lat2) * 0.5) * Math.PI / 180);
        return Math.hypot(lat2 - lat1, (lon2 - lon1) * cos) * 111320;
    };

    function pinta() {
        if (!mapa || !capa) return;
        if (!encendida() || mapa.getZoom() < ZOOM_MIN || !paradas) { olvida(); return; }
        const vista = mapa.getBounds().pad(0.15);
        const centro = typeof mapa.getCenter === 'function' ? mapa.getCenter() : null;
        const cands = [];
        for (const p of paradas) {
            if (!vista.contains([p.lat, p.lon])) continue;
            const d = centro ? distAproxM(centro.lat, centro.lng, p.lat, p.lon) : 0;
            cands.push({ p, d });
        }
        if (cands.length > 120) cands.sort((a, b) => a.d - b.d);
        const siguen = new Set();
        const limite = Math.min(120, cands.length);
        for (let i = 0; i < limite; i++) {
            const p = cands[i].p;
            const clave = p.lat + ',' + p.lon;
            siguen.add(clave);
            if (pines.has(clave)) continue;
            const m = L.marker([p.lat, p.lon], { icon: icono(), zIndexOffset: -220 });
            m.bindPopup(ficha(p), { className: 'taxi-popup', maxWidth: 240 });
            pines.set(clave, m);
            capa.addLayer(m);
        }
        pines.forEach((m, clave) => {
            // Con la ficha abierta se queda, aunque la arrastres fuera.
            if (siguen.has(clave) || (m.getPopup() && m.getPopup().isOpen())) return;
            capa.removeLayer(m);
            pines.delete(clave);
        });
    }

    function olvida() {
        capa.clearLayers();
        pines.clear();
    }

    async function refresca() {
        if (!encendida() || !mapa || mapa.getZoom() < ZOOM_MIN) return;
        // La primera vez hay que leer el fichero de paradas; el radar lo dice.
        const C = window.Capas;
        if (C && C.ocupado) C.ocupado('taxi', true);
        try { await carga(); pinta(); }
        finally { if (C && C.ocupado) C.ocupado('taxi', false); }
    }

    function init(m) {
        mapa = m;
        capa = L.layerGroup().addTo(m);
        m.on('moveend zoomend', () => { if (!encendida()) olvida(); else refresca(); });
        window.addEventListener('capaschange', () => { if (!encendida()) olvida(); else refresca(); });
        if (encendida()) refresca();
    }

    window.Taxi = { init, refresca,
        _test: { ficha, get capa() { return capa; }, get paradas() { return paradas; } } };

    // Mismo arranque que paradas.js: no hay un evento de «mapa listo», así
    // que se espera a que exista.
    let intentos = 0;
    const espera = setInterval(() => {
        const bruto = window.map;   // solo esta puerta: ver capas.js
        // window.map puede ser el <div id="map">, no el mapa: ver capas.js
        const m = (bruto && typeof bruto.getZoom === 'function' && typeof bruto.on === 'function') ? bruto : null;
        if (m && window.L) {
            // El clearInterval, después: si init() revienta, se dice.
            try { init(m); clearInterval(espera); }
            catch (e) { clearInterval(espera); console.error('taxi.js: no arranca', e); }
        }
        else if (++intentos > 75) clearInterval(espera);   // 30 s y basta
    }, 400);
})();
