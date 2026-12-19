// Relé de Som-hi! — Cloudflare Worker (gratis hasta 100.000 peticiones/día)
//
// Por qué existe: la app es una web estática y hay fuentes que un navegador no
// puede leer directamente o cuyas credenciales conviene proteger.
//   · API de AMB (tiempo real del bus metropolitano): el preflight da CORS pero
//     la respuesta del GET no lleva la cabecera, así que el navegador la bloquea.
//     Además necesita la clave, que vive aquí como secreto (AMB_API_KEY).
//   · API de TMB (opcional, /tmb/v1/…): permite usar TMB_APP_ID y TMB_APP_KEY
//     guardados como secretos del worker y compartir caché entre usuarios.
//   · Ficheros GTFS-RT de AMB, open data del TRAM y horarios de Renfe: sin CORS.
//
// Rutas:
//   GET  /amb/stops/{código}/realtimes  → próximos buses de una parada de AMB
//   GET  /amb/disruptions?lang=es       → título y texto de cada aviso, por id
//   GET  /amb/stops/{código}            → qué hay en esa parada (marquesina, poste…)
//   GET  /tmb/v1/{ruta}                 → pasarela autenticada y cacheada a api.tmb.cat
//   GET  /renfe/flota?bbox=S,W,N,E      → dónde está ahora cada tren de Renfe
//   GET  /nap/rt/{conjunto}             → GTFS-RT del NAP decodificado a JSON
//   GET  /?url={https://…}              → pasarela GET a un host de la lista
//   POST /?url={https://…}              → pasarela POST limitada (horarios de Renfe)
//
// Despliegue: ver relay/README.md

import NAP_RT from './nap-rt.js';

const AMB_API = 'https://api.ambmobilitat.cat/v1';
const NAP_API = 'https://nap.transportes.gob.es/api';
const TMB_API = 'https://api.tmb.cat';
const MAX_POST_BYTES = 64 * 1024; // 64 KB sobran para consultas de horarios de Renfe

// Quién puede usar el relé desde un navegador. Sin esta lista cualquier web
// podría gastar la cuota de las claves.
const ORIGENES = [
    /^https:\/\/mr-d0nut\.github\.io$/i,
    /^http:\/\/localhost(:\d+)?$/,
    /^http:\/\/127\.0\.0\.1(:\d+)?$/
];

// A dónde se puede ir por la pasarela: solo lo que usa la app, para que esto
// no sea un proxy abierto.
const HOSTS = new Set([
    'www.ambmobilitat.cat',
    'opendata.tram.cat',
    'horarios.renfe.com',
    'gtfsrt.renfe.com',
    'tiempo-real.renfe.com'
]);

const TTL = {
    realtimes: 15, paso: 20, avisos: 900, parada: 86400, flota: 20,
    tmbVivo: 15, tmbPlan: 30, tmbRed: 3600, napRt: 20
}; // segundos

// Edad MÁXIMA de una copia servida con el origen caído (stale-if-error),
// por tipo de dato. Sin esto, un isolate longevo servía el último dato
// válido para siempre: llegadas de hace horas con un 200 encima. Lo vivo
// aguanta 3 min (declarado obsoleto, las horas absolutas aún sirven y el
// cliente degrada); la flota de Renfe, los 30 min que el cliente conserva
// un tren declarado obsoleto, ni uno más; avisos y red, que cambian
// despacio, horas/días. Pasado el tope se devuelve el error del origen:
// el cliente cae a horario compilado, que es la verdad disponible.
const STALE_MAX = {
    vivo: 180, planner: 180, napRt: 300, flota: 1800,
    avisos: 6 * 3600, red: 7 * 86400, parada: 30 * 86400
}; // segundos desde que se guardó la copia

// Tope de paradas por petición agrupada (/tmb/vivo). Barcelona entera en
// pantalla son ~30; 60 deja margen de sobra y pone techo al trabajo que
// una sola petición puede encargarle al relé.
const TOPE_VIVO = 60;

const ESPERA_UPSTREAM = 8000;
// Ningún upstream puede colgar el relé: aborta a los 8 s y cacheado()
// sirve el último dato válido marcado como obsoleto si lo hay.
function fetchConTimeout(url, opciones) {
    const opts = { ...(opciones || {}) };
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
        opts.signal = AbortSignal.timeout(ESPERA_UPSTREAM);
    }
    return fetch(url, opts);
}

// Rate limit por IP y ventana de un minuto. Es por isolate de Cloudflare
// (no global perfecto), pero corta el abuso trivial desde curl que el
// control de Origin no puede ver.
const LIMITE_MINUTO = 240;
const CUBOS = new Map();
function superaLimite(request) {
    const ip = request.headers.get('CF-Connecting-IP')
        || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
        || 'sin-ip';
    const ventana = Math.floor(Date.now() / 60000);
    const clave = ip + ':' + ventana;
    const n = (CUBOS.get(clave) || 0) + 1;
    CUBOS.set(clave, n);
    if (CUBOS.size > 2000) {
        for (const k of CUBOS.keys()) if (!k.endsWith(':' + ventana)) CUBOS.delete(k);
    }
    return n > LIMITE_MINUTO;
}

function esOrigenPermitido(origen) {
    return !!origen && ORIGENES.some(r => r.test(origen));
}

function cabecerasCors(origen) {
    const ok = esOrigenPermitido(origen);
    return {
        'Access-Control-Allow-Origin': ok ? origen : 'https://mr-d0nut.github.io',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        // Sin exponerlas, el navegador esconde las cabeceras de frescura
        // al JS de otro origen y el cliente no puede saber que es stale.
        'Access-Control-Expose-Headers': 'X-Transport-Stale, X-Transport-Age',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
    };
}

// Comparación en tiempo constante: una clave compartida no se compara con ===,
// que sale antes en el primer byte distinto y filtra la clave a quien mida.
function mismaClave(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let dif = 0;
    for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return dif === 0;
}

function json(obj, status, cors) {
    return new Response(JSON.stringify(obj), {
        status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
    });
}

const UTF8_DECODER = new TextDecoder();

// Lee el cuerpo de un POST con tope estricto de memoria para evitar abusos/OOM
async function leerCuerpoLimitado(request, maxBytes) {
    const decl = parseInt(request.headers.get('Content-Length') || '0', 10);
    if (decl > maxBytes) return null;
    if (!request.body) return '';
    const reader = request.body.getReader();
    const trozos = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            try { await reader.cancel(); } catch {}
            return null;
        }
        trozos.push(value);
    }
    const unido = new Uint8Array(total);
    let off = 0;
    for (const t of trozos) { unido.set(t, off); off += t.byteLength; }
    return UTF8_DECODER.decode(unido);
}

