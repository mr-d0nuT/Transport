/* ============================================================================
   ESPAÑA ENTERA DESDE EL NAP, POR CELDAS
   ----------------------------------------------------------------------------
   El build de CI (scripts/build_nap.py) compila los 160 GTFS del Punto de
   Acceso Nacional en nap/: celdas.json (manifiesto ligero), <celda>.json
   con las paradas de cada celda de 0,2° y h/<celda>.json con sus horarios.
   Primero se carga la vista y después las paradas y horarios de la comunidad
   en lotes, cacheados en IndexedDB con la versión del manifiesto
   y poda por tamaño. Volver a una zona no re-descarga; una compilación
   nueva invalida por versión.

   Donde ya hay fuente propia y en vivo (TMB, AMB, metro, FGC, Rodalies,
   TRAM, cat-bus) manda la propia: paradas.js pinta las NAP las últimas y
   descarta la que cae encima de una señal propia.

   La búsqueda es honesta: busca en las celdas cargadas y en la región
   precargada si la hay, y lo dice. No promete buscar en toda España sin
   bajarla. El selector de región (en el botón de capas «España») precarga
   una comunidad para uso offline enseñando antes cuántas paradas y cuánto
   pesa aproximadamente.

   Los horarios pueden venir de un servicio que empieza la semana que
   viene o de un feed caducado hace meses (el build los compila con sus
   fechas reales en vez de borrar la ciudad): la ficha lo dice tal cual,
   nunca una cuenta atrás inventada.
   ========================================================================== */
