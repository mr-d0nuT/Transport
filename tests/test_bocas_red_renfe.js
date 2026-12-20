'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../paradas.js'), 'utf8');
const ctx = { window: {}, setInterval() {}, RENFE_STATIONS: [] };
vm.runInNewContext(src.replace('window.Paradas = {',
    'window.prueba = { consultaBocas, accesosRenfe, cargaBocasRenfe, BOCAS_RENFE }; window.Paradas = {'), ctx);
const { consultaBocas, accesosRenfe, cargaBocasRenfe, BOCAS_RENFE } = ctx.window.prueba;
const alta = [['71502','Altafulla-Tamarit',41.13665,1.37341]];
// Extremos de calle de OSM. El camino del sur llega al andén por el otro extremo.
const elementos = [
    { type:'relation', tags:{ public_transport:'stop_area', ref:'71502' },
        members:[{ type:'way', ref:115911807, role:'platform' }] },
    { type:'way', id:115911807, tags:{ railway:'platform' }, nodes:[1308233223, 10] },
    { type:'way', id:640310618, tags:{ highway:'footway' }, nodes:[11606221207, 1308233223] },
    { type:'node', id:11606221207, lat:41.1364557, lon:1.3744993 },
    { type:'node', id:1308233223, lat:41.1365786, lon:1.3744343 },
    { type:'way', id:1248661884, tags:{ highway:'footway', footway:'crossing', name:'Carrer de la Fassina' },
        nodes:[11606221207,11067989100] },
    { type:'way', id:115911809, tags:{ highway:'residential', name:"Camí de l'Estació" },
        nodes:[1308233255,1308233098] },
    { type:'node', id:1308233255, lat:41.1367609, lon:1.3742619 }
];
const bocas = () => accesosRenfe(elementos, alta)['71502'];
assert.deepEqual(Array.from(bocas(), b => b.nom).sort(), ["Camí de l'Estació", 'Carrer de la Fassina']);
assert.match(consultaBocas(alta), /1308233255/);
elementos.at(-2).tags.foot = 'no';
assert.equal(bocas().length, 1);
assert.equal(bocas()[0].id, 11606221207);
(async () => {
    const s = { type:'nap', modoIcono:'train', code:'962:37012', name:'Parla',
        operadores:['Renfe Cercanias'], lat:40.24, lon:-3.77 };
    const caja = { getSouth:()=>40.23, getNorth:()=>40.25, getWest:()=>-3.78, getEast:()=>-3.76 };
    let consultas = 0;
    ctx.fetch = async url => {
        consultas++;
        assert.doesNotMatch(decodeURIComponent(url), /1308233255/);
        return {ok:true,json:async()=>({elements:[
            {type:'relation',tags:{public_transport:'stop_area',ref:'37012'},members:[{type:'node',ref:1}]},
            {type:'node',id:1,tags:{entrance:'main'},lat:s.lat,lon:s.lon}
        ]})};
    };
    await cargaBocasRenfe(caja, [{...s, operadores:['Metro']}]);
    assert.equal(consultas,0);
    await Promise.all([cargaBocasRenfe(caja,[s]), cargaBocasRenfe(caja,[s])]);
    await cargaBocasRenfe(caja,[s]);
    assert.equal(consultas,1);
    assert.equal(BOCAS_RENFE['37012'].length,1);
    console.log('OK accesos por calle y consultas locales de Renfe fuera de Catalunya');
})().catch(err=>{console.error(err);process.exitCode=1});
