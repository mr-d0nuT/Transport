'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const mapa = fs.readFileSync(require.resolve('../paradas.js'), 'utf8');
const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const bloque = (s, a, b) => {
    const i = s.indexOf(a), j = s.indexOf(b, i + 1);
    assert(i >= 0 && j > i, a);
    return s.slice(i, j);
};

const feature = (id, grupo, name, asc, lon) => ({
    geometry: { type:'Point', coordinates:[lon,41.382] },
    properties: { ID_ACCES:id, CODI_GRUP_ESTACIO:grupo, NOM_ESTACIO:'Liceu',
        NOM_ACCES:name, NUM_ASCENSORS:asc, NOM_TIPUS_ACCESSIBILITAT:'Accessible' }
});
const f = [
    feature(1,111,'La Rambla',0,2.171),
    feature(2,111,'La Rambla',1,2.1712), // no compartir id aunque coincida el nombre
    feature(2,111,'La Rambla',1,2.1712), // la misma boca en dos líneas
    feature(9,112,'Otra entrada',0,2.172),
    feature(3,111,'Error',0,200)
];

async function accesos() {
    const completa = f.concat(Array.from({length:220},(_,i)=> {
        const a = feature(2000+i,3000+Math.floor(i/2),'Entrada',0,2.14);
        a.properties.NOM_ESTACIO = 'Estación de prueba '+Math.floor(i/2);
        return a;
    }));
    const db = new Map(), rutas = [];
    let sinRed = false, paquete = false;
    const ctx = {
        RELAY:'https://example.test', window:{DB:{
            async getJSON(k){return db.get(k);}, async setJSON(k,v){db.set(k,v);}
        }},
        elMapa:()=>null,
        fetch:async u=>{
            rutas.push(u);
            if (u.endsWith('accesos-metro-tmb.json')) return {ok:paquete,json:async()=>({features:completa})};
            return {ok:!sinRed,json:async()=>({features:u.includes('/linies/')?completa:f})};
        },
        T:String, AbortSignal
    };
    vm.runInNewContext(bloque(mapa, '    const normNombre =', '    const distM =')
        + bloque(mapa,'    const CACHE_BOCAS_METRO','    // --- las bocas de Renfe')
        + '\nthis.espera = () => bocasPedidas; this.reset = () => { BOCAS=null; proximaPeticionBocas=0; };', ctx);
    ctx.cargaBocas();
    await ctx.espera();
    assert.equal(rutas.length,3,'no acepta un directo parcial; intenta la fuente alternativa');
    const bocas = ctx.bocasMetro({name:'Liceu', grupoMetro:111});
    assert.deepEqual(Array.from(bocas,x=>x.id),['tmb-1','tmb-2']);
    assert.equal(bocas[0].asc,false,'accesible no equivale a tener ascensor');
    assert.equal(bocas[1].asc,true);
    assert.equal(bocas[1].lon,2.1712,'no desplaza el punto de calle');
    ctx.reset();
    sinRed=true;
    ctx.cargaBocas();
    await ctx.espera();
    assert.equal(3,rutas.length,'lee las bocas vigentes de la caché sin red');
    assert.equal(ctx.bocasMetro({name:'Liceu',grupoMetro:111}).length,2);
    assert.equal(ctx.bocasMetro({name:'Sin accesos'}).length,0);
    ctx.reset();
    db.clear();
    paquete = true;
    ctx.cargaBocas();
    await ctx.espera();
    assert.equal(ctx.bocasMetro({name:'Liceu',grupoMetro:111}).length,2,
        'perfil nuevo sin relé: abre las bocas de la copia que sirve Pages');

}

async function estaciones() {
    const req = [];
    const ctx = {window:{DB:{ async getJSON(){return null;}}},RELAY:'https://example.test',
        async fetch(u){
            req.push(u);
            if (u.includes('linies')) return {ok:false};
            return {ok:true,json:async()=>({s:[
                ['m427','Verdaguer',41.4,2.16,'x',['L4']],
                ['222','Bus',41.4,2.16,'x',['L5']],
                ['m522','Verdaguer',41.41,2.17,'x',['L5']]
            ]})};
        }};
    vm.runInNewContext(bloque(app,'        let metroEstacionesReq','        // Todas las paradas de bus de TMB'),ctx);
    const [estaciones,compartida] = await Promise.all([ctx.getMetroStations(),ctx.getMetroStations()]);
    assert.equal(estaciones,compartida);
    assert.equal(req.length,2,'no duplica ni el acceso al relé ni al horario');
    assert.equal(estaciones.length,2);
    assert.equal(estaciones[0].id,'427,522');
    assert.equal(estaciones[0].lines,'L4 · L5');
}