(function () {
    'use strict';

    const BASE = './nap/';
    const TOPE_CELDAS_VISTA = 24;      // por movimiento de mapa, las cercanas
    const TOPE_BYTES_CACHE = 30e6;     // poda LRU de celdas en IndexedDB
    // Medido en el compilado real: ~133 B/parada en la celda y ~1.282 B en
    // su trozo de horarios. Para enseñar el tamaño antes de precargar.
    const BYTES_POR_PARADA = 1450;
    const LLAVE_REGION = 'somhi_nap_region';
    // v180: la elección del desplegable se recuerda aunque aún no se haya
    // precargado. '' guardado = «Automàtica» elegido a propósito.
    const LLAVE_REGION_ELEGIDA = 'somhi_nap_region_elegida';

    // Caja aproximada de cada comunidad para precargar su zona: las celdas
    // cuyo centro cae dentro. En los bordes puede entrar alguna celda de la
    // vecina; para precargar es inofensivo y se dice «zona de», no frontera.
    const REGIONES = {
        'Andalucía': [35.9, 38.8, -7.6, -1.6], 'Aragón': [39.8, 42.9, -2.2, 0.8],
        'Asturias': [42.9, 43.7, -7.2, -4.5], 'Islas Baleares': [38.6, 40.1, 1.2, 4.4],
        'Islas Canarias': [27.6, 29.5, -18.2, -13.3], 'Cantabria': [42.7, 43.5, -4.9, -3.1],
        'Castilla-La Mancha': [38.0, 41.3, -5.4, -1.0],
        'Castilla y León': [40.0, 43.3, -7.1, -1.7], 'Cataluña': [40.5, 42.9, 0.1, 3.4],
        'Comunidad Valenciana': [37.8, 40.8, -1.6, 0.7], 'Extremadura': [37.9, 40.5, -7.6, -4.6],
        'Galicia': [41.8, 43.8, -9.4, -6.7], 'Madrid': [39.9, 41.2, -4.6, -3.0],
        'Murcia': [37.3, 38.8, -2.4, -0.6], 'Navarra': [41.9, 43.3, -2.6, -0.7],
        'País Vasco': [42.4, 43.5, -3.5, -1.7], 'La Rioja': [41.9, 42.7, -3.2, -1.7],
        'Ceuta': [35.8, 36.0, -5.5, -5.3], 'Melilla': [35.2, 35.4, -3.1, -2.8]
    };
    // Agujeros de la fuente (diagnóstico 2026-12-11): en el NAP no hay
    // conjunto urbano de estas ciudades. Se dice, no se disimula.
    const SIN_FUENTE = {
        'Castilla-La Mancha': 'En el NAP no hay bus urbano de Cuenca ni de Albacete: solo tren y líneas de paso.',
        'Castilla y León': 'En el NAP no hay bus urbano de Zamora.',
        'Ceuta': 'En el NAP no hay datos de Ceuta.',
        'Melilla': 'En el NAP no hay datos de Melilla.'
    };

    let manifiesto = null, manifiestoReq = null;
    const cargadas = new Map();        // clave celda -> [paradas crudas]
    const horarios = new Map();        // trozo -> datos h/
    const patrones = new Map();        // id -> recorrido exacto p/
    const pidiendo = new Map();        // clave -> Promise
    let versionCargadas = 0;
    let region = null;
    try { region = localStorage.getItem(LLAVE_REGION) || null; } catch { /* privado */ }
    if (region && !REGIONES[region]) region = null;
    let regionElegida = region || '';
    try {
        const g = localStorage.getItem(LLAVE_REGION_ELEGIDA);
        if (g !== null) regionElegida = (g === '' || REGIONES[g]) ? g : (region || '');
    } catch { /* privado */ }

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : (v ? s.replace(/\{(\w+)\}/g, (m,k)=>v[k]!=null?v[k]:m) : s));
    const locale = () => {
        const l = typeof document !== 'undefined' && document.documentElement
            ? document.documentElement.lang : 'ca';
        return l === 'en' ? 'en-GB' : l === 'es' ? 'es-ES' : 'ca-ES';
    };
    const norm = x => String(x || '').toLowerCase().normalize('NFD')
        .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

    const descargaNap = (url, ms = 15000) =>
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? fetch(url, { signal: AbortSignal.timeout(ms) }) : fetch(url);

    // --- manifiesto y caché -------------------------------------------------
    function cargaManifiesto() {
        if (manifiesto) return Promise.resolve(manifiesto);
        if (!manifiestoReq) {
            manifiestoReq = (async () => {
                try {
                    const r = await descargaNap(BASE + 'celdas.json');
                    if (!r.ok) throw new Error('sin manifiesto');
                    const m = await r.json();
                    // Sin versión o sin celdas no es un manifiesto: no pisa
                    // el guardado, que al menos sabe qué hay en caché.
                    if (!m || !m.v || !m.celdas) throw new Error('manifiesto sin versión');
                    manifiesto = m;
                    if (window.DB) window.DB.setJSON('nap_celdas', manifiesto);
                } catch {
                    // Sin red: el manifiesto guardado vale para saber qué
                    // celdas hay en caché.
                    manifiesto = window.DB ? await window.DB.getJSON('nap_celdas').catch(() => null) : null;
                    manifiestoReq = null;   // reintentar en el próximo movimiento
                }
                return manifiesto;
            })();
        }
        return manifiestoReq;
    }

    // La versión manda de verdad, no solo en la clave: el build escribe
    // la misma `v` en el manifiesto, cada celda, cada horario y cada
    // patrón (scripts/gtfs_shards.py), y aquí se comprueba. Antes, la
    // copia sin versión del service worker servía la celda de la
    // compilación anterior y se guardaba en IndexedDB bajo la clave de
    // la nueva, para siempre. La URL también lleva ?v=, así que ni la
    // caché HTTP ni ninguna intermedia pueden dar la anterior; y una
    // copia ya contaminada en IndexedDB se detecta por su `v`, se tira
    // y se vuelve a bajar.
    const deEstaVersion = d => !!d && !!manifiesto && String(d.v) === String(manifiesto.v);
    const conVersion = url => url + '?v=' + encodeURIComponent(manifiesto.v);

    async function desdeCacheOFetch(claveIdb, url) {
        if (window.DB) {
            const guardado = await window.DB.getJSON(claveIdb).catch(() => null);
            if (deEstaVersion(guardado)) return guardado;
            if (guardado) window.DB.setJSON(claveIdb, null);   // de otra versión
        }
        const r = await descargaNap(conVersion(url));
        if (!r.ok) return null;
        const datos = await r.json();
        // Despliegue a medias (manifiesto nuevo, celdas aún viejas) o
        // copia intermedia: no se usa ni se guarda como nueva. El
        // próximo movimiento del mapa lo reintenta.
        if (!deEstaVersion(datos)) return null;
        if (window.DB) {
            window.DB.setJSON(claveIdb, datos);
            apuntaEnIndice(claveIdb, JSON.stringify(datos).length);
        }
        return datos;
    }

    // Índice LRU en IndexedDB: qué celdas hay guardadas y cuánto pesan,
    // para podar las viejas cuando la caché pasa del tope. La región
    // precargada no se poda: para eso se precargó.
    let indiceReq = null;
    function indice() {
        if (!indiceReq) {
            indiceReq = (window.DB ? window.DB.getJSON('nap_indice').catch(() => null)
                                   : Promise.resolve(null))
                .then(d => d || {});
        }
        return indiceReq;
    }
    async function apuntaEnIndice(clave, bytes) {
        if (!window.DB) return;
        const idx = await indice();
        idx[clave] = { t: Date.now(), b: bytes };
        let total = Object.values(idx).reduce((a, e) => a + (e.b || 0), 0);
        if (total > TOPE_BYTES_CACHE) {
            const protegidas = new Set(region ? clavesDeRegion(region) : []);
            const viejas = Object.entries(idx)
                .filter(([k]) => !protegidas.has(k))
                .sort((a, b) => a[1].t - b[1].t);
            for (const [k, e] of viejas) {
                if (total <= TOPE_BYTES_CACHE) break;
                delete idx[k];
                total -= e.b || 0;
                window.DB.setJSON(k, null);
            }
        }
        window.DB.setJSON('nap_indice', idx);
    }

    const claveIdbCelda = clave => `nap_celda_${manifiesto.v}_${clave}`;
    const claveIdbHorario = trozo => `nap_h_${manifiesto.v}_${trozo}`;

    function cargaCelda(clave) {
        if (cargadas.has(clave)) return Promise.resolve(cargadas.get(clave));
        if (!pidiendo.has(clave)) {
            pidiendo.set(clave, desdeCacheOFetch(claveIdbCelda(clave), BASE + clave + '.json')
                .then(d => {
                    // Sin celda válida no se apunta como cargada vacía:
                    // eso convertía un fallo (o una celda de otra
                    // versión) en «aquí no hay paradas» toda la sesión.
                    if (!d) return [];
                    const paradas = d.s || [];
                    cargadas.set(clave, paradas);
                    versionCargadas++;
                    return paradas;
                })
                .catch(() => [])
                .finally(() => pidiendo.delete(clave)));
        }
        return pidiendo.get(clave);
    }

    function cargaHorario(trozo) {
        if (horarios.has(trozo)) return Promise.resolve(horarios.get(trozo));
        const clave = 'h/' + trozo;
        if (!pidiendo.has(clave)) pidiendo.set(clave, desdeCacheOFetch(claveIdbHorario(trozo), BASE + clave + '.json')
            .then(d => { if (d) horarios.set(trozo, d); return d; })
            .catch(() => null).finally(() => pidiendo.delete(clave)));
        return pidiendo.get(clave);
    }

    // --- qué celdas tocan ---------------------------------------------------
    // El manifiesto puede partir una celda densa en <celda>-1, <celda>-2…
    function clavesEnCaja(latMin, latMax, lonMin, lonMax) {
        if (!manifiesto) return [];
        const grado = manifiesto.celda_grados || 0.2;
        const out = [];
        for (const [clave, v] of Object.entries(manifiesto.celdas)) {
            const base = v.celda || clave;
            const [la, lo] = base.split('_').map(Number);
            const cLat = (la + 0.5) * grado, cLon = (lo + 0.5) * grado;
            if (cLat >= latMin - grado && cLat <= latMax + grado &&
                cLon >= lonMin - grado && cLon <= lonMax + grado) out.push(clave);
        }
        return out;
    }

    // Los rectángulos de REGIONES solo sirven para precarga, no para
    // poner nombre a un lugar. Los polígonos respetan islas y enclaves.
    function comunidadEn(datos, lat, lon) {
        if (!datos || !Array.isArray(datos.regiones)) return null;
        const x = lon * datos.escala, y = lat * datos.escala;
        const dentro = anillo => {
            let si = false;
            for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
                const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
                if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) si = !si;
            }
            return si;
        };
        return datos.regiones.find(([, , polis]) => polis.some(([exterior, ...huecos]) =>
            dentro(exterior) && !huecos.some(dentro)))?.[1] || null;
    }

    let limitesReq = null, avisoActivo = null;
    function cargaLimites() {
        if (!limitesReq) limitesReq = descargaNap('./assets/ccaa-limites.json', 5000)
            .then(r => r.ok ? r.json() : null)
            .catch(() => null).then(d => { if (!d) limitesReq = null; return d; });
        return limitesReq;
    }
    function cancelaIndicador(tipo) {
        if (!avisoActivo || (tipo && avisoActivo.tipo !== tipo)) return;
        clearTimeout(avisoActivo.timer);
        avisoActivo.el.hidden = true;
        avisoActivo.el.textContent = '';
        avisoActivo = null;
    }
    function iniciaIndicador(tipo, lat, lon) {
        const el = typeof document !== 'undefined' && document.getElementById?.('napZonaCarga');
        if (!el) return () => {};
        cancelaIndicador();
        // Evita descargar siquiera los límites al mirar fuera de España.
        if (!Number.isFinite(lat) || !Number.isFinite(lon)
            || lat < 27 || lat > 44.1 || lon < -19 || lon > 4.7) return () => {};
        const aviso = { tipo, el, timer: null, fase: 'cargando' };
        avisoActivo = aviso;
        const pinta = (estado, texto) => {
            aviso.fase = estado;
            aviso.el.dataset.estado = estado;
            aviso.el.textContent = texto;
            aviso.el.hidden = false;
        };
        const ocultaEn = ms => {
            aviso.timer = setTimeout(() => { if (avisoActivo === aviso) cancelaIndicador(); }, ms);
        };
        // La descarga del contorno autonómico no bloquea el primer aviso.
        // Si todo está ya en memoria, termina antes de pintar nada.
        let nombre = '', paso = '';
        const muestra = () => {
            if (avisoActivo !== aviso || aviso.fase !== 'cargando') return;
            const titulo = nombre ? T('Cargando transporte en {zona}…', {zona:nombre})
                                  : T('Cargando transporte de la zona…');
            pinta('cargando', titulo + (paso ? '\n' + paso : ''));
        };
        Promise.resolve().then(muestra);
        cargaLimites().then(d => {
            if (avisoActivo !== aviso) return;
            const region = comunidadEn(d, lat, lon);
            if (d && !region) { cancelaIndicador(); return; }
            if (!region) return;
            nombre = T(region);
            if (aviso.fase === 'aviso') error();
            else muestra();
        });
        let fallo = false;
        const error = () => pinta('aviso', nombre
            ? T(fallo ? 'No se pudieron cargar todos los datos de {zona}.'
                      : 'Sin datos de transporte para esta zona de {zona}.', {zona:nombre})
            : T(fallo ? 'No se pudieron cargar todos los datos.' : 'Sin datos de transporte en esta zona.'));
        const termina = (falloCarga, vacio) => {
            if (avisoActivo !== aviso) return;
            if (falloCarga || vacio) {
                fallo = falloCarga;
                error();
                ocultaEn(5000);
                return;
            }
            el.hidden = true;
            el.textContent = '';
            const lista = document.querySelector?.('#napZonaLista');
            if (!lista) { cancelaIndicador(); return; }
            aviso.el = lista;
            pinta('lista', nombre ? T('Transporte cargado · {zona}', {zona:nombre}) : T('Transporte cargado'));
            ocultaEn(1400);
        };
        termina.paso = texto => { paso = texto; muestra(); };
        return termina;
    }

    const regionesCompletas = new Set();
    // Se comparte la caché con la descarga manual, sin cambiar la región
    // elegida por la persona ni bloquear el primer pintado de la vista.
    async function completaComunidad(nombre, vigente, progreso) {
        const claves = clavesDeRegion(nombre);
        let ok = true;
        for (let i = 0; i < claves.length && vigente(); i += 4) {
            const lote = claves.slice(i, i + 4);
            await Promise.all(lote.map(async clave => {
                const filas = await cargaCelda(clave);
                if (!cargadas.has(clave)) ok = false;
                for (const id of new Set(filas.map(p => p[4]).filter(Boolean))) {
                    if (!vigente()) return;
                    if (!(await cargaHorario(id))) ok = false;
                }
            }));
            if (vigente()) progreso(i + lote.length, claves.length);
        }
        if (ok && vigente()) regionesCompletas.add(nombre);
        return ok;
    }

    async function aseguraViewport(bounds, zoom) {
        if (!bounds || zoom < 8) { cancelaIndicador('mapa'); window.RedNap?.invalida(true); return; }
        const red = window.RedNap;
        let turno = red?.turno();
        const centro = bounds.getCenter();
        cargaCuenca(centro.lat, centro.lng);
        let termina = !manifiesto && iniciaIndicador('mapa', centro.lat, centro.lng);
        if (!manifiesto) await cargaManifiesto();
        if (!manifiesto) { termina(true, false); return; }
        const grado = manifiesto.celda_grados || 0.2;
        const enCaja = clavesEnCaja(bounds.getSouth(), bounds.getNorth(),
                                   bounds.getWest(), bounds.getEast());
        const dist = clave => {
            const base = (manifiesto.celdas[clave] || {}).celda || clave;
            const [la, lo] = base.split('_').map(Number);
            return Math.abs((la + 0.5) * grado - centro.lat) +
                   Math.abs((lo + 0.5) * grado - centro.lng);
        };
        const claves = enCaja.filter(c => !cargadas.has(c))
            .sort((a, b) => dist(a) - dist(b))
            .slice(0, TOPE_CELDAS_VISTA);
        if (red && !red.vigente(turno)) return;
        const vigente = () => !red || red.vigente(turno);
        const zona = red && cargaLimites().then(d => d && comunidadEn(d, centro.lat, centro.lng));
        if (!termina && enCaja.length && !claves.length && !red) return;
        if (!termina && (claves.length || !enCaja.length)) termina = iniciaIndicador('mapa', centro.lat, centro.lng);
        // En tandas, no 24 peticiones de golpe contra el hosting estático.
        for (let i = 0; i < claves.length; i += 6) {
            if (claves.length > 1) termina.paso?.(T('Paradas') + ' · ' + i + '/' + claves.length);
            await Promise.all(claves.slice(i, i + 6).map(cargaCelda));
            if (!vigente()) return;
            window.Paradas?.pinta(false).catch(() => {});
        }
        let fallo = claves.some(c => !cargadas.has(c));
        if (red) {
            const region = await zona;
            if (!vigente()) return;
            if (!region || zoom < 11 || region === 'Cataluña' || !enCaja.length ||
                window.Capas?.verTransportes?.() === false) {
                red.invalida(true);
                turno = red.turno();
            }
            else {
                const progreso = (n, total) => {
                    if (!vigente()) return;
                    if (!termina) termina = iniciaIndicador('mapa', centro.lat, centro.lng);
                    termina.paso?.(T('Líneas y vehículos') + (total ? ' · ' + n + '/' + total : '…'));
                };
                try {
                    const ok = await red.actualiza(turno, bounds, zoom, region, progreso);
                    if (!vigente()) return;
                    if (!ok) fallo = true;
                } catch { fallo = true; }
            }
            const nombre = ({'Comunidad de Madrid':'Madrid', 'Región de Murcia':'Murcia'})[region] || region;
            if (nombre && !regionesCompletas.has(nombre) && clavesDeRegion(nombre).length) {
                if (!termina) termina = iniciaIndicador('mapa', centro.lat, centro.lng);
                const inicio = Date.now();
                const paso = (n, total) => termina.paso?.(T('Paradas y horarios') + ' · ' + n + '/' + total
                    + ' · ' + Math.floor((Date.now() - inicio) / 1000) + ' s');
                paso(0, clavesDeRegion(nombre).length);
                if (!await completaComunidad(nombre, vigente, paso)) fallo = true;
                if (!vigente()) return;
            }
        }
        if (termina) termina(fallo, !enCaja.length);
        // paradas.js pinta primero sus señales locales y al terminar añade
        // estas celdas sin reiniciar la descarga ni el aviso regional.
        if (claves.some(c => cargadas.has(c))) window.dispatchEvent(new CustomEvent('napcargado'));
    }

    async function aseguraZona(lat, lon, muestraIndicador = false) {
        cargaCuenca(lat, lon);
        let termina = !muestraIndicador ? () => {} : !manifiesto && iniciaIndicador('busqueda', lat, lon);
        if (!manifiesto) await cargaManifiesto();
        if (!manifiesto) { termina(true, false); return; }
        const enCaja = clavesEnCaja(lat - 0.02, lat + 0.02, lon - 0.03, lon + 0.03);
        // Una celda urbana puede ocupar varios ficheros. Sus trenes
        // no deben quedar detrás de los buses de las celdas vecinas.
        const grado = manifiesto.celda_grados || 0.2;
        const propia = Math.floor(lat / grado) + '_' + Math.floor(lon / grado);
        const local = c => (manifiesto.celdas[c].celda || c) === propia;
        const pendientes = enCaja.filter(c => !cargadas.has(c));
        const claves = pendientes.filter(local);
        claves.push(...pendientes.filter(c => !local(c)).slice(0, Math.max(0, 9 - claves.length)));
        if (!termina && enCaja.length && !claves.length) { cancelaIndicador(); return; }
        if (!termina) termina = iniciaIndicador('busqueda', lat, lon);
        await Promise.all(claves.map(cargaCelda));
        termina(claves.some(c => !cargadas.has(c)), !enCaja.length);
    }

    // --- paradas cargadas, en el objeto que entiende la app -----------------
    // v180 auditoría Altafulla-Tamarit: la estación NAP (route_type 2,
    // RENFE OPERADORA) se pintaba como parada de BUS porque todo el NAP
    // llevaba icono de bus, y duplicaba la estación propia a 96 m (la
    // rejilla de dedupe solo cubría ~55 m). En todo el compilado hay
    // 2.402 paradas rail/metro/tram y 146 mixtas: el icono sale del
    // route_type (incluidos extendidos 100-109 tren y 900-906 tram),
    // no de ser NAP. Bus real junto a una estación (operador de bus,
    // route_type 3/200/700) sigue siendo bus: no se borra.
    const ES_RAIL = { '0': 1, '1': 1, '2': 1, '5': 1, '6': 1, '7': 1, '12': 1,
                      '100': 1, '101': 1, '102': 1, '103': 1, '104': 1, '105': 1,
                      '106': 1, '107': 1, '108': 1, '109': 1,
                      '900': 1, '901': 1, '902': 1, '903': 1, '904': 1, '905': 1, '906': 1 };
    function modoIconoDe(x) {
        const modos = (x[7] || []).map(String);
        const ops = (x[6] || []).join(' ').toLowerCase();
        const lineas = x[5] || [];
        if (modos.includes('1')) return 'metro';
        if (modos.some(m => m === '0' || m.startsWith('90'))) return 'tram';
        if (modos.some(m => ES_RAIL[m])) return 'train';
        // Servicio ferroviario sustituido por bus: route_type 3 pero
        // operador Renfe/Rodalies y línea R/C. Es la estación, no una
        // parada de bus urbana (22+14 casos en el compilado).
        if (/renfe|rodalies/.test(ops) &&
            lineas.some(l => /^[RC]\d/i.test(String(l)) || /regional/i.test(String(l)))) return 'train';
        return 'nap';
    }
    // Tipo de vehículo de una salida, para que a bordo tu marca sea
    // ese vehículo (v201) y no una persona ni un bus genérico.
    function vehiculoDeLinea(linea, stop) {
        const tipo = String((linea || [])[5] || '');
        if (tipo === '1') return 'metro';
        if (tipo === '0' || tipo.startsWith('90')) return 'tram';
        if (ES_RAIL[tipo]) return 'tren';
        if (tipo === '4') return 'ferry';
        if (stop && stop.modoIcono && stop.modoIcono !== 'nap')
            return stop.modoIcono === 'train' ? 'tren' : stop.modoIcono;
        return 'bus';
    }
    function aParada(x) {
        const modos = x[7] || [];
        const modoIcono = modoIconoDe(x);
        return {
            type: 'nap', code: x[0], name: x[1], lat: x[2], lon: x[3],
            shard: x[4], lines: (x[5] || []).join(' '),
            operadores: x[6] || [], modos, modoIcono,
            // El tren se ve desde lejos; el bus interurbano, al acercar.
            desde: modoIcono === 'train' ? 11 : modoIcono === 'metro' ? 12
                : modoIcono === 'tram' ? 13 : 14
        };
    }
    /* Subfiltro por modo dentro de ES: el NAP no es «bus», trae tren,
       metro, tram y bus en el mismo fichero (route_type en x[7], ya
       compilado como `modos`). Fuera de Catalunya todo era un bloque
       infiltrable; ahora cada modo se apaga por su cuenta desde el panel
       de ES. Una parada mixta se ve si alguno de sus modos está encendido.
       Sin modos en el dato se clasifica por modoIcono, no se tira. */
    const LLAVE_MODOS = 'somhi_nap_modos_v1';
    const CATEGORIAS = ['tren', 'metro', 'tram', 'bus'];
    let modosOn = { tren: true, metro: true, tram: true, bus: true };
    try {
        const g = JSON.parse(localStorage.getItem(LLAVE_MODOS) || 'null');
        if (g) CATEGORIAS.forEach(k => { if (typeof g[k] === 'boolean') modosOn[k] = g[k]; });
    } catch { /* primera vez */ }
    function categoriasDe(s) {
        const modos = ((s && s.modos) || []).map(String);
        const out = new Set();
        modos.forEach(m => {
            if (m === '1') out.add('metro');
            else if (m === '0' || m.startsWith('90')) out.add('tram');
            else if (ES_RAIL[m]) out.add('tren');
            else out.add('bus');   // 3/200/700 y resto rodado; ferry incluido aquí
        });
        if (!out.size) {
            const i = s && s.modoIcono;
            out.add(i === 'train' ? 'tren' : i === 'metro' || i === 'tram' ? i : 'bus');
        }
        return [...out];
    }
    const modoVisible = s => categoriasDe(s).some(k => modosOn[k]);
    function setModo(k, v) {
        if (!CATEGORIAS.includes(k)) return;
        modosOn[k] = !!v;
        try { localStorage.setItem(LLAVE_MODOS, JSON.stringify(modosOn)); } catch { /* privado */ }
        // Mismo aviso que un cambio de capas: paradas repinta y nada resucita.
        if (window.dispatchEvent) window.dispatchEvent(new CustomEvent('capaschange', { detail: {} }));
    }

    // Las paradas urbanas no tienen horario NAP. Solo se incorporan al
    // explorar Cuenca, respetando la capa ES y su filtro de autobuses.
    const urbanas = new Map();
    function cargaCuenca(lat, lon) {
        if (!window.BusCuenca || urbanas.size || Math.abs(lat - 40.067) > .09 || Math.abs(lon + 2.137) > .1) return;
        const {paradas, lineas} = window.BusCuenca;
        for (const [linea, relacion, ids] of lineas) {
            for (const id of ids) {
                const code = 'cuenca:' + id;
                const [name, lat, lon] = paradas[id];
                if (!urbanas.has(code)) urbanas.set(code, {type:'nap', code, name, lat, lon,
                    operadores:['Líneas Urbanas Cuenca'], modos:['3'], modoIcono:'nap', desde:14, lines:''});
                const parada = urbanas.get(code);
                parada.lines = [...new Set([...(parada.lines.split(' ').filter(Boolean)), linea])].join(' ');
            }
        }
        versionCargadas++;
    }

    function rutasCuenca(stop) {
        if (!window.BusCuenca || !String(stop?.code).startsWith('cuenca:')) return null;
        const id = Number(stop.code.slice(7));
        const {paradas, lineas} = window.BusCuenca;
        if (!paradas[id]) return null;
        // Cabeceras comerciales del operador cuando el último andén
        // cartografiado lleva el nombre de la calle o del barrio.
        const terminal = {11312634:'C.C. Alcampo', 20162233:'Fuente del Oro'};
        return lineas.filter(([, , ids]) => ids.includes(id)).map(([line, ref, ids]) => ({
            line, dest: terminal[ref] || paradas[ids[ids.length - 1]][0],
            stops: ids.map(n => ({name:paradas[n][0], actual:n === id}))
        }));
    }

    function paradasCargadas() {
        const out = Array.from(urbanas.values(), s => ({...s}));
        const vistas = new Set();
        for (const paradas of cargadas.values()) {
            for (const x of paradas) {
                if (vistas.has(x[0])) continue;
                vistas.add(x[0]);
                out.push(aParada(x));
            }
        }
        return out;
    }

    // --- ficha: salidas desde el trozo de horarios --------------------------
    const fmtFecha = yyyymmdd => {
        const d = new Date(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1,
                           +yyyymmdd.slice(6, 8));
        // Con año si no es el actual: un horario caducado en 2024 no
        // puede leerse como si fuera de este diciembre.
        const opts = { weekday: 'short', day: 'numeric', month: 'short' };
        if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
        return d.toLocaleDateString(locale(), opts);
    };


    // v180 contraste: el GTFS de Renfe larga distancia trae fondo casi
    // blanco (F2F5F5) con texto blanco: Intercity/AVE/AVLO ilegibles en
    // Cuenca Fernando Zóbel. Regla general: servicio conocido manda con
    // su color de casa; color claro/gris/desaturado o contraste < 4.5
    // se sustituye por paleta saturada determinista por línea, y el
    // texto blanco o casi negro según luminancia. Nada gris sobre gris.
    const COLOR_SERVICIO = { AVE: '6C1D7A', AVLO: '8E24AA', AVANT: '00838F',
        INTERCITY: '0D47A1', 'MEDIA DISTANCIA': 'E65100', REGIONAL: 'EF6C00',
        'REGIONAL EXPRES': 'D84315', CERCANIAS: 'C62828', RODALIES: 'C62828',
        OUIGO: 'D81B60', TGV: 'D81B60', IRYO: 'B71C1C', ALVIA: '4527A0',
        EUROMED: '4527A0', TALGO: '37474F', TRENHOTEL: '283593' };
    const PALETA_LEGIBLE = ['0D47A1','6A1B9A','AD1457','00695C','E65100',
        '283593','006064','558B2F','4E342E','37474F','C62828','1565C0'];
    function luminancia(hex) {
        const c = [0,2,4].map(i => parseInt(hex.slice(i,i+2),16)/255)
            .map(v => v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055,2.4));
        return .2126*c[0] + .7152*c[1] + .0722*c[2];
    }
    function pastillaLegible(linea) {
        const nombre = String(linea[0] || '?').trim();
        const clave = nombre.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
        let fondo = COLOR_SERVICIO[clave] ||
            (/ouigo/i.test(linea[4]||'') ? COLOR_SERVICIO.OUIGO :
             /iryo/i.test(linea[4]||'') ? COLOR_SERVICIO.IRYO : null);
        if (!fondo) {
            fondo = String(linea[2] || '').replace('#','').toUpperCase();
            if (!/^[0-9A-F]{6}$/.test(fondo)) fondo = '';
            else {
                const r=parseInt(fondo.slice(0,2),16),g=parseInt(fondo.slice(2,4),16),b=parseInt(fondo.slice(4,6),16);
                const gris = Math.max(r,g,b)-Math.min(r,g,b) < 28;
                if (gris || luminancia(fondo) > .45) fondo = '';
            }
            if (!fondo) {
                let h = 0; for (const ch of clave) h = (h*31 + ch.charCodeAt(0)) >>> 0;
                fondo = PALETA_LEGIBLE[h % PALETA_LEGIBLE.length];
            }
        }
        const texto = luminancia(fondo) > .35 ? '11151A' : 'FFFFFF';
        return { color: '#' + fondo, textColor: '#' + texto };
    }
    async function salidas(stop, horizonteMin = 480) {
        if (rutasCuenca(stop)) return [];
        await cargaManifiesto();
        if (!manifiesto || !stop.shard) {
            // Favorita/reciente sin trozo guardado: se busca en las celdas
            // cargadas; si no está, no se inventa nada.
            const hit = paradasCargadas().find(p => p.code === stop.code);
            if (!hit) return conAviso([], T('Parada del NAP fuera de la zona cargada: acerca el mapa a su zona para ver sus horarios.'));
            stop = { ...stop, ...hit };
        }
        const datos = await cargaHorario(stop.shard);
        let grupos = datos && datos.stops && datos.stops[stop.code];
        if (!grupos) return conAviso([], T('Sin horarios compilados para esta parada.'));

        const ahora = new Date();
        const ahoraMin = ahora.getHours() * 60 + ahora.getMinutes();
        const claveDia = d => d.getFullYear() +
            String(d.getMonth() + 1).padStart(2, '0') +
            String(d.getDate()).padStart(2, '0');
        const hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
        const ayer = new Date(hoy.getTime() - 864e5);
        const dias = [
            { inicio: hoy, off: 0, activos: new Set((datos.dates || {})[claveDia(hoy)] || []) },
            { inicio: ayer, off: 1440, activos: new Set((datos.dates || {})[claveDia(ayer)] || []) }
        ];
        // v197: en una estación de tren cada salida es una tarjeta, como
        // el panel de Adif. Agrupar por línea+destino escondía trenes
        // reales (Altafulla 10:05/11:05/12:05 tras el de las 09:35).
        // El bus frecuente sigue agrupado: ahí manda «próximo por línea».
        // Favoritas guardadas por versiones anteriores no incluían los
        // modos. El propio horario conserva el route_type de cada línea.
        const modos = stop.modos?.length ? stop.modos : grupos.map(([li]) => datos.lines[li]?.[5]);
        const esTren = stop.modoIcono === 'train' || modos.map(String).some(m => ES_RAIL[m]);
        // Las compilaciones anteriores incluían también la llegada
        // final en el panel de salidas. No ofrecerla como transbordo.
        if (esTren) grupos = grupos.filter(([, hi, , , pi, k]) =>
            datos.terminales ? datos.terminales[pi] !== k :
                !(k > 0 && stop.name && norm(datos.heads?.[hi]) === norm(stop.name)));
        const encontradas = [];
        for (const [li, hi, svc, mins, pi, k] of grupos) {
            for (const dia of dias) {
                if (!dia.activos.has(svc)) continue;
                // v200: un tren salido hace minutos sigue en la ficha
                // como «en marcha» (Josep dentro del R15 10:05 a las
                // 10:12 en Torredembarra): si desaparece al salir, no
                // puede decirle a la app que va en él.
                const enHorizonte = mins
                    .filter(m => m - dia.off >= ahoraMin - (esTren ? 120 : 0) &&
                                 m - dia.off <= ahoraMin + horizonteMin);
                const proximas = esTren ? enHorizonte : enHorizonte.slice(0, 2);
                if (!proximas.length) continue;
                const linea = datos.lines[li] || [];
                (esTren ? proximas : proximas.slice(0, 1)).forEach((salidaMin, si) => {
                encontradas.push({
                    line: linea[0] || '?',
                    ...pastillaLegible(linea),
                    op: linea[4] || (stop.operadores || [])[0] || '',
                    dest: (datos.heads || [])[hi] || '',
                    mins: salidaMin - dia.off - ahoraMin,
                    enMarcha: salidaMin - dia.off < ahoraMin,
                    arriveAt: dia.inicio.getTime() + salidaMin * 60000,
                    sched: true,
                    next: !esTren && proximas[1] != null
                        ? T('Siguiente: {t}', { t: fmtMin(proximas[1]) }) : null,
                    occ: null,
                    itinKey: `nap:${linea[6] || linea[0]}:${hi}:${salidaMin}:${pi || ''}:${k || 0}`,
                    // v198: la salida lleva su patrón exacto y su posición
                    // en él. Sin esto, desplegarla caía en tramItinerary
                    // (el else de toggleItinerary) y salía «Línia no
                    // disponible» aunque el recorrido existiera.
                    itin: { mode: 'nap', line: linea[0] || '',
                            head: (datos.heads || [])[hi] || '', pi, k,
                            code: stop.code, name: stop.name,
                            lat: stop.lat, lon: stop.lon, salidaMin,
                            vehiculo: vehiculoDeLinea(linea, stop),
                            op: linea[4] || '' }
                });
                });
            }
        }
        // Una entrada por línea y destino: la que sale antes. Así una línea
        // repetida en dos conjuntos no duplica la ficha.
        const mejores = new Map();
        encontradas.sort((a, b) => a.arriveAt - b.arriveAt).forEach(d => {
            // Tren: solo se deduplica el mismo tren exacto repetido en
            // dos conjuntos (misma línea, destino y minuto).
            const k = esTren ? d.line + '|' + d.dest + '|' + d.arriveAt
                             : d.line + '|' + d.dest;
            if (!mejores.has(k)) mejores.set(k, d);
        });
        const todas = [...mejores.values()];
        let lista = todas;
        if (esTren) {
            // Futuros todos (tope 40); del pasado solo el último por
            // línea+destino, que es el tren que puede llevarte dentro.
            const pasadas = new Map();
            todas.filter(d => d.enMarcha).forEach(d => {
                const k = d.line + '|' + d.dest;
                if (!pasadas.has(k) || d.arriveAt > pasadas.get(k).arriveAt) pasadas.set(k, d);
            });
            lista = [...pasadas.values(),
                     ...todas.filter(d => !d.enMarcha).slice(0, 40)]
                .sort((a, b) => a.arriveAt - b.arriveAt);
        }
        if (lista.length) return lista;

        // Sin salidas hoy: decir cuándo es el próximo servicio real, o que
        // el horario caducó. Las fechas del trozo son las de verdad.
        const servicios = new Set(grupos.map(g => g[2]));
        const fechas = Object.entries(datos.dates || {})
            .filter(([, svcs]) => svcs.some(s => servicios.has(s)))
            .map(([f]) => f).sort();
        const hoyTxt = claveDia(hoy);
        const futura = fechas.find(f => f > hoyTxt);
        const ultima = fechas[fechas.length - 1];
        // Sin servicio hoy pero con horario compilado (caducado o futuro):
        // enseñar sus líneas y horas reales de la fecha más cercana, con
        // el aviso delante. Una ficha solo con «caducado» esconde qué
        // líneas pasan por la parada, que es justo lo que se viene a ver.
        const fechaRef = futura || (ultima && ultima < hoyTxt ? ultima : null);
        if (fechaRef) {
            const activosRef = new Set((datos.dates || {})[fechaRef] || []);
            const inicioRef = new Date(+fechaRef.slice(0, 4),
                +fechaRef.slice(4, 6) - 1, +fechaRef.slice(6, 8)).getTime();
            const deRef = [];
            for (const [li, hi, svc, mins, pi, k] of grupos) {
                if (!activosRef.has(svc) || !mins.length) continue;
                const linea = datos.lines[li] || [];
                (esTren ? mins : mins.slice(0, 1)).forEach(salidaMin => {
                deRef.push({
                    line: linea[0] || '?',
                    ...pastillaLegible(linea),
                    op: linea[4] || (stop.operadores || [])[0] || '',
                    dest: (datos.heads || [])[hi] || '',
                    mins: Math.round((inicioRef + salidaMin * 60000 - ahora.getTime()) / 60000),
                    arriveAt: inicioRef + salidaMin * 60000,
                    sched: true,
                    caducado: !futura,
                    next: !esTren && mins[1] != null
                        ? T('Siguiente: {t}', { t: fmtMin(mins[1]) }) : null,
                    occ: null,
                    itinKey: `nap:${linea[6] || linea[0]}:${hi}:${salidaMin}:${pi || ''}:${k || 0}`,
                    // v198: la salida lleva su patrón exacto y su posición
                    // en él. Sin esto, desplegarla caía en tramItinerary
                    // (el else de toggleItinerary) y salía «Línia no
                    // disponible» aunque el recorrido existiera.
                    itin: { mode: 'nap', line: linea[0] || '',
                            head: (datos.heads || [])[hi] || '', pi, k,
                            code: stop.code, name: stop.name,
                            lat: stop.lat, lon: stop.lon, salidaMin,
                            vehiculo: vehiculoDeLinea(linea, stop),
                            op: linea[4] || '' }
                });
                });
            }
            const porLinea = new Map();
            deRef.sort((a, b) => a.arriveAt - b.arriveAt).forEach(d => {
                const k = esTren ? d.line + '|' + d.dest + '|' + d.arriveAt
                                 : d.line + '|' + d.dest;
                if (!porLinea.has(k)) porLinea.set(k, d);
            });
            const aviso = futura
                ? T('Sin salidas hoy. Próximo servicio: {f}.', { f: fmtFecha(futura) })
                : T('Horario caducado el {f}: el operador no ha publicado uno nuevo en el NAP.',
                    { f: fmtFecha(ultima) });
            return conAviso([...porLinea.values()].slice(0, esTren ? 40 : undefined), aviso);
        }
        return conAviso([], T('Sin salidas previstas hoy en esta parada.'));
    }
    const fmtMin = m => String(Math.floor(m / 60) % 24).padStart(2, '0') +
        ':' + String(m % 60).padStart(2, '0');
    function conAviso(lista, aviso) { lista.aviso = aviso; return lista; }

    // Ficha y mapa comparten la misma descarga y validación de versión.
    async function patron(pi) {
        if (patrones.has(pi)) return patrones.get(pi);
        await cargaManifiesto();
        if (!manifiesto) return null;
        const clave = 'p/' + pi;
        if (!pidiendo.has(clave)) pidiendo.set(clave, descargaNap(conVersion(BASE + clave + '.json'))
            .then(r => r.ok ? r.json() : null)
            .then(pat => {
                if (!deEstaVersion(pat)) return null;
                if (patrones.size >= 300) patrones.delete(patrones.keys().next().value);
                patrones.set(pi, pat);
                return pat;
            }).catch(() => null).finally(() => pidiendo.delete(clave)));
        return pidiendo.get(clave);
    }

    // Recorrido exacto de una salida NAP: el patrón compilado de esa
    // expedición (p/<id>.json), desde esta parada hasta el final.
    async function itinerario(itin) {
        const completo = itin?.completo === true;
        if (!itin || !itin.pi) return null;   // datos anteriores a v198
        const pat = await patron(itin.pi);
        const nodos = (pat && pat.nodes) || [];
        if (nodos.length < 2) return null;
        let k = Number.isInteger(itin.k) ? itin.k : -1;
        if (!nodos[k] || nodos[k][0] !== itin.code) {
            k = nodos.findIndex(n => n[0] === itin.code);
        }
        if (k < 0 || k >= nodos.length - 1) return null;
        const inicio = completo ? 0 : k;
        return nodos.slice(inicio).map((n, j, arr) => ({
            code: n[0], name: n[1], lat: n[2], lon: n[3],
            hl: completo ? j === k : j === 0 || j === arr.length - 1,
            horaMin: Number.isFinite(itin.salidaMin) && Number.isFinite(n[4]) && Number.isFinite(nodos[k][4])
                ? itin.salidaMin + (n[4] - nodos[k][4]) : null
        }));
    }

    // --- búsqueda acotada y honesta -----------------------------------------
    function busca(q) {
        const n = norm(q);
        if (n.length < 3 || (!cargadas.size && !urbanas.size)) return [];
        const ambito = region
            ? T('NAP · zona de {r} y celdas cargadas', { r: region })
            : T('NAP · solo la zona cargada del mapa');
        return paradasCargadas()
            .filter(p => norm(p.name).includes(n))
            .sort((a, b) => (norm(a.name).startsWith(n) ? 0 : 1) -
                            (norm(b.name).startsWith(n) ? 0 : 1))
            .map(p => ({
                stop: p, name: p.name, icono: p.modoIcono === 'train' ? '🚆' : '🚌',
                detail: (p.code.startsWith('cuenca:') ? 'Líneas Urbanas Cuenca' : ambito) + (p.lines ? ' · ' + p.lines.split(' ').slice(0, 4).join(' ') : '')
            }));
    }

    // --- región opcional: precarga con tamaño previo -------------------------
    function clavesDeRegion(nombre) {
        const caja = REGIONES[nombre];
        if (!caja || !manifiesto) return [];
        // La caja de Castilla-La Mancha rodea Madrid: las celdas que el
        // manifiesto atribuye a otra comunidad no entran, aunque caigan
        // dentro de la caja. Las sin atribuir (feeds nacionales) sí.
        const zona = new Set(clavesEnCaja(...caja));
        return Object.keys(manifiesto.celdas).filter(clave => {
            const coms = manifiesto.celdas[clave].comunidades || [];
            return coms.length ? coms.includes(nombre) : zona.has(clave);
        });
    }
    function resumenRegion(nombre) {
        const claves = clavesDeRegion(nombre);
        const paradas = claves.reduce((a, c) => a + (manifiesto.celdas[c].n || 0), 0);
        return { claves, paradas, bytes: paradas * BYTES_POR_PARADA };
    }
    const fmtBytes = b => b >= 1e6 ? '≈' + (b / 1e6).toFixed(1).replace('.', ',') + ' MB'
                                    : '≈' + Math.round(b / 1e3) + ' KB';

    async function precargaRegion(nombre, alProgreso) {
        await cargaManifiesto();
        if (!manifiesto) return false;
        const { claves } = resumenRegion(nombre);
        let hechas = 0;
        for (let i = 0; i < claves.length; i += 6) {
            const tanda = claves.slice(i, i + 6);
            await Promise.all(tanda.map(async clave => {
                const paradas = await cargaCelda(clave);
                // Y sus horarios: precargar solo las paradas dejaría la
                // ficha muda sin cobertura, que es justo para lo que es.
                const trozos = [...new Set(paradas.map(p => p[4]))];
                await Promise.all(trozos.map(cargaHorario));
                hechas++;
                if (alProgreso) alProgreso(hechas, claves.length);
            }));
        }
        region = nombre;
        regionElegida = nombre;
        try {
            localStorage.setItem(LLAVE_REGION, nombre);
            localStorage.setItem(LLAVE_REGION_ELEGIDA, nombre);
        } catch { /* privado */ }
        window.dispatchEvent(new CustomEvent('napcargado'));
        if (window.Paradas && window.Paradas.refresca) window.Paradas.refresca();
        return true;
    }
    function olvidaRegion() {
        region = null;
        regionElegida = '';
        try {
            localStorage.removeItem(LLAVE_REGION);
            localStorage.setItem(LLAVE_REGION_ELEGIDA, '');
        } catch { /* privado */ }
    }

    // Panel del botón de capas «España» (v176): compacto y legible.
    // Antes: select truncado («Automàtica (la zona que mi…»), texto gris
    // flojo, panel enorme y sin cierre. Ahora opciones cortas (solo el
    // nombre), el detalle (paradas · peso) debajo en texto oscuro, título
    // claro, interruptor con estado y ✕. Català per defecte vía T().
    async function pintaPanel(panel, refresca, cierra) {
        panel.classList.add('nap-caja');
        panel.innerHTML = `<div class="nap-panel"><p class="nap-detalle">…</p></div>`;
        await cargaManifiesto();
        if (!document.body.contains(panel)) return;
        const encendida = !window.Capas || window.Capas.on('nap');
        /* v245: sin índice, el panel decía «0 paradas en toda España» y
         * ofrecía precargar una región de «0 paradas · ≈0 KB». Era mentira
         * del mismo tipo que la de los vehículos: no es que no haya paradas,
         * es que no se ha podido leer el índice (sin red, el fichero aún no
         * publicado, o la copia local de desarrollo sin nap/). Se dice lo
         * que pasa y se ofrece reintentar, que es lo único que sirve. */
        if (!manifiesto) {
            panel.innerHTML =
                `<div class="nap-panel">` +
                `<div class="nap-cab"><strong>${esc(T('Busos de toda España · NAP'))}</strong>` +
                `<button type="button" class="nap-cerrar" data-nap-cerrar aria-label="${esc(T('Cerrar'))}" title="${esc(T('Cerrar'))}">✕</button></div>` +
                `<p class="nap-detalle">${esc(T('No se ha podido descargar el manifiesto del NAP.'))}</p>` +
                `<button type="button" class="nap-precarga" data-nap-reintentar>${esc(T('Reintentar'))}</button>` +
                `</div>`;
            panel.querySelector('[data-nap-cerrar]').addEventListener('click', () => {
                if (cierra) cierra(); else panel.remove();
            });
            panel.querySelector('[data-nap-reintentar]').addEventListener('click', async e => {
                const b = e.currentTarget;
                b.disabled = true;
                b.textContent = T('Cargando…');
                manifiestoReq = null;            // que vuelva a pedirlo de verdad
                await cargaManifiesto();
                if (document.body.contains(panel)) pintaPanel(panel, refresca, cierra);
            });
            return;
        }
        const total = manifiesto.paradas;
        const opciones = [`<option value=""${regionElegida === '' ? ' selected' : ''}>` + esc(T('Automática')) + '</option>']
            .concat(Object.keys(REGIONES).sort().map(nombre =>
                `<option value="${esc(nombre)}"${nombre === regionElegida ? ' selected' : ''}>${esc(nombre)}</option>`
            )).join('');
        panel.innerHTML =
            `<div class="nap-panel">` +
            `<div class="nap-cab"><strong>${esc(T('Busos de toda España · NAP'))}</strong>` +
            `<button type="button" class="nap-cerrar" data-nap-cerrar aria-label="${esc(T('Cerrar'))}" title="${esc(T('Cerrar'))}">✕</button></div>` +
            `<p class="nap-cifra"><b>${esc(total.toLocaleString(locale()))}</b> ${esc(T('paradas en toda España'))}</p>` +
            `<p class="nap-sub">${esc(T('Solo se baja la zona que miras.'))}</p>` +
            `<button type="button" class="nap-toggle${encendida ? ' on' : ''}" data-nap-toggle aria-pressed="${encendida}">` +
            `<i aria-hidden="true"></i>${esc(T(encendida ? 'Activado · apagar' : 'Apagado · activar'))}</button>` +
            `<div class="nap-modos" role="group" aria-label="${esc(T('Qué ver del NAP'))}">` +
            [['tren', 'Tren'], ['metro', 'Metro'], ['tram', 'Tram'], ['bus', 'Bus']].map(([k, n]) =>
                `<button type="button" class="nap-modo${modosOn[k] ? ' on' : ''}" data-nap-modo="${k}" aria-pressed="${!!modosOn[k]}">${esc(T(n))}</button>`).join('') +
            `</div>` +
            `<label class="nap-etiqueta" for="napRegion">${esc(T('Región sin conexión'))}</label>` +
            `<select id="napRegion" class="nap-select" data-nap-region>${opciones}</select>` +
            `<p class="nap-detalle" data-nap-detalle></p>` +
            `<button type="button" class="nap-precarga" data-nap-precarga hidden></button>` +
            `</div>`;
        panel.querySelectorAll('[data-nap-modo]').forEach(bm => bm.addEventListener('click', () => {
            setModo(bm.dataset.napModo, !modosOn[bm.dataset.napModo]);
            bm.classList.toggle('on', modosOn[bm.dataset.napModo]);
            bm.setAttribute('aria-pressed', String(!!modosOn[bm.dataset.napModo]));
        }));
        const select = panel.querySelector('[data-nap-region]');
        const boton = panel.querySelector('[data-nap-precarga]');
        const detalle = panel.querySelector('[data-nap-detalle]');
        select.value = regionElegida || '';
        const pintaBoton = () => {
            const nombre = select.value;
            if (!nombre) {
                boton.hidden = true;
                detalle.textContent = T('La búsqueda cubre solo las zonas ya cargadas del mapa.');
                return;
            }
            const r = resumenRegion(nombre);
            detalle.textContent = `${r.paradas.toLocaleString(locale())} ${T('paradas')} · ${fmtBytes(r.bytes)}` +
                (SIN_FUENTE[nombre] ? ' — ' + T(SIN_FUENTE[nombre]) : '');
            boton.hidden = false;
            boton.disabled = nombre === region;
            boton.textContent = nombre === region
                ? T('✓ {r} precargada', { r: nombre })
                : T('Precargar {r}', { r: nombre });
        };
        pintaBoton();
        panel.querySelector('[data-nap-cerrar]').addEventListener('click', () => {
            if (cierra) cierra(); else panel.remove();
        });
        panel.querySelector('[data-nap-toggle]').addEventListener('click', () => {
            if (window.Capas) window.Capas.set('nap', !encendida);
            refresca();
        });
        select.addEventListener('change', () => {
            // v180: elegir persiste al cerrar/reabrir y al recargar, aunque
            // todavía no se pulse «Precarrega». Nada repinta el panel aquí:
            // recrear el DOM con el desplegable abierto lo cerraba.
            regionElegida = select.value || '';
            try { localStorage.setItem(LLAVE_REGION_ELEGIDA, regionElegida); } catch { /* privado */ }
            pintaBoton();
        });
        boton.addEventListener('click', async () => {
            const nombre = select.value;
            if (!nombre || nombre === region) return;
            boton.disabled = true;
            const ok = await precargaRegion(nombre, (hechas, todas) => {
                boton.textContent = T('Precargando {r}… {a}/{b}', { r: nombre, a: hechas, b: todas });
            });
            // v245: el aviso iba ANTES de pintaBoton(), que repinta el
            // detalle y por tanto lo borraba en el acto: al pulsar, el
            // botón no hacía nada visible, ni siquiera cuando fallaba.
            pintaBoton();
            if (!ok) detalle.textContent = T('No se ha podido descargar el manifiesto del NAP.');
        });
    }

    window.Nap = {
        cargaHorario, patron, pastillaLegible, vehiculoDeLinea,
        aseguraViewport, aseguraZona, rutasCuenca, cancelaIndicador, paradasCargadas, salidas, itinerario, busca, pintaPanel,
        precargaRegion, olvidaRegion, resumenRegion, cargaManifiesto,
        get region() { return region; },
        get regionElegida() { return regionElegida; },
        get versionCargadas() { return versionCargadas; },
        modoVisible, categoriasDe, setModo,
        get modosOn() { return { ...modosOn }; },
        get filtroModos() { return CATEGORIAS.map(k => modosOn[k] ? 1 : 0).join(''); },
        get cuantasCargadas() { return cargadas.size; }
    };
})();
