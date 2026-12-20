'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const fichas = fs.readFileSync(require.resolve('../fichas.js'), 'utf8');
const ahora = Date.now(), clave = 'v:renfe:18131';
const leg = { _directo: true, _desdeMapa: true, transitLeg: true, routeShortName: 'R16',
    numeroTren: '18131', headsign: 'Tortosa', from: { name: 'Altafulla-Tamarit' },
    to: { name: 'Tarragona' }, _horaSubida: ahora + 66000 };
const it = { _esperaOk: true, _vehClave: clave, legs: [leg] };
const dato = { paradoEn: 'Torredembarra', siguiente: leg.from.name,
    lat: 41.14, lon: 1.4, llegaEn: ahora + 27000, desde: ahora - 60000 };
let aperturas = 0;
const ctx = vm.createContext({
    window: { Vehiculos: { etaDe: () => dato, abreFicha: () => aperturas++ } },
    activeTrip: { it, estado: { fase: 'espera' } }, pintaEspera() {},
    t: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), esc: String,
    fmtTime: String, mismoSitio: (a, b) => a === b, setTimeout: fn => fn()
});
vm.runInContext(fichas, ctx);
function usa(inicio, fin) {
    const a = app.indexOf('function ' + inicio + '(');
    const b = app.indexOf('function ' + fin + '(', a);
    assert(a >= 0 && b > a, inicio);
    vm.runInContext(app.slice(a, b), ctx);
}
usa('lineaVisibleTramo', 'etaHTML');
usa('enEspera', 'preparaEspera');
usa('otrasSalidas', 'pintaEspera');
usa('cuentaHastaTuParada', 'limpiaEspera');
usa('vehiculoDelViaje', 'verdadViaje');
ctx.enfocaElQueEsperas(clave, leg.from.name, dato.llegaEn);
assert.equal(aperturas, 0, 'la guía no debe abrir una segunda ficha');
assert.equal(ctx.window.Espera.clave, clave);
const F = ctx.window.Fichas;
const ficha = id => F.vehiculoHTML({ coger: true, cogerClave: id, linea: 'R16' });
assert.doesNotMatch(ficha(clave), /vp-coger/);
ctx.window.Espera.hasta = null;
assert.doesNotMatch(ficha(clave), /vp-coger/, 'también sin hora');
assert.match(ficha('v:renfe:otro'), /vp-coger/, 'otra unidad de la misma línea sigue disponible');
const espera = () => ctx.datosEspera(it, leg, ahora);
const info = espera();
assert.equal(info.cuenta, '27 s');
assert.equal(info.tipo, 'estimado');
const html = ctx.tarjetaEspera(leg, info);
for (const texto of ['Tortosa', '18131', 'Altafulla-Tamarit', 'Tarragona', 'Torredembarra', '60 s'])
    assert(html.includes(texto), texto);
assert.equal(html.split('27 s').length, 2, 'una sola cuenta');
dato.desde = ahora - 5000;
assert.equal(espera().tipo, 'directo');
dato.siguiente = 'Otra estación';
assert.equal(espera().sinHora, true, 'la previsión de otra parada no sirve aquí');
dato.obsoleto = true;
assert.equal(espera().sinHora, true, 'un dato vencido no se recicla como horario');
ctx.window.Espera = null;
assert.match(ficha(clave), /vp-coger/);
console.log('OK espera única, precisión de la cuenta y selección del R16');
