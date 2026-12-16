'use strict';
// v198: captura Josep 2026-12-12 08:57, Altafulla-Tamarit. Al desplegar
// R15 10:05 cap a Barcelona Estació de França salía «✕ Línia no
// disponible». Causa: la salida era NAP (itin.mode='nap') y
// toggleItinerary no tenía rama NAP: caía en el else de tramItinerary,
// que buscaba TRAM_LINES[undefined]. El recorrido existía.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const nap = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
const shards = fs.readFileSync(path.join(ROOT, 'scripts/gtfs_shards.py'), 'utf8');

assert(app.includes("d.itin.mode === 'nap'"), 'toggleItinerary tiene rama NAP');
assert(!app.includes('else nodes = await tramItinerary(d.itin);'),
    'ningún modo desconocido cae en tramItinerary');
assert(nap.includes('async function itinerario(itin)'), 'Nap.itinerario existe');
assert(shards.includes('patrones_nap') && shards.includes('"p", f"{pi}.json"'),
    'build NAP publica patrón exacto por expedición');

// Datos anteriores a v198 (sin patrón): rescate Renfe exacto por
// estación + hora + destino con el horario compilado real.
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'trozo ' + desde);
    return app.slice(a, b);
};
const codigo = trozo('const mismoSitio =', 'async function confirmaParadaBajada')
    + trozo('// Recorrido de una salida NAP.', 'async function renfeItinerary');
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'renfe-md.json'), 'utf8'));
d._cum = d.pats.map(p => { const c = [0]; p[3].forEach(m => c.push(c[c.length - 1] + m)); return c; });
d._at = new Map();
d.pats.forEach((p, pi) => {
    for (let k = 0; k < p[2].length - 1; k++) {
        if (!d._at.has(p[2][k])) d._at.set(p[2][k], []);
        d._at.get(p[2][k]).push(pi, k);
    }
});
const ctx = vm.createContext({
    console,
    t: s => s,
    window: { Nap: { itinerario: async () => null, paradasCargadas: () => [] } },
    ensureRenfeMD: async () => d
});
vm.runInContext(codigo, ctx);

(async () => {
    const nodes = await ctx.napItinerary({
        mode: 'nap', line: 'R15', head: 'BARCELONA ESTACIÓ DE FRANÇA',
        code: '929:71502', name: 'Altafulla-Tamarit',
        lat: 41.13665, lon: 1.37341, salidaMin: 10 * 60 + 5,
        op: 'RENFE OPERADORA'
    }, { dest: 'BARCELONA ESTACIÓ DE FRANÇA' });
    assert(nodes.length >= 5, 'recorrido real con paradas intermedias');
    assert.strictEqual(nodes[0].name, 'Altafulla-Tamarit');
    assert(/França/.test(nodes[nodes.length - 1].name), 'termina en França');
    assert(!nodes.aviso, 'sin degradación: es el recorrido real');

    // Patrón NAP v198: Nap.itinerario corta desde la posición exacta.
    const fetchAntes = global.fetch;
    global.fetch = async url => ({
        ok: true,
        // Manifiesto y patrón de la misma compilación: Nap.itinerario
        // comprueba la versión antes de usar el patrón.
        json: async () => String(url).includes('celdas.json')
            ? { v: '2026-12-12', celda_grados: 0.2, celdas: {} }
            : ({ v: '2026-12-12', nodes: [
            ['1:a', 'Origen', 41, 1, 0], ['1:b', 'Altafulla-Tamarit', 41.13, 1.37, 30],
            ['1:c', 'Tarragona', 41.11, 1.24, 42],
            ['1:d', 'Barcelona Estació de França', 41.38, 2.18, 98]
        ] })
    });
    try {
        const nctx = vm.createContext({
            console, window: {}, document: { documentElement: { lang: 'ca' } },
            localStorage: { getItem: () => null }, fetch: global.fetch,
            CustomEvent: class {}
        });
        vm.runInContext(nap, nctx);
        const exactos = await nctx.window.Nap.itinerario({
            pi: 'abc123', k: 1, code: '1:b', salidaMin: 605
        });
        assert.deepStrictEqual([...exactos.map(n => n.name)],
            ['Altafulla-Tamarit', 'Tarragona', 'Barcelona Estació de França']);
        assert.strictEqual(exactos[2].horaMin, 605 + 68);
    } finally { global.fetch = fetchAntes; }

    console.log('✓ v198: R15 10:05 Altafulla despliega recorrido real, sin «Línia no disponible»');
})().catch(e => { console.error(e); process.exit(1); });
