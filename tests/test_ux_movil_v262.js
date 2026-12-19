'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const recorte = (a,b) => {
    const ia = app.indexOf(a), ib = app.indexOf(b,ia);
    assert(ia >= 0 && ib > ia,a);
    return app.slice(ia,ib);
};

function pruebaEnlace() {
    const location = { origin: 'https://app.example', pathname: '/Transport/', hash: '' };
    const env = {location,t:s=>s};
    vm.runInNewContext(recorte('const napTrozoSeguro =','// El panel del trayecto se pega') +
        recorte('function stopLink(','function showToast(') + recorte('function compactStop(','function toggleFav('),env);
    const original = { type:'nap', code:'962:ES:18000', name:'Madrid: Atocha', shard:'202_-19-14',
        lat:40.40644,lon:-3.69089, modoIcono:'train', modos:['2'], lines:'AVE Regional' };
    const url = new URL(env.stopLink(original));
    location.hash = url.hash;
    const leido = env.parseDeepLink();
    for(const k of ['type','code','name','shard','lat','lon','modoIcono']) assert.equal(leido[k],original[k]);
    const fav = env.compactStop(original);
    assert.equal(fav.modoIcono,'train'); assert.equal(fav.modos[0],'2');
    location.hash='#p='+encodeURIComponent('nap:962~18000:Atocha');
    assert.equal(env.parseDeepLink().code,'962:18000','compatible con enlaces anteriores');
    location.hash='#p='+encodeURIComponent('nap2:962%3A18000:../../algo:train:40.4:-3.7:Atocha');
    assert.equal(env.parseDeepLink().shard,'','no permite rutas arbitrarias de descarga');
}

async function pruebaRenfe() {
    const dia=new Date();dia.setHours(20,30,0,0);
    const hoy=dia.getFullYear()+String(1+dia.getMonth()).padStart(2,'0')+String(dia.getDate()).padStart(2,'0');
    class Fecha extends Date{constructor(...a){super(...(a.length?a:[dia.getTime()]));}static now(){return +dia;}}
    const d={
        stops:['RNF:71502','RNF:71500','RNF:71401','RNF:65400','RNF:65312',
               'RCE:71502','RCE:71500','RCE:71401','RCE:65400'].map(k=>[k]),
        lines:[['Regional'],['R16']],
        heads:['Vinaròs','Tortosa'],
        pats:[
            [0,0,[0,1,2,3,4],[12,8,90,35],[1,1232]],
            [0,1,[0,1,2,3],[12,8,90],[1,1232]],
            [1,1,[5,6,7,8],[12,8,90],[2,1232]],
        ],
        trenes:[['18189'],['18055'],['18055']],dates:{[hoy]:[1,2]},_at:new Map()
    };
    d._cum=d.pats.map((p,id)=>{
        p[2].slice(0,-1).forEach((z,k)=>(d._at.get(z)||d._at.set(z,[]).get(z)).push(id,k));
        const c=[0];for(const m of p[3])c.push(c.at(-1)+m);return c;
    });
    const ctx={t:s=>s,Date:Fecha,ensureRenfeMD:async()=>d,renfeColor:x=>x};
    vm.runInNewContext(recorte('async function renfeScheduleArrivals(', '// Cortacircuitos del directo')+
        recorte('const hbusLine','async function fetchHbusArrivals'),ctx);
    const r=await ctx.renfeScheduleArrivals({code:'71502'},10);
    assert.equal(r.length,2,'dos trenes, no una copia extra del R16');
    assert.equal(r.find(x=>x.numeroTren==='18189').line,'Regional','no se inventa una línea interna');
    assert.equal(r.find(x=>x.numeroTren==='18055').line,'R16');
    assert.match(app,/mdSinLinea \? 'MD' : d\.line/,'la ficha distingue un servicio MD de una línea R');
}

