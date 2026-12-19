/* Bicing: las estaciones, con las bicis que hay AHORA en cada una.
 *
 * Fuente: el GBFS que publica el propio sistema (station_information para
 * dónde están, station_status para cuántas bicis y cuántos anclajes libres).
 * Responden directos desde el navegador, sin relé y sin clave: una estación
 * con tres bicis a las ocho de la mañana no sirve de nada si el dato es de
 * ayer, así que esto no se compila, se pregunta.
 *
 * El botón es solo encendido/apagado: no hay «líneas» que elegir.
 */
(function () {
    'use strict';

    const INFO = 'https://barcelona-sp.publicbikesystem.net/customer/gbfs/v2/en/station_information';
    const ESTADO = 'https://barcelona-sp.publicbikesystem.net/customer/gbfs/v2/en/station_status';
    const TIPOS = 'https://barcelona-sp.publicbikesystem.net/customer/gbfs/v2/en/vehicle_types';

    // A menos de este zoom no se pintan: 548 estaciones encima del mapa de
    // toda la ciudad es una alfombra de puntos que tapa el transporte.
    const ZOOM_MIN = 15;
    const REFRESCO = 60000;    // el estado cambia de minuto en minuto
    const CADUCA_INFO = 6 * 3600 * 1000;   // dónde están cambia como mucho al mes

    let capa = null;
    let mapa = null;
    let infos = null;          // Map(station_id -> {nom, lat, lon, cap})
    let infoEn = 0;
    let electricas = null;     // Set de vehicle_type_id con motor
    let estados = new Map();   // station_id -> estado vivo
    let estadoEn = 0;
    let timer = null;
    let pidiendo = false;

    const T = s => (typeof t === 'function' ? t(s) : s);

    function encendida() {
        if (window.Capas && window.Capas.on && !window.Capas.on('bicing')) return false;
        // Es una parada, no un vehículo: si estás mirando solo transportes,
        // no pinta, como el resto de paradas.
        if (window.Capas && window.Capas.verParadas && !window.Capas.verParadas()) return false;
        return true;
    }

    async function json(url) {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    }

    async function cargaInfo() {
        if (infos && Date.now() - infoEn < CADUCA_INFO) return infos;
        const j = await json(INFO);
        const m = new Map();
        (j.data && j.data.stations || []).forEach(s => {
            if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) return;
            m.set(String(s.station_id), {
                nom: bonito(s.name || ''), lat: s.lat, lon: s.lon,
                cap: s.capacity || 0
            });
        });
        infos = m; infoEn = Date.now();
        return infos;
    }

    async function cargaTipos() {
        if (electricas) return electricas;
        try {
            const j = await json(TIPOS);
            const set = new Set();
            (j.data && j.data.vehicle_types || []).forEach(v => {
                // No se da por sabido cuál es eléctrica: lo dice el propio feed.
                if (/electric/i.test(v.propulsion_type || '')) set.add(v.vehicle_type_id);
            });
            electricas = set;
        } catch {
            // Sin esta tabla se enseña el total y ya: mejor un número cierto
            // que un reparto inventado.
            electricas = null;
        }
        return electricas;
    }

    async function cargaEstado() {
        const j = await json(ESTADO);
        const m = new Map();
        (j.data && j.data.stations || []).forEach(s => m.set(String(s.station_id), s));
        estados = m; estadoEn = Date.now();
        return estados;
    }

    // «GRAN VIA CORTS CATALANES, 760» -> «Gran Via Corts Catalanes, 760»
    function bonito(n) {
        const s = String(n).trim();
        if (!/[a-zà-ú]/.test(s)) {
            return s.toLowerCase().replace(/(^|[\s(.\-/])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase());
        }
        return s;
    }

    function reparte(st) {
        const total = Math.max(0, st.num_bikes_available || 0);
        let elec = null;
        if (electricas && Array.isArray(st.vehicle_types_available)) {
            elec = st.vehicle_types_available
                .filter(v => electricas.has(v.vehicle_type_id))
                .reduce((a, v) => a + (v.count || 0), 0);
        }
        return { total, elec, mec: elec == null ? null : Math.max(0, total - elec),
                 anclajes: Math.max(0, st.num_docks_available || 0),
                 abierta: st.status === 'IN_SERVICE' && st.is_renting !== false };
    }

    function color(n, abierta) {
        if (!abierta) return '#9aa0a6';
        if (n === 0) return '#CF2318';
        if (n <= 2) return '#E8820C';
        return '#1a7f37';
    }

    function icono(r) {
        const c = color(r.total, r.abierta);
        const txt = r.abierta ? r.total : '—';
        return L.divIcon({
            className: 'bicing-pin',
            html: '<span class="bicing-caja" style="--bc:' + c + '">'
                + '<svg viewBox="0 0 24 24" class="bicing-bici" aria-hidden="true">'
                + '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'
                + '<circle cx="5.9" cy="16.3" r="4.1"/><circle cx="18.1" cy="16.3" r="4.1"/>'
                + '<path d="M5.9 16.3h4.8l4.1-7.6"/><path d="M10.7 16.3 9.1 9.3"/>'
                + '<path d="M14.8 8.7l3.3 7.6"/></g></svg>'
                + '<b>' + txt + '</b></span>',
            iconSize: [38, 22], iconAnchor: [19, 11], popupAnchor: [0, -10]
        });
    }

    const distAproxM = (lat1, lon1, lat2, lon2) => {
        const cos = Math.cos(((lat1 + lat2) * 0.5) * Math.PI / 180);
        return Math.hypot(lat2 - lat1, (lon2 - lon1) * cos) * 111320;
    };

    function alternativaConBicis(idActual, infoActual) {
        if (!infos || !infoActual) return null;
        let mejor = null;
        let mejorD = 600; // más allá de 600 m ya no es una alternativa inmediata a pie
        infos.forEach((inf, id) => {
            if (id === idActual) return;
            const st = estados.get(id);
            if (!st) return;
            const r = reparte(st);
            if (!r.abierta || r.total <= 0) return;
            const d = distAproxM(infoActual.lat, infoActual.lon, inf.lat, inf.lon);
            if (d < mejorD) { mejorD = d; mejor = { nom: inf.nom, dist: Math.round(d), total: r.total }; }
        });
        return mejor;
    }

    function ficha(info, r, id) {
        const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        let h = '<div class="bicing-pop">';
        h += '<div class="bicing-pop-cab">' + (window.Logos ? window.Logos.insignia('bicing', null, 'Bicing') : '')
           + '<b>' + esc(info.nom) + '</b></div>';
        if (!r.abierta) {
            h += '<div class="bicing-pop-mal">' + esc(T('Estación fuera de servicio')) + '</div>';
        } else {
            h += '<div class="bicing-pop-cifras">'
               + '<div class="bicing-dato"><span class="bicing-n" style="color:' + color(r.total, true) + '">' + r.total + '</span>'
               + '<small>' + esc(T('bicis')) + '</small></div>'
               + '<div class="bicing-dato"><span class="bicing-n">' + r.anclajes + '</span>'
               + '<small>' + esc(T('anclajes libres')) + '</small></div>'
               + '</div>';
            if (r.elec != null) {
                h += '<div class="bicing-pop-reparto">'
                   + '<span>⚡ ' + r.elec + ' ' + esc(T('eléctricas')) + '</span>'
                   + '<span>🚲 ' + r.mec + ' ' + esc(T('mecánicas')) + '</span></div>';
            }
        }
        if ((!r.abierta || r.total === 0) && id != null) {
            const alt = alternativaConBicis(id, info);
            if (alt) {
                h += '<div class="bicing-pop-reparto"><span>🚲 ' + esc(alt.nom)
                   + ' · ' + alt.total + ' (' + alt.dist + ' m)</span></div>';
            }
        }
        const edad = Math.max(0, Math.round((Date.now() - estadoEn) / 1000));
        h += '<div class="bicing-pop-pie">' + esc(T('Datos en directo de Bicing')) + ' · '
           + esc(T('actualizado')) + ' ' + (edad < 60 ? edad + ' s' : Math.round(edad / 60) + ' min') + '</div>';
        return h + '</div>';
    }

    const pines = new Map();     // id de estación -> su marcador

    /* Los marcadores se ACTUALIZAN, no se rehacen.
     *
     * Antes pinta() borraba la capa entera y la reconstruía, y como
     * refresca() entra cada 60 s, la ficha que estabas leyendo se cerraba
     * sola en la cara: justo la que más rato se mira, porque dice cuántas
     * bicis quedan. Reabrirla después no vale: Leaflet se queda con la
     * ficha huérfana del marcador destruido y al abrir la siguiente
     * revienta por dentro (layerPointToContainerPoint de null), que es
     * exactamente lo que pasó al probarlo.
     *
     * Así que al marcador que ya existe se le cambia el número y el color y
     * se queda donde está, con su ficha abierta si la tenía. Solo se crean
     * los que entran en pantalla y solo se quitan los que salen. De paso
     * desaparece el parpadeo de los sesenta pines rehechos cada minuto. */
    function pinta() {
        if (!mapa || !capa) return;
        if (!encendida() || mapa.getZoom() < ZOOM_MIN || !infos) { olvida(); return; }
        const vista = mapa.getBounds().pad(0.15);
        const centro = typeof mapa.getCenter === 'function' ? mapa.getCenter() : null;
        const cands = [];
        infos.forEach((info, id) => {
            if (!vista.contains([info.lat, info.lon])) return;
            const st = estados.get(id);
            if (!st) return;
            const d = centro ? distAproxM(centro.lat, centro.lng, info.lat, info.lon) : 0;
            cands.push({ id, info, st, d });
        });
        if (cands.length > 220) cands.sort((a, b) => a.d - b.d);
        const siguen = new Set();
        const limite = Math.min(220, cands.length);
        for (let i = 0; i < limite; i++) {
            const { id, info, st } = cands[i];
            const r = reparte(st);
            siguen.add(id);
            const ya = pines.get(id);
            if (ya) {
                // Solo se toca el DOM si de verdad ha cambiado algo.
                const firma = r.total + '/' + r.abierta;    // lo que decide el pin
                if (ya._firma !== firma) {
                    ya.setIcon(icono(r));
                    ya._firma = firma;
                }
                if (ya.getPopup() && ya.getPopup().isOpen()) ya.setPopupContent(ficha(info, r, id));
                continue;
            }
            const m = L.marker([info.lat, info.lon], { icon: icono(r), zIndexOffset: -200 });
            m._firma = r.total + '/' + r.abierta;
            // Se construye al abrir para que «actualizado X s» y la alternativa
            // más cercana con bicis reflejen el instante real.
            m.bindPopup(() => {
                const stVivo = estados.get(id);
                return ficha(info, stVivo ? reparte(stVivo) : r, id);
            }, { className: 'bicing-popup', maxWidth: 260 });
            pines.set(id, m);
            capa.addLayer(m);
        }
        pines.forEach((m, id) => {
            // La que tenga la ficha abierta se queda aunque te salgas de
            // ella: cerrarla por un arrastre del mapa es de lo que más
            // molesta, y se irá en cuanto la cierres.
            if (siguen.has(id) || (m.getPopup() && m.getPopup().isOpen())) return;
            capa.removeLayer(m);
            pines.delete(id);
        });
    }

    function olvida() {
        capa.clearLayers();
        pines.clear();
    }

    async function refresca() {
        if (pidiendo || !encendida() || !mapa || mapa.getZoom() < ZOOM_MIN) return;
        pidiendo = true;
        // El botón gira mientras llegan estaciones y bicis libres.
        const radar = (window.Capas && window.Capas.ocupado) ? () => window.Capas.ocupado('bicing', false) : null;
        if (window.Capas && window.Capas.ocupado) window.Capas.ocupado('bicing', true);
        try {
            await Promise.all([cargaInfo(), cargaTipos()]);
            await cargaEstado();
            pinta();
        } catch (e) {
            // Sin datos no se pinta nada: no hay número que enseñar que sea
            // cierto, y uno viejo manda a alguien a una estación vacía.
            if (window.console) console.warn('Bicing no responde:', e.message);
        } finally { pidiendo = false; if (radar) radar(); }
    }

    function reloj() {
        clearInterval(timer);
        timer = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            if (encendida()) refresca();
        }, REFRESCO);
    }

    function init(m) {
        mapa = m;
        capa = L.layerGroup().addTo(m);
        m.on('moveend zoomend', () => {
            if (!encendida()) { olvida(); return; }
            if (Date.now() - estadoEn > REFRESCO) refresca(); else pinta();
        });
        window.addEventListener('capaschange', () => {
            if (!encendida()) olvida(); else refresca();
        });
        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden && encendida() && Date.now() - estadoEn >= REFRESCO) refresca();
            });
        }
        reloj();
        if (encendida()) refresca();
    }

    window.Bicing = { init, refresca,
        _test: { bonito, reparte, color, ficha, alternativaConBicis, get capa() { return capa; }, get pines() { return pines; },
            setDatos(infoMap, estadoMap, ts) { infos = infoMap; estados = estadoMap; estadoEn = ts || Date.now(); infoEn = estadoEn; } } };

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
            catch (e) { clearInterval(espera); console.error('bicing.js: no arranca', e); }
        }
        else if (++intentos > 75) clearInterval(espera);   // 30 s y basta
    }, 400);
})();
