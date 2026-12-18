'use strict';
// Buscador: ordenar las respuestas a voluntad, sin red ni reloj real.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../app.js'), 'utf8');
function tramo(desde, hasta) {
    const i = src.indexOf(desde), j = src.indexOf(hasta, i);
    assert(i >= 0 && j > i, desde);
    return src.slice(i, j);
}
const input = { value: '' };
const pendientes = [];
const tick = () => new Promise(resolve => setImmediate(resolve));
const ctx = vm.createContext({
    window: {}, destDebounce: null, homePickMode: false, sugSel: -1,
    document: { getElementById: id => id === 'destInput' ? input : {
        style: {}, classList: { remove() {} }, setAttribute() {}
    } },
    clearTimeout() {}, setTimeout(fn) { ctx.dispara = fn; },
    t: (s, vars) => s.replace('{q}', vars?.q).replace('{n}',vars?.n),
    renderSuggestions(estado) { ctx.estado = estado; },
    paradasPorNombre: async q => [{ name: q, stop: {} }],
    buscaDirecciones: () => new Promise(resolve => pendientes.push(resolve)),
    getTmbBusStops: () => new Promise(resolve => pendientes.push(resolve))
});
vm.runInContext(tramo('const esNumParada =', '// Las direcciones las da Photon') +
    tramo('async function sugerenciaParada(', '// Paradas y estaciones que') +
    tramo('const catalogosEnCurso =', 'async function paradasPorNombre('), ctx);
const nombres = () => Array.from(ctx.window._destSugs, x => x.name);
async function escribe(q) {
    input.value = q;
    ctx.onDestInput();
    await tick();
}
(async () => {
    await escribe('sants');
    ctx.dispara();
    await escribe('gracia');
    ctx.dispara();
    await escribe('sants');
    ctx.dispara();
    pendientes[2]([{ name: 'Carrer de Sants' }]);
    pendientes[1]([{ name: 'Gràcia' }]);
    pendientes[0]([{ name: 'Sants obsoleto' }]);
    await tick();
    assert.deepEqual(nombres(), ['sants', 'Carrer de Sants']);
    await escribe('luna');
    assert.deepEqual(nombres(), ['luna']);
    ctx.dispara();
    ctx.reiniciaSugerencias();
    ctx.window._destSugs = [{ name: 'Favorita' }];
    pendientes[3]([{ name: 'Calle Luna' }]);
    await tick();
    assert.deepEqual(nombres(), ['Favorita']);

    await escribe('123');
    assert.deepEqual(nombres(), ['Parada 123']);
    await escribe('');
    pendientes[4]([[123,'No debe reaparecer']]);
    await tick();
    assert.deepEqual(nombres(), []);

    ctx.paradasPorNombre = async () => [];
    await escribe('xy');
    assert.match(ctx.estado, /Sin resultados para «xy»/);
    await escribe('x');
    assert.deepEqual(nombres(), []);

    let llamadas = 0;
    const carga = async () => { llamadas++; return []; };
    await Promise.all([ctx.catalogoBusca(carga),ctx.catalogoBusca(carga)]);
    assert.equal(llamadas, 1);
    await ctx.catalogoBusca(carga);
    assert.equal(llamadas, 2);
    console.log('✓ v253: búsquedas solapadas, favoritas, número, borrado y catálogos compartidos');
})().catch(err => { console.error(err); process.exitCode = 1; });