function encuadre() {
    let zoom=16;
    const movimientos=[];
    const ctx={window:{Paradas:{zoomAccesos:17}},fetchSeq:42,map:{
        getZoom:()=>zoom,setView(p,z){movimientos.push([p[0],p[1],z]);zoom=z;}
    }};
    vm.runInNewContext(bloque(app,'        const zoomBocasMetro','        async function fetchArrivals'),ctx);
    ctx.encuadraBocasMetro({type:'bus',lat:41.4,lon:2.1},42);
    ctx.encuadraBocasMetro({type:'metro',lat:41.4,lon:2.1},41);
    ctx.encuadraBocasMetro({type:'metro',lat:41.4,lon:2.1},42);
    zoom=18;
    ctx.encuadraBocasMetro({type:'metro',lat:41.4,lon:2.1},42);
    assert.deepEqual(movimientos,[[41.4,2.1,17]]);
}
function enlaces() {
    const location = {hash:'#p='+encodeURIComponent('metro:427,522:Verdaguer')};
    const ctx = {location,t:s=>s};
    vm.runInNewContext(bloque(app,'        function parseDeepLink()', '        // El panel del trayecto se pega'),ctx);
    assert.equal(ctx.parseDeepLink().id,'427,522','el intercambiador conserva las dos líneas al compartir');
    location.hash='#p='+encodeURIComponent('metro:427:Verdaguer');
    assert.equal(ctx.parseDeepLink().id,427,'los enlaces anteriores siguen funcionando');
}
async function napNoBloquea() {
    const solicitudes = [];
    const Nap = {versionCargadas:0, aseguraViewport() {
        return new Promise((ok,no)=>solicitudes.push({ok,no}));
    }};
    const ctx = {window:{Nap}};
    vm.runInNewContext(bloque(mapa,'    let generacionPinta','    async function pinta('),ctx);
    const caja = {getSouth:()=>41.39,getNorth:()=>41.41,getWest:()=>2.16,getEast:()=>2.18};
    const p = ctx.cargaNapMapa(caja,16);
    assert.equal(p,ctx.cargaNapMapa(caja,16),'repintar no relanza la descarga ni el aviso');
    assert.equal(solicitudes.length,1);
    Nap.versionCargadas++;
    solicitudes[0].ok();
    assert.equal(await p,true,'cuando llegan celdas, pide dibujarlas');
    const q = ctx.cargaNapMapa(caja,16);
    solicitudes[1].no(new Error('red caída'));
    assert.equal(await q,false,'sin celdas nuevas no se reinicia la solicitud');
}
function destinoMetro() {
    const ctx = {window:{},DESDE:{metro:12}};
    vm.runInNewContext(bloque(mapa,'    const normNombre =','    let capa =')
        + bloque(mapa,'    const ZOOM_BOCA_METRO','    // Cuánto crece el icono'),ctx);
    const station = {type:'metro',name:'Verdaguer',lat:41.4,lon:2.16};
    const p = {name:'Estació de metro de Verdàguer',lat:41.401,lon:2.16};
    assert(ctx.esMetroDeDestino(station,p));
    assert(!ctx.esMetroDeDestino(station,{...p,lat:42}), 'una estación lejana no es el destino');
    assert(!ctx.esMetroDeDestino(station,{...p,name:'Carrer Verdaguer'}), 'una calle homónima no se confunde con el metro');
    assert(ctx.vistaConBocasMetro(14,p), 'la vista de ruta puede pedir las bocas sin acercar');
    assert(!ctx.vistaConBocasMetro(14,null), 'no se llenan de bocas los mapas sin estación elegida');
    ctx.window.paradaSeleccionada=station;
    assert(ctx.vistaConBocasMetro(14,null));
}
function respaldoSinWebGL() {
    let quita=0;
    const fallback={};
    const gl={addTo(){throw new Error('Failed to initialize WebGL');}};
    gl.onRemove=()=>{throw new Error('sin contexto al retirar');};
    const ctx={map:{removeLayer(c){assert.equal(c,gl);quita++;c.onRemove();}},
        createBaseLayer:()=>gl,mapaRaster:()=>({addTo:()=>fallback})};
    vm.runInNewContext(bloque(app,'        function montaCapaBase()', '        function pintaBotonCapaMapa'),ctx);
    assert.equal(ctx.montaCapaBase(),fallback);
    assert.equal(quita,2);
}
(async()=>{ await accesos(); await estaciones(); encuadre(); enlaces(); await napNoBloquea(); destinoMetro(); respaldoSinWebGL(); console.log('Metro: bocas separadas, caché y alternativa TMB; mapa al zoom de acceso.'); })()
    .catch(e=>{console.error(e);process.exit(1);});
