'use strict';
// v206: en el panel interior faltaba el vehículo: ahora el tren (o el
// modo que sea) va dibujado encima de la línea, donde estimamos que
// está entre paradas según el progreso GPS o la estimación sin GPS,
// con pulse de colores y movimiento suave entre actualizaciones.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

assert(app.includes('function posicionVehiculoInterior('), 'posición del vehículo en la línea interior');
assert(app.includes('pi-vehiculo-${claveVeh}') && app.includes('pi-vehiculo-pulse'),
    'marcador del modo actual con pulse');
assert(css.includes('.pi-vehiculo {') && css.includes('transition: left 1.6s linear'),
    'movimiento suave entre actualizaciones');
assert(css.includes('transform: translate(-50%, calc(-100% - 5px))'),
    'encima de la vía, sin tapar los nombres de debajo');
assert(css.includes('.pi-vehiculo-pulse {') &&
       css.includes('user-vehicle-pulse 2.4s') && css.includes('user-vehicle-ring 3.6s'),
    'pulse de ciclo de colores');
assert(css.includes('.pi-vehiculo.estimado .pi-vehiculo-core { border-style: dashed; }'),
    'sin GPS: borde discontinuo honesto');
assert(html.includes('>v278<') && html.includes('app.js?v=278') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v278') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v278'),
    'v214 coherente');

// --- Comportamiento: R15 entre Vilanova y Sants, como la captura ---
const iDesde = app.indexOf('let interiorOculta');
const iHasta = app.indexOf('/* ===================== 16. MODO AR', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla interior');
const marcador = { style: {} };
const caja = { style: { display: 'none' }, innerHTML: '', querySelector: () => marcador };
const ventana = {
    innerWidth: 915, innerHeight: 412,
    visualViewport: { width: 915, height: 412, addEventListener: () => {} },
    matchMedia: q => ({ matches: q.includes('landscape'), addEventListener: () => {} }),
    addEventListener: () => {},
    screen: { orientation: { addEventListener: () => {}, unlock: () => {} } }
};
// Vilanova i la Geltrú -> Barcelona-Sants -> Barcelona-Passeig de Gràcia
const paradas = [
    { name: 'Vilanova i la Geltrú', lat: 41.224, lon: 1.726, along: 0 },
    { name: 'Barcelona-Sants', lat: 41.379, lon: 2.140, along: 30000 },
    { name: 'Barcelona-Passeig de Gràcia', lat: 41.392, lon: 2.165, along: 36000 }
];
const ctx = vm.createContext({
    console, window: ventana,
    document: { getElementById: () => caja, addEventListener: () => {} },
    activeTrip: {
        arrived: false, sinGps: false,
        estado: { fase: 'bordo', legIdx: 0 },
        lastProj: { along: 15000, seg: 1 },   // a mitad Vilanova -> Sants
        paradas: paradas.map(p => ({ ...p, li: 0, code: null })),
        rt: { pts: paradas.map(p => [p.lat, p.lon]), segLeg: [0, 0] },
        it: { _directoFijado: true, legs: [{
            transitLeg: true, mode: 'RAIL', routeShortName: 'R15',
            routeColor: '8A7D6B', headsign: 'Barcelona Estació de França',
            from: paradas[0], to: paradas[2],
            endTime: Date.now() + 3600000, _stops: paradas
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
    fmtTime: () => '10:49', lang: 'ca',
    setTimeout: () => 0
});
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(iDesde, iHasta), ctx);

// La función de posición: centros de columna 16,67 / 50 / 83,33 %.
const pos = ctx.posicionVehiculoInterior;
assert(Math.abs(pos(paradas, 0, false) - 16.67) < .01, 'en Vilanova, sobre su punto');
assert(Math.abs(pos(paradas, 15000, false) - 33.33) < .01, 'a mitad hacia Sants');
assert(Math.abs(pos(paradas, 30000, false) - 50) < .01, 'en Sants, sobre su punto');
assert(Math.abs(pos(paradas, 99999, false) - 83.33) < .01, 'nunca más allá de la bajada');
assert(Math.abs(pos(paradas, -500, false) - 16.67) < .01, 'nunca antes de la primera visible');

// Panel a bordo: tren dibujado a mitad de camino, con pulse.
ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'flex', 'panel interior visible');
assert(caja.innerHTML.includes('pi-vehiculo pi-vehiculo-tren'), 'icono de tren');
assert(caja.innerHTML.includes('🚆'), 'dibujo del tren');
assert(caja.innerHTML.includes('pi-vehiculo-pulse'), 'pulse de colores');
assert(caja.innerHTML.includes('left:33.33%'), 'entre Vilanova y Sants según progreso: ' + caja.innerHTML.match(/left:[^%]+%/));

// Avanza el GPS: mismo panel, solo se mueve el marcador (transición CSS).
const htmlAntes = caja.innerHTML;
ctx.activeTrip.lastProj.along = 24000;   // 80 % del tramo a Sants
ctx.pintaInterior();
assert.strictEqual(caja.innerHTML, htmlAntes, 'sin repintar el panel entero');
assert.strictEqual(marcador.style.left, '43.33%', 'el tren avanza suave hacia Sants');

// Sin GPS: la estimación sigue moviéndolo, marcado como estimado.
ctx.activeTrip.sinGps = true;
ctx.activeTrip.lastProj.along = 27000;
ctx.pintaInterior();
assert(caja.innerHTML.includes('pi-vehiculo-tren estimado'), 'estimado sin GPS, borde discontinuo');
assert(caja.innerHTML.includes('left:46.67%'), 'la estimación lo sigue situando entre paradas');

// Esperando en la parada aún no hay vehículo tuyo: sin marcador.
ctx.activeTrip.estado.fase = 'espera';
ctx.activeTrip.sinGps = false;
ctx.pintaInterior();
assert(!caja.innerHTML.includes('pi-vehiculo'), 'esperando no se dibuja vehículo');

console.log('✓ v206: tren sobre la línea interior entre Vilanova y Sants, pulse y avance suave');
