// Service worker de Som-hi!: cachea la carcasa de la app y los horarios
// compilados (.json) visitados para funcionar bajo tierra sin cobertura.
// Los datos en tiempo real (iBus, iMetro, iTransit, TRAM, FGC, AMB, relé)
// NUNCA se cachean: sin red deben fallar al instante para que la app active
// el respaldo de horarios GTFS compilados.
const CACHE = 'transport-bcn-v137';
const DATA_CACHE = 'transport-bcn-data-v1';
const SHELL = [
    './', './index.html', './styles.css', './app.js', './db.js',
    './bottom_sheet.js', './capas.js', './network.js', './paradas.js',
    './vehicles.js', './estimados.js', './encuadre.js', './logos.js', './timeline.js',
    './assets/leaflet.polylineoffset.js',
    './icon-192.png', './favicon-64.png', './manifest.webmanifest', './assets/mark-donut.png'
];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
    self.skipWaiting();
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(k => k !== CACHE && k !== DATA_CACHE).map(k => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

function networkFirst(req, cacheName) {
    return caches.open(cacheName).then(cache =>
        fetch(req).then(res => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
        }).catch(() =>
            cache.match(req).then(cached => cached || new Response('', { status: 503, statusText: 'Offline' }))
        )
    );
}

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET') return;
    const url = new URL(e.request.url);

    // 1. Tiempo real y planificador: directo a red, jamás desde caché
    if (url.hostname.includes('tram.cat') ||
        url.hostname.includes('workers.dev') ||
        url.hostname.includes('dadesobertes.fgc.cat') ||
        url.hostname.includes('ambmobilitat.cat') ||
        (url.hostname.includes('api.tmb.cat') && !url.pathname.startsWith('/v1/transit/'))) {
        return;
    }

    // 2. Metadatos estáticos de red (trazados/estaciones/accesos de TMB y Overpass): Network-First
    if ((url.hostname.includes('api.tmb.cat') && url.pathname.startsWith('/v1/transit/')) ||
        url.hostname.includes('overpass')) {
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
                    return cached || red;
                })
            )
        );
    }
});
