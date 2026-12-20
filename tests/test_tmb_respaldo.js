const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../estimados.js'), 'utf8');
const inicio = src.indexOf('const UNA =');
const fin = src.indexOf('async function fetchJson', inicio);
const llamadas = [];
const contexto = {
    vivos: new Map(),
    RELAY: 'https://example.test',
    TABLA: { tmb: { rec: new Map([['L1|Fondo', { stops: ['m1', 'm2'], acum: [0, 2] }]]) } },
    tmbSchedArrivals: async () => [
        { line: 'L1', dest: 'Fondo', arriveAt: Date.now(), sched: true },
        { line: 'L1', dest: 'Fondo', arriveAt: Date.now(), sched: true, caducado: true }
    ],
    fetchJson: async url => {
        llamadas.push(url);
        return url.includes('/vivo?') ? { metro: { 1: { d: [] }, 2: null } } : [{ codi_estacio: 2 }];
    }
};
vm.runInNewContext(src.slice(inicio, fin), contexto);
(async () => {
    const sondas = [{ id: '1' }, { id: '2' }];
    const r = await contexto.sondeaVivo('metro', sondas);
    assert.equal(r[0].length, 0);
    assert.equal(r[1][0].codi_estacio, 2);
    assert.equal(llamadas.length, 2);
    assert(llamadas[1].endsWith('/imetro/estacions/2'));
    const salida = [];
    await contexto.horarioTmb('metro', sondas, salida);
    assert.equal(salida.length, 1);
    assert.equal(salida[0].cod, 'm2');
    assert.equal(salida[0].horarioTmb, true);
})().catch(err => { console.error(err); process.exitCode = 1; });
