/* ============================================================================
   LA RED, DIBUJADA — como un plano de transporte, no como un mapa de calles
   ----------------------------------------------------------------------------
   Dos cosas, y las dos para lo mismo: que lo que se ve sea el transporte.

   1. Se calla el mapa de fondo. El estilo de OpenFreeMap trae comercios,
      edificios, aparcamientos y todas las etiquetas de calle: encima de eso no
      se lee una línea. Aquí se quitan esas capas y se bajan las que quedan, así
      que debajo solo queda agua, verde, la trama de calles y los nombres de
      barrio, en gris.

   2. Se pintan las líneas con su color oficial, y separadas. Por el mismo
      corredor pasan cuatro o cinco: si se dibujan sobre el trazado real se
      tapan y solo se ve la última. Cada línea trae su carril en rail-lines.json
      (ver build_rail.py) y aquí se desplaza ese carril con leaflet.polylineoffset,
      de modo que van paralelas y se distinguen todas.

   Geometría: Rodalies del visor oficial de Renfe/Adif y FGC de su GTFS, las dos
   compiladas porque una vía no cambia de sitio; el metro se pide en vivo a la
   API de TMB, que lo publica con su color.
   ========================================================================== */
(function () {
    'use strict';

    const ZOOM_MIN = 10;        // más lejos, la red es una maraña
    const GROSOR = { base: 3.2, lejos: 2.2 };
    const CARRIL = 2.6;         // píxeles de separación entre carriles

    let capa = null, dibujado = false, metroHecho = false;
    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);

    // --- 1. callar el fondo -------------------------------------------------
    // Qué sobra: todo lo que no ayuda a situarse. Se filtra por el id de capa
    // del estilo de OpenFreeMap (positron y dark comparten nombres).
    // Los nombres son los del estilo de OpenFreeMap (positron y dark los
    // comparten). Fuera: escudos de carretera, nombres de calle pequeña,
    // comercios, edificios, aeropuertos, vías de servicio y fronteras.
    const SOBRA = new Set([
        'building', 'landuse_residential',
        'aeroway-taxiway', 'aeroway-runway-casing', 'aeroway-area', 'aeroway-runway', 'airport',
        'boundary_3', 'boundary_2', 'boundary_disputed',
        'highway_path', 'highway-name-path', 'highway-name-minor',
        'highway-shield-non-us', 'highway-shield-us-interstate', 'road_shield_us',
        'railway_service', 'railway_service_dashline',
        'waterway_line_label', 'water_name_point_label', 'water_name_line_label',
        'label_state', 'label_country_1', 'label_country_2', 'label_country_3'
    ]);
    // Y las que se quedan, más flojas: la calle tiene que situarte, no competir.
    const BAJAR = {
        highway_minor: .3, 'highway-name-major': .5,
        highway_major_inner: .55, highway_major_subtle: .4,
        highway_motorway_inner: .6, highway_motorway_subtle: .4,
        // Las vías del estilo se apagan casi del todo: las de verdad las
        // dibujamos nosotros encima, con el color de cada línea.
        railway: .14, railway_dashline: .14,
        railway_transit: .12, railway_transit_dashline: .12,
        landcover_wood: .5, park: .6,
        // Los nombres de barrio sí se quedan: sitúan sin estorbar.
        label_other: .7
    };

    function callaElFondo(gl) {
        if (!gl || !gl.getStyle) return;
        let s;
        try { s = gl.getStyle(); } catch { return; }
        if (!s || !s.layers) return;
        s.layers.forEach(l => {
            try {
                if (SOBRA.has(l.id)) { gl.setLayoutProperty(l.id, 'visibility', 'none'); return; }
                const o = BAJAR[l.id];
                if (o != null) {
                    const prop = l.type === 'line' ? 'line-opacity'
                        : l.type === 'fill' ? 'fill-opacity'
                        : l.type === 'symbol' ? 'text-opacity' : null;
                    if (prop) gl.setPaintProperty(l.id, prop, o);
                }
            } catch { /* una capa que el estilo ya no trae: da igual */ }
        });
    }

    function enganchaFondo() {
        const m = elMapa();
        const gl = window.tileLayer && window.tileLayer.getMaplibreMap
            ? window.tileLayer.getMaplibreMap()
            : (typeof tileLayer !== 'undefined' && tileLayer && tileLayer.getMaplibreMap ? tileLayer.getMaplibreMap() : null);
        if (!gl) return false;                       // mapa raster de respaldo: nada que callar
        const aplica = () => callaElFondo(gl);
        if (gl.isStyleLoaded && gl.isStyleLoaded()) aplica();
        gl.on('styledata', aplica);                  // y al cambiar claro/oscuro
        return true;
    }

    // --- 2. pintar la red ---------------------------------------------------
    // El carril se convierte en desplazamiento: 0 va por el eje, 1 a un lado,
    // 2 al otro, y así. Repartirlo a los dos lados mantiene el haz centrado
    // sobre el trazado real en vez de irse todo hacia un lado.
    const desvio = c => (c === 0 ? 0 : (c % 2 ? 1 : -1) * Math.ceil(c / 2) * CARRIL);

    function traza(coords, color, carril, nombre, red) {
        const puntos = coords.map(([x, y]) => [y, x]);
        const grosor = elMapa().getZoom() >= 13 ? GROSOR.base : GROSOR.lejos;
        // Un filo oscuro debajo para que el color se despegue del fondo.
        const filo = L.polyline(puntos, {
            color: '#000', weight: grosor + 2, opacity: .25,
            offset: desvio(carril), lineCap: 'round', lineJoin: 'round', interactive: false
        });
        const via = L.polyline(puntos, {
            color, weight: grosor, opacity: .95,
            offset: desvio(carril), lineCap: 'round', lineJoin: 'round',
            className: 'red-linea'
        });
        via.bindTooltip(`${nombre}`, { sticky: true, direction: 'top', className: 'red-tip' });
        filo.addTo(capa); via.addTo(capa);
        return via;
    }

    async function pintaCompiladas() {
        const r = await fetch('rail-lines.json');
        if (!r.ok) throw new Error('rail-lines.json ' + r.status);
        const d = await r.json();
        Object.entries(d).forEach(([nombre, l]) => {
            (l.g || []).forEach(tramo => traza(tramo, l.color, l.c || 0, nombre, l.red));
        });
        return Object.keys(d).length;
    }

    // El metro sí se pide en vivo: TMB lo publica con su color y es la red que
    // más cambia de las cuatro (prolongaciones, estaciones nuevas).
    async function pintaMetro() {
        if (metroHecho) return 0;
        if (typeof TMB_AUTH === 'undefined') return 0;
        const r = await fetch(`https://api.tmb.cat/v1/transit/linies/metro?${TMB_AUTH}`);
        if (!r.ok) throw new Error('TMB ' + r.status);
        const d = await r.json();
        let n = 0;
        (d.features || []).forEach(f => {
            const p = f.properties || {}, g = f.geometry;
            if (!g) return;
            const color = '#' + (p.COLOR_LINIA || 'CE1126');
            const tramos = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
            // El metro va por su eje: es el que manda en el plano de Barcelona.
            tramos.forEach(t => { traza(t, color, 0, p.NOM_LINIA || '', 'metro'); n++; });
        });
        metroHecho = true;
        return n;
    }

    async function pinta() {
        const m = elMapa();
        if (dibujado || !m) return;
        dibujado = true;
        capa = L.layerGroup();
        try {
            await pintaCompiladas();
        } catch (e) { console.warn('[red] líneas compiladas:', e.message); }
        try {
            await pintaMetro();
        } catch (e) { console.warn('[red] metro de TMB:', e.message); }
        aplicaZoom();
        m.on('zoomend', aplicaZoom);
    }

    // Alejado se quita: a escala de Catalunya entera la red es ruido, y es
    // justo donde el mapa tiene que dejar ver dónde estás.
    function aplicaZoom() {
        const m = elMapa();
        if (!m || !capa) return;
        const z = m.getZoom();
        if (z < ZOOM_MIN) { if (m.hasLayer(capa)) m.removeLayer(capa); return; }
        if (!m.hasLayer(capa)) capa.addTo(m);
        const grosor = z >= 13 ? GROSOR.base : GROSOR.lejos;
        capa.eachLayer(l => {
            if (!l.setStyle) return;
            const esFilo = l.options.color === '#000';
            l.setStyle({ weight: esFilo ? grosor + 2 : grosor });
        });
        // Que la red no tape los marcadores de parada ni los trenes.
        if (capa.getPane) { /* el pane por defecto ya va debajo de los markers */ }
    }

    window.Red = { pinta, get capa() { return capa; } };

    const espera = setInterval(() => {
        if (elMapa() && window.L) {
            clearInterval(espera);
            enganchaFondo();
            pinta();
        }
    }, 400);
})();
