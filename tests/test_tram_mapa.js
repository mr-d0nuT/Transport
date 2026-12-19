'use strict';
const fs = require('node:fs'), vm = require('node:vm');
const assert = require('node:assert/strict');
const now = Date.now();
const puntos = [['A',41.3,2],['B',41.31,2],['C',41.32,2]];
const contexto = vm.createContext({ window:{}, setInterval:()=>0, clearInterval:()=>{}, console,
    TRAM_LINES:{4:puntos,1:puntos}, TRAM_STOPS:puntos.map((p,i)=>[...p,i,i+10]),
    tramHoraEpoch: Number, TRAM_COLOR:'#008e78' });
vm.runInContext(fs.readFileSync(require.resolve('../estimados.js'),'utf8'),contexto);
const e = contexto.window.Estimados._test;
assert.equal(typeof e.tablaTram,'function');
const dia = { s:puntos.map(([n,lat,lon],i)=>[lat,lon,n,[
    ['T4','C',[60+i*2, 75+i*2]], ['T4','A',[70-i*2,85-i*2]], ['T1','C',[60+i*2]]
]]) };
const tabla = e.tablaTram(dia);
const fila = (code,min,lineName='T4') => ({code,lineName,destination:'C',vehicleId:'7',arrivalTime:now+min*60000});
const datos = e.pasosTram(tabla, [fila(1,1),fila(2,3),fila(1,1,'T1'),fila(0,12)], now);
assert.equal(datos.length,2,'una marca por vehículo y red');
assert.notEqual(datos[0].clave,datos[1].clave);
assert.equal(e.pasosTram(tabla, [fila(0,1)], now).length,0,'no pintar antes de salir');
assert.equal(e.pasosTram(tabla, [fila(2,16)], now).length,0,'no extrapolar una previsión lejana');
const r = tabla.rec.get('T4|C');
assert.deepEqual([...tabla.rec.get('T4|A').stops], [...r.stops].reverse());
const a = e.puntoDe(tabla.par,r,.25,'T4','tram'), b = e.puntoDe(tabla.par,r,.75,'T4','tram');
assert(a[0] < b[0] && b[0] <= 41.31);
const app = fs.readFileSync(require.resolve('../app.js'),'utf8');
vm.runInContext(app.slice(app.indexOf('function etaHTML('),app.indexOf('// Una ruta cuyo primer transporte')),contexto);
contexto.t=x=>x; contexto.lang='ca';contexto.esc=String;
assert.match(contexto.etaHTML(now+240000), /Sale en.*4<small>/);
assert.doesNotMatch(contexto.etaHTML(now+15000),/Sale en/);
assert.doesNotMatch(contexto.etaHTML(now+240000,true),/Sale en/);
console.log('TRAM en movimiento y rótulo de salida OK');
