// v211: foto Josep 15:45, parada 174 Pau Claris-Aragó. Un 47 parado
// delante de él y arrancando no aparecía: iTransit de esa parada ya
// solo traía el siguiente 47 (cuenta atrás 18:51), el horario
// compilado no se consultaba si había directo de otras líneas, el B24
// salía dos veces (iTransit trae namespace AMB + ambArrivals) y las
// sondas de estimados podían no incluir la parada siguiente del 47.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html'), app = rd('app.js'), est = rd('estimados.js');
assert(html.includes('>v267<') && html.includes('app.js?v=267') &&
    rd('sw.js').includes('transport-bcn-v267') && rd('intro.js').includes('somhi_intro_v267'),
    'v214 coherente');

// --- fusión ficha: función real extraída de app.js ---
const ini = app.indexOf('function fusionaBusVivoHorario');
assert(ini > 0, 'fusión presente');
let nivel = 0, fin = ini;
for (; fin < app.length; fin++) {
    if (app[fin] === '{') nivel++;
    else if (app[fin] === '}' && --nivel === 0) { fin++; break; }
}
const t = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v || {})[k] ?? '');
const fmtTime = ms => new Date(ms).toTimeString().slice(0, 5);
const fusiona = eval('(' + app.slice(ini, fin).replace('function fusionaBusVivoHorario', 'function') + ')');

const ahora = new Date('2026-12-12T15:45:00').getTime();
const min = m => ahora + m * 60000;
// Directo iTransit tal cual la foto: 39 en 1:56, B24 13:32, V17
// 15:56, 47 solo el siguiente a 18:51. Horario compilado: 47 a las
// 15:47 (el que estaba en la parada). AMB repite el B24 a 13:46.
const live = [
    { line: '39', dest: 'Pl. Urquinaona', arriveAt: ahora + 116000 },
    { line: 'B24', dest: 'Barcelona', arriveAt: ahora + 812000 },
    { line: 'V17', dest: 'Port Vell', arriveAt: ahora + 956000 },
    { line: '47', dest: 'Pg. Marítim', arriveAt: ahora + 1131000 }
];
const sched = [
    { line: '39', dest: 'Pl. Urquinaona', arriveAt: min(5), sched: true },
    { line: '47', dest: 'Pg. Marítim', arriveAt: min(2), sched: true },
    { line: 'V17', dest: 'Port Vell', arriveAt: min(0), sched: true }
];
const amb = [{ line: 'B24', dest: 'Barcelona', arriveAt: ahora + 826000 }];
const out = fusiona(live, sched, amb, ahora);
const de = l => out.filter(d => d.line === l);
assert.strictEqual(de('47').length, 1, 'una sola tarjeta 47');
assert.strictEqual(de('47')[0].arriveAt, min(2), '47 inminente según horario, no el de 18:51');
assert(de('47')[0].next && de('47')[0].next.includes('19'), 'el directo lejano queda como siguiente: ' + de('47')[0].next);
assert.strictEqual(de('B24').length, 1, 'B24 no duplicado');
assert.strictEqual(de('39')[0].arriveAt, ahora + 116000, 'directo cercano manda sobre horario');
assert(out.every(d => d.arriveAt >= ahora - 90000), 'nada en el pasado');
assert.strictEqual(de('V17')[0].arriveAt, ahora, 'V17 de horario a las 15:45 también inminente');
assert.deepStrictEqual(out.map(d => d.line), ['V17', '39', '47', 'B24'], 'orden por llegada');
// Sin directo lejano no se inventa inminente: horario normal si falta línea.
const soloSched = fusiona([], sched, [], ahora);
assert.strictEqual(soloSched.length, 3, 'sin directo, horario completo');

// --- estimados: sondas aguas abajo de la parada seleccionada ---
const sandbox = {
    console, setInterval: () => 0, clearInterval: () => {},
    document: { hidden: false, addEventListener: () => {} },
    window: { addEventListener: () => {}, paradaSeleccionada: { type: 'bus', code: '174' } }
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(est, sandbox);
const E = sandbox.window.Estimados._test;
assert(E.sondasSeleccionada && E.conSeleccionada, 'sondas seleccionada expuestas');
// Recorrido real 47: ...1490 -> 174 -> 226 -> 3328 -> 211...
E._tabla.tmb = E.indexa(
    { r: [['47', 'Pg. Marítim', ['1490', '174', '226', '3328', '211'], [2, 2, 2, 2]],
          ['39', 'Pl. Urquinaona', ['1490', '174', '226', '1071'], [3, 3, 2]]] },
    [['1490', 'Pau Claris - Mallorca', 41.394, 2.167],
     ['174', 'Pau Claris - Aragó', 41.39275, 2.16699],
     ['226', 'Pau Claris - Gran Via', 41.391, 2.167],
     ['3328', 'Urquinaona', 41.389, 2.17],
     ['211', 'Via Laietana - Comtal', 41.387, 2.173],
     ['1071', 'Pl Urquinaona', 41.388, 2.17]]);
const sondas = E.sondasSeleccionada('tmb', 'bus').map(x => x.id);
assert(sondas.includes('174') && sondas.includes('226') && sondas.includes('3328'),
    'sondea la parada y las dos siguientes: ' + sondas);
assert.strictEqual(E.sondasSeleccionada('tmb', 'metro').length, 0, 'bus no contamina sondas metro');
// Desde la sonda 226, el 47 en tu parada llega en 2 min: avance lo
// retrocede exactamente al índice de 174.
const r47 = E.recorrido('tmb', '47', 'Pg. Marítim', '226');
assert.strictEqual(E.avance(r47, r47.stops.indexOf('226'), 2), r47.stops.indexOf('174'),
    'bus en la parada seleccionada, pintado en ella');
assert(est.includes('seg < -180'), 'recién pasado por la sonda no desaparece');
assert(app.includes('window.paradaSeleccionada = stop'), 'app expone la parada abierta');
console.log('✓ v211: 47 en parada visible en ficha y mapa, B24 sin duplicar, nada en el pasado');
