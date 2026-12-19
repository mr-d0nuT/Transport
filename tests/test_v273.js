'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const leer = f => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
const hoy = new Date();
const dia = [hoy.getFullYear(), String(hoy.getMonth()+1).padStart(2,'0'), String(hoy.getDate()).padStart(2,'0')].join('');
const min = hoy.getHours()*60 + hoy.getMinutes();
const ctx = vm.createContext({window:{}, localStorage:{getItem:()=>null}, document:{documentElement:{lang:'es'}},
    fetch: async url => ({ok:true, json:async()=>({
        v:'test', celdas:{}, lines:[['AVE','','','','Renfe','2']], heads:['Destino','Otra cabecera'],
        dates:{[dia]:[0]}, terminales:{fin:2},
        stops:{b:[[0,0,0,[min],'via',1],[0,1,0,[min],'fin',2]]},
        nodes:[['a','Origen',40,-3,0],['b','Intermedia',40,-2,50],['c','Destino',40,-1,90]]
    })})});
vm.runInContext(leer('cuenca.js'),ctx);
vm.runInContext(leer('nap.js'),ctx);
const app = leer('app.js');
vm.runInContext("const t=x=>x;"+app.slice(app.indexOf('function tiempoMetro('), app.indexOf('function cambiaSentidoMetro(')),ctx);
assert.equal(ctx.tiempoMetro(null),'—');
assert.equal(ctx.tiempoMetro(0),'Llegando');
assert.equal(ctx.tiempoMetro(.6),'<1 min');
assert.equal(ctx.tiempoMetro(1.3),'2 min');
(async()=>{
    const nap=ctx.window.Nap;
    await nap.aseguraZona(40.067,-2.137);
    const locales=nap.paradasCargadas();
    assert(locales.length>70);
    const bus=locales.find(p=>p.name.includes('autobuses') && nap.rutasCuenca(p).some(r=>r.line==='10' && r.dest.includes('Alta Velocidad')));
    assert(bus);
    assert.equal((await nap.salidas(bus)).length,0);
    const trenes=await nap.salidas({code:'b',name:'Intermedia',shard:'200_-11',modoIcono:'train'});
    assert.equal(trenes.length,1);
    const ruta=await nap.itinerario({...trenes[0].itin, completo:true});
    assert.deepEqual(Array.from(ruta,n=>n.horaMin),[min-50,min,min+40]);
    assert.deepEqual(Array.from(ruta,n=>n.hl),[false,true,false]);
    console.log('Metro, Cuenca y recorrido ferroviario completo OK');
})().catch(e=>{console.error(e);process.exit(1)});
