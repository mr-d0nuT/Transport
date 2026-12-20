// Service worker de Som-hi!: cachea la carcasa de la app y los horarios
// compilados (.json) visitados para funcionar bajo tierra sin cobertura.
// Los datos en tiempo real (iBus, iMetro, iTransit, TRAM, FGC, AMB, relé)
// NUNCA se cachean: sin red deben fallar al instante para que la app active
// el respaldo de horarios GTFS compilados.
const CACHE = 'transport-bcn-v280';
const VER = 'v=280';
const DATA_CACHE = 'transport-bcn-data-v2';
// Carcasa versionada: el HTML pide cada JS/CSS con ?v=169 y el SW guarda
// exactamente esas URL. Un HTML viejo pide ?v=163 (o sin query): no está en
// esta caché y va a red, así que jamás se mezcla HTML nuevo con JS viejo
// (v163 en producción: indicador de v162 sin segundos colgado 40 s).
const SHELL = [
    './', './index.html', './assets/ccaa-limites.json',
    ...['styles.css', 'app.js', 'db.js', 'fichas.js', 'intro.js', 'pwa.js',
        'nap-rt.js', 'viaje.js', 'trayecto.js', 'bottom_sheet.js', 'capas.js',
        'linea.js', 'network.js', 'paradas.js', 'cuenca.js', 'nap.js', 'vehicles.js',
        'estimados.js', 'red-nap.js', 'encuadre.js', 'logos.js', 'timeline.js',
        'bicing.js', 'taxi.js', 'taxi-parades.json',
        'assets/leaflet.polylineoffset.js'].map(u => './' + u + '?' + VER),
    './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon-64.png', './manifest.webmanifest', './assets/mark-somhi.png'
];
// Las librerías del CDN también son carcasa: sin Leaflet/MapLibre no hay
// mapa, y hasta ahora solo entraban en caché si una visita con red las
// pedía ya controlado por este SW (la primera visita no lo está), así que
// el «offline» dependía de la suerte. Van versionadas y con el mismo SRI
// sha384 que index.html: se piden en modo CORS con integrity, con lo que
// la copia guardada es verificable y no opaca, y un CDN que devuelva otra
// cosa hace fallar la instalación en vez de cachearse. Si cambian de
// versión en index.html, hay que cambiarlas aquí a la vez.
// Límite honesto: las teselas y el estilo de OpenFreeMap no se precachean
// (son un mapa entero); sin cobertura arranca la app con sus horarios
// guardados, pero el fondo del mapa puede salir vacío.
const CDN = [
    ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
        'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H'],
    ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
        'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH'],
    ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
        'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'],
    ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
        'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'],
    ['https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js',
        'sha384-4CB9Vtol9LN6lGgBCvmPLbUEZwilrqIvPieSRurgAXAB7FVJaLS9n8WyAIA5wjQ+']
].map(([url, integrity]) => ({ url, integrity }));
const PRECACHE = [...SHELL.map(url => ({ url })), ...CDN];

// Precache ATÓMICA. Antes cada fichero iba por su cuenta con
// Promise.allSettled y skipWaiting incondicional: un 404 o un corte de red
// dejaba una carcasa a medias que se activaba igual y, al activar, borraba
// la caché buena de la versión anterior. Ahora se baja todo a una caché de
// paso, se comprueba que está todo y solo entonces se copia a la de esta
// versión (el nombre cambia en cada versión, así que la buena anterior no
// se toca); si falta un solo asset, la instalación RECHAZA, este SW queda
// redundante y sigue mandando el anterior con su carcasa completa.
async function precachea() {
    const paso = CACHE + '-tmp';
    await caches.delete(paso);
    try {
        const tmp = await caches.open(paso);
        await Promise.all(PRECACHE.map(async asset => {
            // cache:'reload' salta la caché HTTP (GitHub Pages sirve
            // max-age=600): sin esto el SW nuevo precacheaba el JS de la
            // versión anterior.
            const r = await fetch(asset.url, asset.integrity
                ? { cache: 'reload', mode: 'cors', integrity: asset.integrity }
                : { cache: 'reload' });
            if (!r || !r.ok) throw new Error('precache: ' + asset.url + ' ' + (r && r.status));
            await tmp.put(asset.url, r);
        }));
        for (const asset of PRECACHE) {
            if (!(await tmp.match(asset.url, { ignoreVary: true }))) {
                throw new Error('precache incompleta: ' + asset.url);
            }
        }
        const destino = await caches.open(CACHE);
        for (const asset of PRECACHE) {
            await destino.put(asset.url, await tmp.match(asset.url, { ignoreVary: true }));
        }
    } finally {
        await caches.delete(paso);
    }
}

