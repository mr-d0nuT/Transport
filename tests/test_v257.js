// Regresiones de la vista AR, la espera y los transbordos largos.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert').strict;
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const minutos = n => n * 60000;
const salida = Date.now() + minutos(10);
const ctx = vm.createContext({
    penaSinEscaleras: () => 0, sinEscaleras: () => false,
    caminatasReales: async its => its, rutaCortada: () => null,
    planAt: async () => [], getDistance: () => 1200, fusionaCaminatas: ls => ls
});
function usa(ini, fin) {
    const a = app.indexOf(ini), b = app.indexOf(fin, a);
    assert(a >= 0 && b > a, ini);
    vm.runInContext(app.slice(a, b), ctx);
}
usa('function eligeSalidaMapa(', 'function sigueAcercamiento(');
usa('function arLayout(', 'function renderArScene(');
usa('const MAX_WALK_MIN =', 'function verOpcionAndando(');
usa('function journeyWalkDist(', 'const codigoEstacion = p');
usa('function itinCoherente(', 'async function gatherJourneys(');
usa('async function acortaEnlace(', '// OpenStreetMap');
vm.runInContext('const AR_HALF_FOV = 33;', ctx);

// Ni siquiera un GPS en el destino puede adelantar el embarque manual.
usa('function onTripPosition(', 'function enEspera(');
ctx.activeTrip = { it: { _directoFijado: true, _esperaOk: true }, estado: { fase: 'espera' },
    maquina: {}, rt: { pts: [[41, 1], [41, 2]] } };
ctx.pintaMiPosicion = (lat, lon, tipo) => { ctx.marca = [lat, lon, tipo]; };
ctx.projectOnRoute = (rt, lat, lon) => ({ along: lon - 1 });
ctx.arState = { open: false };
ctx.onTripPosition({ coords: { latitude: 41, longitude: 2 } });
assert.deepEqual(ctx.marca, [41, 2, 'persona']);
assert.equal(ctx.activeTrip.lastProj.along, 0);
assert.equal(ctx.activeTrip.estado.fase, 'espera');

// Regional partido en dos registros de Rodalies. Sin ida y vuelta
// compatibles y una línea inequívoca, conservar el nombre de la fuente.
usa('function lineaRegional(', '// Cortacircuitos del directo de Renfe');
const rn = {
    stops: ['RNF:', 'RCE:'].flatMap(prefijo => Array.from({length: 6}, (_, i) => [prefijo + i])),
    lines: [['Regional'], ['RL4'], ['RL3']],
    pats: [
        [0, 0, [0,1,2,3,4,5], [12,8,7,11,9], [1,490]],
        [1, 0, [7,8,9,10,11], [8,7,11,9], [2,505]],
        [1, 1, [11,10,9,8,7,6], [9,11,7,8,12], [3,650]]
    ]
};
const servicios = new Set([1,2,3]);
assert.equal(ctx.lineaRegional(rn, 0, servicios), 'RL4');
assert.equal(ctx.lineaRegional(rn, 0, new Set([1,2])), null);
rn.pats[1][3][0]++;
assert.equal(ctx.lineaRegional(rn, 0, servicios), null);
rn.pats[1][3][0]--;
rn.pats.push([2, 0, ...rn.pats[1].slice(2)]);
assert.equal(ctx.lineaRegional(rn, 0, servicios), null);

// El nombre de línea puede ser distinto en los dos feeds de Renfe.
// Nunca sustituir la matrícula confirmada por otro tren de esa línea.
const sel = { red: 'renfe', prefijo: 'v:', d: { line: 'R2S', numeroTren: '00123', itin: {} } };
const tren = (linea, obsoleto = false) => ({ datos: { linea, red: 'renfe', obsoleto } });
const vivos = new Map([['renfe:124', tren('R2S')], ['renfe:123', tren('REG')]]);
assert.equal(ctx.eligeSalidaMapa(sel, vivos), 'renfe:123');
vivos.get('renfe:123').datos.obsoleto = true;
assert.equal(ctx.eligeSalidaMapa(sel, vivos), null);
const bus = { red: 'bus', prefijo: 'e:', d: { line: '47', dest: 'Mar', itin: { mode: 'bus' }, arriveAt: salida },
    parada: { name: 'Plaza' }, fuente: { etaEnParada: () => salida } };
