'use strict';
// Ensayar TODOS los patrones del horario instalado, incluidos trayectos
// cortos, funicular, cremallera y los dos sentidos.
const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const read=f=>fs.readFileSync(require.resolve('../'+f),'utf8');
const d=JSON.parse(read('fgc-sched.json')), app=read('app.js'), veh=read('vehicles.js');
const nombres=new Map(JSON.parse(app.split('const FGC_STATIONS = ')[1].split(';')[0]).map(x=>[x[0],x[1]]));
const ctx=vm.createContext({console,Date,document:undefined,setInterval:()=>0,addEventListener(){},
    t:s=>s,fgcStation:code=>({name:nombres.get(code)})});
ctx.window=ctx;
for(const f of ['fichas.js','vehicles.js'])vm.runInContext(read(f),ctx);
vm.runInContext(veh.slice(veh.indexOf('function horasFgc('),veh.indexOf('async function datosPasoFgc(')),ctx);
const lineas=new Set(), ahora=Date.now();
for (const [li,,seq] of d.pats) {
    if(seq.length<2)continue;
    const linea=d.lines[li][0], codigos=seq.slice(1).map(i=>d.stops[i][0].split(':').pop());
    const siguientes=codigos.map(codigo=>({codigo,nombre:nombres.get(codigo)}));
    assert(siguientes.every(x=>x.nombre),linea);
    const v={red:'fgc',linea,id:'fgc:prueba',siguientes,siguiente:siguientes[0].nombre,
        destino:siguientes.at(-1).nombre,sigCodigo:codigos[0],lat:41,lon:2};
    const paradas=codigos.map((estacion,i)=>({estacion,llega:ahora+(i+1)*60000}));
    ctx.horasFgc(v,{paradas},null,ahora);
    const html=ctx.Vehiculos._test.ficha(v,{datoDesde:ahora},true);
    assert(html.includes('vp-destino')&&html.includes('vp-fgc-hora'),linea);
    assert.equal((html.match(/class="vp-t"/g)||[]).length,seq.length-2,linea);
    lineas.add(linea);
}
assert.equal(lineas.size,new Set(d.lines.map(r=>r[0])).size);
console.log('FGC',lineas.size,'líneas y',d.pats.length,'patrones con previsiones simuladas');

// Misma geometría y distinto origen. La columna 2 tiene dos estaciones.
vm.runInContext(app.slice(app.indexOf('async function ordenFgc('),app.indexOf('async function fgcItinerary(')),ctx);
ctx.ensureFgcSched=async()=>({stops:['MO','MP','MM'].map(code=>['FGC:'+code]),
    lines:[['MM']],pats:[[0,0,[0,1,2]],[0,0,[1,2]]]});
const filas=['MO','MP','MM','MP','MM'].map((parent_station,i)=>({
    parent_station,stop_sequence:[1,1,2,2,3][i]
}));
(async()=>{
    for(const i of [0,1]) {
        const orden=await ctx.ordenFgc(filas,filas[i],{code:filas[i].parent_station,line:'MM'});
        assert.deepEqual(Array.from(orden,x=>x.parent_station),['MO','MP','MM'].slice(i));
    }
})().catch(err=>{console.error(err);process.exitCode=1});