self.addEventListener('install', e => {
    // skipWaiting solo con la carcasa entera dentro.
    e.waitUntil(precachea().then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        // Defensa en profundidad: si por lo que sea esta caché no está
        // completa (cuota, copia interrumpida), no se borra ninguna otra
        // ni se reclama el control. La buena anterior sigue ahí.
        const cache = await caches.open(CACHE);
        const completa = (await Promise.all(
            PRECACHE.map(a => cache.match(a.url, { ignoreVary: true })))).every(Boolean);
        if (!completa) return;
        const keys = await caches.keys();
        await Promise.all(
            keys.filter(k => k !== CACHE && k !== DATA_CACHE).map(k => caches.delete(k)));
        await podaDatos();
        await self.clients.claim();
    })());
});

const ESPERA_RED = 20000; // la geometría bus de TMB son 620 KB: a 8 s moría en móvil
const ESPERA_JSON_VIEJO = 8000; // a que conteste la red antes de servir lo viejo
const MAX_EDAD_DATOS = 30 * 24 * 3600 * 1000;
// Un JSON compilado de hace menos de 6 h se sirve al instante y se
// revalida detrás; de más, manda la red. Antes era stale-while-revalidate
// sin edad: el horario de hace tres semanas salía el primero en cada
// arranque y, si la sesión era corta, la revalidación ni llegaba.
const FRESCURA_JSON = 6 * 3600 * 1000;

const selloDe = res => (res && Number(res.headers.get('x-transport-cached-at'))) || 0;

// Lo viejo servido por fallo de red va marcado, con el mismo contrato de
// cabeceras que el relé: nadie tiene que adivinar de cuándo es.
function marcadaObsoleta(res) {
    const cabeceras = new Headers(res.headers);
    cabeceras.set('X-Transport-Stale', '1');
    const sello = selloDe(res);
    if (sello) {
        cabeceras.set('X-Transport-Age',
            String(Math.max(0, Math.floor((Date.now() - sello) / 1000))));
    }
    return new Response(res.body, {
        status: res.status, statusText: res.statusText, headers: cabeceras
    });
}

function guardaDatos(cache, req, res) {
    const cc = res.headers.get('Cache-Control') || '';
    if (/no-store/i.test(cc)) return Promise.resolve();
    const cabeceras = new Headers(res.headers);
    cabeceras.set('x-transport-cached-at', String(Date.now()));
    cabeceras.delete('X-Transport-Stale');
    cabeceras.delete('X-Transport-Age');
    // Sin await en quien llama: esperar a descargar el clon entero antes
    // de responder duplicaba la espera de cada JSON en el navegador (en
    // Node no hay SW: por eso allí volaba).
    return cache.put(req, new Response(res.clone().body, {
        status: res.status, statusText: res.statusText, headers: cabeceras
    })).catch(() => {});
}

async function podaDatos() {
    try {
        const cache = await caches.open(DATA_CACHE);
        const ahora = Date.now();
        for (const req of await cache.keys()) {
            const res = await cache.match(req);
            const sello = selloDe(res);
            if (!sello || ahora - sello > MAX_EDAD_DATOS) await cache.delete(req);
        }
    } catch { /* podar es higiene, no debe romper la activación */ }
}

