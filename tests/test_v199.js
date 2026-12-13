'use strict';
// v199: captura Josep 2026-12-12 10:01, Altafulla R15 10:05 desplegado
// en v198: «La font no publica les parades intermèdies...» y solo
// origen/destino. La fuente sí publica todo el recorrido.
//
// Causa: la ficha real no era 929:71502 «Altafulla-Tamarit» (lo que
// suponía el test de v198), sino 1536:reg_71502 «Altafulla - Tamarit»
// (celda publicada 205_6, Release nap-data sin p/). El rescate Renfe
// comparaba el sufijo tal cual: reg_71502 ≠ 71502 (RNF:/RCE: en
// renfe-md.json), cero candidatas, degradación origen-destino.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

assert(app.includes('codigoEstacion'), 'código de estación normalizado en el rescate');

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
    // Datos publicados actuales: sin patrón p/, y el destino SÍ está en
    // la zona cargada (por eso v198 degradaba a origen/destino en vez
    // de fallar): si el rescate no casa, este test lo ve.
    window: { Nap: {
        itinerario: async () => null,
        paradasCargadas: () => [{ name: 'BARCELONA ESTACIÓ DE FRANÇA', lat: 41.384, lon: 2.185 }]
    } },
    ensureRenfeMD: async () => d
});
vm.runInContext(codigo, ctx);

(async () => {
    // Itin EXACTO de la captura: conjunto 1536, nombre con espacios,
    // destino en mayúsculas, sin pi/k (datos anteriores a v198).
    const nodes = await ctx.napItinerary({
        mode: 'nap', line: 'R15', head: 'BARCELONA ESTACIÓ DE FRANÇA',
        pi: undefined, k: undefined,
        code: '1536:reg_71502', name: 'Altafulla - Tamarit',
        lat: 41.13645, lon: 1.37453, salidaMin: 10 * 60 + 5,
        op: 'RENFE OPERADORA'
    }, { dest: 'BARCELONA ESTACIÓ DE FRANÇA' });
    assert(!nodes.aviso, 'sin degradación origen-destino: ' + nodes.aviso);
    assert(nodes.length >= 5, 'recorrido completo con intermedias, no 2 nodos');
    assert(/Altafulla/.test(nodes[0].name), 'empieza en Altafulla');
    assert(/França/.test(nodes[nodes.length - 1].name), 'termina en França');
    assert(nodes.some(n => /Tarragona|Torredembarra|Sant Vicenç|Vilanova|Sitges/.test(n.name)),
        'paradas intermedias reales del recorrido');

    // Y el código 929 de v198 sigue casando igual.
    const nodes929 = await ctx.napItinerary({
        mode: 'nap', line: 'R15', head: 'BARCELONA ESTACIÓ DE FRANÇA',
        code: '929:71502', name: 'Altafulla-Tamarit',
        lat: 41.13665, lon: 1.37342, salidaMin: 605, op: 'RENFE OPERADORA'
    }, { dest: 'BARCELONA ESTACIÓ DE FRANÇA' });
    assert(nodes929.length >= 5 && !nodes929.aviso, '929:71502 sigue rescatando');

    console.log('✓ v199: R15 10:05 (1536:reg_71502) despliega todo el recorrido');
})().catch(e => { console.error(e); process.exit(1); });
