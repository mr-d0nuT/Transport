#!/usr/bin/env node
'use strict';
// Dos sondas, reloj controlado y curva. No hace falta red ni fecha de servicio.
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
let ahora = Date.now(), lecturas = 0;
const eventos = {};
const ctx = {
    console, Date: class extends Date { static now() { return ahora; } },
    performance: { now: () => ahora },
    setTimeout: () => 0, setInterval: () => 0, clearInterval() {}, document: { hidden: false, addEventListener() {} },
    addEventListener: (tipo, fn) => { eventos[tipo] = fn; },
    map: { getZoom: () => 16, on() {} },
    L: {
        layerGroup: () => ({ removeLayer() {}, addTo() { return this; } }), divIcon: o => o,
        marker: pos => ({ pos, on() { return this; }, addTo() { return this; },
            setIcon() {}, getElement: () => null, isPopupOpen: () => false,
            getLatLng() { return { lat: this.pos[0], lng: this.pos[1] }; },
            setLatLng(p) { this.pos = p; } })
    },
    t: s => s, busColor: () => '#234567', RENFE_STATIONS: [], FGC_STATIONS: []
};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['linea','estimados','vehicles'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f + '.js'), 'utf8'), ctx);
const E = ctx.Estimados._test, V = ctx.Vehiculos._test;
const tabla = E._tabla.tmb = E.indexa({ r: [['X','C',['a','b','c'],[2,1]]] },
    [['a','A',41,2],['b','B',41.005,2],['c','C',41.008,2]]);
const r = tabla.lista[0];
function dato(cod, seg, id='B1') {
    return { red:'tmb', modo:'bus', linea:'X', destino:'C', clave:id, matricula:true,
        cod, seg, at:ahora + seg*1000, datoDesdeRele:ahora };
}
const cerca = (a,b) => assert(Math.abs(a-b)<1e-8, a+' != '+b);
const par = [dato('a',-45),dato('b',135)];
E.pintaCrudos(par,'bus');
const bus = E._vivos.get('B1');
cerca(bus.datos.u, 0.25);
cerca(bus.datos.llegaEn, ahora+135000);
cerca(bus.datos.cogible[1].en, ahora+195000);
assert.strictEqual(bus.r,r);
assert.strictEqual(r.times[0],2,'no se altera el horario de los demás');
assert.strictEqual(E._vivos.size,1);
cerca(E.posicionAnimada(bus, 18000), 0.35);
for (const orden of [[1,0],[0,1]]) {
    const id = 'orden'+orden[0];
    const datos = [dato('a',-45,id),dato('b',135,id)];
    E.pintaCrudos(orden.map(i=>datos[i]),'bus');
    cerca(E._vivos.get(id).datos.u, 0.25);
}
E.pintaCrudos([dato('a',-45,'vieja'),{ ...dato('b',100,'vieja'),obsoletoRele:true }],'bus');
cerca(E._vivos.get('vieja').datos.u, 45/120);
E.pintaCrudos([dato('b',-5,'pasado'),dato('a',-90,'pasado')],'bus');
cerca(E._vivos.get('pasado').datos.u, 1+5/60);
E.pintaCrudos([dato('a',-30,'otro'),dato('b',45,'distinto')],'bus');
cerca(E._vivos.get('otro').datos.u, 0.25);
cerca(E._vivos.get('distinto').datos.u, 0.625);
function plan(inicio, crudo) {
    const datos = { u: Math.max(inicio, crudo), uCrudo:crudo, modo:'bus' };
    return { r, datos, uDe:inicio, uA:E.destinoDesliza(r,datos,inicio) };
}
const retraso = plan(0.65,0.5);
cerca(E.posicionAnimada(retraso,17000),0.65);
cerca(E.posicionAnimada(retraso,24000),0.7);
cerca(E.posicionAnimada(plan(1.9,1.9),6000),2);
for (const x of [retraso,plan(0.7,0.9),plan(0.95,0.95),plan(1.8,1.99)]) {
    let anterior = x.uDe;
    for (let t=0;t<=29500;t+=25) {
        const u = E.posicionAnimada(x,t);
        assert(u>=anterior && u<=x.uA,'sin marcha atrás ni sobrepasar el destino');
        anterior=u;
    }
    cerca(anterior,x.uA);
}
assert.strictEqual(E.puntoDe(tabla.par,r,2,'X','bus')[0],41.008,'terminal sin geometría');
const capas = [];
ctx.Red = { capa: { getLayers() { lecturas++; return capas; }, eachLayer(fn) { capas.forEach(fn); } } };
function linea(coords) {
    capas.push({ _nombre:'X', _modo:'bus', getLatLngs:()=>coords.map(([lat,lng])=>({lat,lng})) });
}
linea([[41,2],[41.002,2.003],[41.005,2]]);
for(let i=0;i<1000;i++) {
    const p = E.puntoDe(tabla.par,r,0.55,'X','bus');
    assert(p[1]>2.002,'respeta la curva');
}
assert(lecturas<=2,'no enumera todas las capas por cada fotograma');
eventos.redlista();
capas.length=0;
linea([[41,2],[41.002,1.997],[41.005,2]]);
assert(E.puntoDe(tabla.par,r,0.55,'X','bus')[1]<1.998,'invalida la vía anterior');
console.log('ok sondas, reloj, retraso, curva y terminal');