function networkFirst(req, cacheName, espera, opciones) {
    return caches.open(cacheName).then(async cache => {
        const cached = await cache.match(req, { ignoreVary: true });
        try {
            const ctrl = new AbortController();
            const id = setTimeout(() => ctrl.abort(), espera || ESPERA_RED);
            let res;
            try {
                res = await fetch(req, { ...(opciones || {}), signal: ctrl.signal });
            } finally { clearTimeout(id); }
            if (res && res.ok) {
                guardaDatos(cache, req, res);
                return res;
            }
            // 5xx con copia guardada: mejor dato viejo declarado que error.
            if (res && res.status >= 500 && cached) return marcadaObsoleta(cached);
            return res;
        } catch {
            return cached ? marcadaObsoleta(cached)
                : new Response('', { status: 503, statusText: 'Offline' });
        }
    });
}

const esHost = (host, dominio) => host === dominio || host.endsWith('.' + dominio);

// El alcance real del SW (…/Transport/ en Pages, / en local): la
// navegación propia y nap/ se miden desde aquí, no a ojo.
function alcance() {
    if (self.registration && self.registration.scope) return new URL(self.registration.scope);
    return new URL('./', self.location.href);
}
const esNavegacionPropia = url => {
    const base = alcance();
    return url.origin === base.origin
        && (url.pathname === base.pathname || url.pathname === base.pathname + 'index.html');
};

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET') return;
    const url = new URL(e.request.url);

    // La red de TMB ahora llega por el relé (/tmb/v1/transit/…): sin esta
    // excepción, la regla del relé la mandaba a red siempre y se perdía la
    // caché de metadatos que tenía cuando iba directa a api.tmb.cat.
    const transitRele = esHost(url.hostname, 'workers.dev')
        && url.pathname.includes('/tmb/v1/transit/');

    // 1. Tiempo real y planificador: directo a red, jamás desde caché
    if (esHost(url.hostname, 'tram.cat') ||
        (esHost(url.hostname, 'workers.dev') && !transitRele) ||
        url.hostname === 'dadesobertes.fgc.cat' ||
        esHost(url.hostname, 'ambmobilitat.cat') ||
        (url.hostname === 'api.tmb.cat' && !url.pathname.startsWith('/v1/transit/'))) {
        return;
    }

    // 2. Metadatos estáticos de red (trazados/estaciones/accesos de TMB y Overpass): Network-First
    if (transitRele || (url.hostname === 'api.tmb.cat' && url.pathname.startsWith('/v1/transit/')) ||
        url.hostname.startsWith('overpass') || url.hostname.includes('.overpass')) {
        e.respondWith(networkFirst(e.request, DATA_CACHE));
        return;
    }

    // 3. Librerías versionadas del CDN (Leaflet / MapLibre GL): Cache-First
    // para arranque offline; la copia buena ya viene de la precache.
    // Van con SRI (integrity + crossorigin): una copia opaca de antes del
    // SRI no puede verificarse y el navegador la rechazaría, así que se
    // descarta y se baja de nuevo en modo CORS.
    if (url.hostname === 'unpkg.com') {
        e.respondWith(
            caches.open(CACHE).then(cache =>
                cache.match(e.request, { ignoreVary: true }).then(cached =>
                    (cached && cached.type !== 'opaque') ? cached : fetch(e.request).then(res => {
                        if (res && res.ok) cache.put(e.request, res.clone());
                        return res;
                    }))
            )
        );
        return;
    }

    if (url.origin !== self.location.origin) return;

    // 4. Navegación: red primero (HTML siempre de la última versión, que
    // pide sus JS/CSS versionados); sin red o lenta, la copia guardada.
    // Solo la navegación PROPIA (el alcance o su index.html): antes
    // cualquier navegación bajo el alcance —una página de docs, un 404
    // con 200— sobrescribía el index offline. Y solo se guarda si es de
    // ESTA versión: un index nuevo en la caché vieja pediría JS ?v=
    // siguiente que esta carcasa no tiene, y el offline se rompería justo
    // al actualizar; el index nuevo lo precachea su propio SW.
    if (e.request.mode === 'navigate') {
        if (!esNavegacionPropia(url)) return;
        e.respondWith((async () => {
            const cache = await caches.open(CACHE);
            try {
                const ctrl = new AbortController();
                const id = setTimeout(() => ctrl.abort(), 4000);
                const res = await fetch(e.request, { signal: ctrl.signal, cache: 'no-cache' })
                    .finally(() => clearTimeout(id));
                if (res && res.ok) {
                    const copia = res.clone();
                    e.waitUntil(copia.text().then(html => {
                        if (html.includes('?' + VER)) {
                            return cache.put('./index.html', new Response(html, {
                                status: res.status, statusText: res.statusText,
                                headers: res.headers
                            }));
                        }
                    }).catch(() => {}));
                }
                return res;
            } catch {
                return (await cache.match('./index.html', { ignoreVary: true }))
                    || (await cache.match('./', { ignoreVary: true }))
                    || (await caches.match('./index.html', { ignoreVary: true }))
                    || new Response('', { status: 503, statusText: 'Offline' });
            }
        })());
        return;
    }

    // 5. NAP: las celdas/horarios/patrones NO pasan por esta caché. Su
    // caché es IndexedDB, con la versión del manifiesto en la clave y en
    // la URL (nap.js); una segunda copia aquí, sin versión, servía la
    // celda vieja para que el cliente la guardara como nueva. El
    // manifiesto sí: ligero, red primero sin caché HTTP de por medio, y
    // la copia declarada obsoleta si no hay red.
    if (url.pathname.startsWith(alcance().pathname + 'nap/')) {
        if (url.pathname.endsWith('/nap/celdas.json')) {
            e.respondWith(networkFirst(e.request, DATA_CACHE, 4000, { cache: 'no-cache' }));
        }
        return;
    }

    // 6. Horarios y geometrías JSON compiladas, por edad (FRESCURA_JSON):
    // recientes al instante con revalidación detrás —network-first siempre
    // hacía esperar a la red en cada arranque—, viejos o sin sello a la
    // red primero, y la copia solo si la red falla, marcada obsoleta.
    // Un JSON de la carcasa (taxi-parades.json?v=…) manda desde la
    // carcasa: antes este handler lo interceptaba y la precache no servía.
    if (url.pathname.endsWith('.json')) {
        e.respondWith((async () => {
            const carcasa = await caches.open(CACHE);
            const enCarcasa = await carcasa.match(e.request, { ignoreVary: true });
            if (enCarcasa) return enCarcasa;
            const cache = await caches.open(DATA_CACHE);
            const cached = await cache.match(e.request, { ignoreVary: true });
            const sello = selloDe(cached);
            const forzado = e.request.cache === 'reload' || e.request.cache === 'no-store';
            if (cached && sello && !forzado && Date.now() - sello <= FRESCURA_JSON) {
                e.waitUntil(fetch(e.request).then(res => {
                    if (res && res.ok) return guardaDatos(cache, e.request, res);
                }).catch(() => {}));
                return cached;
            }
            return networkFirst(e.request, DATA_CACHE, ESPERA_JSON_VIEJO);
        })());
        return;
    }

    // 7. Carcasa local: los JS/CSS versionados (?v=169) son inmutables por
    // versión, cache-first exacto; lo demás (iconos) revalida detrás. Una
    // petición sin query o de otra versión no casa con la caché y va a red.
    e.respondWith(
        caches.open(CACHE).then(cache =>
            cache.match(e.request, { ignoreVary: true }).then(cached => {
                // Versionado y presente: inmutable, ni revalidar (el
                // servidor ignora la query y devolvería la versión
                // siguiente dentro de la caché de esta).
                if (cached && url.searchParams.has('v')) return cached;
                const red = fetch(e.request).then(res => {
                    if (res && res.ok) cache.put(e.request, res.clone());
                    return res;
                }).catch(() => cached);
                // La revalidación no muere con la respuesta cacheada.
                if (cached) e.waitUntil(red.catch(() => {}));
                return cached || red;
            })
        )
    );
});
