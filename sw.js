// Service worker de Som-hi!: cachea la carcasa de la app y los horarios
// compilados (.json) visitados para funcionar bajo tierra sin cobertura.
// Los datos en tiempo real (iBus, iMetro, iTransit, TRAM, FGC, AMB, relé)
// NUNCA se cachean: sin red deben fallar al instante para que la app active
// el respaldo de horarios GTFS compilados.
const CACHE = 'transport-bcn-v163';
const DATA_CACHE = 'transport-bcn-data-v2';
const SHELL = [
    './', './index.html', './styles.css', './app.js', './db.js',
    './fichas.js', './intro.js', './pwa.js', './nap-rt.js', './viaje.js', './trayecto.js', './bottom_sheet.js', './capas.js', './linea.js', './network.js', './paradas.js', './nap.js',
    './vehicles.js', './estimados.js', './encuadre.js', './logos.js', './timeline.js',
    './assets/leaflet.polylineoffset.js',
    './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon-64.png', './manifest.webmanifest', './assets/mark-donut.png'
];

self.addEventListener('install', e => {
    // Cada fichero por su cuenta: addAll es todo-o-nada y un 404 dejaba
    // la carcasa entera sin cachear en silencio.
    e.waitUntil(caches.open(CACHE)
        .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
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

    // 4. Horarios y geometrías JSON compiladas del propio dominio: Network-First
    // (siempre frescos con red; disponibles bajo tierra si ya se descargaron)
    if (url.origin === self.location.origin && url.pathname.endsWith('.json')) {
        e.respondWith(networkFirst(e.request, DATA_CACHE));
        return;
    }

    // 5. Carcasa local (HTML, CSS, JS, iconos): Cache-First con revalidación en segundo plano
    if (url.origin === self.location.origin) {
        e.respondWith(
            caches.open(CACHE).then(cache =>
                cache.match(e.request).then(cached => {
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
