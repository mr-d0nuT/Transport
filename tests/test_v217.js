'use strict';
/* v217: captura R16 09:22 — HUD 28 min/llegada 09:50 (-19), interior
   llegada 10:09 con Sants 09:39 y Passeig 09:44. Una sola verdad:
   retraso observado +6, Sants 09:39, Passeig 09:44, ETA 09:44,
   quedan 22 min en HUD, interior, aviso y ficha. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const Viaje = require(path.join(ROOT, 'viaje.js'));

assert(html.includes('>v269<') && html.includes('app.js?v=269') &&
    fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v269') &&
    fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v269'),
    'v217 coherente');
assert(app.includes('function verdadViaje(') && app.includes('window.verdadViajeFicha'),
    'una sola fuente de verdad ETA/retraso');
assert(app.includes('updateTripPanel(verdad.frac, verdad.remDist, verdad.remSecs, proj, verdad)'),
    'HUD lee verdadViaje');
assert(!app.includes('Math.round(activeTrip.it.duration * (1 - frac))'),
    'HUD ya no reparte duración por distancia');
assert(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8').includes('verdadViajeFicha') &&
    fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8').includes('verdadViajeFicha'),
    'ficha de tu vehículo lee verdadViaje');

// El directo con horario: el fin del plan es la hora de bajada,
// no distancia/velocidad (antes: 10:09 contra paradas 09:44).
const directo = Viaje.itinerarioDirecto({
    linea: 'R16', dest: 'Barcelona Estació de França', color: 'B51E3A', mode: 'RAIL',
    desde: 0, hasta: 2, arriveAt: Date.UTC(2026, 11, 13, 8, 20),
    ahora: Date.UTC(2026, 11, 13, 8, 20),
    nodes: [
        { name: 'Altafulla-Tamarit', lat: 41.137, lon: 1.374, horaMin: 500 },
        { name: 'Barcelona-Sants', lat: 41.379, lon: 2.140, horaMin: 573 },
        { name: 'Barcelona-Passeig de Gràcia', lat: 41.392, lon: 2.165, horaMin: 578 }
    ]
});
assert.strictEqual(directo.endTime, Date.UTC(2026, 11, 13, 9, 38),
    'fin del plan = horario de Passeig 09:38, no estimación por velocidad');
assert.strictEqual(directo.legs[0].endTime, directo.endTime, 'leg y viaje, mismo fin');

// Captura exacta: 09:22, 69 % hecho, 22,5 km restantes, quedan 2.
const AHORA = Date.UTC(2026, 11, 13, 9, 22);
class FechaFija extends Date { static now() { return AHORA; } }
const fmt = ms => {
    const d = new Date(ms);
    return String(d.getUTCHours()).padStart(2, '0') + ':' +
        String(d.getUTCMinutes()).padStart(2, '0');
};
const paradas = [
    { nombre: 'Altafulla-Tamarit', name: 'Altafulla-Tamarit', lat: 41.137, lon: 1.374, along: 0, arrival: Date.UTC(2026, 11, 13, 8, 20) },
    { nombre: 'Sant Vicenç de Calders', name: 'Sant Vicenç de Calders', lat: 41.189, lon: 1.527, along: 25010, arrival: Date.UTC(2026, 11, 13, 8, 44) },
    { nombre: 'Barcelona-Sants', name: 'Barcelona-Sants', lat: 41.379, lon: 2.140, along: 63400, arrival: Date.UTC(2026, 11, 13, 9, 33) },
    { nombre: 'Barcelona-Passeig de Gràcia', name: 'Barcelona-Passeig de Gràcia', lat: 41.392, lon: 2.165, along: 72580, arrival: Date.UTC(2026, 11, 13, 9, 38) }
];
const caja = { style: { display: 'none' }, innerHTML: '', querySelector: () => ({ style: {} }) };
const ventana = {
    innerWidth: 915, innerHeight: 412,
    visualViewport: { width: 915, height: 412, addEventListener: () => {} },
    matchMedia: q => ({ matches: q.includes('landscape'), addEventListener: () => {} }),
    addEventListener: () => {},
    screen: { orientation: { addEventListener: () => {}, unlock: () => {} } }
};
const ctx = vm.createContext({
    console, window: ventana, Date: FechaFija,
    document: { getElementById: () => caja, addEventListener: () => {} },
    userPos: { lat: 41.30, lon: 2.00 },
    activeTrip: {
        arrived: false, sinGps: false,
        estado: { fase: 'bordo', legIdx: 0 },
        lastProj: { along: 50080, seg: 2 },   // 69 % de 72.580 m, quedan 22.500
        paradas: paradas.map(p => ({ ...p, li: 0, code: null })),
        rt: { pts: paradas.map(p => [p.lat, p.lon]), segLeg: [0, 0, 0], total: 72580 },
        etaPlan: Date.UTC(2026, 11, 13, 10, 9),   // el plan viejo de la captura
        it: {
            _directoFijado: true, duration: 93 * 60,
            endTime: Date.UTC(2026, 11, 13, 10, 9),
            legs: [{
                transitLeg: true, mode: 'RAIL', routeShortName: 'R16',
                routeColor: 'B51E3A', headsign: 'Barcelona Estació de França',
                from: paradas[0], to: paradas[3], duration: 93 * 60,
                endTime: Date.UTC(2026, 11, 13, 10, 9), _stops: paradas
            }]
        }
    },
    arState: { open: false },
    correspData: false,
    ensureCorresp: async () => false,
    getMetroStations: async () => [],
    correspAt: () => [], metroLinksAt: () => [],
    projectOnRoute: (rt, lat) => ({ along: paradas.find(p => p.lat === lat).along, seg: 2, dist: 0 }),
    claveVehiculo: () => 'tren',
    aBordoAhora: () => true,
    miMarcador: null,
    centraEnVisible: () => {},
    esc: x => String(x), t: (x, p) => x.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    fmtTime: fmt, lang: 'ca',
    setTimeout: () => 0
});
const iDesde = app.indexOf('let interiorOculta');
const iHasta = app.indexOf('/* ===================== 16. MODO AR', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla interior');
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(iDesde, iHasta), ctx);

const v = ctx.verdadViaje(ctx.activeTrip.lastProj, AHORA);
assert.strictEqual(Math.round(v.frac * 100), 69, 'HUD: 69 % completado');
assert.strictEqual(Math.round(v.remDist), 22500, 'HUD: 22,5 km restantes');
assert.strictEqual(fmt(v.eta), '09:44', 'ETA destino 09:44, no 09:50 ni 10:09');
assert.strictEqual(v.remSecs, 22 * 60, 'minutos restantes = ETA - ahora = 22');
assert.strictEqual(v.minutosBajar, 22, 'aviso de bajada: 22 min, el mismo número');
assert.strictEqual(v.retrasoMin, 6, 'retraso observado +6');
assert.strictEqual(v.derivaMin, 6, 'deriva +6 contra el horario, no -19');
assert.strictEqual(fmt(v.planEta), '09:38', 'plan = horario de Passeig');
assert.strictEqual(fmt(v.llegadaLeg), '09:44', 'llegada a tu parada = ETA (un tramo)');
const hora = nombre => fmt(v.horas.get(v.paradas.find(p => p.nombre === nombre)));
assert.strictEqual(hora('Sant Vicenç de Calders'), '08:50', 'Sant Vicenç 08:50');
assert.strictEqual(hora('Barcelona-Sants'), '09:39', 'Sants 09:39');
assert.strictEqual(hora('Barcelona-Passeig de Gràcia'), '09:44',
    'hora de la parada de bajada = llegada de cabecera = ETA');
assert.strictEqual(v.futuras.length, 2, 'quedan 2 paradas');

ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'flex', 'interior visible');
assert(caja.innerHTML.includes('llega a las 09:44'),
    'cabecera interior: llega 09:44, no 10:09');
assert(!caja.innerHTML.includes('10:09'), 'el 10:09 viejo no aparece');
assert(caja.innerHTML.includes('<div class="pi-time">09:39</div>'), 'Sants 09:39 en interior');
assert(caja.innerHTML.includes('<div class="pi-time">09:44</div>'), 'Passeig 09:44 en interior');
assert(caja.innerHTML.includes('Quedan 2 paradas'), 'banda: quedan 2 paradas');

const ficha = ventana.verdadViajeFicha({
    linea: 'R16', destino: 'Barcelona Estació de França',
    siguiente: 'Barcelona-Sants', lat: 41.30, lon: 2.00
});
assert(ficha, 'tu tren se reconoce para la ficha');
assert.strictEqual(ficha.siguiente, 'Barcelona-Sants', 'ficha: siguiente Sants');
assert.strictEqual(fmt(ficha.llegaEn), '09:39', 'ficha: Sants 09:39, como el interior');
assert.strictEqual(ficha.retrasoMin, 6, 'ficha: retraso +6, como la deriva del HUD');
assert.strictEqual(fmt(ficha.eta), '09:44', 'ficha: ETA 09:44, como el HUD');
assert.strictEqual(ficha.proximas.length, 1, 'ficha: próxima tras Sants');
assert.strictEqual(fmt(ficha.proximas[0].en), '09:44', 'ficha: Passeig 09:44');
assert.strictEqual(ventana.verdadViajeFicha({
    linea: 'R16', destino: 'Barcelona Estació de França',
    siguiente: 'Barcelona-Sants', lat: 41.10, lon: 1.30
}), null, 'otro R16 lejos no hereda tu ETA');

console.log('✓ v217: R16 09:22 — HUD/interior/ficha 22 min, ETA 09:44, +6, Sants 09:39');
