const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const archivos = {
    './assets/ccaa-limites.json': require('../assets/ccaa-limites.json'),
    './nap/celdas.json': {v:'test', celda_grados:0.2, celdas:{
        '202_-19': {comunidades:['Madrid']}, '205_-18': {comunidades:['Madrid']},
        '205_-17': {comunidades:['Castilla-La Mancha']}
    }}
};
for (const id of ['202_-19','205_-18']) {
    archivos['./nap/'+id+'.json'] = {v:'test',s:[[id,'Estación',40,-3,id]]};
    archivos['./nap/h/'+id+'.json'] = {v:'test',stops:{}};
}
const llamadas = [];
const window = { dispatchEvent(){}, RedNap:{
    turno:()=>1, vigente:()=>true, actualiza:async()=>true, invalida(){}
}};
vm.runInNewContext(fs.readFileSync(require.resolve('../nap.js'),'utf8'), {
    window, localStorage:{}, CustomEvent:class{}, console, setTimeout, clearTimeout,
    fetch: async url => {
        const path = url.split('?')[0];
        llamadas.push(path);
        return {ok:!!archivos[path],json:async()=>archivos[path]};
    }
});
const b = {getCenter:()=>({lat:40.4168,lng:-3.7038}),getSouth:()=>40.4,getNorth:()=>40.43,
    getWest:()=>-3.72,getEast:()=>-3.69};
(async()=>{
    await window.Nap.aseguraViewport(b,14);
    assert.equal(window.Nap.cuantasCargadas,2);
    assert(llamadas.includes('./nap/h/205_-18.json'));
    assert(!llamadas.includes('./nap/205_-17.json'));
    const n = llamadas.length;
    await window.Nap.aseguraViewport(b,14);
    assert.equal(llamadas.length,n);
    assert.equal(window.Nap.region,null);
})().catch(err=>{console.error(err);process.exitCode=1;});
