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
//   GET  /?url={https://…}              → pasarela GET a un host de la lista
//   POST /?url={https://…}              → pasarela POST limitada (horarios de Renfe)
//
// Despliegue: ver relay/README.md

const AMB_API = 'https://api.ambmobilitat.cat/v1';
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
    tmbVivo: 15, tmbPlan: 30, tmbRed: 3600
}; // segundos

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
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
    };
}

function json(obj, status, cors) {
    return new Response(JSON.stringify(obj), {
        status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
    });
}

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
    return new TextDecoder().decode(unido);
}

// Caché en memoria del propio worker: con varios usuarios mirando la misma
// parada, el origen recibe una petición cada 15 s y no una por persona.
const MEM = new Map();
const EN_CURSO = new Map();
async function cacheado(clave, ttl, producir) {
    const hit = MEM.get(clave);
    if (hit && hit.exp > Date.now()) {
        return new Response(hit.cuerpo, { status: hit.status, headers: hit.cabeceras });
    }
    // Coalescing: N peticiones con la caché expirada comparten un solo
    // fetch upstream en vez de lanzar N.
    if (EN_CURSO.has(clave)) return EN_CURSO.get(clave).then(r => r.clone());
    const promesa = (async () => {
        try {
            const res = await producir();
            const cuerpo = await res.arrayBuffer();
            const cabeceras = { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' };
            if (res.ok) {
                MEM.set(clave, { exp: Date.now() + ttl * 1000, status: res.status, cabeceras, cuerpo });
                if (MEM.size > 800) MEM.delete(MEM.keys().next().value);
                return new Response(cuerpo, { status: res.status, headers: cabeceras });
            }
            // Stale-if-error: mejor el último dato válido, marcado, que un 502.
            if (res.status >= 500 && hit) {
                return new Response(hit.cuerpo, {
                    status: 200,
                    headers: { ...hit.cabeceras, 'X-Transport-Stale': '1' }
                });
            }
            return new Response(cuerpo, { status: res.status, headers: cabeceras });
        } catch (e) {
            if (hit) {
                return new Response(hit.cuerpo, {
                    status: 200,
                    headers: { ...hit.cabeceras, 'X-Transport-Stale': '1' }
                });
            }
            throw e;
        } finally {
            EN_CURSO.delete(clave);
        }
    })();
    EN_CURSO.set(clave, promesa);
    return promesa.then(r => r.clone());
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
    const claveCache = `tmb:${subpath}?${[...searchParams.entries()]
        .filter(([k]) => k !== 'app_id' && k !== 'app_key')
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
    return cacheado(claveCache, ttl, () => fetchConTimeout(destino.href, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'transport-bcn-relay/1.0' }
    }));
}

const FLOTA_URL = 'https://tiempo-real.renfe.com/renfe-visor/flota.json';
let flotaMem = { exp: 0, trenes: [], hora: '' };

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
        if (flotaMem.trenes.length) {
            flotaMem = { ...flotaMem, exp: Date.now() + TTL.flota * 1000, obsoleto: true };
            return flotaMem;
        }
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
    flotaMem = { exp: Date.now() + TTL.flota * 1000, trenes, hora: d.fechaActualizacion || '', obsoleto: false };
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
        try {
            const m = url.pathname.match(/^\/amb\/stops\/(\d{1,7})\/realtimes$/);
            const mTmb = url.pathname.match(/^\/tmb\/(v1\/[A-Za-z0-9/_.-]+)$/);
            if (m) {
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const codigo = String(parseInt(m[1], 10));
                res = await cacheado('rt:' + codigo, TTL.realtimes, () => ambRealtimes(codigo, env));
            } else if (/^\/amb\/stops\/\d{1,7}$/.test(url.pathname)) {
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const codigo = String(parseInt(url.pathname.split('/').pop(), 10));
                res = await cacheado('parada:' + codigo, TTL.parada, () => ambParada(codigo, env));
            } else if (url.pathname === '/amb/disruptions') {
                if (!env.AMB_API_KEY) return json({ error: 'falta el secreto AMB_API_KEY' }, 500, cors);
                const idioma = url.searchParams.get('lang') === 'ca' ? 'ca' : 'es';
                res = await cacheado('avisos:' + idioma, TTL.avisos, () => ambDisruptions(idioma, env));
            } else if (mTmb && request.method === 'GET') {
                if (!env.TMB_APP_ID || !env.TMB_APP_KEY) {
                    return json({ error: 'faltan los secretos TMB_APP_ID / TMB_APP_KEY' }, 503, cors);
                }
                if (mTmb[1].includes('..')) return json({ error: 'ruta no válida' }, 400, cors);
                const PREFIJOS_TMB = ['v1/itransit/', 'v1/imetro/', 'v1/ibus/', 'v1/transit/', 'v1/planner/'];
                if (!PREFIJOS_TMB.some(p => mTmb[1].startsWith(p))) {
                    return json({ error: 'ruta TMB no permitida' }, 403, cors);
                }
                res = await tmbProxy(mTmb[1], url.searchParams, env);
            } else if (url.pathname === '/renfe/flota') {
                if (!bboxValido(url.searchParams.get('bbox'))) {
                    return json({ error: 'bbox no válido' }, 400, cors);
                }
                const f = await flotaRenfe();
                const trenes = recortaBbox(f.trenes, url.searchParams.get('bbox'));
                res = json({ hora: f.hora, obsoleto: !!f.obsoleto, trenes }, 200, cors);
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
                    });
                }
            } else if (url.pathname === '/') {
                return json({
                    ok: true,
                    servicio: 'Relé de Som-hi!',
                    clave: !!env.AMB_API_KEY,
                    tmb: !!(env.TMB_APP_ID && env.TMB_APP_KEY)
                }, 200, cors);
            } else {
                return json({ error: 'ruta no encontrada' }, 404, cors);
            }
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            console.error(JSON.stringify({
                message: 'upstream_error',
                method: request.method,
                path: url.pathname,
                target: url.searchParams.get('url') || undefined,
                error: msg
            }));
            return json({ error: 'origen caído: ' + msg }, 502, cors);
        }

        const out = new Response(res.body, res);
        Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
        out.headers.set('Cache-Control', 'no-store');
        return out;
    }
};
