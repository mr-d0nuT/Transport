'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const limites = JSON.parse(fs.readFileSync(path.join(root, 'assets/ccaa-limites.json'), 'utf8'));
const codigo = fs.readFileSync(path.join(root, 'nap.js'), 'utf8');
const recorte = (a, b) => codigo.slice(codigo.indexOf(a), codigo.indexOf(b, codigo.indexOf(a)));
const comunidadEn = vm.runInNewContext(recorte('    function comunidadEn(', '    let limitesReq') + '\ncomunidadEn');

const centros = [
    [37.389, -5.984, 'Andalucía'], [41.65, -0.886, 'Aragón'], [43.362, -5.845, 'Asturias'],
    [39.57, 2.65, 'Islas Baleares'], [28.124, -15.437, 'Islas Canarias'], [43.462, -3.81, 'Cantabria'],
    [41.652, -4.728, 'Castilla y León'], [39.86, -4.02, 'Castilla-La Mancha'],
    [41.388, 2.171, 'Cataluña'], [39.47, -0.376, 'Comunidad Valenciana'],
    [38.917, -6.344, 'Extremadura'], [42.88, -8.545, 'Galicia'],
    [40.4168, -3.7038, 'Comunidad de Madrid'], [37.984, -1.13, 'Región de Murcia'],
    [42.8169, -1.644, 'Navarra'], [43.263, -2.934, 'País Vasco'],
    [42.462, -2.445, 'La Rioja'], [35.888, -5.318, 'Ceuta'], [35.292, -2.938, 'Melilla'],
    [38.722, -9.139, null], [40.3, 1.5, null]
];
assert.equal(limites.regiones.length, 19);
for (const [lat, lon, esperado] of centros) assert.equal(comunidadEn(limites, lat, lon), esperado);
const caja = (lat, lng) => ({
    getCenter: () => ({ lat, lng }), getSouth: () => lat - .02, getNorth: () => lat + .02,
    getWest: () => lng - .02, getEast: () => lng + .02
});
const respuesta = (data, ok = true) => ({ ok, json: async () => data });
const tick = () => new Promise(setImmediate);

function entorno({ fallaManifiesto = false } = {}) {
    const pill = { hidden: true, textContent: '', dataset: {} };
    const pendientes = new Map(), llamados = [], timers = new Map();
    const m = { v: 'fixture', celda_grados: .2, celdas: { '202_-19': { n: 1 }, '214_-43': { n: 1 } } };
    let id = 0;
    const window = { dispatchEvent() {}, t: (s, v) => v ? s.replace('{zona}', v.zona) : s };
    const context = {
        window, localStorage: {}, document: { getElementById: () => pill },
        CustomEvent: class {},
        setTimeout(fn, ms) { timers.set(++id, { fn, ms }); return id; }, clearTimeout(i) { timers.delete(i); },
        async fetch(url) {
            llamados.push(url);
            if (url.includes('ccaa-limites')) return respuesta(limites);
            if (url.endsWith('celdas.json')) return respuesta(m, !fallaManifiesto);
            return new Promise(r => pendientes.set(url.match(/nap\/(.*?)\.json/)[1], r));
        },
    };
    vm.runInNewContext(codigo, context);
    return {
        Nap: window.Nap, pill, llamados,
        timer(ms) { for (const [i, t] of [...timers]) if (t.ms === ms) { timers.delete(i); t.fn(); } },
        completa(clave, ok = true) {
            const fin = pendientes.get(clave);
            assert(fin, 'Se pidió realmente la celda ' + clave);
            fin(respuesta({ v: m.v, s: [] }, ok));
        },
    };
}

(async () => {
    const e = entorno();
    const madrid = caja(40.4168, -3.7038), galicia = caja(42.88, -8.545);

    const primero = e.Nap.aseguraViewport(madrid, 13);
    await tick();
    assert.equal(e.pill.hidden, false, 'la carga no espera al temporizador anterior');
    await tick(); e.timer(280); await tick();
    assert.equal(e.pill.textContent, 'Cargando transporte en Comunidad de Madrid…');
    e.Nap.cancelaIndicador('mapa');
    assert(e.pill.hidden, 'al iniciar otro movimiento se limpia inmediatamente');

    const segundo = e.Nap.aseguraZona(42.88, -8.545, true);
    await tick();
    assert.equal(e.pill.dataset.estado, 'cargando');
    assert.equal(e.pill.hidden, false, 'la búsqueda también indica la descarga desde el principio');
    await tick(); e.timer(280); await tick();
    assert.equal(e.pill.textContent, 'Cargando transporte en Galicia…');
    e.completa('202_-19', false); await primero; await tick();
    assert.equal(e.pill.textContent, 'Cargando transporte en Galicia…', 'Madrid no reaparece al fallar tarde');

    e.completa('214_-43'); await segundo; await tick();
    assert(e.pill.hidden, 'se oculta al completar las descargas');
    const n = e.llamados.length;
    await e.Nap.aseguraViewport(galicia, 13); e.timer(280); await tick();
    assert.equal(e.llamados.length, n, 'no se descarga ni se muestra el aviso si ya está en caché');
    assert(e.pill.hidden);

    const falla = e.Nap.aseguraViewport(madrid, 13);
    await tick(); e.completa('202_-19', false); await falla; await tick();
    assert.equal(e.pill.textContent, 'No se pudieron cargar todos los datos de Comunidad de Madrid.');
    e.timer(5000);
    assert(e.pill.hidden);

    await e.Nap.aseguraZona(35.292, -2.938, true); await tick();
    assert.equal(e.pill.textContent, 'Sin datos de transporte para esta zona de Melilla.');
    await e.Nap.aseguraViewport(caja(38.722, -9.139), 13); await tick();
    assert(e.pill.hidden, 'fuera de España no se inventa una comunidad');
    const errorManifest = entorno({ fallaManifiesto: true });
    await errorManifest.Nap.aseguraViewport(madrid, 13); await tick();
    assert.match(errorManifest.pill.textContent, /No se pudieron cargar/);
    console.log('NAP: 19 territorios, mapa y buscador, caché, red caída y cambios rápidos OK');
})().catch(err => { console.error(err); process.exitCode = 1; });
