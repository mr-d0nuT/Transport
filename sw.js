// Service worker de Som-hi!: cachea la carcasa de la app y los horarios
// compilados (.json) visitados para funcionar bajo tierra sin cobertura.
// Los datos en tiempo real (iBus, iMetro, iTransit, TRAM, FGC, AMB, relé)
// NUNCA se cachean: sin red deben fallar al instante para que la app active
// el respaldo de horarios GTFS compilados.
const CACHE = 'transport-bcn-v239';
const VER = 'v=239';
const DATA_CACHE = 'transport-bcn-data-v2';
// Carcasa versionada: el HTML pide cada JS/CSS con ?v=169 y el SW guarda
// exactamente esas URL. Un HTML viejo pide ?v=163 (o sin query): no está en
// esta caché y va a red, así que jamás se mezcla HTML nuevo con JS viejo
// (v163 en producción: indicador de v162 sin segundos colgado 40 s).
const SHELL = [
    './', './index.html',
    ...['styles.css', 'app.js', 'db.js', 'fichas.js', 'intro.js', 'pwa.js',
        'nap-rt.js', 'viaje.js', 'trayecto.js', 'bottom_sheet.js', 'capas.js',
        'linea.js', 'network.js', 'paradas.js', 'nap.js', 'vehicles.js',
        'estimados.js', 'encuadre.js', 'logos.js', 'timeline.js',
        'bicing.js', 'taxi.js', 'taxi-parades.json',
        'assets/leaflet.polylineoffset.js'].map(u => './' + u + '?' + VER),
    './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon-64.png', './manifest.webmanifest', './assets/mark-somhi.png'
];

self.addEventListener('install', e => {
    // Cada fichero por su cuenta: addAll es todo-o-nada y un 404 dejaba
    // la carcasa entera sin cachear en silencio.
    // cache:'reload' salta la caché HTTP (GitHub Pages sirve max-age=600):
    // sin esto el SW nuevo precacheaba el JS de la versión anterior.
    e.waitUntil(caches.open(CACHE)
        .then(c => Promise.allSettled(SHELL.map(u =>
            fetch(u, { cache: 'reload' }).then(r => { if (r && r.ok) return c.put(u, r); }))))
        .catch(() => {}));
    self.skipWaiting();
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(k => k !== CACHE && k !== DATA_CACHE).map(k => caches.delete(k))
            ))
            .then(() => podaDatos())
            .then(() => self.clients.claim())
    );
});

const ESPERA_RED = 20000; // la geometría bus de TMB son 620 KB: a 8 s moría en móvil
const MAX_EDAD_DATOS = 30 * 24 * 3600 * 1000;

async function podaDatos() {
    try {
        const cache = await caches.open(DATA_CACHE);
        const ahora = Date.now();
        for (const req of await cache.keys()) {
            const res = await cache.match(req);
            const sello = res && Number(res.headers.get('x-transport-cached-at'));
            if (!sello || ahora - sello > MAX_EDAD_DATOS) await cache.delete(req);
        }
    } catch { /* podar es higiene, no debe romper la activación */ }
}

function networkFirst(req, cacheName) {
    return caches.open(cacheName).then(async cache => {
        const cached = await cache.match(req);
        try {
            const ctrl = new AbortController();
            const id = setTimeout(() => ctrl.abort(), ESPERA_RED);
            let res;
            try {
                res = await fetch(req, { signal: ctrl.signal });
            } finally { clearTimeout(id); }
            if (res && res.ok) {
                const cc = res.headers.get('Cache-Control') || '';
                if (!/no-store/i.test(cc)) {
                    const cabeceras = new Headers(res.headers);
                    cabeceras.set('x-transport-cached-at', String(Date.now()));
                    // Sin await: esperar a descargar el clon entero antes de
                    // responder duplicaba la espera de cada JSON en el
                    // navegador (en Node no hay SW: por eso allí volaba).
                    cache.put(req, new Response(res.clone().body, {
                        status: res.status, statusText: res.statusText, headers: cabeceras
                    })).catch(() => {});
                }
                return res;
            }
            // 5xx con copia guardada: mejor dato viejo que error.
            if (res && res.status >= 500 && cached) return cached;
            return res;
        } catch {
            return cached || new Response('', { status: 503, statusText: 'Offline' });
        }
    });
}