const b = { datos: { linea: '47', red: 'tmb', modo: 'bus', destino: 'Mar' } };
assert.equal(ctx.eligeSalidaMapa(bus, new Map([['a', b], ['b', b]])), null);
assert.equal(ctx.eligeSalidaMapa(bus, new Map([['a', b]])), 'a');
bus.id = 'a';
assert.equal(ctx.eligeSalidaMapa(bus, new Map([['b', b]])), null);

// Siete paradas alineadas, solo dos filas disponibles.
const items = Array.from({ length: 7 }, (_, i) => ({ s: i, el: { style: {} }, rel: 0, dist: i }));
ctx.arLayout(items, 320, 115, 6);
assert.deepEqual(items.filter(x => !x.el.hidden).map(x => x.s), [6, 0]);
assert.notEqual(items[0].el._row, items[1].el._row);

const pie = (distance, min) => ({ transitLeg: false, distance, duration: min * 60 });
const viaje = (metros, min, dur) => ({ legs: [pie(metros, min)], startTime: salida, endTime: salida + minutos(dur) });
const base = viaje(130, 2, 70);
const corta = viaje(850, 12, 49);
assert.deepEqual(ctx.descartaCaminatasEvitables([corta, base]), [base]);
assert.equal(ctx.descartaCaminatasEvitables([corta]).length, 0);
assert.equal(ctx.opcionAndando(base, [corta]).ahorro, 21);
assert.equal(ctx.opcionAndando(base, [viaje(1750, 25, 49)]), null);
assert.equal(ctx.opcionAndando(base, [viaje(1750, 25, 35)]).ahorro, 35);
assert.equal(ctx.opcionAndando(base, [{ ...corta, _corte: true }]), null);

(async () => {
    const sants = { name: 'Sants', lat: 41.38, lon: 2.14 };
    const fleming = { name: 'Fleming', lat: 41.39, lon: 2.13, arrival: salida + minutos(24) };
    const maria = { name: 'Maria Cristina', lat: 41.388, lon: 2.126, arrival: salida + minutos(26) };
    const palma = { name: 'La Palma', lat: 41.412, lon: 1.971, arrival: salida + minutos(51) };
    const r16 = { transitLeg: true, endTime: salida, startTime: salida - minutos(64) };
    const walk = { ...pie(1682, 25), from: sants, to: fleming, startTime: salida, endTime: salida + minutos(25) };
    const e8 = { transitLeg: true, routeShortName: 'e8', from: fleming, to: palma,
        _stops: [fleming, maria, palma], startTime: fleming.arrival, endTime: palma.arrival };
    const it = { legs: [r16, walk, e8], duration: 115 * 60, startTime: r16.startTime, endTime: e8.endTime };
    assert(!ctx.itinCoherente(it, it.startTime), '25 min a pie no caben en 24');
    assert.equal(ctx.opcionAndando({ ...base, endTime: it.endTime + minutos(60) }, [it]), null);
    const metro = { transitLeg: true, routeShortName: 'L3', startTime: salida + minutos(10), endTime: salida + minutos(17) };
    ctx.saltosTmb = async (_, fin) => fin === maria ? [{ legs: [metro], startTime: metro.startTime,
        endTime: metro.endTime, duration: 420 }] : [];
    const [mejor] = await ctx.acortaCaminatas([it], it.startTime);
    assert.equal(mejor.legs[1].routeShortName, 'L3');
    assert.equal(mejor.legs[2].from.name, maria.name);
    assert.equal(mejor.legs[2].startTime, maria.arrival);
    assert.equal(mejor.legs[2].endTime, palma.arrival);
    assert.equal(mejor.legs[2]._stops.length, 2);
    assert.equal(e8.from, fleming);
    assert(ctx.itinCoherente(mejor, it.startTime));
    metro.endTime = maria.arrival + 1;
    assert.equal((await ctx.acortaCaminatas([it], it.startTime))[0], it);
    console.log('v257 · selección, AR, margen y alternativa a pie OK');
})().catch(err => { console.error(err); process.exitCode = 1; });