// Caché en memoria del propio worker: con varios usuarios mirando la misma
// parada, el origen recibe una petición cada 15 s y no una por persona.
// Acotada por entradas y por bytes (el isolate de Cloudflare tiene 128 MB).
const MEM = new Map();
const MAX_MEM_ENTRIES = 600;
const MAX_MEM_BYTES = 24 * 1024 * 1024;
const MAX_CACHE_ENTRY_BYTES = 6 * 1024 * 1024;
let memBytes = 0;
function memDelete(clave) {
    const prev = MEM.get(clave);
    if (prev) {
        memBytes = Math.max(0, memBytes - (prev.cuerpo ? prev.cuerpo.byteLength : 0));
        MEM.delete(clave);
    }
}
function memSet(clave, entrada) {
    const tam = entrada.cuerpo ? entrada.cuerpo.byteLength : 0;
    if (tam > MAX_CACHE_ENTRY_BYTES) return;
    memDelete(clave);
    MEM.set(clave, entrada);
    memBytes += tam;
    while (MEM.size > MAX_MEM_ENTRIES || memBytes > MAX_MEM_BYTES) {
        const primera = MEM.keys().next().value;
        if (primera === undefined) break;
        memDelete(primera);
    }
}
// Toda respuesta que sale de la caché dice su edad y si es stale: fresco
// dentro de TTL también (edad > 0), porque un «llega en 300 s» relativo
// guardado hace 15 s ya no son 300 s y el cliente lo corrige con esto.
function respuestaCache(hit, obsoleto) {
    const edad = Math.max(0, Math.floor((Date.now() - hit.guardadoEn) / 1000));
    return new Response(hit.cuerpo, {
        status: hit.status || 200,
        headers: { ...hit.cabeceras,
                   'X-Transport-Stale': obsoleto ? '1' : '0',
                   'X-Transport-Age': String(edad) }
    });
}
// NOTA: no se comparte la Promise en vuelo (EN_CURSO) entre peticiones porque
// en Cloudflare Workers esperar el fetch() iniciado por otra petición provoca
// «Cannot perform I/O on behalf of a different request».
async function cacheado(clave, ttl, producir, maxStale) {
    const tope = (maxStale == null ? STALE_MAX.vivo : maxStale) * 1000;
    const hit = MEM.get(clave);
    if (hit && hit.exp > Date.now()) return respuestaCache(hit, false);
    // Stale solo si la copia aún está dentro de su edad máxima; si no, se
    // tira para que no resucite en el siguiente fallo.
    const staleValido = () => {
        if (hit && Date.now() - hit.guardadoEn <= tope) return respuestaCache(hit, true);
        if (hit) memDelete(clave);
        return null;
    };
    try {
        const res = await producir();
        const cuerpo = await res.arrayBuffer();
        const cabeceras = { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' };
        if (res.ok) {
            const ahora = Date.now();
            const entrada = { exp: ahora + ttl * 1000, guardadoEn: ahora,
                              status: res.status, cabeceras, cuerpo };
            memSet(clave, entrada);
            return respuestaCache(entrada, false);
        }
        // Stale-if-error: mejor el último dato válido, marcado y dentro
        // de edad, que un 502. Demasiado viejo: manda el error.
        if (res.status >= 500) {
            const stale = staleValido();
            if (stale) return stale;
        }
        return new Response(cuerpo, { status: res.status, headers: cabeceras });
    } catch (e) {
        const stale = staleValido();
        if (stale) return stale;
        throw e;
    }
}

async function ambRealtimes(codigo, env) {
    const r = await fetchConTimeout(`${AMB_API}/stops/${codigo}/realtimes`, {
        headers: { 'x-api-key': env.AMB_API_KEY, 'Accept': 'application/json' }
    });
    // 204: la parada no tiene buses previstos ahora mismo
    if (r.status === 204) {
        return new Response('{"times":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return r;
}

const sinHtml = s => String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&([a-z]+|#\d+);/gi, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e] || m))
    .replace(/\s+/g, ' ').trim();

async function ambDisruptions(idioma, env) {
    const r = await fetchConTimeout(`${AMB_API}/disruptions?language=${idioma}`, {
        headers: { 'x-api-key': env.AMB_API_KEY, 'Accept': 'application/json' }
    });
    if (!r.ok) return r;
    const d = await r.json();
    const lista = (((d._embedded || {}).disruptions) || []).map(x => ({
        id: String(x.id || ''),
        t: sinHtml(x.title).slice(0, 160),
        d: sinHtml(x.description).slice(0, 600)
    })).filter(x => x.id);
    return new Response(JSON.stringify(lista), {
        status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
}

async function ambParada(codigo, env) {
    const r = await fetchConTimeout(`${AMB_API}/stops/${codigo}`, {
        headers: { 'x-api-key': env.AMB_API_KEY, 'Accept': 'application/json' }
    });
    if (!r.ok) return r;
    const d = (await r.json()).document || {};
    return new Response(JSON.stringify({
        code: d.codAMB || String(codigo), name: d.name || '', furniture: d.furniture || '',
        address: d.address || '', lines: d.lines || '', status: d.status || ''
    }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

async function tmbProxy(subpath, searchParams, env) {
    const destino = new URL(`${TMB_API}/${subpath}`);
    for (const [k, v] of searchParams.entries()) {
        if (k !== 'app_id' && k !== 'app_key') destino.searchParams.append(k, v);
    }
    destino.searchParams.set('app_id', env.TMB_APP_ID);
    destino.searchParams.set('app_key', env.TMB_APP_KEY);
    const ttl = subpath.startsWith('v1/transit/') ? TTL.tmbRed
        : subpath.startsWith('v1/planner/') ? TTL.tmbPlan : TTL.tmbVivo;
    const maxStale = subpath.startsWith('v1/transit/') ? STALE_MAX.red
        : subpath.startsWith('v1/planner/') ? STALE_MAX.planner
        : subpath.startsWith('v1/alerts/') ? STALE_MAX.avisos : STALE_MAX.vivo;
    const claveCache = `tmb:${subpath}?${[...searchParams.entries()]
        .filter(([k]) => k !== 'app_id' && k !== 'app_key')
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
    return cacheado(claveCache, ttl, () => fetchConTimeout(destino.href, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'transport-bcn-relay/1.0' }
    }), maxStale);
}

const FLOTA_URL = 'https://tiempo-real.renfe.com/renfe-visor/flota.json';
let flotaMem = { exp: 0, trenes: [], hora: '', guardadaEn: 0 };
// v215: si fechaActualizacion no avanza entre sondeos, la fuente está
// congelada aunque responda 200: se marca obsoleta pasado 90 s con la
// misma hora, para que el cliente no pinte fantasmas como GPS fresco.
let flotaHoraVista = { hora: '', desde: 0 };

// Edad del DATO, no de la última descarga: si el visor responde 200 con
// la misma fechaActualizacion, el dato nació cuando esa hora se vio por
// primera vez (como tarde), aunque se haya re-descargado hace 20 s.
function edadFlotaMs(f) {
    if (!f.guardadaEn) return Infinity;
    const desde = flotaHoraVista.hora === f.hora && flotaHoraVista.desde
        ? Math.min(f.guardadaEn, flotaHoraVista.desde) : f.guardadaEn;
    return Math.max(0, Date.now() - desde);
}

async function flotaRenfe() {
    if (flotaMem.exp > Date.now()) return flotaMem;
    let d;
    try {
        const r = await fetchConTimeout(FLOTA_URL, { headers: { 'User-Agent': 'transport-bcn-relay/1.0' } });
        if (!r.ok) throw new Error('visor de Renfe: ' + r.status);
        d = await r.json();
    } catch (e) {
        // Última flota válida marcada obsoleta: el cliente la trata como
        // dato viejo (sus iconos envejecen) en vez de fingir frescura.
        // Pero con tope: antes cada fallo re-extendía la copia 20 s más y
        // una flota de ayer seguía saliendo con 200. Pasados los 30 min
        // que el cliente conserva un tren obsoleto, manda el error y el
        // cliente se queda con su última lectura declarada hasta que
        // ella misma caduque; no se inventan trenes ni se vacía de golpe
        // una flota aún plausible.
        if (flotaMem.trenes.length && edadFlotaMs(flotaMem) <= STALE_MAX.flota * 1000) {
            flotaMem = { ...flotaMem, exp: Date.now() + TTL.flota * 1000, obsoleto: true };
            return flotaMem;
        }
        flotaMem = { exp: 0, trenes: [], hora: '', guardadaEn: 0 };
        throw e;
    }
    const vistos = new Set();
    const trenes = (Array.isArray(d.trenes) ? d.trenes : [])
        .filter(t => {
            const id = String(t.codTren || t.tripId || '').trim();
            const lat = +t.latitud, lon = +t.longitud;
            if (!id || vistos.has(id)) return false;
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
            if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || (lat === 0 && lon === 0)) return false;
            vistos.add(id);
            return true;
        })
        .map(t => {
            const retraso = parseInt(t.retrasoMin, 10);
            return {
                id: String(t.codTren || t.tripId || '').trim(),
                l: String(t.codLinea || ''),
                lat: +(+t.latitud).toFixed(5),
                lon: +(+t.longitud).toFixed(5),
                r: Number.isFinite(retraso) ? retraso : null,
                act: String(t.codEstAct || ''),
                sig: String(t.codEstSig || ''),
                eta: t.horaLlegadaSigEst || '',
                dst: String(t.codEstDest || ''),
                via: String(t.nextVia || t.via || ''),
                acc: !!t.accesible
            };
        });
    const hora = d.fechaActualizacion || '';
    if (hora !== flotaHoraVista.hora || !flotaHoraVista.desde) {
        flotaHoraVista = { hora, desde: Date.now() };
    }
    const congelada = !hora || Date.now() - flotaHoraVista.desde > 90000;
    // Congelada (o sin hora) más allá del tope: un 200 del visor no la
    // rejuvenece.
    if (Date.now() - flotaHoraVista.desde > STALE_MAX.flota * 1000) {
        flotaMem = { exp: 0, trenes: [], hora: '', guardadaEn: 0 };
        throw new Error('flota de Renfe congelada más de ' + STALE_MAX.flota + ' s');
    }
    flotaMem = { exp: Date.now() + TTL.flota * 1000, trenes, hora,
                 guardadaEn: Date.now(), obsoleto: congelada };
    return flotaMem;
}

function bboxValido(bbox) {
    if (!bbox) return true;
    const p = String(bbox).split(',').map(Number);
    if (p.length !== 4 || p.some(x => !Number.isFinite(x))) return false;
    const [s, o, n, e] = p;
    return s >= -90 && n <= 90 && o >= -180 && e <= 180 && s <= n && o <= e;
}
function recortaBbox(trenes, bbox) {
    if (!bbox) return trenes;
    const [s, o, n, e] = String(bbox).split(',').map(Number);
    return trenes.filter(t => t.lat >= s && t.lat <= n && t.lon >= o && t.lon <= e);
}

// ===========================================================================
// GTFS-RT del NAP (Punto de Acceso Nacional) → JSON compacto
// ---------------------------------------------------------------------------
// El manifiesto del NAP (nap-catalog.json) trae 86 ficheros GTFS-RT en 36
// conjuntos y 67 SIRI en 28, pero no dice qué es cada fichero: no distingue
// VehiclePositions de TripUpdates ni de Alerts (1, 2 o 3 ficheros por
// conjunto, todos «GTFS RT»). Por eso aquí se descargan TODOS los ficheros
// RT del conjunto, se decodifica cada uno y se fusiona por tipo de entidad:
// el que traiga posiciones aporta vehículos, el de viajes aporta retrasos y
// el de avisos, alertas. Si un fichero falla y otro responde, se sirve lo
// que haya y se cuenta el fallo en `errores`; solo si fallan todos se
// devuelve error (y cacheado() sirve el último dato válido, marcado).
//
// La allowlist es la tabla generada relay/nap-rt.json (scripts/
// nap_rt_table.py): solo se piden los ficheros de esos 36 conjuntos, nunca
// una URL que mande el cliente. La clave del NAP vive como secreto del
// worker (NAP_API_KEY, la sube el workflow relay.yml igual que AMB_API_KEY)
// y solo viaja a nap.transportes.gob.es: el enlace temporal que devuelve
// downloadLink apunta al operador y se pide SIN la clave, para no regalarla
// a cada host de la lista.
//
// El decodificador protobuf es propio y mínimo a propósito: el worker no
// tiene dependencias y GTFS-RT usa un puñado de mensajes (FeedMessage,
// VehiclePosition, TripUpdate, Alert). Lee el formato wire genérico y
// extrae solo los campos que la app pinta; lo desconocido se salta. También
// acepta la variante JSON de GTFS-RT, que algunos operadores publican en
// vez del protobuf.
// ===========================================================================

const NAP_CONJUNTOS = new Map((NAP_RT.conjuntos || []).map(c => [String(c.id), c]));
const MAX_FEED_BYTES = 16 * 1024 * 1024;
const MAX_ENTIDADES = 20000;
const MAX_VEHICULOS = 6000;
const MAX_VIAJES = 4000;
const MAX_PARADAS_VIAJE = 24;
const MAX_ALERTAS = 60;

// --- lector wire de protobuf ------------------------------------------------
// Cada campo: { n: número, w: wire type, v: BigInt | Uint8Array | bits }.
// Todo lo que se salga del buffer es un error, no un dato a medias: un feed
// corrupto debe fallar entero y dejar que stale-if-error haga su trabajo.
function camposProto(bytes) {
    const campos = [];
    let pos = 0;
    const varint = () => {
        let valor = 0n, desplazamiento = 0n;
        for (let i = 0; i < 10; i++) {
            if (pos >= bytes.length) throw new Error('protobuf truncado');
            const b = bytes[pos++];
            valor |= BigInt(b & 0x7f) << desplazamiento;
            if (!(b & 0x80)) return valor;
            desplazamiento += 7n;
        }
        throw new Error('varint demasiado largo');
    };
    while (pos < bytes.length) {
        const clave = varint();
        const n = Number(clave >> 3n), w = Number(clave & 7n);
        if (!n) throw new Error('campo protobuf 0');
        if (w === 0) {
            campos.push({ n, w, v: varint() });
        } else if (w === 2) {
            const len = Number(varint());
            if (len < 0 || pos + len > bytes.length) throw new Error('protobuf truncado');
            campos.push({ n, w, v: bytes.subarray(pos, pos + len) });
            pos += len;
        } else if (w === 5 || w === 1) {
            const len = w === 5 ? 4 : 8;
            if (pos + len > bytes.length) throw new Error('protobuf truncado');
            campos.push({ n, w, v: bytes.subarray(pos, pos + len) });
            pos += len;
        } else {
            // Grupos (3/4, obsoletos) y wire types imposibles: no es GTFS-RT.
            throw new Error('wire type no soportado: ' + w);
        }
        if (campos.length > 400000) throw new Error('demasiados campos protobuf');
    }
    return campos;
}
const deCampo = (campos, n) => campos.filter(c => c.n === n);
const primero = (campos, n) => campos.find(c => c.n === n) || null;
const textoProto = c => (c && c.w === 2 ? UTF8_DECODER.decode(c.v) : '');
const enteroProto = c => (c && c.w === 0 ? Number(c.v) : null);
// delay y compañía son int32: en el wire vienen con extensión de signo a 64 bits.
const conSignoProto = c => (c && c.w === 0 ? Number(BigInt.asIntN(64, c.v)) : null);
function flotanteProto(c) {
    if (!c) return null;
    const dv = new DataView(c.v.buffer, c.v.byteOffset, c.v.byteLength);
    if (c.w === 5) return dv.getFloat32(0, true);
    if (c.w === 1) return dv.getFloat64(0, true);
    return null;
}
const coordOk = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon)
    && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat === 0 && lon === 0);
const redondea = (x, decimales) => {
    const f = 10 ** decimales;
    return Math.round(x * f) / f;
};
// Los IDs del NAP se prefijan con el conjunto, igual que en el build de
// celdas (build_nap.py): «1161:53» es la línea 53 de Alavabus y casa con la
// línea compilada del mismo nombre. Sin prefijo, cada operador numera las
// suyas desde 1 y se pisan entre sí.
// Misma normalización que id_norm en el build (scripts/gtfs_shards.py):
// sin ella, un route_id «01»/«VERANO» del RT no casa con la línea compilada.
const idNorm = (id) => {
  const t = String(id ?? '').trim();
  if (/^\d+$/.test(t)) return t.replace(/^0+/, '') || '0';
  if (/^[+-]?\d+\.0+$/.test(t)) return String(parseInt(t, 10));
  return t.toLowerCase();
};
const prefija = (conjunto, id) => (id ? `${conjunto}:${idNorm(id)}` : '');

function viajeDescriptorProto(bytes) {
    if (!bytes) return {};
    const c = camposProto(bytes);
    return {
        viaje: textoProto(primero(c, 1)),
        inicio: textoProto(primero(c, 2)),
        fecha: textoProto(primero(c, 3)),
        linea: textoProto(primero(c, 5)),
        sentido: enteroProto(primero(c, 6))
    };
}
function vehiculoDescriptorProto(bytes) {
    if (!bytes) return {};
    const c = camposProto(bytes);
    return { id: textoProto(primero(c, 1)), etiqueta: textoProto(primero(c, 2)) };
}

function vehiculoProto(bytes, entidadId, conjunto) {
    const c = camposProto(bytes);
    const viaje = viajeDescriptorProto((primero(c, 1) || {}).v);
    const posC = primero(c, 2);
    if (!posC) return null;               // sin posición no hay nada que pintar
    const pos = camposProto(posC.v);
    const lat = flotanteProto(primero(pos, 1));
    const lon = flotanteProto(primero(pos, 2));
    if (!coordOk(lat, lon)) return null;
    const veh = vehiculoDescriptorProto((primero(c, 8) || {}).v);
    // Sin identificador estable no se pinta (misma regla que FGC/Renfe en el
    // cliente): el del vehículo manda, y si no, el de la entidad o el viaje.
    const id = veh.id || veh.etiqueta || entidadId || viaje.viaje;
    if (!id) return null;
    const rumbo = flotanteProto(primero(pos, 3));
    const velocidadMs = flotanteProto(primero(pos, 5));
    const parada = textoProto(primero(c, 7));
    return {
        id: String(id),
        linea: viaje.linea || '',
        lineaId: prefija(conjunto, viaje.linea),
        viaje: viaje.viaje || '',
        lat: redondea(lat, 5),
        lon: redondea(lon, 5),
        rumbo: Number.isFinite(rumbo) ? redondea(rumbo, 0) : null,
        // GTFS-RT da m/s; la app y quien lea el JSON piensan en km/h.
        velocidad: Number.isFinite(velocidadMs) ? redondea(velocidadMs * 3.6, 0) : null,
        ts: enteroProto(primero(c, 5)),
        parada,
        paradaId: prefija(conjunto, parada),
        secuencia: enteroProto(primero(c, 3)),
        // 0 llegando, 1 parado en la parada, 2 en tránsito hacia ella.
        estado: enteroProto(primero(c, 4)),
        ocupacion: enteroProto(primero(c, 10))
    };
}

function eventoParadaProto(bytes) {
    if (!bytes) return {};
    const c = camposProto(bytes);
    return { retraso: conSignoProto(primero(c, 1)), hora: enteroProto(primero(c, 2)) };
}
function viajeProto(bytes, conjunto) {
    const c = camposProto(bytes);
    const viaje = viajeDescriptorProto((primero(c, 1) || {}).v);
    const veh = vehiculoDescriptorProto((primero(c, 2) || {}).v);
    if (!viaje.viaje && !viaje.linea) return null;
    const paradas = deCampo(c, 3).slice(0, MAX_PARADAS_VIAJE).map(p => {
        const pc = camposProto(p.v);
        const llegada = eventoParadaProto((primero(pc, 2) || {}).v);
        const salida = eventoParadaProto((primero(pc, 3) || {}).v);
        const parada = textoProto(primero(pc, 4));
        return {
            parada,
            paradaId: prefija(conjunto, parada),
            secuencia: enteroProto(primero(pc, 1)),
            llegada: llegada.hora,
            salida: salida.hora,
            retraso: llegada.retraso != null ? llegada.retraso : salida.retraso,
            // 0 programada, 1 omitida, 2 sin dato, 3 no programada.
            relacion: enteroProto(primero(pc, 5))
        };
    });
    return {
        id: viaje.viaje || '',
        linea: viaje.linea || '',
        lineaId: prefija(conjunto, viaje.linea),
        sentido: viaje.sentido,
        vehiculo: veh.id || veh.etiqueta || '',
        // Segundos de retraso del viaje (negativo = adelanto), si lo dice.
        retraso: conSignoProto(primero(c, 5)),
        ts: enteroProto(primero(c, 4)),
        paradas
    };
}

function textoTraducidoProto(bytes) {
    if (!bytes) return '';
    const traducciones = deCampo(camposProto(bytes), 1).map(t => {
        const tc = camposProto(t.v);
        return { texto: textoProto(primero(tc, 1)), idioma: textoProto(primero(tc, 2)) };
    }).filter(t => t.texto);
    const elegida = traducciones.find(t => /^es/i.test(t.idioma))
        || traducciones.find(t => /^ca/i.test(t.idioma))
        || traducciones[0];
    return elegida ? elegida.texto : '';
}
function alertaProto(bytes, entidadId, conjunto) {
    const c = camposProto(bytes);
    const titulo = textoTraducidoProto((primero(c, 6) || {}).v);
    const texto = textoTraducidoProto((primero(c, 7) || {}).v);
    if (!titulo && !texto) return null;
    const lineas = [], paradas = [];
    for (const sel of deCampo(c, 2)) {
        const sc = camposProto(sel.v);
        const linea = textoProto(primero(sc, 2));
        const parada = textoProto(primero(sc, 5));
        if (linea) lineas.push(prefija(conjunto, linea));
        if (parada) paradas.push(prefija(conjunto, parada));
    }
    const periodo = primero(c, 1);
    let desde = null, hasta = null;
    if (periodo) {
        const pc = camposProto(periodo.v);
        desde = enteroProto(primero(pc, 1));
        hasta = enteroProto(primero(pc, 2));
    }
    return {
        id: entidadId || '',
        titulo: titulo.slice(0, 200),
        texto: texto.slice(0, 600),
        causa: enteroProto(primero(c, 3)),
        efecto: enteroProto(primero(c, 4)),
        lineas: [...new Set(lineas)],
        paradas: [...new Set(paradas)],
        desde, hasta
    };
}

// FeedMessage → { ts, vehiculos, viajes, alertas, entidades }
function decodificaGtfsRt(bytes, conjunto) {
    const campos = camposProto(bytes);
    const cabecera = primero(campos, 1);
    let ts = null;
    if (cabecera) ts = enteroProto(primero(camposProto(cabecera.v), 3));
    const vehiculos = [], viajes = [], alertas = [];
    let entidades = 0;
    for (const entidad of deCampo(campos, 2)) {
        if (++entidades > MAX_ENTIDADES) break;
        const ec = camposProto(entidad.v);
        if (enteroProto(primero(ec, 2))) continue;    // is_deleted
        const entidadId = textoProto(primero(ec, 1));
        const tu = primero(ec, 3), vp = primero(ec, 4), al = primero(ec, 5);
        if (vp) {
            const v = vehiculoProto(vp.v, entidadId, conjunto);
            if (v && vehiculos.length < MAX_VEHICULOS) vehiculos.push(v);
        }
        if (tu) {
            const v = viajeProto(tu.v, conjunto);
            if (v && viajes.length < MAX_VIAJES) viajes.push(v);
        }
        if (al) {
            const a = alertaProto(al.v, entidadId, conjunto);
            if (a && alertas.length < MAX_ALERTAS) alertas.push(a);
        }
    }
    return { ts, vehiculos, viajes, alertas, entidades };
}

// Variante JSON de GTFS-RT (mapeo protobuf→JSON, camelCase; algunos
// operadores dejan snake_case). Se normaliza a la misma forma que el
// protobuf para que el resto no distinga el origen.
function decodificaGtfsRtJson(d, conjunto) {
    const g = (o, camel, snake) => (o ? (o[camel] != null ? o[camel] : o[snake]) : undefined);
    const vehiculos = [], viajes = [], alertas = [];
    const entidades = Array.isArray(d && d.entity) ? d.entity.slice(0, MAX_ENTIDADES) : [];
    for (const e of entidades) {
        if (!e || e.isDeleted || e.is_deleted) continue;
        const vp = e.vehicle;
        if (vp && vp.position && coordOk(+vp.position.latitude, +vp.position.longitude)) {
            const viaje = vp.trip || {};
            const veh = vp.vehicle || {};
            const id = veh.id || veh.label || e.id || g(viaje, 'tripId', 'trip_id');
            if (id && vehiculos.length < MAX_VEHICULOS) {
                const parada = g(vp, 'stopId', 'stop_id') || '';
                vehiculos.push({
                    id: String(id),
                    linea: g(viaje, 'routeId', 'route_id') || '',
                    lineaId: prefija(conjunto, g(viaje, 'routeId', 'route_id')),
                    viaje: g(viaje, 'tripId', 'trip_id') || '',
                    lat: redondea(+vp.position.latitude, 5),
                    lon: redondea(+vp.position.longitude, 5),
                    rumbo: Number.isFinite(+vp.position.bearing) && vp.position.bearing != null
                        ? redondea(+vp.position.bearing, 0) : null,
                    velocidad: vp.position.speed != null && Number.isFinite(+vp.position.speed)
                        ? redondea(+vp.position.speed * 3.6, 0) : null,
                    ts: vp.timestamp != null ? Number(vp.timestamp) : null,
                    parada,
                    paradaId: prefija(conjunto, parada),
                    secuencia: g(vp, 'currentStopSequence', 'current_stop_sequence') != null
                        ? Number(g(vp, 'currentStopSequence', 'current_stop_sequence')) : null,
                    estado: typeof vp.currentStatus === 'number' ? vp.currentStatus
                        : ({ INCOMING_AT: 0, STOPPED_AT: 1, IN_TRANSIT_TO: 2 })[vp.currentStatus || vp.current_status] ?? null,
                    ocupacion: g(vp, 'occupancyPercentage', 'occupancy_percentage') != null
                        ? Number(g(vp, 'occupancyPercentage', 'occupancy_percentage')) : null
                });
            }
        }
        const tu = g(e, 'tripUpdate', 'trip_update');
        if (tu && viajes.length < MAX_VIAJES) {
            const viaje = tu.trip || {};
            const veh = tu.vehicle || {};
            if (g(viaje, 'tripId', 'trip_id') || g(viaje, 'routeId', 'route_id')) {
                viajes.push({
                    id: g(viaje, 'tripId', 'trip_id') || '',
                    linea: g(viaje, 'routeId', 'route_id') || '',
                    lineaId: prefija(conjunto, g(viaje, 'routeId', 'route_id')),
                    sentido: g(viaje, 'directionId', 'direction_id') != null
                        ? Number(g(viaje, 'directionId', 'direction_id')) : null,
                    vehiculo: veh.id || veh.label || '',
                    retraso: tu.delay != null ? Number(tu.delay) : null,
                    ts: tu.timestamp != null ? Number(tu.timestamp) : null,
                    paradas: (g(tu, 'stopTimeUpdate', 'stop_time_update') || [])
                        .slice(0, MAX_PARADAS_VIAJE).map(p => {
                            const parada = g(p, 'stopId', 'stop_id') || '';
                            const llegada = p.arrival || {}, salida = p.departure || {};
                            return {
                                parada,
                                paradaId: prefija(conjunto, parada),
                                secuencia: g(p, 'stopSequence', 'stop_sequence') != null
                                    ? Number(g(p, 'stopSequence', 'stop_sequence')) : null,
                                llegada: llegada.time != null ? Number(llegada.time) : null,
                                salida: salida.time != null ? Number(salida.time) : null,
                                retraso: llegada.delay != null ? Number(llegada.delay)
                                    : (salida.delay != null ? Number(salida.delay) : null),
                                relacion: typeof p.scheduleRelationship === 'number'
                                    ? p.scheduleRelationship : null
                            };
                        })
                });
            }
        }
        if (e.alert && alertas.length < MAX_ALERTAS) {
            const trad = t => {
                const lista = (t && t.translation) || [];
                const elegida = lista.find(x => /^es/i.test(x.language || ''))
                    || lista.find(x => /^ca/i.test(x.language || '')) || lista[0];
                return elegida ? String(elegida.text || '') : '';
            };
            const titulo = trad(g(e.alert, 'headerText', 'header_text'));
            const texto = trad(g(e.alert, 'descriptionText', 'description_text'));
            if (titulo || texto) {
                const lineas = [], paradas = [];
                for (const sel of g(e.alert, 'informedEntity', 'informed_entity') || []) {
                    const linea = g(sel, 'routeId', 'route_id');
                    const parada = g(sel, 'stopId', 'stop_id');
                    if (linea) lineas.push(prefija(conjunto, linea));
                    if (parada) paradas.push(prefija(conjunto, parada));
                }
                alertas.push({
                    id: e.id || '', titulo: titulo.slice(0, 200), texto: texto.slice(0, 600),
                    causa: typeof e.alert.cause === 'number' ? e.alert.cause : null,
                    efecto: typeof e.alert.effect === 'number' ? e.alert.effect : null,
                    lineas: [...new Set(lineas)], paradas: [...new Set(paradas)],
                    desde: null, hasta: null
                });
            }
        }
    }
    const cabecera = d && d.header;
    return {
        ts: cabecera && cabecera.timestamp != null ? Number(cabecera.timestamp) : null,
        vehiculos, viajes, alertas, entidades: entidades.length
    };
}

// --- descarga de un fichero RT ----------------------------------------------
// La URL del feed la da el NAP (downloadLink), no el cliente; aun así se
// valida cada salto: solo http(s), sin credenciales incrustadas y nada de
// hosts locales/privados, que el relé no es una palanca para mirar dentro
// de ninguna red.
function esUrlPublica(url) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (url.username || url.password) return false;
    // OJO: url.hostname deja los corchetes de una IPv6 literal, así que
    // «http://[::1]/» llegaba aquí como «[::1]» y NINGUNA de las
    // comparaciones de abajo coincidía: ::1, fd00::1 y ::ffff:127.0.0.1
    // pasaban el filtro enteras. Se quitan los corchetes primero.
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
    // Cualquier IPv6 escrita a pelo, fuera. El relé solo tiene que llegar a
    // servidores con nombre, y las formas de disfrazar una IPv6 son muchas
    // (::1, ::ffff:7f00:1, 0:0:0:0:0:0:0:1, fd00::, fe80::...): una lista de
    // prohibidas siempre se queda corta, así que se permite ninguna.
    if (host.includes(':')) return false;
    const ip = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ip) {
        const [a, b] = [Number(ip[1]), Number(ip[2])];
        if (a === 10 || a === 127 || a === 0 || (a === 100 && b >= 64 && b <= 127)
            || (a === 172 && b >= 16 && b <= 31)
            || (a === 192 && b === 168) || (a === 169 && b === 254)) return false;
    }
    return true;
}

async function leerBytesLimitado(res, maxBytes) {
    const decl = parseInt(res.headers.get('Content-Length') || '0', 10);
    if (decl > maxBytes) throw new Error('feed demasiado grande');
    if (!res.body) return new Uint8Array(0);
    const reader = res.body.getReader();
    const trozos = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
            try { await reader.cancel(); } catch {}
            throw new Error('feed demasiado grande');
        }
        trozos.push(value);
    }
    const unido = new Uint8Array(total);
    let off = 0;
    for (const t of trozos) { unido.set(t, off); off += t.byteLength; }
    return unido;
}

function buscaUrlDescarga(obj, profundidad) {
    if (!obj || (profundidad || 0) > 5) return null;
    if (typeof obj === 'string') return /^https?:\/\//i.test(obj.trim()) ? obj.trim() : null;
    if (Array.isArray(obj)) {
        for (const v of obj) { const u = buscaUrlDescarga(v, (profundidad || 0) + 1); if (u) return u; }
        return null;
    }
    if (typeof obj === 'object') {
        for (const clave of ['enlaceDescarga', 'downloadLink', 'url', 'link', 'href']) {
            const u = buscaUrlDescarga(obj[clave], (profundidad || 0) + 1);
            if (u) return u;
        }
        for (const v of Object.values(obj)) {
            const u = buscaUrlDescarga(v, (profundidad || 0) + 1);
            if (u) return u;
        }
    }
    return null;
}

async function bajaFeedUrl(urlTexto, env) {
    let actual = new URL(urlTexto);
    for (let salto = 0; salto < 4; salto++) {
        if (!esUrlPublica(actual)) throw new Error('enlace de descarga no permitido');
        const cabeceras = {
            'Accept': 'application/x-protobuf, application/octet-stream, application/json, */*',
            'User-Agent': 'transport-bcn-relay/1.0'
        };
        // La clave solo vuelve a su casa y solo sobre TLS: si el enlace apunta
        // al operador o baja a HTTP, va sin ella.
        if (actual.protocol === 'https:' && actual.hostname === 'nap.transportes.gob.es') cabeceras['ApiKey'] = env.NAP_API_KEY;
        const r = await fetchConTimeout(actual.href, { redirect: 'manual', headers: cabeceras });
        if (r.status >= 300 && r.status < 400) {
            const loc = r.headers.get('Location');
            if (!loc) throw new Error('redirección sin destino');
            actual = new URL(loc, actual);
            continue;
        }
        if (!r.ok) throw new Error('feed del operador: ' + r.status);
        return leerBytesLimitado(r, MAX_FEED_BYTES);
    }
    throw new Error('demasiadas redirecciones');
}

// Un fichero RT → bytes del feed. Camino normal: downloadLink con la clave
// devuelve el enlace (temporal) al feed vivo del operador. Si eso falla, el
// download directo (obsoleto pero vivo, es el que usa build_catgtfs.py).
// Y si downloadLink devuelve el feed tal cual en vez de un enlace, también
// vale: se distingue porque no es JSON ni una URL suelta.
async function bajaFicheroRt(ficheroId, env) {
    let primerError = null;
    try {
        const r = await fetchConTimeout(`${NAP_API}/Fichero/downloadLink/${ficheroId}`, {
            headers: { 'ApiKey': env.NAP_API_KEY, 'Accept': 'application/json',
                       'User-Agent': 'transport-bcn-relay/1.0' }
        });
        if (!r.ok) throw new Error('downloadLink del NAP: ' + r.status);
        const bytes = await leerBytesLimitado(r, MAX_FEED_BYTES);
        const texto = UTF8_DECODER.decode(bytes.subarray(0, 4096)).trimStart();
        if (texto.startsWith('{') || texto.startsWith('"') || /^https?:\/\//i.test(texto)) {
            let url = null;
            try { url = buscaUrlDescarga(JSON.parse(UTF8_DECODER.decode(bytes))); }
            catch { url = /^https?:\/\//i.test(texto) ? texto.split(/\s/)[0] : null; }
            if (!url) throw new Error('downloadLink sin enlace');
            return await bajaFeedUrl(url, env);
        }
        return bytes;
    } catch (e) {
        primerError = e;
    }
    const r = await fetchConTimeout(`${NAP_API}/Fichero/download/${ficheroId}`, {
        headers: { 'ApiKey': env.NAP_API_KEY, 'Accept': 'application/octet-stream',
                   'User-Agent': 'transport-bcn-relay/1.0' }
    });
    if (!r.ok) {
        throw new Error(`fichero ${ficheroId}: ${primerError.message}; download directo: ${r.status}`);
    }
    return leerBytesLimitado(r, MAX_FEED_BYTES);
}

function decodificaFeed(bytes, conjunto) {
    const texto = UTF8_DECODER.decode(bytes.subarray(0, 64)).trimStart();
    if (texto.startsWith('{')) {
        return decodificaGtfsRtJson(JSON.parse(UTF8_DECODER.decode(bytes)), conjunto);
    }
    return decodificaGtfsRt(bytes, conjunto);
}

// Caché por conjunto SIN bbox en la clave: cada encuadre del mapa recorta
// sobre la misma copia decodificada (igual que /renfe/flota), evitando
// fragmentar MEM y lanzar descargas repetidas al NAP por cada desplazamiento.
const MEM_NAP = new Map();
const MAX_NAP_ENTRIES = 20;

async function napRtCompleto(conjunto, env) {
    const ahora = Date.now();
    const hit = MEM_NAP.get(conjunto.id);
    if (hit && hit.exp > ahora) return { data: hit.data, obsoleto: false, edad: Math.max(0, Math.floor((ahora - hit.guardadoEn) / 1000)) };
    const staleValido = () => {
        if (hit && ahora - hit.guardadoEn <= STALE_MAX.napRt * 1000) {
            return { data: hit.data, obsoleto: true, edad: Math.max(0, Math.floor((ahora - hit.guardadoEn) / 1000)) };
        }
        if (hit) MEM_NAP.delete(conjunto.id);
        return null;
    };
    try {
        // Secuencial para acotar el pico de RAM del isolate al decodificar
        // varios ficheros RT de hasta 16 MB cada uno.
        const resultados = [];
        for (const ficheroId of conjunto.rt) {
            try {
                const bytes = await bajaFicheroRt(ficheroId, env);
                resultados.push({ status: 'fulfilled', value: { ficheroId, feed: decodificaFeed(bytes, conjunto.id) } });
            } catch (reason) {
                resultados.push({ status: 'rejected', reason });
            }
        }
        const vehiculos = new Map(), viajes = new Map(), alertas = new Map();
        const fuentes = [];
        let ts = null, errores = 0;
        resultados.forEach((r, i) => {
            const ficheroId = conjunto.rt[i];
            if (r.status !== 'fulfilled') {
                errores++;
                fuentes.push({ fichero: ficheroId, ok: false,
                               error: sanitizaError(String(r.reason && r.reason.message || r.reason), env).slice(0, 160) });
                return;
            }
            const feed = r.value.feed;
            fuentes.push({ fichero: ficheroId, ok: true, entidades: feed.entidades,
                           vehiculos: feed.vehiculos.length, viajes: feed.viajes.length,
                           alertas: feed.alertas.length });
            if (feed.ts != null) ts = ts == null ? feed.ts : Math.max(ts, feed.ts);
            for (const v of feed.vehiculos) {
                const previo = vehiculos.get(v.id);
                if (!previo || (v.ts || 0) >= (previo.ts || 0)) vehiculos.set(v.id, v);
            }
            for (const v of feed.viajes) viajes.set(v.id + '|' + v.linea, v);
            for (const a of feed.alertas) alertas.set(a.id || a.titulo, a);
        });
        if (errores === conjunto.rt.length) {
            throw new Error('ningún fichero RT del conjunto ' + conjunto.id + ' responde');
        }
        // El retraso del TripUpdate se cose al vehículo de su viaje: la ficha
        // del bus enseña «+4» sin que el cliente cruce dos listas.
        const retrasoPorViaje = new Map();
        for (const v of viajes.values()) {
            if (v.id && v.retraso != null) retrasoPorViaje.set(v.id, v.retraso);
        }
        const data = {
            v: 1,
            conjunto: conjunto.id,
            nombre: conjunto.nombre,
            ts,
            vehiculos: [...vehiculos.values()].map(v => ({
                ...v,
                retraso: v.viaje && retrasoPorViaje.has(v.viaje) ? retrasoPorViaje.get(v.viaje) : null
            })),
            viajes: [...viajes.values()].slice(0, MAX_VIAJES),
            alertas: [...alertas.values()].slice(0, MAX_ALERTAS),
            fuentes,
            errores
        };
        const guardadoEn = Date.now();
        MEM_NAP.delete(conjunto.id);
        MEM_NAP.set(conjunto.id, { exp: guardadoEn + TTL.napRt * 1000, guardadoEn, data });
        while (MEM_NAP.size > MAX_NAP_ENTRIES) MEM_NAP.delete(MEM_NAP.keys().next().value);
        return { data, obsoleto: false, edad: 0 };
    } catch (e) {
        const stale = staleValido();
        if (stale) return stale;
        throw e;
    }
}

function sanitizaError(msg, env) {
    let s = String(msg || '').replace(/\?[^\s"']*/g, '?…');
    if (env) {
        for (const k of ['AMB_API_KEY', 'TMB_APP_ID', 'TMB_APP_KEY', 'NAP_API_KEY']) {
            if (env[k] && typeof env[k] === 'string' && env[k].length >= 4) {
                s = s.split(env[k]).join('***');
            }
        }
    }
    return s;
}

export default {
    async fetch(request, env, ctx) {
        const origen = request.headers.get('Origin') || '';
        const cors = cabecerasCors(origen);
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        // Bloquea peticiones de otros sitios web antes de consumir cuota de AMB/TMB
        if (origen && !esOrigenPermitido(origen)) {
            return json({ error: 'origen no permitido' }, 403, cors);
        }
        if (superaLimite(request)) {
            const r429 = json({ error: 'demasiadas peticiones' }, 429, cors);
            r429.headers.set('Retry-After', '60');
            return r429;
        }
        if (request.method !== 'GET' && request.method !== 'POST') {
            return json({ error: 'método no permitido' }, 405, cors);
        }

        const url = new URL(request.url);
        let res;
        let cacheControlRuta = 'no-store';
        try {
            const m = url.pathname.match(/^\/amb\/stops\/(\d{1,7})\/realtimes$/);
            const mTmb = url.pathname.match(/^\/tmb\/(v1\/[A-Za-z0-9/_.-]+)$/);
            if (m) {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const codigo = String(parseInt(m[1], 10));
                res = await cacheado('rt:' + codigo, TTL.realtimes, () => ambRealtimes(codigo, env), STALE_MAX.vivo);
            } else if (/^\/amb\/stops\/\d{1,7}$/.test(url.pathname)) {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const codigo = String(parseInt(url.pathname.split('/').pop(), 10));
                res = await cacheado('parada:' + codigo, TTL.parada, () => ambParada(codigo, env), STALE_MAX.parada);
                cacheControlRuta = 'public, max-age=3600';
            } else if (url.pathname === '/amb/disruptions') {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const idioma = url.searchParams.get('lang') === 'ca' ? 'ca' : 'es';
                res = await cacheado('avisos:' + idioma, TTL.avisos, () => ambDisruptions(idioma, env), STALE_MAX.avisos);
                cacheControlRuta = 'public, max-age=120';
            } else if (url.pathname === '/tmb/vivo' && request.method === 'GET') {
                // v250. Lo vivo de VARIAS paradas en UNA petición.
                //
                // Antes el cliente pedía una por parada y por refresco: medido
                // en Barcelona, 30 peticiones cada 20 s de un solo usuario. Con
                // eso el relé —no TMB— era el techo de la app: unas 50 horas de
                // uso al día entre todo el mundo en el plan gratuito. Agrupando,
                // el mismo dato cuesta 2 peticiones en vez de 30.
                //
                // Por dentro NO cambia nada: cada parada sigue pasando por
                // tmbProxy -> cacheado(), con su TTL, su coalescing y su
                // stale-if-error. Lo que se ahorra son viajes, no frescura.
                //
                // Cada parada lleva su propia edad y su propio obsoleto en el
                // cuerpo, porque en una tanda unas vienen de caché y otras
                // recién pedidas, y las cabeceras solo saben hablar de una.
                // Una parada que falla vale null, nunca un hueco silencioso:
                // el cliente los cuenta para no decir «no hay nada» cuando lo
                // que pasa es que no ha podido preguntar.
                if (!env.TMB_APP_ID || !env.TMB_APP_KEY) {
                    return json({ error: 'faltan los secretos TMB_APP_ID / TMB_APP_KEY' }, 503, cors);
                }
                const lee = nombre => [...new Set((url.searchParams.get(nombre) || '')
                    .split(',').map(x => x.trim()).filter(x => /^\d{1,7}$/.test(x)))].slice(0, TOPE_VIVO);
                const metro = lee('metro'), bus = lee('bus');
                if (!metro.length && !bus.length) {
                    return json({ error: 'sin paradas que consultar' }, 400, cors);
                }
                const unaParada = async ruta => {
                    try {
                        const r = await tmbProxy(ruta, new URLSearchParams(), env);
                        if (!r || !r.ok) return null;
                        return {
                            d: await r.json(),
                            obsoleto: r.headers.get('X-Transport-Stale') === '1',
                            edadSeg: Number(r.headers.get('X-Transport-Age')) || 0
                        };
                    } catch { return null; }   // una parada muda no tumba la tanda
                };
                const [rMetro, rBus] = await Promise.all([
                    Promise.all(metro.map(id => unaParada(`v1/imetro/estacions/${id}`))),
                    Promise.all(bus.map(id => unaParada(`v1/itransit/bus/parades/${id}`)))
                ]);
                const tanda = { v: 1, metro: {}, bus: {} };
                metro.forEach((id, i) => { tanda.metro[id] = rMetro[i]; });
                bus.forEach((id, i) => { tanda.bus[id] = rBus[i]; });
                res = json(tanda, 200, cors);
            } else if (url.pathname === '/tmb/gtfs' && request.method === 'GET') {
                // v248. Respaldo SOLO para compilar horarios (scripts/build_tmb.py),
                // nunca para la web: el GTFS estático de TMB son decenas de MB y
                // exige clave. Desde v247 la clave de TMB no está en el cliente, y
                // los secretos TMB_APP_ID/TMB_APP_KEY no existen en el repositorio:
                // sin esta ruta el horario de Barcelona se queda sin regenerar y
                // caduca. Se autentica con una clave que YA está en los dos lados
                // (NAP_API_KEY: secreto del repositorio y del Worker), así que no
                // hay secreto nuevo que inventar ni fichero abierto a todo el mundo.
                // Cuando existan los secretos de TMB, build_tmb.py va directo a
                // api.tmb.cat y esta ruta no se usa.
                if (!env.TMB_APP_ID || !env.TMB_APP_KEY) {
                    return json({ error: 'faltan los secretos TMB_APP_ID / TMB_APP_KEY' }, 503, cors);
                }
                if (!env.NAP_API_KEY) {
                    return json({ error: 'el relé no tiene NAP_API_KEY: no puede autenticar la compilación' }, 503, cors);
                }
                if (!mismaClave(request.headers.get('X-Build-Key') || '', env.NAP_API_KEY)) {
                    return json({ error: 'esta ruta es solo para la compilación de horarios' }, 403, cors);
                }
                const zip = new URL(`${TMB_API}/v1/static/datasets/gtfs.zip`);
                zip.searchParams.set('app_id', env.TMB_APP_ID);
                zip.searchParams.set('app_key', env.TMB_APP_KEY);
                // Sin cachear y en flujo: es un fichero grande y va una vez por semana.
                res = await fetch(zip.href, {
                    headers: { 'User-Agent': 'transport-bcn-relay/1.0' }
                });
            } else if (mTmb && request.method === 'GET') {
                if (!env.TMB_APP_ID || !env.TMB_APP_KEY) {
                    return json({ error: 'faltan los secretos TMB_APP_ID / TMB_APP_KEY' }, 503, cors);
                }
                if (mTmb[1].includes('..')) return json({ error: 'ruta no válida' }, 400, cors);
                // Exactamente lo que llama el cliente (alerts incluido: sin él,
                // al retirar la clave del cliente se perdían los avisos de TMB).
                const PREFIJOS_TMB = ['v1/itransit/', 'v1/imetro/', 'v1/ibus/', 'v1/transit/', 'v1/planner/', 'v1/alerts/'];
                if (!PREFIJOS_TMB.some(p => mTmb[1].startsWith(p))) {
                    return json({ error: 'ruta TMB no permitida' }, 403, cors);
                }
                res = await tmbProxy(mTmb[1], url.searchParams, env);
                if (mTmb[1].startsWith('v1/transit/')) cacheControlRuta = 'public, max-age=3600';
                else if (mTmb[1].startsWith('v1/alerts/')) cacheControlRuta = 'public, max-age=120';
            } else if (/^\/nap\/rt\/\d{1,7}$/.test(url.pathname)) {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                const conjunto = NAP_CONJUNTOS.get(String(parseInt(url.pathname.split('/').pop(), 10)));
                // Allowlist estricta: solo los 36 conjuntos de la tabla
                // generada del manifiesto, y solo si tienen GTFS-RT.
                if (!conjunto || !conjunto.rt.length) {
                    return json({ error: 'conjunto no permitido' }, 404, cors);
                }
                if (!env.NAP_API_KEY) {
                    return json({ error: 'falta el secreto NAP_API_KEY' }, 503, cors);
                }
                if (!bboxValido(url.searchParams.get('bbox'))) {
                    return json({ error: 'bbox no válido' }, 400, cors);
                }
                const bboxTexto = url.searchParams.get('bbox');
                const bbox = bboxTexto ? bboxTexto.split(',').map(Number) : null;
                const soloVehiculos = url.searchParams.get('solo') === 'vehiculos';
                const entrada = await napRtCompleto(conjunto, env);
                let listaVehiculos = entrada.data.vehiculos;
                if (bbox) {
                    const [s, o, n, e] = bbox;
                    listaVehiculos = listaVehiculos.filter(v => v.lat >= s && v.lat <= n && v.lon >= o && v.lon <= e);
                }
                res = json({
                    ...entrada.data,
                    totalVehiculos: entrada.data.vehiculos.length,
                    vehiculos: listaVehiculos.slice(0, MAX_VEHICULOS),
                    viajes: soloVehiculos ? [] : entrada.data.viajes
                }, 200, cors);
                res.headers.set('X-Transport-Stale', entrada.obsoleto ? '1' : '0');
                res.headers.set('X-Transport-Age', String(entrada.edad));
            } else if (url.pathname === '/nap/rt') {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                // Inventario ligero para comprobar qué sirve el relé sin
                // bajar la tabla entera: id, nombre y cuántos ficheros.
                res = json({
                    v: 1,
                    conjuntos: [...NAP_CONJUNTOS.values()]
                        .filter(c => c.rt.length)
                        .map(c => ({ id: c.id, nombre: c.nombre, ficheros: c.rt.length,
                                     comunidades: c.comunidades }))
                }, 200, cors);
                cacheControlRuta = 'public, max-age=3600';
            } else if (/^\/nap\/siri\/\d{1,7}$/.test(url.pathname)) {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                // SIRI queda preparado pero no implementado (ver
                // docs/nap-rt.md): los 28 conjuntos con SIRI tienen también
                // GTFS-RT, así que no se pierde cobertura, y sin una muestra
                // real no se inventa un parser XML a ciegas.
                const conjunto = NAP_CONJUNTOS.get(String(parseInt(url.pathname.split('/').pop(), 10)));
                if (!conjunto || !conjunto.siri.length) {
                    return json({ error: 'conjunto sin SIRI' }, 404, cors);
                }
                return json({ error: 'SIRI aún no implementado; usa /nap/rt/' + conjunto.id,
                              conjunto: conjunto.id, ficheros: conjunto.siri }, 501, cors);
            } else if (url.pathname === '/renfe/flota') {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                if (!bboxValido(url.searchParams.get('bbox'))) {
                    return json({ error: 'bbox no válido' }, 400, cors);
                }
                const f = await flotaRenfe();
                const trenes = recortaBbox(f.trenes, url.searchParams.get('bbox'));
                res = json({ hora: f.hora, obsoleto: !!f.obsoleto, totalFlota: f.trenes.length, trenes }, 200, cors);
                // Las mismas cabeceras que el resto de la caché, además del
                // cuerpo: un solo contrato de frescura para el cliente.
                res.headers.set('X-Transport-Stale', f.obsoleto ? '1' : '0');
                res.headers.set('X-Transport-Age',
                    String(Math.floor(Math.min(edadFlotaMs(f), 86400000) / 1000)));
            } else if (url.searchParams.has('url')) {
                let destino;
                try { destino = new URL(url.searchParams.get('url')); } catch { return json({ error: 'url no válida' }, 400, cors); }
                if (destino.protocol !== 'https:' || !HOSTS.has(destino.hostname)) {
                    return json({ error: 'destino no permitido' }, 403, cors);
                }
                if (request.method === 'POST') {
                    if (destino.hostname !== 'horarios.renfe.com') {
                        return json({ error: 'POST solo a horarios de Renfe' }, 403, cors);
                    }
                    const cuerpoPost = await leerCuerpoLimitado(request, MAX_POST_BYTES);
                    if (cuerpoPost === null) return json({ error: 'cuerpo demasiado grande' }, 413, cors);
                    res = await fetchConTimeout(destino.href, {
                        method: 'POST', body: cuerpoPost, redirect: 'manual',
                        headers: { 'Content-Type': request.headers.get('Content-Type') || 'application/json' }
                    });
                } else {
                    // alerts.bin cambia despacio; stopTimes/trips.bin son vivo.
                    const maxPaso = /alert/i.test(destino.pathname) ? STALE_MAX.avisos : STALE_MAX.vivo;
                    res = await cacheado('paso:' + destino.href, TTL.paso, async () => {
                        // Redirecciones revalidadas contra la allowlist, no
                        // seguidas a ciegas fuera de ella.
                        let actual = destino;
                        for (let salto = 0; salto < 4; salto++) {
                            const r = await fetchConTimeout(actual.href, {
                                redirect: 'manual',
                                headers: { 'User-Agent': 'transport-bcn-relay/1.0' }
                            });
                            if (r.status < 300 || r.status >= 400) return r;
                            const loc = r.headers.get('Location');
                            if (!loc) return r;
                            actual = new URL(loc, actual);
                            if (actual.protocol !== 'https:' || !HOSTS.has(actual.hostname)) {
                                return json({ error: 'redirección no permitida' }, 403, cors);
                            }
                        }
                        return json({ error: 'demasiadas redirecciones' }, 502, cors);
                    }, maxPaso);
                }
            } else if (url.pathname === '/') {
                if (request.method !== 'GET') return json({ error: 'método no permitido' }, 405, cors);
                return json({
                    ok: true,
                    servicio: 'Relé de Som-hi!',
                    clave: !!env.AMB_API_KEY,
                    tmb: !!(env.TMB_APP_ID && env.TMB_APP_KEY),
                    nap: !!env.NAP_API_KEY,
                    napConjuntos: [...NAP_CONJUNTOS.values()].filter(c => c.rt.length).length
                }, 200, cors);
            } else {
                return json({ error: 'ruta no encontrada' }, 404, cors);
            }
        } catch (e) {
            const msg = sanitizaError(e instanceof Error ? e.message : String(e), env);
            console.error(JSON.stringify({
                message: 'upstream_error',
                method: request.method,
                path: url.pathname,
                target: url.searchParams.get('url') ? sanitizaError(url.searchParams.get('url'), env) : undefined,
                error: msg
            }));
            return json({ error: 'origen caído: ' + msg }, 502, cors);
        }

        const out = new Response(res.body, res);
        Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
        out.headers.set('Cache-Control', cacheControlRuta);
        return out;
    }
};

// Para los tests (tests/test_nap_rt.js): el decodificador se prueba con
// fixtures protobuf sintéticos sin pasar por la red.
export { decodificaGtfsRt, decodificaGtfsRtJson };