const esHost = (host, dominio) => host === dominio || host.endsWith('.' + dominio);

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET') return;
    const url = new URL(e.request.url);

    // 1. Tiempo real y planificador: directo a red, jamás desde caché
    if (esHost(url.hostname, 'tram.cat') ||
        esHost(url.hostname, 'workers.dev') ||
        url.hostname === 'dadesobertes.fgc.cat' ||
        esHost(url.hostname, 'ambmobilitat.cat') ||
        (url.hostname === 'api.tmb.cat' && !url.pathname.startsWith('/v1/transit/'))) {
        return;
    }

    // 2. Metadatos estáticos de red (trazados/estaciones/accesos de TMB y Overpass): Network-First
    if ((url.hostname === 'api.tmb.cat' && url.pathname.startsWith('/v1/transit/')) ||
        url.hostname.startsWith('overpass') || url.hostname.includes('.overpass')) {
        e.respondWith(networkFirst(e.request, DATA_CACHE));
        return;
    }

    // 3. Librerías versionadas del CDN (Leaflet / MapLibre GL): Cache-First para arranque offline
    if (url.hostname === 'unpkg.com') {
        e.respondWith(
            caches.open(CACHE).then(cache =>
                cache.match(e.request).then(cached => cached || fetch(e.request).then(res => {
                    if (res && res.ok) cache.put(e.request, res.clone());
                    return res;
                }))
            )
        );
        return;
    }

    // 4. Horarios y geometrías JSON compiladas: copia al instante y
    // revalidación detrás. Network-First hacía esperar a la red en cada
    // arranque (en Node no hay SW y volaba; en navegador, 0 vehículos).
    if (url.origin === self.location.origin && url.pathname.endsWith('.json')) {
        e.respondWith(caches.open(DATA_CACHE).then(async cache => {
            const cached = await cache.match(e.request);
            const red = fetch(e.request).then(res => {
                if (res && res.ok) {
                    const cabeceras = new Headers(res.headers);
                    cabeceras.set('x-transport-cached-at', String(Date.now()));
                    cache.put(e.request, new Response(res.clone().body, {
                        status: res.status, statusText: res.statusText, headers: cabeceras
                    })).catch(() => {});
                }
                return res;
            }).catch(() => cached || new Response('', { status: 503, statusText: 'Offline' }));
            if (cached) { e.waitUntil(red.catch(() => {})); return cached; }
            return red;
        }));
        return;
    }

    // 5. Navegación: red primero (HTML siempre de la última versión, que
    // pide sus JS/CSS versionados); sin red o lenta, la copia guardada.
    if (e.request.mode === 'navigate') {
        e.respondWith((async () => {
            const cache = await caches.open(CACHE);
            try {
                const ctrl = new AbortController();
                const id = setTimeout(() => ctrl.abort(), 4000);
                const res = await fetch(e.request, { signal: ctrl.signal, cache: 'no-cache' })
                    .finally(() => clearTimeout(id));
                if (res && res.ok) cache.put('./index.html', res.clone()).catch(() => {});
                return res;
            } catch {
                return (await cache.match('./index.html')) || (await cache.match('./'))
                    || new Response('', { status: 503, statusText: 'Offline' });
            }
        })());
        return;
    }

    // 6. Carcasa local: los JS/CSS versionados (?v=169) son inmutables por
    // versión, cache-first exacto; lo demás (iconos) revalida detrás. Una
    // petición sin query o de otra versión no casa con la caché y va a red.
    if (url.origin === self.location.origin) {
        e.respondWith(
            caches.open(CACHE).then(cache =>
                cache.match(e.request).then(cached => {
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
    }
});
