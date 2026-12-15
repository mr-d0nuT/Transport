// db.js - IndexedDB storage for massive JSONs to free up RAM
const DB_NAME = 'TransportDB';
const DB_VERSION = 1;

let db;
const dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) return resolve(null); // Silent fail
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    // Apertura bloqueada (otra pestaña con versión vieja): no colgar para
    // siempre; a los 3 s se sigue sin caché.
    const limite = setTimeout(() => resolve(null), 3000);
    request.onerror = () => { clearTimeout(limite); resolve(null); };
    request.onblocked = () => { clearTimeout(limite); resolve(null); };
    request.onsuccess = () => { clearTimeout(limite); db = request.result; resolve(db); };
    request.onupgradeneeded = (e) => {
        const _db = e.target.result;
        if (!_db.objectStoreNames.contains('jsons')) {
            _db.createObjectStore('jsons');
        }
    };
}).catch(() => null);

async function setJSON(key, data) {
    const _db = await dbPromise;
    if (!_db) return false; // DB not available, just ignore cache
    return new Promise((resolve) => {
        try {
            const tx = _db.transaction('jsons', 'readwrite');
            const store = tx.objectStore('jsons');
            store.put(data, key);
            // Resuelve cuando la transacción confirma, no cuando encola:
            // antes se daba por guardado algo que aún podía abortar.
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
        } catch(e) { resolve(false); }
    });
}

async function getJSON(key) {
    const _db = await dbPromise;
    if (!_db) return null;
    return new Promise((resolve) => {
        try {
            const tx = _db.transaction('jsons', 'readonly');
            const store = tx.objectStore('jsons');
            const req = store.get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch(e) { resolve(null); }
    });
}

window.DB = { setJSON, getJSON };

// Frescura de una respuesta del relé (relay/worker.js): X-Transport-Stale
// dice si es la última copia válida con el origen caído y X-Transport-Age
// cuántos segundos tiene la copia, también dentro de TTL. Vive aquí, que
// carga antes que app.js y vehicles.js, para que todos los consumidores
// del relé lean el mismo contrato en vez de inventar el suyo. Sin
// cabeceras (fuente directa, relé viejo aún sin desplegar) el dato se
// trata como de ahora: no se degrada lo que no se sabe viejo.
//   { obsoleto, edadSeg, desde }  desde = epoch ms en que nació el dato,
// para fechar cachés en memoria con su hora real y no rejuvenecerlo.
window.FrescuraRele = function (res, ahora) {
    const t = ahora == null ? Date.now() : ahora;
    let obsoleto = false, edadSeg = 0;
    try {
        const h = res && res.headers;
        if (h && typeof h.get === 'function') {
            obsoleto = h.get('X-Transport-Stale') === '1';
            const e = Number(h.get('X-Transport-Age'));
            if (Number.isFinite(e) && e > 0) edadSeg = e;
        }
    } catch { /* una cabecera rota no tumba el dato */ }
    return { obsoleto, edadSeg, desde: t - edadSeg * 1000 };
};
