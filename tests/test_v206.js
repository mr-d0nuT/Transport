'use strict';
// v206: el panel interior muestra la hora estimada de llegada a cada
// parada visible (horario real + retraso observado según tu posición)
// y, al abrirlo con el botón Interior, pide pantalla completa para
// que la barra de Chrome no deje la franja gris inferior.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const Viaje = require(path.join(ROOT, 'viaje.js'));

assert(app.includes('function horasInterior('), 'ETA por parada en el panel interior');
assert(app.includes('class="pi-time"') && css.includes('.pi-time {'),
    'hora bajo el nombre de cada parada');
assert(css.includes('font-variant-numeric: tabular-nums'), 'hora tabular legible');
assert(app.includes('pi-hueco-hora'), 'el hueco ··· indica la siguiente parada relevante');
assert(app.includes('requestFullscreen') && app.includes('exitFullscreen'),
    'fullscreen al abrir con botón y salida al cerrar');
assert(html.includes('>v263<') && html.includes('app.js?v=263') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v263') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v263'),
    'v214 coherente');

// La hora real viaja con el directo fijado (horaMin anclada a tu salida)
const directo = Viaje.itinerarioDirecto({
    linea: 'R15', dest: 'Barcelona Estació de França', color: '8A7D6B', mode: 'RAIL',
    desde: 0, hasta: 2, arriveAt: Date.UTC(2026, 11, 12, 10, 5), ahora: Date.UTC(2026, 11, 12, 10, 5),
    nodes: [
        { name: 'Altafulla-Tamarit', lat: 41.137, lon: 1.374, horaMin: 605 },
        { name: 'Barcelona-Sants', lat: 41.379, lon: 2.140, horaMin: 692 },
        { name: 'Barcelona-Passeig de Gràcia', lat: 41.392, lon: 2.165, horaMin: 699 }
    ]
});
assert.strictEqual(directo.legs[0]._stops[1].arrival, Date.UTC(2026, 11, 12, 11, 32),
    'Sants conserva su hora de horario 11:32');
assert.strictEqual(directo.legs[0]._stops[2].arrival, Date.UTC(2026, 11, 12, 11, 39),
    'Passeig de Gràcia conserva su hora 11:39');
const sinHora = Viaje.itinerarioDirecto({
    linea: 'R15', dest: 'X', color: '000', mode: 'RAIL', desde: 0, hasta: 1,
    nodes: [{ name: 'A', lat: 41, lon: 2 }, { name: 'B', lat: 41.1, lon: 2.1 }]
});
assert.strictEqual(sinHora.legs[0]._stops[1].arrival, null, 'sin hora de la fuente no se inventa');

// --- Panel: Vilanova -> Sants -> Passeig, como la captura de Josep ---
const iDesde = app.indexOf('let interiorOculta');
const iHasta = app.indexOf('/* ===================== 16. MODO AR', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla interior');
const AHORA = Date.UTC(2026, 11, 12, 11, 20);   // 8 min por detrás del horario
class FechaFija extends Date { static now() { return AHORA; } }
const fmt = ms => { const d = new Date(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
let pedidosFullscreen = 0, salidasFullscreen = 0;
const marcador = { style: {} };
const caja = {
    style: { display: 'none' }, innerHTML: '', querySelector: () => marcador,
    requestFullscreen: () => { pedidosFullscreen++; return Promise.resolve(); }
};
const ventana = {
    innerWidth: 915, innerHeight: 412,
    visualViewport: { width: 915, height: 412, addEventListener: () => {} },
    matchMedia: q => ({ matches: q.includes('landscape'), addEventListener: () => {} }),
    addEventListener: () => {},
    screen: { orientation: { addEventListener: () => {}, unlock: () => {} } }
};
const paradas = [
    { name: 'Vilanova i la Geltrú', lat: 41.224, lon: 1.726, along: 0, arrival: Date.UTC(2026, 11, 12, 10, 52) },
    { name: 'Barcelona-Sants', lat: 41.379, lon: 2.140, along: 30000, arrival: Date.UTC(2026, 11, 12, 11, 32) },
    { name: 'Barcelona-Passeig de Gràcia', lat: 41.392, lon: 2.165, along: 36000, arrival: Date.UTC(2026, 11, 12, 11, 39) }
];
const ctx = vm.createContext({
    console, window: ventana, Date: FechaFija,
    document: {
        getElementById: () => caja, addEventListener: () => {},
        documentElement: {}, fullscreenElement: null,
        exitFullscreen: () => { salidasFullscreen++; return Promise.resolve(); }
    },
    activeTrip: {
        arrived: false, sinGps: false,
        estado: { fase: 'bordo', legIdx: 0 },
        lastProj: { along: 15000, seg: 1 },   // a mitad Vilanova -> Sants: horario 11:12, vas 11:20
        paradas: paradas.map(p => ({ ...p, li: 0, code: null })),
        rt: { pts: paradas.map(p => [p.lat, p.lon]), segLeg: [0, 0] },
        it: { _directoFijado: true, legs: [{
            transitLeg: true, mode: 'RAIL', routeShortName: 'R15',
            routeColor: '8A7D6B', headsign: 'Barcelona Estació de França',
            from: paradas[0], to: paradas[2],
            endTime: Date.UTC(2026, 11, 12, 11, 39), _stops: paradas
        }] }
    },
    arState: { open: false },
    correspData: false,
    ensureCorresp: async () => false,
    getMetroStations: async () => [],
    correspAt: () => [], metroLinksAt: () => [],
    projectOnRoute: (rt, lat) => ({ along: paradas.find(p => p.lat === lat).along, seg: 1, dist: 0 }),
    claveVehiculo: m => m === 'RAIL' ? 'tren' : 'vehiculo',
    aBordoAhora: () => true,
    miMarcador: null,
    centraEnVisible: () => {},
    esc: x => String(x), t: (x, p) => x.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    fmtTime: fmt, lang: 'ca',
    setTimeout: () => 0
});
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(iDesde, iHasta), ctx);

ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'flex', 'panel interior visible');
assert(caja.innerHTML.includes('<div class="pi-time">11:00</div>'),
    'Vilanova: 10:52 de horario + 8 min de retraso observado');
assert(caja.innerHTML.includes('<div class="pi-time">11:40</div>'),
    'Sants: 11:32 + 8 min de retraso');
assert(caja.innerHTML.includes('<div class="pi-time">11:47</div>'),
    'Passeig de Gràcia: 11:39 + 8 min de retraso');

// Sin hora real en la fuente: ninguna hora pintada, nada inventado
ctx.activeTrip.paradas = paradas.map(p => ({ ...p, li: 0, code: null, arrival: null }));
ctx.activeTrip.it.legs[0]._stops = paradas.map(p => ({ ...p, arrival: null }));
ctx.pintaInterior();
assert(!caja.innerHTML.includes('pi-time'), 'sin horario por parada no se inventa hora');

// Botón Interior: pantalla completa tras el gesto; cerrar sale de ella
ctx.activeTrip.paradas = paradas.map(p => ({ ...p, li: 0, code: null }));
ctx.abreInterior();
assert.strictEqual(pedidosFullscreen, 1, 'al abrir con botón se pide fullscreen del panel');
assert.strictEqual(caja.style.display, 'flex', 'panel abierto');
ctx.document.fullscreenElement = caja;
ctx.cierraInterior();
assert.strictEqual(salidasFullscreen, 1, 'al cerrar se sale de fullscreen');
assert.strictEqual(caja.style.display, 'none', 'panel cerrado, vuelta al mapa');

console.log('✓ v206: horas estimadas por parada con retraso observado y fullscreen sin franja de Chrome');