ctx.SobreLinea.registra('renfe','X',[[41,2],[41.1,2]],0);
const tren = (metros, hora=ahora) => ({ id:'renfe:prueba',red:'renfe',linea:'X',
    destino:'C',lat:41+metros/111320,lon:2,datoHora:hora });
V.coloca(tren(0));
const x = V.vivos.get('renfe:prueba');
ahora+=20000;
V.coloca(tren(400));
const t0=x.t0;
ahora+=1000;
V.coloca(tren(100,ahora-10000));
cerca(x.crudo[0],tren(400).lat);
assert.strictEqual(x.t0,t0,'respuesta antigua no reinicia el movimiento');
ahora+=19000;
V.coloca(tren(6000));
assert(x.sospechosa);
V.coloca(tren(6000));
cerca(x.crudo[0],tren(400).lat);
ahora+=20000;
V.coloca(tren(800));
assert(!x.sospechosa);
ahora+=20000;
V.coloca(tren(770));
cerca(x.crudo[0],tren(800).lat);
ahora+=20000;
V.coloca(tren(720));
cerca(x.crudo[0],tren(720).lat);
console.log('ok GPS fuera de orden, pico repetido y retroceso confirmado');

// La demora de la red no detiene la animación justo antes del refresco.
// El avance adicional es corto y solo se usa con datos frescos en marcha.
const normal = plan(0.25,0.25);
cerca(E.posicionAnimada(normal,30000),0.50);
cerca(E.posicionAnimada(normal,60000),E.posicionAnimada(normal,32000));
normal.datos.obsoletoRele=true;
cerca(E.posicionAnimada(normal,30000),normal.uA);
E.pintaCrudos([dato('a',-3,'lejano'),dato('c',160,'lejano')],'bus');
cerca(E._vivos.get('lejano').datos.u,3/120);

// Una parada repetida en la ruta no identifica qué vuelta estamos viendo.
tabla.lista[0].stops.push('a');
E.pintaCrudos([dato('a',-45,'circular'),dato('b',135,'circular')],'bus');
cerca(E._vivos.get('circular').datos.u,45/120);
tabla.lista[0].stops.pop();

// Metro con dos sondas y AMB sin matrícula. Solo el primero comparte reloj.
const metro=(cod,seg)=>({...dato(cod,seg,'M1'),modo:'metro'});
E.pintaCrudos([metro('a',-45),metro('b',135)],'metro');
cerca(E._vivos.get('M1').datos.u,0.25);
E._tabla.amb=tabla;
const amb=(cod,seg)=>({...dato(cod,seg),red:'amb',modo:'amb',clave:'',matricula:false});
E.pintaCrudos([amb('a',-45),amb('b',135)],'amb');
const sinId=[...E._vivos.values()].find(x=>x.datos.red==='amb');
cerca(sinId.datos.u,45/120);

// El residuo del redondeo debe cambiar incluso dentro del mismo píxel.
// Las coordenadas de la guía siguen siendo exactamente las de entrada.
const estilo = { transform:'translate3d(8px,2px,0)' };
const marcador = ctx.L.marker([0,0]);
marcador.getElement=()=>({style:estilo});
ctx.map.project = p => ({ x:p.lng, y:p.lat });
for (let i=0;i<60;i++) {
    const ll=[2.5+i/20,8.05+i/10];
    ctx.Vehiculos.mueveMarcador(marcador,ll);
    const [dx,dy]=estilo.translate.split(' ').map(parseFloat);
    cerca(Math.round(ll[1])+dx,ll[1]);
    cerca(Math.round(ll[0])+dy,ll[0]);
    assert.deepStrictEqual(marcador.pos,ll);
    assert.strictEqual(estilo.transform,'translate3d(8px,2px,0)');
}
console.log('ok latencia limitada, fuentes independientes y movimiento subpíxel');
