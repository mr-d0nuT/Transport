'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = fs.readFileSync(require.resolve('../red-nap.js'),'utf8');
const ctx = { window:{}, clearInterval, clearTimeout };
vm.runInNewContext(src.replace('    window.RedNap =', '    window.prueba = { posicion, diasServicio }; window.RedNap ='),ctx);
const { posicion, diasServicio } = ctx.window.prueba;
const ahora = Date.now(), inicio = ahora - 60000;
const nodos = [['a','Origen',40,-3,0],['b','Intermedia',40.02,-3,2],['c','Final',40.03,-3,4]];
assert.equal(posicion(nodos,inicio,inicio-1),null);
assert.equal(posicion(nodos,inicio,inicio+240000),null);
const p = posicion(nodos,inicio,ahora);
assert.equal(p.siguiente,'Intermedia');
assert.equal(p.llegaEn,ahora+60000);
assert.ok(Math.abs(p.pos[0]-40.01)<1e-8);
assert.equal(posicion(nodos,inicio,inicio+120000).siguiente,'Final');
const madrid = diasServicio(ahora,'Comunidad de Madrid');
assert.notEqual(madrid[0].fecha, madrid[1].fecha);
const mediodia = madrid[0].inicio + 43200000;
assert.equal(diasServicio(mediodia,'Islas Canarias')[0].inicio-madrid[0].inicio,3600000);
const red = ctx.window.RedNap;
const turno = red.turno();
red.invalida(true);
assert.equal(red.vigente(turno),false);
assert.equal(red.cuantos,0);
assert.equal(red.lineas,0);
console.log('OK horarios locales, límites del recorrido e invalidación al mover el mapa');

// Sondika: el NAP publica patrones del funicular de Artxanda con un
// único punto válido. Se conserva la parada sin trazar un viaje ficticio.
(async () => {
    const parada = { code:'1063:1057', lat:43.27438, lon:-2.9197, shard:'a', desde:11 };
    const nodo = [parada.code,'Artxanda',parada.lat,parada.lon,0];
    const caja = { getCenter:()=>({lat:43.3,lng:-2.92}), getSouth:()=>43.2,
        getNorth:()=>43.4, getWest:()=>-3, getEast:()=>-2.8, contains:()=>true };
    let patron, trazos = 0;
    ctx.document = {hidden:true};
    ctx.setInterval = ctx.setTimeout = () => 0;
    ctx.map = {getPane:()=>null};
    ctx.L = {layerGroup:()=>({addTo:()=>({clearLayers(){}})}),
        polyline(){ trazos++; return {addTo(){}}; }};
    ctx.Nap = {
        paradasCargadas:()=>[parada], modoVisible:()=>true, modosOn:{tren:true},
        vehiculoDeLinea:()=>'tren', pastillaLegible:()=>({color:'#123456'}),
        cargaHorario:async()=>({ lines:[['Artxandako Funikularra'],['Otro servicio']], heads:['Bilbao'],
            stops:{[parada.code]:[[0,0,1,[],'funicular',0],[1,0,1,[],'otro',0]]} }),
        patron:async id=>id==='funicular' ? patron : {nodes:nodos}
    };
    for (const [datos,esperado] of [[{nodes:[nodo]},true],[null,false],[{nodes:[]},false],
            [{nodes:[null]},false],[{nodes:[[parada.code,'Artxanda',null,parada.lon,0]]},false]]) {
        red.invalida(true);
        trazos = 0;
        patron = datos;
        assert.equal(await red.actualiza(red.turno(),caja,14,'País Vasco',()=>{}),esperado);
        assert.equal(trazos,1);
        assert.equal(red.lineas,1);
        assert.equal(red.cuantos,0);
    }
    console.log('OK Artxanda: punto aislado, rutas vecinas y errores reales');
})().catch(e=>{ console.error(e); process.exitCode=1; });
