'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const recorte = (a,b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
const ahora = new Date();
ahora.setHours(20,16,0,0);
const hoy = ahora.getFullYear() + String(ahora.getMonth()+1).padStart(2,'0') + String(ahora.getDate()).padStart(2,'0');
class Fecha extends Date {
    constructor(...args){ super(...(args.length ? args : [ahora.getTime()])); }
    static now(){ return ahora.getTime(); }
}
let fuente;
const contexto = vm.createContext({ Date:Fecha, t:s=>s, renfeColor:s=>s, ensureRenfeMD:async()=>fuente });
vm.runInContext(
    recorte('async function renfeScheduleArrivals(', '// Cortacircuitos del directo de Renfe') +
    recorte('const hbusLine', 'async function fetchHbusArrivals'), contexto);

function datos({ linea='R15', exige=null, invertido=false, otraLinea=false, demora=0, otroNumero=false } = {}) {
    // Regresión 15021: el GTFS largo comienza en Barcelona, el de Rodalies
    // solo describe el tramo hacia Reus. El segundo no pasa por la estación
    // cuya ficha está abierta. +1 minuto en la primera parada común.
    const ruta = ['79400','71802','71801','71600','71503','71502','71500','71401','71400'];
    const stops = ruta.map((id,i)=>['RNF:'+id, i===1?'Passeig de Gràcia':id]);
    const corto = ruta.slice(3);
    const cortos = invertido ? corto.slice().reverse() : corto;
    stops.push(...cortos.map(id=>['RCE:'+id,id]));
    const lines = [['Regional'],[linea],['R14'],['R2']];
    const pats = [
        [0,0,ruta.map((_,i)=>i),[11,6,103,11,3,12,8,11],[1,1218]],
        [1,0,cortos.map((_,i)=>ruta.length+i),[10,3,12,8,11],[2,1339+demora]],
    ];
    const trenes = [['15021'],[otroNumero ? '15023' : '15021']];
    if (otraLinea) {
        pats.push([2,0,...pats[1].slice(2,4),[3,1339]]);
        trenes.push(['15021']);
    }
    const fechas = [1,...(exige || [2]),...(otraLinea?[3]:[])];
    const d = { stops, lines, pats, trenes, dates:{[hoy]:fechas}, heads:['Reus'], _at:new Map() };
    d._cum = pats.map((p,pi)=>{
        p[2].slice(0,-1).forEach((z,k)=>(d._at.get(z)||d._at.set(z,[]).get(z)).push(pi,k));
        const c = [0]; for(const m of p[3])c.push(c.at(-1)+m); return c;
    });
    return d;
}
async function tarjeta(config, esperado) {
    fuente = datos(config);
    const res = await contexto.renfeScheduleArrivals({code:'71802'},45);
    const tren = res.find(x => x.numeroTren === '15021');
    assert(tren);
    assert.equal(tren.line, esperado);
    assert.equal(tren.dest, 'Reus', 'no recorta el recorrido');
    assert.equal(tren.itin.pi,0);
    assert.equal(new Date(tren.arriveAt).getHours()*60+new Date(tren.arriveAt).getMinutes(), 1229);
    return tren;
}
(async()=>{
    await tarjeta({}, 'R15');
    assert.equal(contexto.datosExpedicion(fuente,0,1,0,new Set([1,2])).routeShortName, 'R15',
        'el planificador comparte el criterio de la ficha');
    await tarjeta({linea:'R16'}, 'R16');
    await tarjeta({linea:'R14'}, 'R14');
    await tarjeta({exige:[]}, 'Regional');
    await tarjeta({invertido:true}, 'Regional');
    await tarjeta({otraLinea:true}, 'Regional');
    await tarjeta({demora:45}, 'Regional');
    await tarjeta({otroNumero:true}, 'Regional');
    console.log('Renfe: ficha 15021 R15 a Reus, R14/R16; sin inferir día, sentido, tren o línea ambiguos.');
})().catch(err=>{console.error(err);process.exit(1)});
