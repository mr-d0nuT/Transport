'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../app.js'), 'utf8');
const env = vm.createContext({ t: key => key, esc: String, fmtTime: String });
function carga(ini, fin) {
    const a = src.indexOf('function ' + ini + '(');
    const b = src.indexOf('function ' + fin + '(', a);
    assert(a >= 0 && b > a, ini);
    vm.runInContext(src.slice(a, b), env);
}
carga('medidasRuta', 'avisoAndandoHTML');
const ahora = Date.now(), m = 60000;
const viaje = (metros, minutos, cambios = 0) => ({
    legs: [{ duration: 300, distance: metros }, ...Array.from({ length: cambios + 1 },
        () => ({ transitLeg: true, startTime: ahora + 10*m }))],
    endTime: ahora + minutos*m
});
const corta = viaje(180, 39), rapida = viaje(420, 31, 1);
env.journeyItins = [corta, rapida, { ...viaje(50, 20), _corte: true }, { ...viaje(870, 12), _ahorroPie: {} }];
const html = env.comparaRutasHTML();
assert.match(html, /data-choice="1".*?Llegar antes/s);
assert.match(html, /data-choice="0".*?Andar menos/s);
assert.equal((html.match(/data-choice/g) || []).length, 2);
env.journeyItins = [corta, viaje(470, 48, 1)];
assert.equal(env.comparaRutasHTML(), '');
assert.equal(env.medidasRuta(corta, 0).caminar, 300000);
assert.equal(env.avisoSalida(10, 12, 9, 'ok'), 'ok');
assert.match(env.avisoSalida(10, 12, 10), /Sal ya/);
assert.match(env.avisoSalida(10, 12, 13), /Falta tiempo/);
carga('serviciosCompatibles', 'pintaEspera');
const red = {
    stops: [['RNF:1'], ['RNF:2'], ['RNF:3'], ['RCE:1'], ['RCE:3'], ['RNF:4']],
    pats: [[0,0,[0,1,2]], [0,0,[3,4]], [0,0,[2,0]], [0,0,[0,5]]],
    _cum: [[0,6,9],[0,12],[0,8],[0,17]]
};
const dep = (pi, min, k=0) => ({ line: 'R' + pi, itin: { mode:'rsched', pi, k }, sched: true, arriveAt: ahora + min*m });
const d = dep(0, 3), otra = dep(1, 15);
const opciones = env.serviciosCompatibles(red, d, 2, [d, dep(2, 6, 1), dep(3, 7), { ...dep(1, 8), caducado:true }, otra]);
assert.equal(opciones.length, 1);
assert.equal(opciones[0].llegada, ahora + 27*m);
assert.equal(opciones[0].linea, 'R1');
const leg = { _directo:true, startTime:ahora, _stops:[{arrival:null}] };
assert.equal(env.relojEspera(leg, null, null, ahora).hora, null);
leg._stops[0].arrival = ahora + 4*m;
assert.equal(env.relojEspera(leg, null, null, ahora).hora, ahora + 4*m);
assert.equal(env.relojEspera(leg, {estimado:true}, ahora + 2*m, ahora).tipo, 'estimado');
assert.equal(env.relojEspera(leg, {}, ahora + 3*m, ahora).tipo, 'directo');
assert.equal(env.relojEspera(leg, null, null, ahora + 6*m).pasada, true);
console.log('Comparación, margen, espera y servicios compatibles OK');
assert.equal(env.relojEspera({ _directo: true, _horaSubida: ahora + 3*m }, null, null, ahora).hora, ahora + 3*m);
assert.equal(env.relojEspera({ _directo: true, _horaSubida: ahora + 3*m, _obsoleto: true }, null, null, ahora).hora, null);
assert.equal(env.relojEspera({ _vivo: true, startTime: ahora }, null, null, ahora).tipo, 'parada');
env.vehiculoDelViaje = () => ({ estimado: true });
env.cuentaHastaTuParada = () => ahora + 10*m;
env.window = { Fichas: { cuentaLargaTexto: String } };
assert.equal(env.datosEspera({}, { startTime: ahora + 2*m, endTime: ahora + 6*m }, ahora).destino, '');
const siguientes = [otra, dep(0, 16)];
const validas = env.serviciosCompatibles(red, d, 2, siguientes);
const respaldo = env.otrasSalidas(validas, ahora);
assert.equal(respaldo.proxima.linea, 'R1');
assert.equal(respaldo.mejor.linea, 'R0');
assert.equal(env.otrasSalidas(validas, ahora + 17*m).proxima, undefined);
const bus = { startTime: ahora + 5*m };
const paso = { leg: bus, at: ahora + 8*m, desde: ahora };
assert.equal(env.relojEspera(bus, null, null, ahora, paso).hora, paso.at);
assert.equal(env.relojEspera({ ...bus }, null, null, ahora, paso).hora, bus.startTime);
assert.equal(env.relojEspera(bus, null, null, ahora + 2*m, paso).hora, bus.startTime);
