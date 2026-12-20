'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = { TRAM_COLOR:'#008575', setInterval(){}, addEventListener(){}, console, Date, t:s=>s };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['fichas.js','vehicles.js','estimados.js']) {
    vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),ctx);
}
const ahora = Date.now();
const fecha = new Date(ahora);
const hoy = fecha.getFullYear()+String(fecha.getMonth()+1).padStart(2,'0')+String(fecha.getDate()).padStart(2,'0');
const nombres = ['Gavà','Viladecans','El Prat de Llobregat','Bellvitge - Gornal','Barcelona-Sants',
    'Barcelona-Passeig de Gràcia','Barcelona Estació de França'];
const codigos = ['71706','71709','71707','71708','71801','71802','79400'];
const d = { stops: nombres.map((n,i)=>['RCE:'+codigos[i],n,41+i/100,2]),
    lines:[['R2']], dates:{[hoy]:[5]}, trenes:[['78476'],['99999']],
    pats:[[0,0,[0,1,2,3,4,5,6],[],[5,855]],[0,0,[0,1,4,6],[],[5,855]]],
    _cum:[[0,2,7,13,21,26,36],[0,2,21,36]] };
const v = {red:'renfe', id:'renfe:78476', linea:'R2', parado:nombres[0], siguiente:nombres[1],
    sigCodigo:'71709', destino:nombres.at(-1), datoHora:ahora, degradado:true};
const tren = ctx.Vehiculos._test;
const ruta = tren.recorridoRenfe;
const lista = (cambios={}) => Array.from(ruta(d,{...v,...cambios}) || [], x=>x.name);
assert.deepEqual(lista(), nombres);
assert.deepEqual(lista({id:'renfe:99999'}), ['Gavà','Viladecans','Barcelona-Sants',nombres.at(-1)]);
assert.deepEqual(lista({id:'renfe:99998'}), []);
assert.deepEqual(lista({destino:'Otro destino'}), []);
assert.deepEqual(lista({parado:'',sigCodigo:'71802',siguiente:nombres[5]}), nombres.slice(5));
assert.deepEqual(lista({parado:'',sigCodigo:'79400',siguiente:nombres[6]}), [nombres[6]]);
const cuenta = h => (h.match(/vp-prox-num/g)||[]).length;
const paradas = nombres.map((nom,i)=>({nom,en:ahora+(i+1)*60000}));
for (const modo of ['bus','metro','tram']) {
    const veh = {linea:'1',modo,destino:nombres.at(-1),proximas:paradas.slice(0,4),
        cogible:paradas.map(x=>({name:x.nom,en:x.en}))};
    assert.equal(cuenta(ctx.Estimados.ficha(veh)),6);
    assert.equal(cuenta(ctx.Estimados.ficha({...veh,parado:true})),5);
}
const html = ctx.Fichas.vehiculoHTML({linea:'R2',siguiente:'A',proximas:[{nombre:'B'},{nombre:'C'}]});
assert.equal(cuenta(html),2);
assert.doesNotMatch(html,/NaN|undefined|Invalid Date/);
console.log('OK tren concreto, destinos parciales, terminal, bus, metro, TRAM y paradas sin hora');
