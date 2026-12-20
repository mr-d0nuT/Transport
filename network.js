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

    const ZOOM_MIN = 7;        // v180: a zoom de Catalunya también se ven
    const GROSOR = { base: 4.6, lejos: 3.4 };
    // v230: LA RED ES EL FONDO, NO EL TEMA.
    // A escala de ciudad se pintaban todas las líneas de todas las redes con
    // el mismo peso que de cerca: una maraña de cintas de color donde el
    // callejero no se veía y, peor, donde los vehículos en vivo -lo único
    // que se mueve y lo único que no puedes saber de otra manera- competían
    // con el trazado por tu atención. Ahora el trazado se apaga al alejarte
    // y vuelve entero al acercarte: lejos es contexto, cerca es detalle.
    // No es una preferencia, es cómo funciona un mapa.
    function factorTinta(z) {
        if (z >= 18) return .8;
        if (z >= 16) return .6;
        if (z >= 14) return .44;
        return .32;
    }
    function pesoPorZoom(z) {
        if (z >= 18) return GROSOR.base;
        if (z >= 16) return GROSOR.lejos;
        return z >= 14 ? 2.5 : 2;
    }
    const CARRIL = 2.6;         // píxeles de separación entre carriles

    let capa = null, metroHecho = false;
    const fuentesHechas = new Set();   // compiladas, metro, amb, tram
    const erroresFuente = {};           // v180: diagnóstico en Red.estado()
    let pintando = null, escuchando = false;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function fetchConTimeout(url, ms) {
        const opts = {};
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
            opts.signal = AbortSignal.timeout(ms || 10000);
        }
        return fetch(url, opts);
    }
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
        if (window.mapaBaseActual && window.mapaBaseActual !== 'plano') return;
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
    // ...pero solo cuando hay sitio. Alejado, dos puntos seguidos de la vía
    // caen a menos de un píxel uno de otro y desplazarlos 2,6 px hace que el
    // trazado se cruce consigo mismo: salen tirabuzones que no existen. Por
    // debajo del zoom 12 las líneas van por su eje, que además es como se leen
    // mejor a esa escala.
    const ZOOM_CARRIL = 12;
    const hayHueco = () => { const m = elMapa(); return !!m && m.getZoom() >= ZOOM_CARRIL; };
    const desvio = c => (c === 0 || !hayHueco() ? 0 : (c % 2 ? 1 : -1) * Math.ceil(c / 2) * CARRIL);

    const MODO = { renfe: 'renfe', fgc: 'fgc', metro: 'metro',
                   bus: 'bus', amb: 'amb', altres: 'altres', tram: 'tram' };

    // Donde una línea se dobla sobre sí misma (una cola de maniobras, un bucle
    // de inversión, un ramal que vuelve por donde vino) el desplazamiento del
    // carril dibuja un tirabuzón: el trazado desplazado se cruza consigo mismo
    // y sale un rizo que no existe en la vía. La cura es no desplazar a través
    // del pliegue: se corta el recorrido en cada vuelta en U y cada trozo se
    // desplaza por su cuenta.
    const VUELTA = Math.cos(140 * Math.PI / 180);   // más cerrado que 140° = vuelta en U

    function parteEnPliegues(pts) {
        // Fuera los puntos repetidos: dos iguales no tienen dirección y el
        // desplazamiento se vuelve loco en ellos.
        const l = [];
        for (const p of pts) {
            const u = l[l.length - 1];
            if (!u || Math.abs(u[0] - p[0]) > 1e-7 || Math.abs(u[1] - p[1]) > 1e-7) l.push(p);
        }
        if (l.length < 3) return [l];
        const trozos = [];
        let desde = 0;
        for (let i = 1; i < l.length - 1; i++) {
            const kx = Math.cos(l[i][0] * Math.PI / 180);
            const ax = (l[i][1] - l[i - 1][1]) * kx, ay = l[i][0] - l[i - 1][0];
            const bx = (l[i + 1][1] - l[i][1]) * kx, by = l[i + 1][0] - l[i][0];
            const na = Math.hypot(ax, ay), nb = Math.hypot(bx, by);
            if (!na || !nb) continue;
            const cos = (ax * bx + ay * by) / (na * nb);
            if (cos < VUELTA) {                      // aquí se da la vuelta
                trozos.push(l.slice(desde, i + 1));
                desde = i;
            }
        }
        trozos.push(l.slice(desde));
        return trozos.filter(t => t.length > 1);
    }

    function traza(coords, color, carril, nombre, red, meta) {
        if (!Array.isArray(coords)) return null;
        const crudo = coords
            .filter(c => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
            .map(([x, y]) => [y, x]);
        if (crudo.length < 2) return null;
        const trozos = parteEnPliegues(crudo);
        if (trozos.length > 1) {
            let ultima = null;
            trozos.forEach(t => { ultima = dibuja(t, color, carril, nombre, red, meta); });
            return ultima;
        }
        return dibuja(trozos[0] || crudo, color, carril, nombre, red, meta);
    }

    // Registro de la geometría pintada por línea: el trayecto multicolor
    // recorta de aquí la sub-polilínea real entre subida y bajada, en vez
    // de unir paradas con rectas.
    const geometrias = new Map();   // "red:ámbito:NOMBRE" -> [piezas]
    function registraGeometria(nombre, puntos, red, ambito) {
        const nom = String(nombre || '').toUpperCase();
        if (!nom || !puntos || puntos.length < 2) return;
        // Con red y ámbito (operador/núcleo/sentido) cuando el dato los
        // trae: por nombre a secas, v245 colisionó todas las C1 de España
        // y un 47 de bus con cualquier otra red que tuviera un 47.
        const clave = (red || '') + ':' + (ambito || '') + ':' + nom;
        if (!geometrias.has(clave)) geometrias.set(clave, []);
        geometrias.get(clave).push(puntos);
    }
    function geometriasDe(nombre, red, ambito) {
        const nom = String(nombre || '').toUpperCase();
        const out = [];
        geometrias.forEach((piezas, k) => {
            const [r, a, ...resto] = k.split(':');
            if (resto.join(':') !== nom) return;
            if (red && r !== red) return;
            if (ambito && a !== ambito) return;
            out.push(piezas);
        });
        return out;
    }
    function geometria(nombre, red, ambito) {
        const g = geometriasDe(nombre, red, ambito);
        return g.length ? g.flat() : null;
    }
    function trazadoEntre(nombre, desde, hasta, red, ambito) {
        if (typeof Trayecto === 'undefined' || !desde || !hasta
            || desde.lat == null || hasta.lat == null) return null;
        // Cada registro por su cuenta, nunca piezas de dos redes mezcladas;
        // gana el que de verdad pasa por las dos paradas (<=350 m en
        // subPolilinea: la C1 de otra ciudad no puede ganar).
        let mejor = null;
        for (const piezas of geometriasDe(nombre, red, ambito)) {
            const r = Trayecto.subPolilinea(piezas, desde, hasta);
            if (r && (!mejor || r.longitud < mejor.longitud)) mejor = r;
        }
        return mejor;
    }

    // v177: pane PROPIO por encima del canvas de MapLibre. Las líneas iban
    // al overlayPane por defecto (z 400), el mismo donde el plugin
    // maplibre-gl-leaflet cuelga su canvas: al recrearse la capa base
    // (tema claro/oscuro, cambio de capa) el canvas quedaba DESPUÉS en el
    // DOM y tapaba todos los trazados — geometría cargada, contador de
    // vehículos bien, y ni una línea de color en pantalla. Con pane propio
    // a z 450 (sobre overlay, bajo markers 600) eso no puede pasar.
    let renderRed = null, paneOkHasta = 0;
    function aseguraPane() {
        const m = elMapa();
        if (!m || !m.getPane) return null;
        // dibuja() llama aquí por cada traza: con todo en su sitio, basta
        // comprobarlo una vez por segundo. El vigilante de pinta() fuerza
        // la comprobación completa poniendo paneOkHasta a 0.
        if (renderRed && Date.now() < paneOkHasta && m.hasLayer && m.hasLayer(renderRed)) return renderRed;
        let p = m.getPane('redPane');
        if (!p) p = m.createPane('redPane');
        // v180: estilos explícitos, sin depender solo del CSS de Leaflet ni
        // de que nadie haya tocado el pane al recrear la capa base/tema.
        p.style.position = 'absolute';
        p.style.left = '0'; p.style.top = '0';
        p.style.zIndex = '450';
        p.style.pointerEvents = 'none';
        p.style.display = 'block';
        p.style.visibility = 'visible';
        p.style.opacity = '1';
        if (!renderRed && window.L && L.svg) renderRed = L.svg({ pane: 'redPane', padding: .1 });
        // Renderer EXPLÍCITAMENTE en el mapa: no se deja a que Leaflet lo
        // añada al pintar la primera traza. Vehículos sí y líneas no en
        // v177: el fallo estaba en esta capa común, no en las fuentes.
        if (renderRed && m.hasLayer && !m.hasLayer(renderRed)) renderRed.addTo(m);
        const cont = renderRed && renderRed.getContainer ? renderRed.getContainer() : null;
        if (cont) {
            cont.style.display = 'block';
            cont.style.visibility = 'visible';
            cont.style.opacity = '1';
            cont.setAttribute('aria-hidden', 'true');
        }
        paneOkHasta = Date.now() + 1000;
        return renderRed;
    }
    function aseguraCapa() {
        aseguraPane();
        if (!capa) capa = L.layerGroup();
        const m = elMapa();
        if (m && m.getZoom && m.getZoom() >= ZOOM_MIN && m.hasLayer && !m.hasLayer(capa)) capa.addTo(m);
        return capa;
    }
    function cuentaTrazas() { let n = 0; if (capa) capa.eachLayer(() => n++); return n; }
    function dibuja(puntos, color, carril, nombre, red, meta) {
        aseguraCapa();
        meta = meta || {};
        // Sin trazado real (paradas unidas) NO se registra como geometría:
        // proyectar vehículos o rutas sobre una recta la convertiría en
        // «línea de verdad» a espaldas de todos.
        if (!meta.sinTrazado) registraGeometria(nombre, puntos, red, meta.ambito);
        // El bus, más fino y más suave: son muchísimas líneas y por debajo de
        // ellas tiene que seguir leyéndose el tren.
        const flojo = red === 'bus' || red === 'amb' || red === 'altres';
        const zAhora = elMapa().getZoom();
        const grosor = pesoPorZoom(zAhora) * (flojo ? .82 : 1);
        // v221: la traza nace ya apagada si su modo/línea está apagado o
        // la vista es «solo paradas». Geometría que llega tarde no puede
        // resucitar un modo que Josep acaba de apagar.
        const modoNace = MODO[red] || null;   // red desconocida: no es Renfe
        const naceVisible = !!modoNace && (!window.Capas
            || ((!window.Capas.verTransportes || window.Capas.verTransportes())
                && window.Capas.on(modoNace)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(modoNace, nombre))));
        // Un filo oscuro debajo para que el color se despegue del fondo.
        const filo = L.polyline(puntos, {
            pane: 'redPane', renderer: aseguraPane() || undefined,
            color: '#000', weight: grosor + 2, opacity: naceVisible && !meta.sinTrazado ? (flojo ? .22 : .38) * factorTinta(zAhora) : 0, smoothFactor: 0,
            offset: desvio(carril), lineCap: 'round', lineJoin: 'round', interactive: false,
            className: 'red-filo'
        });
        const via = L.polyline(puntos, {
            pane: 'redPane', renderer: aseguraPane() || undefined,
            color, weight: grosor, opacity: naceVisible ? (meta.sinTrazado ? .45 : flojo ? .88 : 1) * factorTinta(zAhora) : 0, smoothFactor: 0, interactive: false,
            dashArray: meta.sinTrazado ? '3,9' : null,
            offset: desvio(carril), lineCap: 'round', lineJoin: 'round',
            className: 'red-linea'
        });
        const T = x => (typeof window.t === 'function' ? window.t(x) : x);
        via.bindTooltip(esc(nombre) + (meta.sinTrazado
            ? ' · ' + esc(T('Sin trazado en los datos: recorrido aproximado entre paradas')) : ''),
            { sticky: true, direction: 'top', className: 'red-tip' });
        const modo = modoNace;
        // La geometría pintada es la que manda para los vehículos: se
        // registra en Linea con su carril y todo icono se proyecta sobre
        // ella. smoothFactor 0: la línea que se ve es esta, sin simplificar
        // a espaldas de la proyección.
        const regGeo = window.SobreLinea || window.Linea;
        if (!meta.sinTrazado && regGeo && regGeo.registra) regGeo.registra(modo, nombre, puntos, carril, meta.ambito);
        filo._modo = via._modo = modo;
        filo._carril = via._carril = carril;
        filo._nombre = via._nombre = String(nombre || '').toUpperCase();
        filo._op = meta.sinTrazado ? 0 : flojo ? .22 : .38; via._op = meta.sinTrazado ? .45 : flojo ? .88 : 1;
        filo._sinTrazado = via._sinTrazado = !!meta.sinTrazado;
        filo._ambito = via._ambito = meta.ambito || null;
        filo._cat = via._cat = !!meta.cat;
        filo.addTo(capa); via.addTo(capa);
        return via;
    }

    async function pintaCompiladas() {
        const r = await fetchConTimeout('./rail-lines.json', 20000);
        if (!r.ok) throw new Error('rail-lines.json ' + r.status);
        const d = await r.json();
        Object.entries(d).forEach(([nombre, l]) => {
            (l.g || []).forEach(tramo => { try { traza(tramo, l.color, l.c || 0, nombre, l.red, { ambito: 'cat-' + (l.red || '') }); } catch {} });
        });
        return Object.keys(d).length;
    }

    /* v245: el resto de España. El mapa solo dibujaba líneas en Catalunya:
     * en Madrid salían las estaciones de Cercanías sueltas sobre el
     * callejero y ni una vía, sin saber qué une con qué. Son 53 líneas de
     * catorce núcleos (115 KB, 35 comprimidos) con su COLOR OFICIAL, del
     * GTFS público de Renfe (ver scripts/build_railes.py).
     *
     * No se baja al arrancar: quien se mueve por Barcelona no tiene por qué
     * pagar la vía de Ferrol. Se pide la primera vez que miras fuera de
     * Catalunya, y ya se queda. Misma idea que las celdas del NAP. */
    const CAT = { sur: 40.45, norte: 42.95, oeste: 0.10, este: 3.40 };
    let espanaPedida = null;
    async function pintaEspana() {
        const r = await fetchConTimeout('./rail-lines-es.json', 20000);
        if (!r.ok) throw new Error('rail-lines-es.json ' + r.status);
        const d = await r.json();
        Object.entries(d).forEach(([clave, l]) => {
            // El nombre que se ve es el de la línea («C1»), no la clave
            // interna («10:C1»): el núcleo solo sirve para que Madrid y
            // Asturias no se pisen en el fichero.
            const nombre = l.linea || clave;
            (l.g || []).forEach(tramo => { try { traza(tramo, l.color, l.c || 0, nombre, l.red, { ambito: 'es-' + (l.nucleo || clave.split(':')[0]) }); } catch {} });
        });
        return Object.keys(d).length;
    }
    function miraFueraDeCatalunya() {
        const m = elMapa();
        if (!m || espanaPedida || typeof m.getBounds !== 'function') return;
        const b = m.getBounds();
        const dentro = b.getSouth() >= CAT.sur && b.getNorth() <= CAT.norte &&
                       b.getWest() >= CAT.oeste && b.getEast() <= CAT.este;
        if (dentro) return;
        espanaPedida = pintaEspana()
            .then(n => {
                aplicaCapas(); aplicaZoom();
                window.dispatchEvent(new CustomEvent('redlista', { detail: 'espana' }));
                return n;
            })
            .catch(e => {
                console.warn('[red] espana:', e.message);
                espanaPedida = null;        // que se pueda reintentar al mover
                return 0;
            });
    }

    // El bus metropolitano (AMB) y el Aerobús: 238 KB compilados del GTFS que
    // AMB publica en el NAP. Se cargan siempre, aunque la capa de bus esté
    // apagada, porque no son solo para verlos: los buses calculados se colocan
    // encima de su recorrido, y sin esto el A1 iba en línea recta cruzando
    // media ciudad por donde no hay calle.
    async function pintaAmb() {
        const r = await fetchConTimeout('./amb-lines.json', 20000);
        if (!r.ok) throw new Error('amb-lines.json ' + r.status);
        const d = await r.json();
        Object.entries(d).forEach(([nombre, l]) => {
            (l.g || []).forEach(tramo => { try { traza(tramo, l.color, l.c || 0, nombre, 'amb', { ambito: 'amb' }); } catch {} });
        });
        return Object.keys(d).length;
    }

    // El metro sí se pide en vivo: TMB lo publica con su color y es la red que
    // más cambia de las cuatro (prolongaciones, estaciones nuevas).
    // La geometría de TMB se pide por el relé propio (cacheada 1 h allí,
    // con la clave del worker): la clave ya no vive en el cliente, así que
    // no hay vía directa de respaldo. Sin relé, error declarado y la app
    // tira de los trazados compilados.
    // El GTFS conserva el orden de las paradas, no la forma de la calle.
    // Se dibuja discontinuo y fuera del registro de geometrías reales.
    async function redTmbAproximada(modo) {
        if (typeof ensureTmbLines !== 'function' || typeof ensureTmbStops !== 'function') return;
        const [lin, par] = await Promise.all([ensureTmbLines(), ensureTmbStops()]);
        if (!lin?.r || !par?.length) return;
        const ambito = 'tmb-aprox-' + modo;
        let existe = false;
        capa.eachLayer(l => { if (l._ambito === ambito) existe = true; });
        if (existe) return;
        const puntos = new Map(par.map(([id, , lat, lon]) => [id, [lon, lat]]));
        for (const [nombre, , ids] of lin.r) {
            if (!ids?.length || String(ids[0]).startsWith('m') !== (modo === 'metro')) continue;
            const coords = ids.map(id => puntos.get(id));
            if (coords.some(c => !c)) continue;
            const color = modo === 'metro' ? metroColor(nombre) : busColor(nombre);
            traza(coords, color, 0, nombre, modo, { ambito, sinTrazado: true });
        }
        aplicaCapas();
        aplicaZoom();
    }
    function retiraAproximacion(modo) {
        const fuera = [];
        capa.eachLayer(l => { if (l._ambito === 'tmb-aprox-' + modo) fuera.push(l); });
        fuera.forEach(l => capa.removeLayer(l));
    }
    async function geoTmb(ruta) {
        try {
            const rele = typeof RELAY !== 'undefined' ? RELAY : null;
            if (!rele) throw new Error('sin vía TMB (falta el relé)');
            const r = await fetchConTimeout(`${rele}/tmb/v1/transit/linies/${ruta}`, 8000);
            if (!r.ok) throw new Error('TMB por el relé: ' + r.status);
            const d = await r.json();
            if (!d?.features?.some(f => f.geometry?.coordinates?.length)) throw new Error('TMB sin trazas');
            return d;
        } catch (e) {
            await redTmbAproximada(ruta);
            throw e; // mantener activos los reintentos de geometría oficial
        }
    }

    let metroPidiendo = null;
    function pintaMetro() {
        if (metroHecho) return Promise.resolve(0);
        if (metroPidiendo) return metroPidiendo;
        metroPidiendo = pintaMetroUna().finally(() => { metroPidiendo = null; });
        return metroPidiendo;
    }
    async function pintaMetroUna() {
        const d = await geoTmb('metro');
        let n = 0;
        (d.features || []).forEach(f => {
            const p = f.properties || {}, g = f.geometry;
            if (!g) return;
            const color = '#' + (p.COLOR_LINIA || 'CE1126');
            const tramos = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
            // El metro va por su eje: es el que manda en el plano de Barcelona.
            tramos.forEach(t => { try { if (traza(t, color, 0, p.NOM_LINIA || '', 'metro', { ambito: 'tmb' + (p.SENTIT != null ? '-' + p.SENTIT : '') })) n++; } catch {} });
        });
        if (n > 0) { metroHecho = true; retiraAproximacion('metro'); }
        return n;
    }

    // El TRAM no publica el trazado de la vía en abierto, pero la app ya lleva
    // el recorrido de cada línea parada a parada (TRAM_LINES): se unen y queda
    // el trayecto. Son puntos reales, no un dibujo a mano, aunque en las curvas
    // corte un poco.
    function pintaTram() {
        if (typeof TRAM_LINES === 'undefined') return 0;
        const COLOR = (typeof TRAM_COLOR !== 'undefined' ? TRAM_COLOR : '#008e78');
        let n = 0;
        Object.entries(TRAM_LINES).forEach(([num, paradas], i) => {
            if (!paradas || paradas.length < 2) return;
            // Paradas unidas, no la vía: discontinuo honesto, y no se
            // registra como geometría real para proyectar nada encima.
            traza(paradas.map(p => [p[2], p[1]]), COLOR, i % 6, 'T' + num, 'tram', { ambito: 'tram', sinTrazado: true });
            n++;
        });
        return n;
    }

    // Las 116 líneas de bus de TMB son 620 KB: solo se piden si enciendes la
    // capa, y una sola vez por sesión.
    let busHecho = false, busPidiendo = null;
    function pintaBus() {
        if (busHecho) return Promise.resolve(0);
        if (busPidiendo) return busPidiendo;
        aseguraCapa();
        busPidiendo = geoTmb('bus')
            .then(d => {
                let n = 0;
                (d.features || []).forEach(f => {
                    const p = f.properties || {}, g = f.geometry;
                    if (!g) return;
                    // El turístico no es transporte de línea: fuera del plano.
                    if (p.NOM_FAMILIA === 'BusTuristic') return;
                    const color = '#' + (p.COLOR_LINIA || 'DA291C');
                    const tramos = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
                    tramos.forEach(t => { try { if (traza(t, color, 0, p.NOM_LINIA || '', 'bus', { ambito: 'tmb' + (p.SENTIT != null ? '-' + p.SENTIT : '') })) n++; } catch {} });
                });
                if (n > 0) { busHecho = true; retiraAproximacion('bus'); }
                // Sin trazas no se cachea el fracaso: la próxima llamada
                // reintenta. Antes la promesa quedaba guardada toda la
                // sesión y ni vehículos ni trazas volvían jamás.
                busPidiendo = null;
                aplicaCapas();
                window.dispatchEvent(new CustomEvent('redlista', { detail: 'bus' }));
                aplicaZoom();
                return n;
            })
            .catch(e => {
                console.warn('[red] bus de TMB:', e.message);
                busPidiendo = null;
                // Avisar también del fallo: el panel de líneas enseña su
                // catálogo local y el botón de reintento, no un «cargando»
                // permanente.
                window.dispatchEvent(new CustomEvent('redlista', { detail: 'bus-error' }));
                return 0;
            });
        return busPidiendo;
    }


    /* Trazas CAT. cat-bus/lines.json trae 5.850 patrones (línea, destino,
     * paradas en orden, minutos) y NINGÚN shape: el GTFS compilado no
     * publica la geometría de la calle. Así que se pintan como lo que son,
     * recorrido aproximado entre paradas, discontinuo y atenuado con su
     * aviso, y no se registran como geometría real. Solo lo que se mira
     * (patrones con alguna parada en la vista, con tope), solo con CAT
     * encendido y mirando Catalunya: 5.850 polilíneas de golpe serían una
     * pared y un móvil cocido. ensureCatLines existía y no la llamaba nadie. */
    let catDatos = null, catPidiendo = null, catPuestas = [], catFirma = '';
    const CAT_ZOOM = 13, CAT_TOPE = 300;
    function quitaCat() {
        if (capa) { const fuera = []; capa.eachLayer(l => { if (l._cat) fuera.push(l); }); fuera.forEach(l => capa.removeLayer(l)); }
        catPuestas = []; catFirma = '';
    }
    let catPintando = false;
    async function cargaCat() {
        if (catPintando) return 0;
        catPintando = true;
        try { return await cargaCatUna(); } finally { catPintando = false; }
    }
    async function cargaCatUna() {
        const m = elMapa();
        if (!m || typeof ensureCatLines !== 'function' || typeof ensureCatStops !== 'function') return 0;
        if (window.Capas && !window.Capas.on('altres')) { quitaCat(); return 0; }
        if (m.getZoom() < CAT_ZOOM) { quitaCat(); return 0; }
        const b = m.getBounds();
        if (b.getNorth() < CAT.sur || b.getSouth() > CAT.norte
            || b.getEast() < CAT.oeste || b.getWest() > CAT.este) { quitaCat(); return 0; }
        if (!catDatos) {
            if (!catPidiendo) catPidiendo = Promise.all([ensureCatLines(), ensureCatStops()])
                .then(([lines, stops]) => {
                    if (!lines || !lines.r || !stops || !stops.length) { catPidiendo = null; return null; }
                    const porCodigo = new Map(stops.map(x => [x[0], x]));
                    const patrones = [];
                    lines.r.forEach(r => {
                        const pts = (r[2] || []).map(c => porCodigo.get(c)).filter(Boolean)
                            .map(x => [x[3], x[2]]);   // traza() espera [lon,lat]
                        if (pts.length < 2) return;
                        patrones.push({ linea: r[0], destino: r[1], pts,
                            sur: Math.min(...pts.map(p => p[1])), norte: Math.max(...pts.map(p => p[1])),
                            oeste: Math.min(...pts.map(p => p[0])), este: Math.max(...pts.map(p => p[0])) });
                    });
                    catDatos = { patrones, colores: lines.c || {} };
                    return catDatos;
                }).catch(() => { catPidiendo = null; return null; });
            await catPidiendo;
            if (!catDatos) return 0;
            // Mientras bajaba, el mapa o la capa han podido cambiar.
            return cargaCatUna();
        }
        const firma = [b.getSouth(), b.getNorth(), b.getWest(), b.getEast(), m.getZoom()]
            .map(x => x.toFixed(4)).join(':');
        if (firma === catFirma && catPuestas.length) return catPuestas.length;
        quitaCat(); catFirma = firma;
        const centro = b.getCenter ? b.getCenter() : { lat: (b.getSouth() + b.getNorth()) / 2, lng: (b.getWest() + b.getEast()) / 2 };
        const enVista = catDatos.patrones
            .filter(p => p.norte >= b.getSouth() && p.sur <= b.getNorth()
                      && p.este >= b.getWest() && p.oeste <= b.getEast()
                      && p.pts.some(([lon, lat]) => lat >= b.getSouth() && lat <= b.getNorth()
                                                 && lon >= b.getWest() && lon <= b.getEast()))
            .sort((p, q) => Math.abs((p.sur + p.norte) / 2 - centro.lat) - Math.abs((q.sur + q.norte) / 2 - centro.lat))
            .slice(0, CAT_TOPE);
        enVista.forEach(p => {
            const c = (catDatos.colores[p.linea] || [])[0];
            const color = /^[0-9A-Fa-f]{6}$/.test(String(c || '')) ? '#' + c : '#12b76a';
            try { traza(p.pts, color, 0, p.linea, 'altres', { ambito: 'cat:' + p.destino, sinTrazado: true, cat: true }); catPuestas.push(p); } catch { /* patrón raro */ }
        });
        aplicaCapas();
        window.dispatchEvent(new CustomEvent('redlista', { detail: 'cat' }));
        return enVista.length;
    }

    // Los botones de operador mandan sobre el trazado.
    function aplicaCapas() {
        if (!capa || !window.Capas) return;
        capa.eachLayer(l => {
            if (!l._modo || !l.setStyle) return;
            const ver = (!window.Capas.verTransportes || window.Capas.verTransportes())
                && window.Capas.on(l._modo)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(l._modo, l._nombre));
            const m = elMapa();
            const tinta = l._op != null ? l._op : .95;
            const fondo = tinta * factorTinta(m ? m.getZoom() : 15);
            const op = ver ? (destacadas.has(l._nombre) ? tinta : fondo) : 0;
            if (l.options.opacity !== op) l.setStyle({ opacity: op });
            if (l.setInteractive) { try { l.setInteractive(ver); } catch {} }
        });
        if ((!window.Capas.verTransportes || window.Capas.verTransportes()) && window.Capas.on('bus')) pintaBus();
        if (!window.Capas.on('altres')) quitaCat();
        else if (!window.Capas.verTransportes || window.Capas.verTransportes())
            (window.Capas.cargando ? window.Capas.cargando('altres', cargaCat()) : cargaCat());
    }

    // v175: las líneas de colores se ven AL ABRIR, sin tocar filtros.
    // Antes las fuentes cargaban en serie y la capa no entraba en el mapa
    // hasta que terminaban TODAS: si la geometría TMB tardaba, no se veía
    // ni el metro ni Renfe ni FGC ni Tram aunque ya estuvieran dibujados,
    // y el bus ni se pedía hasta el final. Ahora la capa entra ya, cada
    // fuente pinta en cuanto llega y el bus se pide desde el arranque.
    let reintentos = 0, vigilante = null, rescates = 0, reintentoRed = null;
    function reafirma() {
        paneOkHasta = 0;
        aseguraCapa();
        aplicaZoom();
    }
    async function pinta() {
        const m = elMapa();
        if (!m) return;
        aseguraCapa();
        if (!escuchando) {
            escuchando = true;
            m.on('zoomend', aplicaZoom);
            // Si la capa base se recrea encima o algo quita la red del mapa,
            // al mover se reafirma: las líneas no pueden desaparecer en silencio.
            m.on('moveend', reafirma);
            m.on('moveend zoomend', miraFueraDeCatalunya);
            window.addEventListener('capaschange', aplicaCapas);
            window.addEventListener('online', () => { reintentos = 0; pinta(); });
            // v180 vigilante: vehículos sí y líneas no (v177) no puede
            // quedarse así en silencio. Cada 5 s se reafirman pane,
            // renderer y capa; si hay CERO trazas se reintentan las
            // fuentes desde cero (también las marcadas hechas sin pintar).
            vigilante = setInterval(() => {
                if (document.hidden) return;   // v190: en segundo plano no se gasta batería
                try {
                    reafirma();
                    if (!pintando && cuentaTrazas() === 0 && rescates < 12) {
                        rescates++;
                        fuentesHechas.clear();
                        metroHecho = false; busHecho = false;
                        pinta();
                    }
                } catch (e) { erroresFuente.vigilante = e && e.message; }
            }, 5000);
        }
        aplicaZoom();   // la capa, al mapa desde el primer momento
        miraFueraDeCatalunya();   // ya estás mirando Madrid: no esperes a mover
        if (pintando) return pintando;
        const fuentes = [
            ['compiladas', pintaCompiladas],
            ['metro', pintaMetro],
            ['amb', pintaAmb],
            ['tram', async () => pintaTram()],
            ['bus', pintaBus]
        ];
        pintando = Promise.all(fuentes.map(async ([nombre, fn]) => {
            if (fuentesHechas.has(nombre)) return;
            try {
                const n = await fn();
                if (nombre === 'bus' && !n) throw new Error('sin trazas de bus');
                if (!n) throw new Error('sin trazas');
                delete erroresFuente[nombre];
                fuentesHechas.add(nombre);
                aplicaCapas();
                aplicaZoom();
                window.dispatchEvent(new CustomEvent('redlista', { detail: nombre }));
            } catch (e) {
                erroresFuente[nombre] = e && e.message;
                console.warn('[red] ' + nombre + ':', e.message);
            }
        })).then(() => {
            pintando = null;
            aplicaCapas();
            aplicaZoom();
            clearTimeout(reintentoRed);
            // Si el servidor vuelve tras un corte largo también recuperamos el metro.
            if (!metroHecho && reintentos >= 4) {
                reintentoRed = setTimeout(() => { if (!metroHecho) pinta(); }, 120000);
            }
            // Lo que falló se reintenta solo, sin tocar nada.
            if (fuentesHechas.size < fuentes.length && reintentos < 4) {
                reintentos++;
                reintentoRed = setTimeout(pinta, 12000);
            }
        });
        return pintando;
    }

    // Alejado se quita: a escala de Catalunya entera la red es ruido, y es
    // justo donde el mapa tiene que dejar ver dónde estás.
    function aplicaZoom() {
        const m = elMapa();
        if (!m || !capa) return;
        aseguraPane();
        const z = m.getZoom();
        if (z < ZOOM_MIN) { if (m.hasLayer(capa)) m.removeLayer(capa); return; }
        if (!m.hasLayer(capa)) capa.addTo(m);
        const grosor = pesoPorZoom(z);
        capa.eachLayer(l => {
            if (!l.setStyle) return;
            const esFilo = l.options.color === '#000';
            let g = grosor * (l._modo === 'bus' || l._modo === 'amb' ? .82 : 1);
            if (destacadas.size && destacadas.has(l._nombre)) g += 2.6;
            const peso = esFilo ? g + 2 : g, off = desvio(l._carril || 0);
            if (l.options.weight !== peso || l.options.offset !== off) {
                l.setStyle({ weight: peso, offset: off });
            }
        });
        aplicaCapas();   // cambiar el grosor no debe reencender una capa apagada
    }

    // Al abrir una parada, sus líneas se engordan sobre el plano en vez de
    // volver a dibujarlas: ya están ahí, con su trazado bueno.
    let destacadas = new Set();
    function destaca(lineas) {
        destacadas = new Set((lineas || []).map(l => String(l).toUpperCase()));
        aplicaZoom();
    }

    // La ficha del vehículo tiene su propio resaltado, independiente de
    // la ruta planificada y de los filtros de capas. El cierre de una
    // ficha anterior nunca debe quitar el pulso a la que acaba de abrirse.
    let pulso = null;
    function quitaPulso(marker) {
        if (!pulso || pulso.marker !== marker) return;
        if (pulso.trazo) pulso.trazo.remove();
        pulso.elementos.forEach(el => el.classList.remove('via-seleccionada'));
        marker.off('remove', pulso.cerrar);
        pulso = null;
    }

    function pulsaVehiculo(marker, modo, linea, destino, color, origen) {
        if (pulso) quitaPulso(pulso.marker);
        const m = elMapa();
        if (!m || !marker || !linea) return;
        const cerrar = () => quitaPulso(marker);
        pulso = { marker, modo, linea, destino, color, origen, cerrar, elementos: [] };
        marker.on('remove', cerrar);
        pintaPulso();
    }

    function pintaPulso() {
        if (!pulso || pulso.trazo || !capa) return;
        const { marker, modo, linea, destino, color, origen } = pulso;
        const pos = marker.getLatLng();
        const desde = origen || { lat: pos.lat, lon: pos.lng };
        const tramo = destino && trazadoEntre(linea, desde, destino, modo);
        pulso.elementos.forEach(el => el.classList.remove('via-seleccionada'));
        pulso.elementos = [];
        if (tramo && tramo.pts && tramo.pts.length > 1) {
            pulso.trazo = L.polyline(tramo.pts, {
                pane: 'redPane', renderer: aseguraPane(), interactive: false,
                className: 'via-seleccionada', color, weight: 6, lineCap: 'round', lineJoin: 'round'
            }).addTo(elMapa());
            return;
        }
        // Sin extremos fiables se resalta la línea que ya está dibujada,
        // manteniendo el punteado de las geometrías aproximadas.
        const nombre = String(linea).toUpperCase();
        capa.eachLayer(l => {
            if (l._modo !== modo || l._nombre !== nombre || l.options.className !== 'red-linea') return;
            const el = l.getElement && l.getElement();
            if (!el) return;
            el.classList.add('via-seleccionada');
            pulso.elementos.push(el);
        });
    }
    if (window.addEventListener) window.addEventListener('redlista', pintaPulso);

    // cargaBus se expone para el desplegable de líneas: hasta que TMB no
    // contesta, su catálogo está vacío y el 47 no sale por ningún lado.
    window.Red = { pinta, pulsaVehiculo, quitaPulso, aplicaCapas, destaca, reafirma, cargaBus: pintaBus, cargaMetro: pintaMetro, cargaCat, enganchaFondo,
                   estado: () => {
                       const m = elMapa();
                       let visibles = 0;
                       if (capa) capa.eachLayer(l => { if (l.options && l.options.opacity > 0) visibles++; });
                       const pane = m && m.getPane ? m.getPane('redPane') : null;
                       return {
                           trazas: cuentaTrazas(), visibles,
                           fuentes: [...fuentesHechas], errores: { ...erroresFuente },
                           enMapa: !!(m && capa && m.hasLayer && m.hasLayer(capa)),
                           rendererEnMapa: !!(m && renderRed && m.hasLayer && m.hasLayer(renderRed)),
                           paneZ: pane ? pane.style.zIndex : null,
                           zoom: m && m.getZoom ? m.getZoom() : null, zoomMin: ZOOM_MIN
                       };
                   },
                   desvioPx: carril => desvio(carril || 0),
                   geometria, trazadoEntre,
                   get capa() { return capa; } };

    // Sin caducidad: si window.onload tarda (red lenta, SW), rendirse a
    // los 30 s dejaba vehículos sí y líneas no para toda la sesión.
    /* Mismo patrón que capas.js: tope de espera, el clearInterval DESPUÉS
     * de arrancar, y un fallo al arrancar no se traga en silencio. */
    let intentosArranque = 0;
    const espera = setInterval(() => {
        if (++intentosArranque > 150) {
            clearInterval(espera);
            console.warn('network.js: el mapa no ha aparecido');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            try { enganchaFondo(); } catch { /* callar el fondo no puede impedir pintar la red */ }
            pinta();
            clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('network.js: no se ha podido arrancar', e);
        }
    }, 400);
})();
