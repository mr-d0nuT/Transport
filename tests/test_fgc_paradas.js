'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(require.resolve('../'+f),'utf8');
const sandbox = {setInterval:()=>0,console,Date, t:s=>s, nombreFgc:c=>c,
    fgcStation:code=>({name:code}),document:undefined, addEventListener(){}};
sandbox.window=sandbox;
vm.createContext(sandbox);
vm.runInContext(read('fichas.js'),sandbox);
vm.runInContext(read('vehicles.js'),sandbox);
const app=read('app.js');
const slice=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
vm.runInContext(slice(read('vehicles.js'),'function paradasFgc(', 'async function deFgc(')
    +slice(app,'async function fgcSalidasHoy(', 'async function loadSchedule('),sandbox);
const paradas=sandbox.paradasFgc('{"parada":"BN"};{"parada":"TT"};{"parada":"SR"}');
assert.equal(paradas.map(x=>x.codigo).join(','),'BN,TT,SR');
assert.equal(sandbox.paradasFgc('[{"parada":"BN"},{"parada":"BN"},{"parada":"SR"}]').length,2);
const v={red:'fgc',linea:'L6',destino:'SR',id:'fgc:1',siguiente:'BN',sigCodigo:'BN',
    siguientes:paradas,lat:41.4,lon:2.1,enHora:true};
const html=sandbox.Vehiculos._test.ficha(v,{datoDesde:Date.now()-65000},true);
assert.match(html,/Última posición conocida/);
assert.doesNotMatch(html,/GPS en vivo|en hora/);
assert.match(html,/>BN<.*>TT<.*>SR</s);
assert.equal((html.match(/vp-prox-num/g)||[]).length,2);
const now=Date.now();
const filas=[0,5,10].map(m=>({line:'L6',dest:'SR',arriveAt:now+m*60000,sched:true}));
Object.assign(sandbox,{fgcRt:async()=>[{id:'v',paradas:[{estacion:'BN',sale:now+5*60000},{estacion:'SR'}]}],
    fgcTrenes:async()=>new Map(),fgcAvisos:async()=>new Map(),ocupacionCoches:()=>null,
    ensureFgcSched:async()=>({stops:[['FGC:SR','SR']]})});
(async()=>{
    const r=await sandbox.fgcConDirecto({code:'BN'},filas);
    assert.deepEqual(r.map(x=>x.sched),[true,false,true]);
    console.log('FGC: todas las paradas, posición antigua y una sola salida por previsión');
})().catch(err=>{console.error(err);process.exitCode=1});
