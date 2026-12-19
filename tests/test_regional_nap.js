'use strict';
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(require.resolve('../app.js'),'utf8');
const recorte = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const ctx = {};
require('node:vm').runInNewContext(
    recorte('const esRotuloRegional =','// Modelo unificado de salida:') +
    recorte('const normBusca =','/* v236:') +
    recorte('function regionalesSinCopia(', 'async function salidasDe(') +
    recorte('const rodaliesPorNumero =','function scheduleDepartures('), ctx);
const stop = {type:'train',code:'12345'};
const nap = {line:'Regional',op:'RENFE OPERADORA',dest:'Estació',arriveAt:60000,
    itin:{mode:'nap',vehiculo:'tren',code:'929:12345',k:4}};
const regional = {line:'R16',numeroTren:'123',dest:'Estacio',arriveAt:60000,regionalRenfe:true,itin:{k:4}};
const r2 = {...regional,line:'R2',numeroTren:null,regionalRenfe:false};
const queda = (lista,extra=nap) => ctx.regionalesSinCopia(stop,lista,[extra]).length;
assert.equal(queda([r2,regional]),0);
assert.equal(queda([r2]),1);
assert.equal(queda([regional,{...regional,numeroTren:'456'}]),1);
for(const cambio of [{dest:'Otra'},{arriveAt:120000},{line:'AVE'},{op:'Otro'},
    {itin:{...nap.itin,k:3}},{itin:{...nap.itin,code:'929:99999'}},{itin:{...nap.itin,vehiculo:'bus'}}])
    assert.equal(queda([regional],{...nap,...cambio}),1);
// Un servicio parcial termina antes que la expedición comercial.
function lineas({minutos=6,desfase=0,numero='123',activo=true}={}) {
    const ids=[1,2,3,4,5,6];
    const d={stops:ids.map(i=>['RNF:'+i]).concat(ids.map(i=>['RCE:'+i])),
        lines:[['Regional'],['R16']],trenes:[['123'],[numero]],
        pats:[[0,0,[0,1,2,3,4,5],[],[1,100]],[1,0,[6,7,8,9,10],[],[2,100]]],
        _cum:[[0,5,10,15,30,50],[0,5,10+desfase,15,30-minutos]]};
    return [...ctx.lineasDelTrenRegional(d,0,0,'123',new Set(activo?[1,2]:[1]))];
}
assert.deepEqual(lineas(),['R16']);
for(const cambio of [{minutos:45},{minutos:-6},{desfase:1},{numero:'999'},{activo:false}])
    assert.deepEqual(lineas(cambio),[]);
console.log('Regional NAP: coincidencia única, líneas distintas y servicio parcial verificados');