function pruebaDirecto() {
    const ctx = {renfeColor:l=>l};
    vm.runInNewContext(recorte('function completaLineasRenfeDirecto(','async function fetchTrainArrivals(')+
        recorte('const esRotuloRegional =','// Modelo unificado de salida:'),ctx);
    const viva = {numeroTren:'18055',line:'Regional',previstaRenfe:400*60000,arriveAt:410*60000,itin:{line:'Regional'}};
    const otra = {numeroTren:'18189',line:'Regional',previstaRenfe:400*60000,arriveAt:400*60000,itin:{line:'Regional'}};
    ctx.completaLineasRenfeDirecto([viva,otra],[
        {numeroTren:'18055',line:'R16',arriveAt:400*60000},
        {numeroTren:'18189',line:'R14',arriveAt:450*60000} // otra salida
    ]);
    assert.equal(viva.line,'R16');assert.equal(viva.arriveAt,410*60000,'no borra el retraso real');
    assert.equal(viva.itin.line,'R16');
    assert.equal(otra.line,'Regional','no cruza otro horario ni otro tren');
    assert.equal(ctx.lineaVisibleTramo({mode:'RAIL',routeShortName:'Regional'}),'MD');
    assert.equal(ctx.lineaVisibleTramo({mode:'RAIL',routeShortName:'R14'}),'R14');
    assert.equal(ctx.lineaVisibleTramo({mode:'BUS',routeShortName:'Regional'}),'Regional');
}

async function pruebaAr() {
    const ctx={
        RENFE_STATIONS:[['71802','Passeig de Gràcia',41.39,2.16]],
        FGC_STATIONS:[['Z','Fora',42.3,1.9]],
        TRAM_STOPS:[],
        renfeStation:(code)=>({type:'train', code, name:'Passeig de Gràcia', lat:41.39,lon:2.16}),
        fgcStation:()=>null,
        getDistance:(a,b,c,d)=>Math.hypot(a-c,b-d)*111000,
        window:{Capas:{on:()=>true}},
        findBusStops:async()=>{throw new Error('red caída')},
        getMetroStations:async()=>{throw new Error('red caída')}
    };
    vm.runInNewContext(recorte('const capaArOn =','function arSymbol('),ctx);
    const r=await ctx.gatherArStops(41.39,2.16);
    assert.equal(r.length,1);assert.equal(r[0].members[0].code,'71802');
    assert.equal(r[0].modes[0],'train','la lista no depende del relé para una estación conocida');
}

(async()=>{pruebaEnlace();await pruebaRenfe();pruebaDirecto();await pruebaAr();
    console.log('UX móvil: enlaces y favoritas NAP, fuentes de Renfe y lista AR sin relé.');
})().catch(err=>{console.error(err);process.exit(1)});

{
    const clases = new Set();
    const attrs = new Map();
    const foco = [];
    let tecla;
    const input = {value:'Barcelona Sants',focus:()=>foco.push('entrada'),select(){},blur(){}};
    const boton = {setAttribute:(k,v)=>attrs.set(k,v),focus:()=>foco.push('lupa')};
    const env = {
        reiniciaSugerencias(){}, rutaEligiendoOrigen:null,
        document:{
            body:{classList:{add:k=>clases.add(k),remove:k=>clases.delete(k),contains:k=>clases.has(k)}},
            getElementById:id=>id==='destInput'?input:boton,
            addEventListener:(k,fn)=>{if(k==='keydown')tecla=fn}
        }
    };
    vm.runInNewContext(recorte('function abreBuscador()', 'function clearDest()'),env);
    env.abreBuscador();
    assert.equal(attrs.get('aria-expanded'),'true');
    tecla({key:'Escape',isComposing:true});
    assert(clases.has('buscando'),'no cierra durante la composición de texto');
    tecla({key:'Escape',preventDefault(){}});
    assert(!clases.has('buscando'));
    assert.equal(attrs.get('aria-expanded'),'false');
    assert.equal(input.value,'Barcelona Sants','conserva lo escrito');
    assert.deepEqual(foco,['entrada','lupa'],'al cerrar devuelve el foco');
}
