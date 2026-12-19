'use strict';
// v203: en la PWA de Josep el giro sigue sin llegar a la app en v202.
// El panel interior tipo V15 no depende solo de girar: botón «Interior»
// en el HUD del viaje lo abre a mano en vertical, la ✕ vuelve al mapa,
// y al girar sigue saliendo solo si el sistema lo permite.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

assert(html.includes('class="trip-interior" onclick="abreInterior()"'),
    'botón Interior visible en el HUD del viaje');
assert(html.includes('data-i18n="Interior"'), 'botón Interior traducible');
assert(app.includes('function abreInterior()') && app.includes('interiorManual = true'),
    'apertura manual del panel interior');
assert(app.includes('(!interiorManual && !esHorizontal())'),
    'manual manda en cualquier orientación; automático solo en horizontal');
assert(app.includes('so.unlock()'), 'intenta desbloquear orientación tras el gesto');
assert(css.includes('.trip-actions .trip-interior'), 'botón Interior con estilo propio');
assert(css.includes('@media (orientation: portrait)') &&
       css.includes('#pantallaInterior .pi-track'),
    'panel manual legible en vertical');
assert(html.includes('>v273<') && html.includes('app.js?v=273') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v273') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v273'),
    'v208 coherente');

// --- Comportamiento: portrait, botón abre, ✕ cierra, giro automático ---
const iDesde = app.indexOf('let interiorOculta');
const iHasta = app.indexOf('/* ===================== 16. MODO AR', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla interior');
const caja = { style: { display: 'none' }, innerHTML: '' };
let orientacion = 'portrait';
let desbloqueos = 0;
const ventana = {
    innerWidth: 412, innerHeight: 915,
    visualViewport: { width: 412, height: 915, addEventListener: () => {} },
    matchMedia: q => ({ matches: q.includes(orientacion), addEventListener: () => {} }),
    addEventListener: () => {},
    screen: { orientation: { addEventListener: () => {}, unlock: () => { desbloqueos++; } } }
};
const paradasR15 = [
    { name: 'Altafulla-Tamarit', lat: 41.13665, lon: 1.37341 },
    { name: 'Torredembarra', lat: 41.14279, lon: 1.40578 },
    { name: 'Sant Vicenç de Calders', lat: 41.189, lon: 1.527 },
    { name: 'Barcelona Estació de França', lat: 41.384, lon: 2.185 }
];
const alongDe = lat => paradasR15.findIndex(p => p.lat === lat) * 10000;
const ctx = vm.createContext({
    console, window: ventana,
    document: { getElementById: () => caja, addEventListener: () => {} },
    activeTrip: {
        arrived: false,
        estado: { fase: 'bordo', legIdx: 0 },
        lastProj: { along: 10000, seg: 1 },
        paradas: [],
        rt: { pts: paradasR15.map(p => [p.lat, p.lon]), segLeg: [0, 0, 0] },
        it: { _directoFijado: true, _esperaOk: true, legs: [{
            transitLeg: true, mode: 'RAIL', routeShortName: 'R15',
            routeColor: '8A7D6B', headsign: 'Barcelona Estació de França',
            from: paradasR15[0], to: paradasR15[3],
            endTime: Date.now() + 3600000, _stops: paradasR15
        }] }
    },
    arState: { open: false },
    correspData: false,
    ensureCorresp: async () => false,
    getMetroStations: async () => [],
    correspAt: () => [], metroLinksAt: () => [],
    projectOnRoute: (rt, lat) => ({ along: alongDe(lat), seg: 1, dist: 0 }),
    aBordoAhora: () => true,
    miMarcador: null,
    centraEnVisible: () => {},
    esc: x => String(x), t: (x, p) => x.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    fmtTime: () => '10:43', lang: 'ca',
    setTimeout: () => 0
});
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(iDesde, iHasta), ctx);

// Vertical sin tocar nada: mapa normal, sin panel.
ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'none', 'portrait sin botón: sin panel');

// Botón Interior en vertical: panel V15 completo a bordo del R15.
ctx.abreInterior();
assert.strictEqual(desbloqueos, 1, 'el gesto intenta screen.orientation.unlock()');
assert.strictEqual(caja.style.display, 'flex', 'botón Interior abre en portrait');
assert(caja.innerHTML.includes('R15'), 'línea R15');
assert(caja.innerHTML.includes('Barcelona Estació de França'), 'destino');
assert(caja.innerHTML.includes('Sant Vicenç de Calders'), 'próxima parada');
assert(caja.innerHTML.includes('Próxima parada'), 'banda de estado');
assert(caja.innerHTML.includes('cierraInterior()'), '✕ para volver al mapa');

// Sigue abierto aunque repinte en vertical (GPS/estimación).
ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'flex', 'manual no se cierra solo en portrait');

// ✕: vuelve al mapa y no reaparece solo en vertical.
ctx.cierraInterior();
assert.strictEqual(caja.style.display, 'none', '✕ cierra y vuelve al mapa');
ctx.pintaInterior();
assert.strictEqual(caja.style.display, 'none', 'cerrado a mano no reaparece en portrait');

// Al girar a horizontal (si el sistema lo permite): automático otra vez.
orientacion = 'landscape';
ventana.innerWidth = 915; ventana.innerHeight = 412;
ventana.visualViewport.width = 915; ventana.visualViewport.height = 412;
ctx.repintaInteriorAlGirar();
assert.strictEqual(caja.style.display, 'flex', 'landscape: panel automático');
// Y al volver a vertical sin apertura manual: mapa.
orientacion = 'portrait';
ventana.innerWidth = 412; ventana.innerHeight = 915;
ventana.visualViewport.width = 412; ventana.visualViewport.height = 915;
ctx.repintaInteriorAlGirar();
assert.strictEqual(caja.style.display, 'none', 'portrait tras giro: mapa normal');

// unlock que lanza no rompe la apertura manual.
ventana.screen.orientation.unlock = () => { throw new Error('no permitido'); };
ctx.abreInterior();
assert.strictEqual(caja.style.display, 'flex', 'unlock denegado no rompe el botón');

console.log('✓ v203: botón Interior abre/cierra en portrait, giro automático intacto');
