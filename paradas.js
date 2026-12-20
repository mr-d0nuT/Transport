/* ============================================================================
   TODAS LAS PARADAS, SIEMPRE EN EL MAPA
   ----------------------------------------------------------------------------
   Hasta ahora las paradas solo salían después de buscar: el mapa enseñaba las
   líneas pero no dónde subirse. Aquí se pintan las de la zona que estás
   mirando, sin pedir nada a nadie — todas estas listas ya las tiene la app
   cargadas o cacheadas:

     tren   RENFE_STATIONS      ·  fgc   FGC_STATIONS
     metro  getMetroStations()  ·  tram  TRAM_STOPS
     bus    getTmbBusStops() (TMB) + ensureAmbStops() (metropolitano)
            + catbus.json (10.336 paradas de toda Catalunya)

   Son puntos pequeños, no las señales grandes: esas se reservan para el
   resultado de tu búsqueda, que es lo que estabas mirando. Tocar uno abre su
   parada igual que tocar una señal.

   Cada modo aparece a su zoom: el tren desde lejos, el bus solo a pie de
   calle, que si no son miles de puntos. Y los cuatro botones mandan.
   ========================================================================== */
(function () {
    'use strict';

    // A qué zoom aparece cada modo. El bus tarda más porque hay un orden de
    // magnitud más paradas que de todo lo demás junto.
    const DESDE = { train: 11, fgc: 12, metro: 12, tram: 13, bus: 15, hbus: 15, cbus: 15, nap: 14 };
    const TOPE = 500;  // límite de seguridad, no objetivo de densidad
    // Distancia en píxeles de pantalla. A pie de calle se ven todos los
    // postes y todas las bocas, incluso las contiguas (separaSolapadas).
    const separacion = z => z >= 17 ? 0 : z >= 16 ? 72 : z >= 15 ? 96 : z >= 14 ? 106 : 120;
    const COLOR = {
        train: '#e8500f', fgc: '#f07d00', metro: '#CE1126',
        tram: '#008e78', bus: '#DA291C', amb: '#F5B300', hbus: '#7b3fa0', cbus: '#5B6B7B', nap: '#5B6B7B'
    };
    const MODO = { train: 'renfe', fgc: 'fgc', metro: 'metro', tram: 'tram',
                   bus: 'bus', hbus: 'altres', cbus: 'altres', nap: 'nap' };
    // TMB y AMB comparten el tipo 'bus' (la misma señal, la misma ficha), así
    // que el operador no se sabe por el tipo: va marcado en la parada (s.amb).
    // Tipo desconocido: null, no Renfe. Antes cualquier cosa rara caía en
    // Renfe y salía con «solo Renfe» encendido.
    const capaDe = s => (s.amb ? 'amb' : (MODO[s.type] || null));
    // …pero para pintar, los tres son un bus: pastilla, señal y poste.
    // v180: una parada NAP de tren/metro/tram (modoIcono, nap.js) NO es
    // bus aunque su type sea 'nap': Altafulla-Tamarit salía como bus.
    const ES_BUS = { bus: 1, hbus: 1, cbus: 1, nap: 1 };
    const tipoIcono = s => (s.type === 'nap' && s.modoIcono) ? s.modoIcono : s.type;
    const esBus = s => !!ES_BUS[tipoIcono(s)];
    const normNombre = n => String(n || '').toLowerCase().normalize('NFD')
        .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const distM = (la1, lo1, la2, lo2) =>
        Math.hypot(la2 - la1, (lo2 - lo1) * Math.cos(la1 * Math.PI / 180)) * 111320;

    let capa = null, puestas = new Map(), pendiente = null;
    // El índice de toda Catalunya no se pide hasta que el zoom lo justifica
    let quiereCat = false;
    // Caja de Catalunya (la misma que usa nap.js para la región homónima).
    // «Mirar Catalunya» es que lo que se ve se solape con ella, no que el
    // centro caiga dentro: desde Fraga o desde el Delta se ve media comarca.
    const CAJA_CAT = [40.5, 42.9, 0.1, 3.4];
    function miraCatalunya(b) {
        if (!b) return true;
        const [s0, n0, o0, e0] = CAJA_CAT;
        return b.getNorth() >= s0 && b.getSouth() <= n0 &&
               b.getEast() >= o0 && b.getWest() <= e0;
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
    const activo = m => !!m && (!window.Capas || window.Capas.on(m));
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : (v ? s.replace(/\{(\w+)\}/g, (m,k)=>v[k]!=null?v[k]:m) : s));

    // --- qué líneas pasan por cada parada ----------------------------------
    // Para que el punto lleve el color de SU línea y no un color de relleno.
    // Metro, tren y tram lo sabe la app sin pedir nada; el de FGC sale de su
    // horario compilado (98 KB, se pide una sola vez).
    const COL_FGC = {};          // S1 → #EF7900
    const LIN_FGC = {};          // código de estación → ['S1','S2']
    let fgcPedido = null;

    function cargaFgc() {
        if (fgcPedido) return fgcPedido;
        fgcPedido = fetch('fgc-sched.json').then(r => r.json()).then(d => {
            (d.lines || []).forEach(l => { COL_FGC[l[0]] = '#' + (l[4] || 'F07D00'); });
            (d.pats || []).forEach(p => {
                const linea = (d.lines[p[0]] || [])[0];
                if (!linea) return;
                (p[2] || []).forEach(i => {
                    const st = d.stops[i];
                    if (!st) return;
                    const cod = String(st[0]).replace(/^FGC:/, '');
                    (LIN_FGC[cod] = LIN_FGC[cod] || []).includes(linea) || LIN_FGC[cod].push(linea);
                });
            });
        }).catch(() => { /* sin horario, el punto va en naranja de FGC */ });
        return fgcPedido;
    }

    // Tram: qué líneas paran en cada nombre, sacado del recorrido que ya hay.
    const LIN_TRAM = {};
    function cargaTram() {
        if (Object.keys(LIN_TRAM).length || typeof TRAM_LINES === 'undefined') return;
        Object.entries(TRAM_LINES).forEach(([num, paradas]) => {
            (paradas || []).forEach(p => {
                const n = p[0];
                (LIN_TRAM[n] = LIN_TRAM[n] || []).push('T' + num);
            });
        });
    }
    const COL_TRAM = { T1: '#00A4A7', T2: '#00A4A7', T3: '#00A4A7', T4: '#8DC63F', T5: '#8DC63F', T6: '#8DC63F' };

    // --- las bocas de metro -----------------------------------------------
    // TMB publica una fila por entrada en estacions/accessos. La capa de
    // líneas sirve de respaldo si la primera falla: allí una boca puede
    // aparecer una vez por línea, pero no se colapsan por calle ni por nombre.
    const CACHE_BOCAS_METRO = 'busbcn_bocas_metro_v1';
    const VIGENCIA_BOCAS = 6 * 3600000;
    let BOCAS = null, bocasPedidas = null, proximaPeticionBocas = 0;
    function accesosMetro(features) {
        const grupos = new Map(), nombres = new Map();
        const agrega = (indice, k, boca) => {
            if (!k) return;
            if (!indice.has(k)) indice.set(k, new Map());
            const entradas = indice.get(k);
            const previa = entradas.get(boca.id);
            if (!previa || (!previa.asc && boca.asc)) entradas.set(boca.id, boca);
        };
        for (const f of features) {
            const p = f?.properties || {}, c = f?.geometry?.coordinates;
            if (f?.geometry?.type !== 'Point' || !Array.isArray(c) ||
                !Number.isFinite(c[0]) || !Number.isFinite(c[1]) ||
                Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) continue;
            const grupo = p.CODI_GRUP_ESTACIO != null ? String(p.CODI_GRUP_ESTACIO) : '';
            const nombre = normNombre(p.NOM_ESTACIO);
            const id = p.ID_ACCES != null ? 'tmb-' + p.ID_ACCES
                : p.CODI_ACCES != null ? 'tmb-c' + p.CODI_ACCES
                : 'tmb-p' + c[1] + ',' + c[0];
            const boca = { id, nom: p.NOM_ACCES || '', lat: c[1], lon: c[0],
                           asc: Number(p.NUM_ASCENSORS) > 0 };
            agrega(grupos, grupo, boca);
            agrega(nombres, nombre, boca);
        }
        return { grupos, nombres };
    }

    function bocasMetro(s) {
        if (!BOCAS) return [];
        const porGrupo = s.grupoMetro != null && BOCAS.grupos.get(String(s.grupoMetro));
        const entradas = porGrupo || BOCAS.nombres.get(normNombre(s.name));
        return entradas ? [...entradas.values()] : [];
    }

    function cargaBocas() {
        if (bocasPedidas || Date.now() < proximaPeticionBocas) return;
        const repinta = () => {
            const m = elMapa();
            if (m && vistaConBocasMetro(m.getZoom(), window.destinoMapaVisible?.()) && activo('metro')) luego();
        };
        const instala = f => {
            if (!Array.isArray(f)) return false;
            const data = accesosMetro(f);
            // No sustituir la red entera por una respuesta parcial ni
            // guardar ese fallo como si se hubieran cargado todas las bocas.
            const cuantas = [...data.grupos.values()].reduce((n, puertas) => n + puertas.size, 0);
            if (data.grupos.size < 100 || cuantas < 200) return false;
            BOCAS = data;
            repinta();
            return true;
        };
        bocasPedidas = (async () => {
            let guardado = null;
            if (!BOCAS) {
                try { guardado = await window.DB?.getJSON(CACHE_BOCAS_METRO); } catch {}
                if (instala(guardado?.f) && Date.now() - guardado.t < VIGENCIA_BOCAS) {
                    proximaPeticionBocas = guardado.t + VIGENCIA_BOCAS;
                    return;
                }
            }
            const pide = (url, ms) => {
                const opciones = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
                    ? { signal: AbortSignal.timeout(ms) } : {};
                return fetch(url, opciones).then(r => r.ok ? r.json() : null).catch(() => null);
            };
            // Pages empaqueta una copia oficial. Un navegador nuevo puede
            // pintar las bocas desde el mismo dominio incluso si el relé
            // tarda o no le responde, sin esperar a dos errores de red.
            let actualizado = false;
            const respaldo = pide('./accesos-metro-tmb.json', 4000)
                .then(d => { if (!actualizado) instala(d?.features); });
            if (typeof RELAY !== 'undefined' && RELAY) {
                for (const path of ['estacions/accessos', 'linies/metro/estacions/accessos']) {
                    try {
                        const data = await pide(`${RELAY}/tmb/v1/transit/${path}`, 6000);
                        if (!instala(data?.features)) continue;
                        actualizado = true;
                        const t = Date.now();
                        proximaPeticionBocas = t + VIGENCIA_BOCAS;
                        try { await window.DB?.setJSON(CACHE_BOCAS_METRO, { t, f: data.features }); } catch {}
                        return;
                    } catch { /* prueba la otra fuente; conserva las bocas guardadas */ }
                }
            }
            await respaldo;
            // Si falta el directo, se conserva la copia y se vuelve a
            // consultar más tarde sin repetir la petición en cada repintado.
            proximaPeticionBocas = Date.now() + (BOCAS ? VIGENCIA_BOCAS / 6 : 30000);
        })().finally(() => { bocasPedidas = null; });
    }

    // --- las bocas de Renfe/Rodalies -------------------------------------
    // Ni Renfe ni Adif publican los accesos como TMB los del metro, y el
    // NAP/GTFS de Rodalies no trae pathways ni entradas. La mejor fuente
    // real disponible es OSM, incompleta pero sin inventar bocas.
    // Una consulta para toda la red de RENFE_STATIONS, reutilizable por el
    // service worker. Nunca enviamos la posición del usuario a Overpass.
    const BOCAS_RENFE = {};
    const consultaPorCodigo = new Map();
    function consultaBocas(estaciones) {
        const lat = estaciones.map(s => s[2]), lon = estaciones.map(s => s[3]);
        const caja = [Math.min(...lat) - .01, Math.min(...lon) - .01,
            Math.max(...lat) + .01, Math.max(...lon) + .01].map(x => x.toFixed(3)).join(',');
        // out body conserva las coordenadas, los miembros y los nodos de
        // los edificios. out tags solo devolvía id y nombre, sin posición.
        // El extremo norte de Camí de l'Estació no figura como puerta.
        // Se comprueba su geometría actual, sin fijar una coordenada.
        const alta = estaciones.some(s => String(s[0]) === '71502')
            ? 'way(115911809);out body;node(1308233255);out body;' : '';
        return '[out:json][timeout:20][bbox:' + caja + '];'
            + '(rel["public_transport"="stop_area"]["ref"~"^[0-9]{5}$"];'
            + 'rel["public_transport"="stop_area"]["operator"~"Adif|Renfe|Rodalies",i];)->.areas;'
            + '.areas out body;'
            + 'way(r.areas:"platform")->.andenes;.andenes out body;'
            + 'node(w.andenes)->.puntos;'
            + 'way(bn.puntos)["highway"~"^(footway|steps|pedestrian|path)$"]->.caminos;'
            + '.caminos out body;node(w.caminos)->.v;.v out skel;'
            + 'way(bn.v)["highway"]["name"];out body;' + alta
            + 'way["building"="train_station"]->.est;.est out body center;('
            + 'node(r.areas)["railway"~"subway_entrance|train_station_entrance"];'
            + 'node(r.areas)["entrance"];node(w.est)["entrance"];'
            + 'node(r.areas)["railway"~"^(station|halt)$"];'
            + 'node["railway"="train_station_entrance"];'
            + 'node["railway"="subway_entrance"]["name"~"Renfe|Rodalies|Adif",i];'
            + ');out body;';
    }

    function accesosRenfe(elementos, estaciones) {
        const porCodigo = new Map(estaciones.map(s => [String(s[0]), s]));
        const cercanas = (p, limite) => {
            let mejor;
            for (const s of estaciones) {
                const d = distM(p.lat, p.lon, s[2], s[3]);
                if (d < limite) { mejor = s; limite = d; }
            }
            return mejor;
        };
        const miembros = new Map(), puertas = new Map(), plataformas = new Map(), resultado = {};
        const nodos = new Map(), vias = new Map();
        for (const e of elementos) {
            if (e.type === 'way') vias.set(e.id, e);
            if (e.type === 'node') {
                const anterior = nodos.get(e.id);
                // Overpass puede emitir primero coordenadas y luego las
                // etiquetas del mismo nodo. Conserva las dos piezas.
                nodos.set(e.id, { ...anterior, ...e, tags: { ...anterior?.tags, ...e.tags } });
            }
        }
        const porNombre = new Map();
        for (const s of estaciones) {
            const n = normNombre(s[1]);
            (porNombre.get(n) || porNombre.set(n, []).get(n)).push(s);
        }
        const otraRed = t => /FGC|Ferrocarrils de la Generalitat|Tramvia|Metro de Barcelona/i
            .test([t.operator, t.network, t.name].join(' '));
        for (const x of elementos) {
            const t = x.tags || {};
            // La referencia de Adif manda sobre la proximidad. Dos escaleras
            // del mismo cruce pueden compartir nombre y tener IDs distintos.
            if (x.type === 'relation' && t.public_transport === 'stop_area') {
                let estacion = porCodigo.get(String(t.ref || ''));
                // Altafulla-Tamarit y otras áreas no llevan ref de Adif.
                // Exige nombre, operador ferroviario y nodo estación
                // situado cerca, no simplemente el camino más próximo.
                if (!estacion && !otraRed(t) && /Adif|Renfe|Rodalies/i.test(String(t.operator || ''))) {
                    const candidatos = porNombre.get(normNombre(t.name)) || [];
                    estacion = candidatos.filter(s => (x.members || []).some(m => {
                        const n = m.type === 'node' && nodos.get(m.ref);
                        return n && /^(station|halt)$/.test(n.tags?.railway) &&
                            distM(n.lat, n.lon, s[2], s[3]) <= 200;
                    })).sort((a, b) => String(a[0]).localeCompare(String(b[0])))[0];
                    if (candidatos.length > 1) estacion = null;
                }
                if (estacion) for (const m of x.members || []) {
                    if (m.type === 'node') miembros.set(m.ref, estacion);
                    if (m.type === 'way' && m.role === 'platform') plataformas.set(m.ref, estacion);
                }
            }
            // Solo puertas del contorno de un edificio ferroviario activo.
            if (x.type !== 'way' || t.building !== 'train_station' || !x.center ||
                otraRed(t) || t.tourism || t.disused === 'yes' || t.abandoned === 'yes') continue;
            const estacion = cercanas(x.center, 180);
            if (estacion) for (const id of x.nodes || []) puertas.set(id, estacion);
        }
        for (const n of elementos) {
            if (n.type !== 'node' || !Number.isFinite(n.lat) || !Number.isFinite(n.lon)) continue;
            const t = n.tags || {};
            if (/^(no|private|staff|customers_only)$/.test(t.access) || t.foot === 'no' ||
                (t.entrance && !/^(main|yes|secondary|staircase|gate)$/.test(t.entrance))) continue;
            const tren = t.railway === 'train_station_entrance';
            const metro = t.railway === 'subway_entrance';
            if (!tren && !metro && !t.entrance) continue;
            let estacion = miembros.get(n.id) || puertas.get(n.id);
            if (!estacion && !otraRed(t) && (tren || (metro && /Renfe|Rodalies|Adif/i.test(t.name)))) {
                estacion = cercanas(n, tren ? 500 : 250);
            }
            if (!estacion || distM(n.lat, n.lon, estacion[2], estacion[3]) > 600) continue;
            const lista = resultado[estacion[0]] ||= [];
            if (lista.some(k => k.id === n.id)) continue;
            const asc = t.highway === 'elevator' || t.elevator === 'yes';
            lista.push({ id: n.id, nom: t.name || t.ref || T('Acceso'),
                lat: n.lat, lon: n.lon, asc });
        }
        // Un acceso deducido necesita contacto topológico: un extremo en
        // un nodo del andén y otro fuera. No basta que el camino pase cerca
        // en el mapa (puede cruzar en un puente o estar al otro lado de la vía).
        const andenes = new Map();
        for (const [id, estacion] of plataformas) {
            const via = vias.get(id);
            if (!via || (via.tags?.railway !== 'platform' && via.tags?.public_transport !== 'platform')) continue;
            for (const n of via.nodes || []) {
                if (!andenes.has(n)) andenes.set(n, estacion);
                else if (andenes.get(n)?.[0] !== estacion[0]) andenes.set(n, null);
            }
        }
        // Si el extremo exterior conecta con una calle identificada, usa
        // su nombre y su punto en la calle en vez del extremo del andén.
        const calles = new Map();
        const restringido = t => /^(no|private|staff|customers_only)$/.test(t?.access) || t?.foot === 'no';
        for (const v of vias.values()) {
            if (!v.tags?.highway || !v.tags.name || restringido(v.tags)) continue;
            for (const id of v.nodes || []) calles.set(id, v);
        }
        const alta = porCodigo.get('71502'), norte = nodos.get(1308233255), camino = vias.get(115911809);
        if (alta && camino?.tags?.name && camino.tags.highway && norte &&
            [camino.nodes?.[0], camino.nodes?.at(-1)].includes(norte.id) &&
            !restringido(camino.tags) && !restringido(norte.tags) &&
            distM(norte.lat, norte.lon, alta[2], alta[3]) <= 200) {
            const lista = resultado[alta[0]] ||= [];
            if (!lista.some(k => distM(norte.lat, norte.lon, k.lat, k.lon) <= 12))
                lista.push({ id: norte.id, nom: camino.tags.name, lat: norte.lat, lon: norte.lon });
        }
        for (const via of vias.values()) {
            const t = via.tags || {}, refs = via.nodes || [];
            if (refs.length < 2 || !/^(footway|steps|pedestrian|path)$/.test(t.highway)
                || restringido(t) || t.footway === 'crossing') continue;
            const a = refs[0], b = refs[refs.length - 1];
            if (andenes.has(a) === andenes.has(b)) continue;
            const id = andenes.has(a) ? a : b, estacion = andenes.get(id);
            const exterior = nodos.get(id === a ? b : a), n = nodos.get(id);
            if (!estacion || !n || !exterior ||
                !Number.isFinite(n.lat) || !Number.isFinite(n.lon)
                || !Number.isFinite(exterior.lat) || !Number.isFinite(exterior.lon)
                || distM(n.lat, n.lon, estacion[2], estacion[3]) > 450
                || distM(n.lat, n.lon, exterior.lat, exterior.lon) > 160) continue;
            const lista = resultado[estacion[0]] ||= [];
            if (restringido(exterior.tags) || restringido(n.tags)) continue;
            const calle = calles.get(exterior.id);
            const punto = calle && calle !== via ? exterior : n;
            if (lista.some(k => k.id === punto.id || distM(n.lat, n.lon, k.lat, k.lon) <= 12 ||
                distM(punto.lat, punto.lon, k.lat, k.lon) <= 12)) continue;
            lista.push({ id: punto.id, nom: calle?.tags.name || t.name || T('Acceso a andén'),
                lat: punto.lat, lon: punto.lon, asc: false });
        }
        return resultado;
    }

    async function cargaBocasRenfe(b, lista = []) {
        const cerca = (lat, lon) => lat >= b.getSouth() - .006 && lat <= b.getNorth() + .006 &&
            lon >= b.getWest() - .008 && lon <= b.getEast() + .008;
        const pendientes = new Map();
        const ahora = Date.now();
        const falta = codigo => (consultaPorCodigo.get(codigo) || 0) <= ahora;
        const red = typeof RENFE_STATIONS !== 'undefined' ? RENFE_STATIONS : [];
        if (activo('renfe') && red.some(([id,,lat,lon]) => cerca(lat,lon) && falta(String(id)))) {
            for (const s of red) if (falta(String(s[0]))) pendientes.set(String(s[0]), s);
        }
        // Fuera de la red propia, consulta solo las estaciones de Renfe
        // visibles con código de estación, nunca una caja de toda España.
        for (const s of lista) {
            if (s.type !== 'nap' || s.modoIcono !== 'train' || !cerca(s.lat, s.lon)) continue;
            const id = codigoRenfeNap(s);
            if (id && falta(id) && !pendientes.has(id)) pendientes.set(id, [id, s.name, s.lat, s.lon]);
        }
        if (!pendientes.size) return;
        for (const id of pendientes.keys()) consultaPorCodigo.set(id, Infinity);
        const estaciones = [...pendientes.values()];
        const q = encodeURIComponent(consultaBocas(estaciones));
        for (const host of ['overpass.openstreetmap.fr', 'overpass-api.de', 'overpass.kumi.systems']) {
            try {
                const r = await fetch('https://' + host + '/api/interpreter?data=' + q,
                    typeof AbortSignal !== 'undefined' && AbortSignal.timeout
                        ? { signal: AbortSignal.timeout(8000) } : {});
                if (!r.ok) continue;
                const d = await r.json();
                if (d.remark || !Array.isArray(d.elements)) continue;
                const datos = accesosRenfe(d.elements, estaciones);
                Object.assign(BOCAS_RENFE, datos);
                return Object.keys(datos).length > 0;
            } catch { /* siguiente servidor, sin retirar el icono de estación */ }
        }
        for (const id of pendientes.keys()) consultaPorCodigo.set(id, Date.now() + 60000);
    }

    // Las líneas de una parada, con su color oficial. Hasta cuatro para que
    // intercambiadores como La Sagrera (L1·L5·L9N·L10N) no pierdan la cuarta.
    function lineasDe(s) {
        const pinta = (ls, tabla, porDefecto) => ls.slice(0, 4)
            .map(l => (tabla && tabla[l]) || porDefecto);
        if (s.type === 'metro') {
            const ls = String(s.lines || '').split(/[^A-Za-z0-9]+/).filter(Boolean);
            return { ls, cols: pinta(ls, typeof METRO_COLORS !== 'undefined' ? METRO_COLORS : null, '#CE1126') };
        }
        if (s.type === 'train') {
            const ls = [...new Set((s.dirs || []).map(d => d[0]))];
            const tabla = typeof RENFE_COLORS !== 'undefined' ? RENFE_COLORS : {};
            return { ls, cols: ls.slice(0, 4).map(l => '#' + (tabla[l] || 'EC0000')) };
        }
        if (s.type === 'fgc') {
            const ls = LIN_FGC[s.code] || [];
            return { ls, cols: pinta(ls, COL_FGC, '#F07D00') };
        }
        if (s.type === 'tram') {
            const ls = LIN_TRAM[s.name] || [];
            return { ls, cols: pinta(ls, COL_TRAM, '#008e78') };
        }
        if (s.type === 'bus' || s.type === 'hbus' || s.type === 'cbus' || s.type === 'nap') {
            const raw = Array.isArray(s.lines) ? s.lines.join(' ') : String(s.lines || '');
            const ls = raw.split(/[,;\s]+/).filter(Boolean);
            if (s.type === 'nap' && s.modoIcono === 'train') {
                const tabla = typeof RENFE_COLORS !== 'undefined' ? RENFE_COLORS : {};
                return { ls, cols: ls.slice(0, 4).map(l => '#' + (tabla[l] || 'EC0000')) };
            }
            const cols = s.mixta ? [COLOR.bus, COLOR.amb]
                : [s.amb ? COLOR.amb : (COLOR[tipoIcono(s)] || COLOR[s.type])];
            return { ls, cols };
        }
        return { ls: [], cols: [COLOR[s.type] || '#888'] };
    }

    // El dibujo: la forma dice el modo (el metro cuadrado, el tren con esquina,
    // FGC, Renfe, tram y bus en pastilla) y la barra de abajo lleva el
    // color de cada línea que para ahí.
    const GLIFO = { metro: 'M', train: '', fgc: '', tram: '', bus: '', hbus: '', cbus: '', nap: '' };
    const FORMA = { metro: 'romb', train: 'past', fgc: 'past', tram: 'past',
                    bus: 'past', hbus: 'past', cbus: 'past', nap: 'past' };
    // Quién va en un panel de señal (marco del color de la línea + panel con
    // la marca del operador). El bus lleva panel blanco con el bus en negro;
    // FGC, Renfe y el TRAM llevan su anagrama en blanco sobre el color de la
    // casa. El tranvía dibujado de frente que había antes era un dibujo mío:
    // ahora enseña el anagrama de verdad, el mismo que lleva en el costado.
    const PANEL = { bus: '#fff', hbus: '#fff', cbus: '#fff', nap: '#fff',
                    fgc: '#93d500', train: '#5b064b', tram: '#008e78' };
    const TINTA = { bus: '#15181c', hbus: '#15181c', cbus: '#15181c', nap: '#15181c',
                    fgc: '#fff', train: '#fff', tram: '#fff' };

    // --- EL ROMBO DE UNA ESTACIÓN CON VARIAS LÍNEAS -------------------------
    // En Verdaguer paran la L4 y la L5, y el rombo era amarillo a secas: la
    // estación parecía de una sola línea. Ahora el color va pasando por el de
    // todas, con una pausa en cada uno y un fundido entre ellos (del amarillo
    // de la L4 al azul de la L5 y vuelta). Las barritas de debajo siguen
    // diciendo exactamente cuáles son; el color dice «aquí hay más de una».
    // El rombo, el poste y su punto van en currentColor, así que una sola
    // animación sobre `color` los mueve a los tres a la vez.
    const CICLO_SEG = 2.8;        // lo que se está en cada color, con su fundido
    const ciclos = new Map();
    let hojaCiclos = null;
    function cicloDe(cols) {
        const unicos = [...new Set(cols)];
        if (unicos.length < 2) return null;
        const clave = unicos.join('_');
        if (ciclos.has(clave)) return ciclos.get(clave);
        const nombre = 'rombo' + clave.replace(/[^0-9a-z]/gi, '');
        // Mucha pausa en cada color y un fundido corto (~0,6 s): el color de
        // en medio de un fundido no es el de ninguna línea, y cuanto menos
        // dure, menos se confunde. Tampoco se cruza por oklch, que llevaría el
        // amarillo al azul PASANDO POR EL VERDE: en Verdaguer parecería que
        // ahí para la L3.
        const n = unicos.length, paso = 100 / n, espera = paso * 0.78;
        const pasos = [];
        unicos.forEach((c, i) => {
            const t0 = i * paso;
            pasos.push(`${t0.toFixed(2)}%{color:${c}}`);
            pasos.push(`${(t0 + espera).toFixed(2)}%{color:${c}}`);
        });
        pasos.push(`100%{color:${unicos[0]}}`);
        if (!hojaCiclos) {
            hojaCiclos = document.createElement('style');
            document.head.appendChild(hojaCiclos);
        }
        hojaCiclos.appendChild(document.createTextNode(
            `@keyframes ${nombre}{${pasos.join('')}}`));
        const v = { nombre, dur: (n * CICLO_SEG).toFixed(1) + 's' };
        ciclos.set(clave, v);
        return v;
    }
    // Lo que se le cuelga al <div class="pd"> para que gire de color
    const estiloCiclo = (ciclo, principal) => ciclo
        ? `;color:${principal};animation:${ciclo.nombre} ${ciclo.dur} linear infinite`
        : '';

    // `dentro` es HTML extra que se mete en la señal (la aureola de la parada
    // elegida, el aviso de parada anulada): lo usa app.js, que ya no tiene
    // iconos propios y pinta con estos.
    const esAV = s => s.type === 'train' && typeof codigoAV === 'function' && !!codigoAV(s);
    function icono(s, grande, dentro) {
        const av = esAV(s) ? '<span class="pd-av">AV</span>' : '';
        const { cols } = lineasDe(s);
        const principal = cols[0] || COLOR[s.type] || '#888';
        if (s.boca && tipoIcono(s) === 'train') {
            // Boca de Renfe: anagrama de la casa en pequeño, como la del
            // metro con su M: se lee «acceso a la estación», no estación.
            const barras = cols.length > 1
                ? `<i class="pd-barra">${cols.map(c => `<b style="background:${c}"></b>`).join('')}</i>` : '';
            return L.divIcon({
                className: 'pd-wrap',
                html: `<div class="pd pd-past pd-boca pd-boca-renfe${grande >= 2 ? ' pd-boca-xl' : ''}" style="--c:${principal}">`
                    + `<i class="pd-panel pd-marca" style="--p:${PANEL.train}">`
                    + (window.Logos ? window.Logos.marca('train', TINTA.train, 'pd-svg pd-mk pd-mk-train') : '')
                    + '</i>' + barras + av
                    + (s.asc ? `<i class="pd-asc" title="${esc(T('Con ascensor'))}"></i>` : '')
                    + (dentro || '') + '</div>',
                iconSize: [0, 0], iconAnchor: [0, 0]
            });
        }
        if (s.boca) {
            // La boca: la escalera que baja, el color de la línea y, si lo
            // tiene, el ascensor. Más pequeña que la estación a propósito.
            const barras = cols.length > 1
                ? `<i class="pd-barra">${cols.map(c => `<b style="background:${c}"></b>`).join('')}</i>` : '';
            const cicloB = cicloDe(cols);
            return L.divIcon({
                className: 'pd-wrap',
                html: `<div class="pd pd-romb pd-boca${grande >= 2 ? ' pd-boca-xl' : ''}${cicloB ? ' pd-ciclo' : ''}" style="--c:${principal}${estiloCiclo(cicloB, principal)}">`
                    // El mismo rombo con la M de la estación, pero pequeño:
                    // así se lee «metro» de un vistazo y a la vez se ve que
                    // es un acceso y no la estación entera.
                    + (window.Logos ? window.Logos.metro(cicloB ? 'currentColor' : principal, 'pd-mt')
                        : '<svg viewBox="0 0 16 16" class="pd-svg">'
                          + '<path d="M2.6 3.8H6v2.7h3.2v2.7h3.8v2.3H2.6z" fill="#fff"/></svg>')
                    // …con su M dentro, como la estación: el rombo a secas no
                    // dice «metro», y las bocas salían como un diamante naranja
                    // sin más. Va en TEXTO, que a 15 px dibujada no se lee.
                    + '<span class="pd-g">M</span>'
                    + barras
                    + (s.asc ? `<i class="pd-asc" title="${esc(T('Con ascensor'))}"></i>` : '')
                    + (dentro || '')
                    + '</div>',
                iconSize: [0, 0], iconAnchor: [0, 0]
            });
        }
        const barra = cols.length > 1
            ? `<i class="pd-barra">${cols.map(c => `<b style="background:${c}"></b>`).join('')}</i>`
            : '';
        // El metro y las paradas de bus compartidas (TMB + AMB) van alternando
        // suavemente entre los colores de todas sus líneas/operadores.
        const ti = tipoIcono(s);   // v180: NAP tren/metro/tram, no bus
        const ciclo = (ti === 'metro' || s.mixta) ? cicloDe(cols) : null;
        const rombo = ti === 'metro' && window.Logos
            ? window.Logos.metro(ciclo ? 'currentColor' : principal, 'pd-mt') : '';
        const g = GLIFO[ti];
        // La señal de toda la vida: un panel con la marca del operador y el
        // palito de abajo haciendo de poste. El bus enseña el autobús de
        // perfil; FGC y Renfe, su propio anagrama (logos.js).
        const glifo = g ? `<span class="pd-g">${g}</span>`
            : (PANEL[ti] && window.Logos
                ? `<i class="pd-panel${ti === 'bus' || ti === 'hbus' || ti === 'cbus' || ti === 'nap' ? '' : ' pd-marca'}" style="--p:${PANEL[ti]}">`
                  + window.Logos.marca(ti === 'nap' ? 'cbus' : ti, TINTA[ti], 'pd-svg pd-mk pd-mk-' + ti)
                  + '</i>'
                : '<svg viewBox="0 0 16 16" class="pd-svg">'
                  + '<rect x="3" y="2" width="10" height="10" rx="2"/>'
                  + '<rect x="5" y="4" width="6" height="3" rx="1" fill="#fff" opacity=".85"/>'
                  + '<circle cx="5.5" cy="13" r="1.4"/><circle cx="10.5" cy="13" r="1.4"/></svg>');
        return L.divIcon({
            className: 'pd-wrap',
            html: `<div class="pd pd-${FORMA[ti]}${grande >= 1 ? ' pd-xl' : ''}${grande >= 2 ? ' pd-xxl' : ''}${ciclo ? ' pd-ciclo' : ''}" style="--c:${principal}${estiloCiclo(ciclo, principal)}">${rombo}${glifo}${barra}${av}${dentro || ''}</div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }


    // Qué líneas paran en cada parada de TMB. El índice se arma una vez a
    // partir de tmb-sched/stops.json ([codi, nom, lat, lon, trozo, [línies]]),
    // que ya está cargado para los horarios: no se pide nada de más.
    let lineasTmbMem = null;
    async function lineasTmb() {
        if (lineasTmbMem) return lineasTmbMem;
        if (typeof ensureTmbStops !== 'function') return new Map();
        const lista = await ensureTmbStops().catch(() => []);
        const m = new Map();
        (lista || []).forEach(x => {
            if (x && x[5] && x[5].length) m.set(String(x[0]), x[5].join(' '));
        });
        // Si viene vacío no se memoriza: será que el fichero aún no está
        if (m.size) lineasTmbMem = m;
        return m;
    }

    // Cruce entre los postes de TMB y los de AMB: cuando el mismo poste (mismo
    // código numérico a <= 60 m, o <= 16 m en la misma acera) tiene líneas de
    // ambos operadores, la señal se pinta partida en diagonal rojo/amarillo.
    let cruceBusMem = null;
    async function cruceTmbAmb() {
        if (cruceBusMem) return cruceBusMem;
        if (typeof getTmbBusStops !== 'function' || typeof ensureAmbStops !== 'function') {
            return { tmbMix: new Map(), ambMix: new Map() };
        }
        const [tmb, amb] = await Promise.all([
            getTmbBusStops().catch(() => []),
            ensureAmbStops().catch(() => [])
        ]);
        if (!tmb.length || !amb.length) return { tmbMix: new Map(), ambMix: new Map() };
        const porNum = new Map();
        tmb.forEach(b => {
            const n = parseInt(b[0], 10);
            if (!isNaN(n)) porNum.set(n, b);
        });
        const tmbMix = new Map();   // codTmb → líneas AMB
        const ambMix = new Map();   // codAmb → codTmb
        const distM = (la1, lo1, la2, lo2) => {
            const cos = Math.cos(la1 * Math.PI / 180);
            return Math.hypot(la2 - la1, (lo2 - lo1) * cos) * 111320;
        };
        for (const a of amb) {
            const codA = String(a[0]);
            const numA = parseInt(codA, 10);
            let parTmb = !isNaN(numA) ? porNum.get(numA) : null;
            if (parTmb && distM(a[2], a[3], parTmb[2], parTmb[3]) > 60) parTmb = null;
            if (!parTmb) {
                for (const b of tmb) {
                    if (Math.abs(a[2] - b[2]) > 0.0002 || Math.abs(a[3] - b[3]) > 0.00025) continue;
                    if (distM(a[2], a[3], b[2], b[3]) <= 16) { parTmb = b; break; }
                }
            }
            if (parTmb) {
                const codT = String(parTmb[0]);
                tmbMix.set(codT, (a[5] || []).join(' '));
                ambMix.set(codA, codT);
            }
        }
        cruceBusMem = { tmbMix, ambMix };
        return cruceBusMem;
    }

    // --- de dónde sale cada lista ------------------------------------------
    // Todas devuelven ya el objeto que entiende fetchArrivals().
    async function todas() {
        const out = [];
        let incompleto = false;   // alguna fuente activa llegó vacía: no memorizar
        const mete = (arr) => { for (const s of arr) out.push(s); };

        if (activo('renfe') && typeof RENFE_STATIONS !== 'undefined') {
            mete(RENFE_STATIONS.map(([code, name, lat, lon, dirs]) =>
                ({ type: 'train', code, name, lat, lon, dirs })));
        }
        if (activo('fgc') && typeof FGC_STATIONS !== 'undefined') {
            mete(FGC_STATIONS.map(([code, name, lat, lon]) =>
                ({ type: 'fgc', code, name, lat, lon })));
        }
        if (activo('tram') && typeof TRAM_STOPS !== 'undefined') {
            mete(TRAM_STOPS.map(([name, lat, lon, out_, ret]) =>
                ({ type: 'tram', name, lat, lon, out: out_, ret })));
        }
        if (activo('metro') && typeof getMetroStations === 'function') {
            const est = await getMetroStations().catch(() => []);
            if (!est.length) incompleto = true;
            mete(est.map(s => ({ type: 'metro', id: s.id, name: s.name, lines: s.lines,
                                 grupoMetro: s.grupoMetro, lat: s.lat, lon: s.lon })));
        }
        const verTmb = activo('bus'), verAmb = activo('amb');
        const cruce = (verTmb || verAmb) ? await cruceTmbAmb() : null;
        const porParadaTmb = (verTmb || (verAmb && cruce && cruce.ambMix.size)) ? await lineasTmb() : new Map();
        if (verTmb && typeof getTmbBusStops === 'function') {
            const b = await getTmbBusStops().catch(() => []);
            if (!b.length) incompleto = true;
            mete(b.map(([code, name, lat, lon]) => {
                const cod = String(code);
                const linAmb = cruce && cruce.tmbMix.get(cod);
                return {
                    type: 'bus', code: cod, name, lat, lon,
                    mixta: !!linAmb,
                    linesTmb: porParadaTmb.get(cod) || '',
                    linesAmb: linAmb || '',
                    lines: porParadaTmb.get(cod) || ''
                };
            }));
        }
        if (verAmb && typeof ensureAmbStops === 'function') {
            const a = await ensureAmbStops().catch(() => []);
            if (!a.length) incompleto = true;
            mete(a.map(x => {
                const cod = String(x[0]);
                const codTmb = cruce && cruce.ambMix.get(cod);
                const linAmb = (x[5] || []).join(' ');
                const linTmb = codTmb ? (porParadaTmb.get(codTmb) || '') : '';
                return {
                    type: 'bus', code: cod, name: x[1], lat: x[2], lon: x[3],
                    amb: true, mixta: !!codTmb,
                    linesTmb: linTmb, linesAmb: linAmb,
                    lines: x[5]
                };
            }));
        }
        if (activo('altres')) {
            // El interurbano son 2,4 MB: solo si ya está cargado por otra cosa
            // (una ruta fuera del área metropolitana). No se descarga por
            // enseñar puntitos.
            if (typeof catBusData !== 'undefined' && catBusData && catBusData.stops) {
                mete(catBusData.stops.map((s, i) => ({ type: 'hbus', code: s[0], name: s[1], lat: s[2], lon: s[3], idx: i })));
            }
            // Y el resto de Catalunya: 30.599 paradas de 197 operadores que no
            // están en ninguna de las listas de arriba. El índice son 2,6 MB
            // (660 KB por el cable) y se queda en IndexedDB una semana, así que
            // solo se pide cuando de verdad vas a ver paradas de bus.
            if (quiereCat && typeof ensureCatStops === 'function') {
                const c = await ensureCatStops().catch(() => []);
                if (!c.length) incompleto = true;
                mete(c.map(x => ({
                    type: 'cbus', code: x[0], name: x[1], lat: x[2], lon: x[3],
                    shard: x[4], lines: (x[5] || []).join(' ')
                })));
            }
        }
        // España entera (NAP) va la última: donde ya hay señal propia, la
        // propia manda y la del NAP ni se pinta (ver ocupadas en pinta()).
        if (activo('nap') && window.Nap) mete(window.Nap.paradasCargadas());
        out._incompleto = incompleto;
        return out;
    }

    let memo = null, memoClave = '', memoPromesa = null, memoPromesaClave = '';
    async function listado() {
        const clave = JSON.stringify(window.Capas ? window.Capas.estado : {}) +
            (typeof catBusData !== 'undefined' && catBusData ? '+cat' : '') +
            (quiereCat ? '+tot' : '') +
            (window.Nap ? '+nap' + window.Nap.versionCargadas + ':' + (window.Nap.filtroModos || '') : '');
        if (memo && memoClave === clave) return memo;
        // Concurrentes con la misma clave comparten carga; una lista que
        // llegó incompleta (fuente caída o tardía) no se memoriza, para que
        // el siguiente repintado reintente en vez de quedarse sin paradas
        // toda la sesión.
        if (memoPromesa && memoPromesaClave === clave) return memoPromesa;
        memoPromesaClave = clave;
        memoPromesa = (async () => {
            const lista = await todas();
            if (!lista._incompleto) { memo = lista; memoClave = clave; }
            return lista;
        })().finally(() => { memoPromesa = null; memoPromesaClave = ''; });
        return memoPromesa;
    }

    const claveBase = s => s.type + ':' + (s._realId || s.code || s.id || s.out || s.name);
    const clave = s => `${claveBase(s)}${s.boca ? '#' + (s.bocaId ?? s.boca) : ''}`;

    const ZOOM_XL = 14;      // a partir de aquí el icono crece
    const ZOOM_XXL = 16;     // y aquí crece otra vez: ya se toca con el dedo
    const ZOOM_NOMBRE = 17;  // aquí ya cabe el nombre al lado
    const ZOOM_BOCA = 17;    // Renfe y acercamiento al abrir una ficha
    const ZOOM_BOCA_METRO = 16;  // el zoom de «Mapa» en el buscador
    function vistaConBocasMetro(z, destino) {
        return z >= ZOOM_BOCA_METRO || (z >= DESDE.metro &&
            (!!destino || window.paradaSeleccionada?.type === 'metro'));
    }

    function esMetroDeDestino(s, destino) {
        if (s.type !== 'metro' || !destino || !Number.isFinite(destino.lat) ||
            !Number.isFinite(destino.lon)) return false;
        const nombre = normNombre(destino.name).replace(/^(?:estacio de metro|estacion de metro|estacio|estacion|metro)(?: de)? /, '')
            .replace(/ metro$/, '');
        return !!nombre && nombre === normNombre(s.name) &&
            distM(s.lat, s.lon, destino.lat, destino.lon) <= 350;
    }

    // Cuánto crece el icono según lo cerca que esté el mapa.
    const talla = z => (z >= ZOOM_XXL ? 2 : z >= ZOOM_XL ? 1 : 0);
    const ALTO_ICONO = [23, 30, 38];

    // El icono ya no está centrado en el punto: cuelga de un palito de 9 px,
    // así que la etiqueta tiene que subir el alto del icono más el palito.
    const alto = (mk, grande) => -(9 + (mk._boca ? (grande >= 2 ? 24 : 19) : (ALTO_ICONO[grande || 0] || 22)) + 4);

    function datosLineas(s) {
        const mk = { _modoCapa: capaDe(s), _stop: s };
        mk._mixta = !!s.mixta;
        mk._lineas = (lineasDe(s).ls || []).map(x => String(x).toUpperCase());
        mk._lineasTmb = String(s.linesTmb || '').split(/[,;\s]+/).filter(Boolean).map(x => x.toUpperCase());
        mk._lineasAmb = String(s.linesAmb || '').split(/[,;\s]+/).filter(Boolean).map(x => x.toUpperCase());
        return mk;
    }

    function punto(s, grande) {
        const mk = L.marker([s.lat, s.lon], {
            icon: icono(s, grande),
            zIndexOffset: esBus(s) ? 0 : s.bocaFoco ? 850 : 150,
            riseOnHover: true,
            keyboard: false   // v216: cientos de paradas no son paradas de Tab
        });
        mk._tipo = s.type;
        mk._tipoIcono = tipoIcono(s);
        // Qué líneas paran aquí: con la sublista de capas se puede apagar una
        // línea suelta, y una parada a la que ya no llega nada sobra.
        Object.assign(mk, datosLineas(s));
        mk._nombre = s.boca
            ? `<b>${esc(s.name || s.boca)}</b><span>${esc(s.name ? s.boca : '')}${s.asc ? ' · ' + esc(T('Con ascensor')) : ''}</span>`
            : esc(s.name || '');
        if (s.boca) mk._boca = true;
        // Sin zoom el nombre estorba, así que solo sale al pasar por encima;
        // con zoom se queda fijo (ver nombresFijos).
        mk.bindTooltip(mk._nombre, {
            direction: 'top', offset: [0, alto(mk, grande)],
            className: s.boca ? 'pd-tip pd-tip-boca' : 'pd-tip', opacity: .98
        });
        mk.on('click', () => {
            if (typeof fetchArrivals === 'function') {
                // La ficha, a la derecha; la parada, centrada en lo que queda
                // de mapa. Tocar una parada y que se esconda detrás de la hoja
                // es lo que no puede pasar.
                if (window.Sheet && window.Sheet.lateral) window.Sheet.lateral(true);
                if (window.Sheet) window.Sheet.reveal();
                // Y la parada se coloca en el centro de lo que queda de mapa a
                // la vista: tocar una parada y que se esconda detrás de la hoja
                // es lo que no puede pasar.
                // Dos veces: ahora y cuando la hoja ha terminado de subir, que
                // es cuando se sabe de verdad cuánto mapa queda a la vista.
                const centra = () => { if (window.Sheet && window.Sheet.focus) window.Sheet.focus(s.lat, s.lon); };
                centra();
                setTimeout(centra, 460);
                fetchArrivals(s);
            }
        });
        return mk;
    }

    // Con zoom de calle los nombres se quedan puestos. Solo de lo que no es
    // bus mientras no se acerque más: si no, en l'Eixample son 300 etiquetas
    // encima de las líneas y no se lee ni una.
    function nombresFijos(z) {
        const fijo = z >= ZOOM_NOMBRE;
        const resaltadas = [...puestas.values()].some(mk => mk._stop?.bocaFoco);
        // Reservar primero el sitio de los iconos, incluidos los que se
        // han separado. Si se solapan textos, sigue disponible al pasar
        // el puntero. No se suprime el acceso para hacer sitio al nombre.
        const m = elMapa(), cajas = [], posiciones = new Map();
        if (fijo || resaltadas || z >= 8) puestas.forEach(mk => {
            if (capa && !capa.hasLayer(mk)) return;
            const { x, y } = m.latLngToContainerPoint(mk.getLatLng());
            const el = mk.getElement && mk.getElement();
            const pd = el && el.querySelector('.pd');
            const dx = pd ? parseFloat(pd.style.getPropertyValue('--dx')) || 0 : 0;
            const dy = pd ? parseFloat(pd.style.getPropertyValue('--dy')) || 0 : 0;
            const h = mk._boca ? 16 : 23;
            cajas.push({ x: x + dx, y: y + dy - h, w: 23, h });
            posiciones.set(mk, { x, y });
        });
        const cabe = mk => {
            const s = mk._stop, p = posiciones.get(mk);
            const w = Math.max((s.name || '').length * 3.8,
                (s.boca || '').length * 3 + (s.asc ? 45 : 0)) + 10;
            const h = s.boca ? 17 : 13;
            const x = p.x, y = p.y + alto(mk, mk._grande) - h - 2;
            if (cajas.some(c => Math.abs(c.x - x) < c.w + w && Math.abs(c.y - y) < c.h + h)) return false;
            cajas.push({ x, y, w, h });
            return true;
        };
        puestas.forEach(mk => {
            if (capa && !capa.hasLayer(mk)) return;   // v221: oculta = sin nombre fijo
            const esBusMk = !!ES_BUS[mk._tipoIcono || mk._tipo];
            const quiero = ((esAV(mk._stop) && !mk._boca) || mk._stop.bocaFoco || (fijo && (!(mk._boca || esBusMk) || z >= ZOOM_NOMBRE + 1))) && cabe(mk);
            const tt = mk.getTooltip();
            if (!tt || !mk._nombre) return;
            if (!!tt.options.permanent === quiero) return;
            mk.unbindTooltip();
            mk.bindTooltip(mk._nombre, {
                direction: 'top', offset: [0, alto(mk, mk._grande)],
                className: mk._boca ? 'pd-tip pd-tip-boca' : 'pd-tip',
                opacity: .98, permanent: quiero
            });
        });
    }

    // Orden estable al desplazar el mapa: manda la selección y luego las
    // conexiones. Una parada filtrada nunca reserva hueco en la rejilla.
    let omitidas = new Set();
    function distribuye(candidatos, mapa, z, seleccion) {
        const paso = separacion(z);
        const ocupadas = new Map(), quiero = new Map();
        const visible = filtroLineas();
        const orden = [];
        omitidas = new Set();
        for (const s of candidatos) {
            const datos = datosLineas(s);
            if (!visible(datos)) continue;
            const elegida = claveBase(s) === seleccion;
            const conexiones = Math.min(6, datos._lineas.length);
            const prioridad = elegida || s.bocaFoco ? 100 : s.boca ? 90 : esAV(s) ? 80 :
                (esBus(s) ? 0 : 10) + conexiones + (s.mixta ? 1 : 0);
            orden.push({ s, prioridad, k: clave(s) });
        }
        orden.sort((a, b) => b.prioridad - a.prioridad || a.k.localeCompare(b.k));
        for (const { s, k } of orden) {
            if (quiero.size >= TOPE) { omitidas.add(claveBase(s)); continue; }
            if (paso && mapa.project && !(s.type === 'metro' && s.boca)) {
                const { x, y } = mapa.project([s.lat, s.lon], z);
                const i = Math.floor(x / paso), j = Math.floor(y / paso);
                let cerca = false;
                for (let u = i - 1; u <= i + 1 && !cerca; u++) {
                    for (let v = j - 1; v <= j + 1; v++) {
                        const puntos = ocupadas.get(u + ':' + v);
                        if (puntos && puntos.some(p => Math.hypot(p.x - x, p.y - y) < paso)) {
                            cerca = true;
                            break;
                        }
                    }
                }
                if (cerca && !(z < 11 && esAV(s))) { omitidas.add(claveBase(s)); continue; }
                const celda = i + ':' + j;
                if (!ocupadas.has(celda)) ocupadas.set(celda, []);
                ocupadas.get(celda).push({ x, y });
            }
            quiero.set(k, s);
        }
        return quiero;
    }

    const modoRailPropio = { train: 'train', fgc: 'train', metro: 'metro', tram: 'tram' };
    const codigoEstacion = s => {
        const m = String(s.code || '').split(':').pop()
            .replace(/^(reg|rod|rbu|renfe|fgc|ave)[_-]?/i, '').match(/^(\d+)$/);
        return m ? m[1].replace(/^0+(?=\d)/, '') : null;
    };
    function codigoRenfeNap(s) {
        if (s.type !== 'nap' || s.modoIcono !== 'train' ||
            !s.operadores?.some(o => /\b(renfe|rodalies)\b/i.test(o))) return null;
        return String(s.code).match(/(?:^|:)(?:(?:reg|rod|rbu|renfe|ave)[_-]?)?(\d{5})$/i)?.[1];
    }
    function absorbeNap(propia, nap) {
        const mismo = (propia.napAbsorbidas ||= []).some(x => x.code === nap.code);
        if (!mismo) propia.napAbsorbidas.push({
            code: nap.code, name: nap.name, lines: nap.lines, shard: nap.shard,
            operadores: nap.operadores, modos: nap.modos, lat: nap.lat, lon: nap.lon
        });
    }

    // Mapa y paradas cercanas usan el mismo criterio. Un nombre común no
    // convierte un transbordo metro-tren en duplicado. Se conserva el
    // registro NAP debajo de su ficha propia para sumar sus servicios.
    function filtroNapRail(propias) {
        const porNombre = new Map(), porCodigo = new Map(), vistas = new Map();
        const guarda = (indice, k, s) => {
            if (k) (indice.get(k) || indice.set(k, []).get(k)).push(s);
        };
        for (const s of propias) {
            const modo = modoRailPropio[s.type];
            if (!modo || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
            const nombre = normNombre(s.name), codigo = codigoEstacion(s);
            if (nombre) guarda(porNombre, modo + ':' + nombre, s);
            if (codigo) guarda(porCodigo, modo + ':' + codigo, s);
        }
        return s => {
            if (s.type !== 'nap' || !['train', 'metro', 'tram'].includes(s.modoIcono)) return false;
            const modo = s.modoIcono, nombre = normNombre(s.name), codigo = codigoEstacion(s);
            const k = modo + ':' + nombre;
            const distancia = p => distM(s.lat, s.lon, p.lat, p.lon);
            const codigoCerca = codigo && (porCodigo.get(modo + ':' + codigo) || []).filter(p => distancia(p) <= 900);
            const nombreCerca = nombre && (porNombre.get(k) || []).filter(p => distancia(p) <= 300);
            const gemelas = codigoCerca?.length ? codigoCerca : nombreCerca;
            if (gemelas?.length) {
                gemelas.forEach(p => absorbeNap(p, s));
                return true;
            }
            if (!nombre) return false;
            const previa = (vistas.get(k) || []).find(p => distancia(p) <= 300);
            if (previa) {
                if (previa.code !== s.code) absorbeNap(previa, s);
                return true;
            }
            guarda(vistas, k, s);
            return false;
        };
    }

    let generacionPinta = 0, consultaNap = null;
    function cargaNapMapa(b, z) {
        const clave = [z,b.getSouth(),b.getNorth(),b.getWest(),b.getEast()].join('/');
        if (consultaNap?.clave === clave) return consultaNap.promesa;
        // Ir a otra vista no cancela las celdas compartidas, pero no puede
        // volver a reiniciar este mismo visor en cada repintado del metro.
        const token = { clave, version: window.Nap.versionCargadas };
        token.promesa = window.Nap.aseguraViewport(b, z)
            .then(() => window.Nap.versionCargadas !== token.version, () => false)
            .finally(() => { if (consultaNap === token) consultaNap = null; });
        consultaNap = token;
        if (window.Capas?.cargando) window.Capas.cargando('nap', token.promesa);
        return token.promesa;
    }

    async function pinta(cargarNap = true) {
        const m = elMapa();
        if (!m) return;
        // Token de generación: si mientras esperábamos fuentes el mapa se
        // ha movido y otra llamada ha empezado, esta ya no pinta nada.
        const miGeneracion = ++generacionPinta;
        if (!capa) capa = L.layerGroup().addTo(m);
        // v191 «solo transportes»: fuera señales sin pedir fuentes; al
        // volver a paradas/ambos, capaschange repinta desde cero.
        if (window.Capas && window.Capas.verParadas && !window.Capas.verParadas()) {
            if (cargarNap && activo('nap') && window.Nap) cargaNapMapa(m.getBounds(), m.getZoom());
            puestas.forEach(mk => capa.removeLayer(mk));
            puestas.clear();
            celdasPuestas = new Set();
            window.dispatchEvent(new CustomEvent('paradaspintadas'));
            return;
        }
        const z = m.getZoom();
        const b = m.getBounds().pad(0.12);
        cargaTram();
        // La descarga del metro no bloquea la primera pintura ni depende
        // de cuándo termine el NAP; actualiza las señales cuando llega.
        const destino = window.destinoMapaVisible?.();
        if (vistaConBocasMetro(z, destino) && activo('metro') &&
            b.getNorth() >= 41.24 && b.getSouth() <= 41.52 &&
            b.getEast() >= 2.00 && b.getWest() <= 2.30) cargaBocas();
        // El radar del botón, mientras llegan los horarios del FGC.
        if (z >= DESDE.fgc) {
            const pf = cargaFgc();
            if (pf && pf.then && window.Capas && window.Capas.cargando) window.Capas.cargando('fgc', pf);
        }
        // Las celdas del NAP que intersectan lo que se mira (nap.js pone
        // el tope y la caché); sin esto, fuera de Catalunya no hay paradas.
        if (cargarNap && activo('nap') && window.Nap) {
            // Las señales locales no esperan a las celdas remotas. Cuando
            // llegan, solo repintamos; no reiniciamos la descarga ni el aviso.
            cargaNapMapa(b, z).then(nuevas => {
                if (nuevas && miGeneracion === generacionPinta) pinta(false);
            });
        }
        // v223: el índice catalán (2,6 MB) solo se baja si estás MIRANDO
        // Catalunya. Antes bastaba con tener el bus encendido, así que quien
        // abriera el mapa en Sevilla se descargaba las paradas de Girona para
        // no pintar ninguna. Cada sitio baja lo suyo: dentro de Catalunya la
        // fuente propia, fuera las celdas del NAP de lo que tengas delante.
        if (z >= DESDE.cbus && activo('altres') && miraCatalunya(b)) quiereCat = true;

        const lista = await listado();
        if (miGeneracion !== generacionPinta) return;
        if (window.Capas && window.Capas.verParadas && !window.Capas.verParadas()) return;
        if (z >= ZOOM_BOCA) {
            // Bocas Renfe de OSM sin bloquear: si tardan, la estación sigue
            // de una pieza y al llegar se repinta.
            cargaBocasRenfe(b, lista).then(n => { if (n && elMapa() && elMapa().getZoom() >= ZOOM_BOCA) pinta(false); });
        }
        const seleccion = window.paradaSeleccionada && claveBase(window.paradaSeleccionada);
        // Las paradas de bus vienen de cuatro listas que se solapan: la misma
        // marquesina está en TMB, en AMB y en el fichero del Ministerio con tres
        // códigos distintos. Se queda la primera que llega (las de arriba, que
        // son las que tienen tiempo real) y las demás no se pintan encima.
        const ocupadas = new Set();
        const propias = new Set();   // señales de fuente propia, para el NAP
        const celda = (lat, lon) => Math.round(lat * 4000) + '_' + Math.round(lon * 3000);
        const yaHay = (lat, lon) => {
            const a = Math.round(lat * 4000), b = Math.round(lon * 3000);
            for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
                if (ocupadas.has((a + i) + '_' + (b + j))) return true;
            return false;
        };
        const duplicadaRail = filtroNapRail(lista.filter(s => activo(capaDe(s))));
        // Absorbe primero, antes de copiar una ficha a sus accesos. De
        // lo contrario una boca recién pintada podía quedar sin el NAP.
        const absorbidas = new Set(lista.filter(s => s.type === 'nap' && s.lat != null
            && activo('nap') && z >= (s.desde || DESDE.nap || 14)
            && b.contains([s.lat, s.lon])
            && (!window.Nap?.modoVisible || window.Nap.modoVisible(s))
            && duplicadaRail(s)));
        const candidatos = [];
        for (const s of lista) {
            const elegida = seleccion && claveBase(s) === seleccion;
            const minimo = esAV(s) ? 8 : esBus(s) ? DESDE.bus : (s.desde || DESDE[s.type] || 14);
            if (!elegida && z < minimo) continue;
            if (!activo(capaDe(s))) continue;
            if (s.type === 'nap' && window.Nap && window.Nap.modoVisible && !window.Nap.modoVisible(s)) continue;
            if (s.lat == null || absorbidas.has(s)) continue;
            // A pie de calle la estación de metro se abre en sus bocas: cada
            // una donde está, que equivocarse de esquina en Verdaguer son dos
            // manzanas. La que no tenga accesos publicados sigue de una pieza.
            const bocaFoco = s.type === 'metro' && (elegida || esMetroDeDestino(s, destino));
            const bocas = z >= (bocaFoco ? DESDE.metro : ZOOM_BOCA_METRO) && s.type === 'metro' ? bocasMetro(s)
                : z >= ZOOM_BOCA && tipoIcono(s) === 'train'
                    ? BOCAS_RENFE[s.type === 'train' ? s.code : codigoRenfeNap(s)] : null;
            if (bocas && bocas.length) {
                for (const k of bocas) {
                    if (!b.contains([k.lat, k.lon])) continue;
                    const pt = Object.assign({}, s, {
                        lat: k.lat, lon: k.lon, boca: k.nom || (s.type === 'metro' ? T('Acceso') : String(k.id)), bocaId: k.id, asc: k.asc, bocaFoco
                    });
                    candidatos.push(pt);
                }
                continue;
            }
            if (!b.contains([s.lat, s.lon])) continue;
            if (s.type === 'nap' && esBus(s)) {
                // Un poste ajeno encima de otro: manda la fuente propia.
                // No se compara una boca ferroviaria con un bus vecino.
                const a = Math.round(s.lat * 4000), bb = Math.round(s.lon * 3000);
                let encima = false;
                for (let i = -1; i <= 1 && !encima; i++)
                    for (let j = -1; j <= 1; j++)
                        if (propias.has((a + i) + '_' + (bb + j))) { encima = true; break; }
                if (encima) continue;
            } else if (s.type !== 'nap' && esBus(s)) {
                propias.add(celda(s.lat, s.lon));
            }
            if (esBus(s)) {
                if (!elegida && yaHay(s.lat, s.lon)) continue;
                ocupadas.add(celda(s.lat, s.lon));
            }
            candidatos.push(s);
        }
        const quiero = distribuye(candidatos, m, z, seleccion);
        const grande = talla(z);
        // Fuera los que se han ido de pantalla
        puestas.forEach((mk, k) => { if (!quiero.has(k)) { capa.removeLayer(mk); puestas.delete(k); } });
        // Y dentro los nuevos
        quiero.forEach((s, k) => {
            const ya = puestas.get(k);
            if (!ya) { const mk = punto(s, grande); mk.addTo(capa); puestas.set(k, mk); return; }
            if (ya._stop.bocaFoco !== s.bocaFoco) {
                ya._stop.bocaFoco = s.bocaFoco;
                ya.setZIndexOffset(s.bocaFoco ? 850 : 150);
            }
            if ((ya._grande || 0) !== grande) {
                ya.setIcon(icono(s, grande));
                ya._grande = grande;
                // al crecer el icono, el nombre tiene que subir con él
                const tt = ya.getTooltip();
                if (tt) {
                    const fijo = !!tt.options.permanent;
                    ya.unbindTooltip();
                    ya.bindTooltip(ya._nombre, {
                        direction: 'top', offset: [0, alto(ya, grande)],
                        className: ya._boca ? 'pd-tip pd-tip-boca' : 'pd-tip',
                        opacity: .98, permanent: fijo
                    });
                }
            }
        });
        puestas.forEach(mk => { if (mk._grande === undefined) mk._grande = grande; });
        // Qué postes de bus tienen ya señal puesta, por sitio y no por código:
        // la misma marquesina está en cuatro listas con tres códigos distintos,
        // así que app.js no puede reconocerla por la clave.
        aplicaLineas();   // v221: primero fuera lo apagado, luego el índice
        celdasPuestas = new Set();
        puestas.forEach(mk => {
            if (!ES_BUS[mk._tipoIcono || mk._tipo]) return;
            if (capa && !capa.hasLayer(mk)) return;
            const ll = mk.getLatLng();
            celdasPuestas.add(celda(ll.lat, ll.lng));
        });
        nombresFijos(z);
        if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
        // app.js esconde su pin antiguo donde ya hay señal: necesita saber
        // cuándo cambia lo que hay puesto.
        window.dispatchEvent(new CustomEvent('paradaspintadas'));
    }

    function luego() {
        // Mientras el mapa acompaña a un vehículo se mueve muchas veces por
        // segundo: repintar en cada una sería tirar la batería. Del repintado
        // en ese rato se encarga Encuadre, a su ritmo.
        if (window.Encuadre && window.Encuadre.siguiendo) return;
        clearTimeout(pendiente); pendiente = setTimeout(pinta, 220);
    }

    let encendido = false;
    function enciende() {
        const m = elMapa();
        if (!m || encendido) return;
        encendido = true;
        m.on('movestart zoomstart', () => {
            clearTimeout(pendiente);
            consultaNap = null;
            window.Nap?.cancelaIndicador?.('mapa');
            window.RedNap?.invalida();
        });
        m.on('dragstart', () => window.Nap?.cancelaIndicador?.());
        m.on('moveend zoomend', luego);
        window.addEventListener('online', () => {
            if (!BOCAS && activo('metro')) { proximaPeticionBocas = 0; luego(); }
        });
        // v221: cambiar capas invalida YA el repintado en vuelo: una
        // lista pedida con bus/metro encendidos no puede aterrizar
        // después de apagarlos y resucitar sus paradas.
        window.addEventListener('capaschange', () => { generacionPinta++; aplicaLineas(); luego(); });
        window.addEventListener('capaschange', () => {
            consultaNap = null;
            window.RedNap?.invalida(true);
            window.Nap?.cancelaIndicador?.('mapa');
        });
        pinta();
    }

    // Una parada se esconde cuando TODAS sus líneas están apagadas.
    //
    // ¿Y las paradas de las que no se sabe qué líneas tienen? En TMB son las
    // del Bus Turístic, que no están en el horario de línea (y cuyo recorrido
    // tampoco se dibuja). Mientras no se filtre nada se dejan, que son paradas
    // de verdad; pero en cuanto alguien enciende una línea suelta, pedir «solo
    // el 47» y que sigan ahí es justo lo contrario de lo que ha pedido: no se
    // puede demostrar que pase el 47 por ellas, así que se van.
    function filtroLineas() {
        if (!window.Capas) return () => true;
        const filtra = {};
        const filtrando = m => (filtra[m] !== undefined ? filtra[m]
            : (filtra[m] = !!(window.Capas.filtrando && window.Capas.filtrando(m))));
        return mk => {
            if (mk._mixta) {
                const verBus = activo('bus') && (!window.Capas.lineaOn || (mk._lineasTmb.length
                    ? mk._lineasTmb.some(l => window.Capas.lineaOn('bus', l))
                    : !filtrando('bus')));
                const verAmb = activo('amb') && (!window.Capas.lineaOn || (mk._lineasAmb.length
                    ? mk._lineasAmb.some(l => window.Capas.lineaOn('amb', l))
                    : !filtrando('amb')));
                return verBus || verAmb;
            }
            if (!activo(mk._modoCapa)) return false;
            if (mk._modoCapa === 'nap' && window.Nap && window.Nap.modoVisible
                       && !window.Nap.modoVisible(mk._stop || {})) {
                return false;
            }
            if (window.Capas.lineaOn) {
                const ls = mk._lineas || [];
                return ls.length
                    ? ls.some(l => window.Capas.lineaOn(mk._modoCapa, l))
                    : !filtrando(mk._modoCapa);
            }
            return true;
        };
    }

    function aplicaLineas() {
        if (!window.Capas) return;
        const verParadas = !window.Capas.verParadas || window.Capas.verParadas();
        const visible = filtroLineas();
        puestas.forEach(mk => {
            const ver = verParadas && visible(mk);
            // v221: fuera de la capa, no solo display:none. Escondida con
            // CSS, la señal seguía en el mapa: su tooltip permanente, su
            // clic y un setIcon posterior la resucitaban (foto de Josep:
            // solo Renfe encendida y el mapa lleno de bus y metro).
            if (!capa) return;
            if (ver && !capa.hasLayer(mk)) capa.addLayer(mk);
            else if (!ver && capa.hasLayer(mk)) {
                if (mk.closeTooltip) mk.closeTooltip();
                capa.removeLayer(mk);
            }
            const el = mk.getElement && mk.getElement();
            if (el) el.style.display = ver ? '' : 'none';
        });
        separaSolapadas();
        if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
    }

    // Separa en pantalla las señales de estaciones/paradas que caen una encima
    // de otra (como Metro La Sagrera y Renfe La Sagrera-Meridiana, o Catalunya)
    const ORDEN_TIPO = { metro: 0, train: 1, fgc: 2, tram: 3, bus: 4, hbus: 5, cbus: 6, nap: 7 };
    function separaSolapadas() {
        const m = elMapa();
        if (!m || !m.latLngToContainerPoint || !puestas.size) return;
        const z = m.getZoom();
        const grande = talla(z);
        const radio = grande >= 2 ? 36 : grande >= 1 ? 30 : 24;
        const paso = grande >= 2 ? 36 : grande >= 1 ? 30 : 25;

        const items = [];
        puestas.forEach((mk, k) => {
            const el = mk.getElement && mk.getElement();
            if (!el || el.style.display === 'none') return;
            const pd = el.querySelector('.pd');
            if (!pd) return;
            const p = m.latLngToContainerPoint(mk.getLatLng());
            items.push({ k, mk, pd, x: p.x, y: p.y, prio: ORDEN_TIPO[mk._tipo] ?? 9 });
        });
        // La etiqueta «Destí» no debe tapar una de las salidas. Separa
        // su símbolo, como con los vehículos, sin cambiar las coordenadas.
        const dest = window.destinoMapaVisible?.();
        if (dest && items.some(it => it.mk._stop?.bocaFoco)) {
            const q = m.latLngToContainerPoint([dest.lat, dest.lon]);
            items.push({ k:'faro-destino', pd:null, x:q.x, y:q.y, prio:-1, fijo:true });
        }
        // v223: los VEHÍCULOS también ocupan sitio. El abanico separaba las
        // paradas entre sí, pero un bus parado justo encima de su marquesina
        // las tapaba igual y no había manera de tocar ninguna de las dos.
        // La cápsula no se mueve -lleva desde la v181 clavada sobre su línea,
        // y moverla era sacarla de su recorrido-, así que entra en el grupo
        // como un obstáculo fijo y son las paradas las que se apartan de ella.
        if (window.Vehiculos && window.Vehiculos.marcadoresVisibles) {
            try {
                window.Vehiculos.marcadoresVisibles().forEach(v => {
                    if (!v || !v.marker || !v.marker.getLatLng) return;
                    const q = m.latLngToContainerPoint(v.marker.getLatLng());
                    items.push({ k: v.clave, mk: v.marker, pd: null, x: q.x, y: q.y,
                                 prio: -1, fijo: true });
                });
            } catch { /* si vehicles aún no ha montado, el abanico va solo */ }
        }

        // Rejilla espacial: vecinos solo en celdas contiguas.
        const rejilla = new Map();
        items.forEach((it, i) => {
            const k = Math.floor(it.x / radio) + ':' + Math.floor(it.y / radio);
            if (!rejilla.has(k)) rejilla.set(k, []);
            rejilla.get(k).push(i);
        });
        const usado = new Uint8Array(items.length);
        for (let i = 0; i < items.length; i++) {
            if (usado[i]) continue;
            const grupo = [items[i]];
            usado[i] = 1;
            for (let g = 0; g < grupo.length; g++) {
                const base = grupo[g];
                const ci = Math.floor(base.x / radio), cj = Math.floor(base.y / radio);
                for (let a = ci - 1; a <= ci + 1; a++) for (let bb = cj - 1; bb <= cj + 1; bb++) {
                    for (const j of (rejilla.get(a + ':' + bb) || [])) {
                        if (usado[j]) continue;
                        if (Math.hypot(items[j].x - base.x, items[j].y - base.y) <= radio) {
                            usado[j] = 1;
                            grupo.push(items[j]);
                        }
                    }
                }
            }
            if (grupo.length === 1) {
                if (grupo[0].pd) {
                    grupo[0].pd.classList.remove('pd-desplazada');
                    grupo[0].pd.style.removeProperty('--dx');
                    grupo[0].pd.style.removeProperty('--dy');
                }
                continue;
            }
            // Un grupo que solo son vehículos no tiene nada que separar.
            if (!grupo.some(it => it.pd)) continue;
            grupo.sort((a, b) => (a.prio - b.prio) || a.k.localeCompare(b.k));
            const n = grupo.length;
            grupo.forEach((it, idx) => {
                let dx = 0, dy = 0;
                if (n <= 3) {
                    dx = Math.round((idx - (n - 1) / 2) * paso);
                    dy = (n === 3 && idx === 1) ? -6 : 0;
                } else {
                    const ang = -Math.PI / 2 + (2 * Math.PI * idx) / n;
                    const r = Math.round(paso * (grupo.some(it => it.mk?._stop?.bocaFoco) ? 1.15 : 0.78));
                    dx = Math.round(Math.cos(ang) * r);
                    dy = Math.round(Math.sin(ang) * r * 0.8);
                }
                if (!it.pd) return;   // el vehículo ocupa su hueco y no se mueve
                it.pd.classList.toggle('pd-desplazada', dx !== 0 || dy !== 0);
                it.pd.style.setProperty('--dx', dx + 'px');
                it.pd.style.setProperty('--dy', dy + 'px');
            });
        }
    }

    function puntosPantalla() {
        const m = elMapa();
        if (!m || !m.latLngToContainerPoint || !puestas.size) return [];
        const out = [];
        puestas.forEach(mk => {
            if (capa && !capa.hasLayer(mk)) return;
            const el = mk.getElement && mk.getElement();
            if (!el || el.style.display === 'none') return;
            const p = m.latLngToContainerPoint(mk.getLatLng());
            // Con el desplazamiento antisolape aplicado, que es donde se ve.
            const pd = el.querySelector('.pd');
            const dx = pd ? parseFloat(pd.style.getPropertyValue('--dx')) || 0 : 0;
            const dy = pd ? parseFloat(pd.style.getPropertyValue('--dy')) || 0 : 0;
            out.push({ x: p.x + dx, y: p.y + dy });
        });
        return out;
    }

    // ¿Está esta parada dibujada ahora mismo? app.js lo pregunta para no
    // clavar su pin antiguo detrás de una señal que ya está puesta.
    let celdasPuestas = new Set();
    // ¿Hay ya una señal puesta en esta parada? app.js lo pregunta para esconder
    // su pin antiguo y no enseñar dos paradas donde hay una.
    function pintada(k, lat, lon) {
        if (!puestas.size) return false;
        const puesta = mk => !!mk && (!capa || capa.hasLayer(mk));
        if (k && puesta(puestas.get(k))) return true;
        // Con zoom, la estación de metro se abre en sus bocas y la clave
        // lleva un sufijo: sigue dibujada, solo que en trozos.
        if (k) for (const [x, mk] of puestas) if (x.startsWith(k + '#') && puesta(mk)) return true;
        // Y por sitio, solo entre buses: el mismo poste viene con un código
        // distinto en cada lista, de modo que la clave no coincide nunca. Entre
        // tren, metro y tram no se hace, que dos cosas distintas a 40 m son
        // dos cosas distintas.
        const tipo = String(k || '').split(':')[0];
        if (ES_BUS[tipo] && lat != null && lon != null && celdasPuestas.size) {
            const a = Math.round(lat * 4000), b = Math.round(lon * 3000);
            for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
                if (celdasPuestas.has((a + i) + '_' + (b + j))) return true;
        }
        return false;
    }

    // El tamaño que toca al zoom de ahora: app.js dibuja con la misma señal
    // y tiene que crecer con las demás.
    const grandor = () => { const m = elMapa(); return talla(m ? m.getZoom() : 15); };

    // A partir de qué zoom tiene sentido enseñar una parada de este tipo. Con
    // menos, los postes de una misma calle caen en el mismo píxel y lo que se
    // ve es un montón de señales encaramadas unas encima de otras.
    const desde = tipo => DESDE[tipo] || 14;

    window.Paradas = { zoomAccesos: ZOOM_BOCA, omitida: s => omitidas.has(claveBase(s)), pinta, refresca: luego, aplicaLineas, pintada, icono, grandor, desde,
                       puntosPantalla, separaSolapadas, filtroNapRail,
                       get cuantas() { return puestas.size; } };

    let intentosEspera = 0;
    /* Mismo patrón que capas.js: tope de espera, el clearInterval DESPUÉS
     * de arrancar, y un fallo al arrancar no se traga en silencio. */
    let intentosArranque = 0;
    const espera = setInterval(() => {
        if (++intentosArranque > 150) {
            clearInterval(espera);
            console.warn('paradas.js: el mapa no ha aparecido');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            enciende();
            clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('paradas.js: no se ha podido arrancar', e);
        }
    }, 400);
})();
