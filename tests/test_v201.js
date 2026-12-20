'use strict';
// v201: Josep a bordo del R15 (v200, 10:21) veía DOS personas azules:
// el marcador GPS general y el de la guía. Pide una sola marca y, si
// va en un tren, icono de tren con pulse de ciclo de colores.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

assert(!app.includes('tripMeMarker'), 'sin marcador separado de la guía');
assert(!app.includes('const userIcon'), 'sin icono persona suelto reutilizado');
assert.strictEqual((app.match(/L\.marker\(\[lat, lon\]/g) || []).length, 1,
    'solo pintaMiPosicion crea el marcador propio');
assert(app.includes('aBordo && proj.dist <= 120 ? projPt : [lat, lon]'),
    'a bordo sobre la línea si el GPS cae cerca; si no, GPS real');
assert(css.includes('@keyframes user-vehicle-pulse') &&
       css.includes('@keyframes user-vehicle-ring') &&
       css.includes('border-color: #ff375f') &&
       css.includes('prefers-reduced-motion'),
    'pulse con ciclo de colores y respeto a reduced-motion');
assert(html.includes('>v282<') && html.includes('app.js?v=282') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v282') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v282'),
    'v201 coherente');

// --- Comportamiento real de pintaMiPosicion con Leaflet simulado ---
const desde = app.indexOf('function claveVehiculo');
const hasta = app.indexOf('// --- 4. INICIO ---', desde);
assert(desde >= 0 && hasta > desde, 'trozo marcador propio');
const creados = [];
const capa = {
    capas: [],
    clearLayers() { this.capas = []; }
};
const ctx = vm.createContext({
    console,
    t: s => s,
    userMarkerLayer: capa,
    activeTrip: null,
    L: {
        divIcon: o => o,
        marker: (latlng, opts) => {
            const m = {
                latlng, icon: opts.icon, popup: '',
                addTo(l) { l.capas.push(m); return m; },
                bindPopup(p) { m.popup = p; return m; },
                setLatLng(p) { m.latlng = p; return m; },
                setIcon(i) { m.icon = i; return m; },
                setPopupContent(p) { m.popup = p; return m; },
                getLatLng() { return { lat: m.latlng[0], lng: m.latlng[1] }; }
            };
            creados.push(m);
            return m;
        }
    }
});
vm.runInContext(app.slice(desde, hasta), ctx);

// A pie: persona, una sola marca aunque se repinte.
ctx.pintaMiPosicion(41.13645, 1.37453);
ctx.pintaMiPosicion(41.137, 1.375);
assert.strictEqual(creados.length, 1, 'un solo marcador creado');
assert.strictEqual(capa.capas.length, 1, 'una sola capa propia en el mapa');
assert(creados[0].icon.html.includes('user-dot-core'), 'a pie, persona');

// A bordo del R15: el MISMO marcador se convierte en tren con pulse.
ctx.activeTrip = {
    estado: { fase: 'bordo', legIdx: 0 },
    it: { legs: [{ transitLeg: true, mode: 'RAIL', routeShortName: 'R15' }] }
};
ctx.pintaMiPosicion(41.14279, 1.40578);   // Torredembarra, el bueno
assert.strictEqual(creados.length, 1, 'a bordo no nace un segundo marcador');
assert.strictEqual(capa.capas.length, 1, 'sigue habiendo una sola marca');
assert(creados[0].icon.html.includes('user-vehicle-tren'), 'icono de tren');
assert(creados[0].icon.html.includes('user-vehicle-pulse'), 'pulse de colores');
assert.strictEqual(creados[0].latlng.join(','), '41.14279,1.40578',
    'posición GPS/proyectada coherente, la de la derecha');
assert(creados[0].popup.includes('Vas en este vehículo'), 'popup a bordo');

// Otros modos: bus y tram no se disfrazan de tren.
ctx.activeTrip.it.legs[0].mode = 'BUS';
ctx.pintaMiPosicion(41.38, 2.17);
assert(creados[0].icon.html.includes('user-vehicle-bus'), 'a bordo bus, icono bus');
ctx.activeTrip.it.legs[0].mode = 'TRAM';
ctx.pintaMiPosicion(41.39, 2.18);
assert(creados[0].icon.html.includes('user-vehicle-tram'), 'a bordo tram, icono tram');

// Al bajar / terminar: vuelve la persona, en el mismo marcador.
ctx.activeTrip = null;
ctx.pintaMiPosicion(41.39, 2.18);
assert.strictEqual(creados.length, 1, 'al bajar tampoco se duplica');
assert(creados[0].icon.html.includes('user-dot-core'), 'fuera del vehículo, persona');
assert(creados[0].popup.includes('Estás aquí'), 'popup persona');

// NAP: la salida R15 lleva vehiculo=tren hasta el directo.
const nap = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
assert(nap.includes("vehiculo: vehiculoDeLinea(linea, stop)"),
    'la salida NAP conserva su tipo de vehículo');
assert(app.includes("vehiculo: d.itin.vehiculo") &&
       app.includes("Viaje.modoDeTransporte(it.modo, it.vehiculo)") &&
       require(path.join(ROOT, 'viaje.js')).modoDeTransporte('nap', 'tren') === 'RAIL',
    'el directo NAP entra con su modo real');


// --- Pantalla interior al girar a bordo (directo «Ya voy en él») ---
// Josep gira el móvil en el R15 y no salía el itinerario tipo V15:
// innerWidth/innerHeight obsoletos al rotar en Android + umbral 560px.
assert(!app.includes('window.innerWidth >= 560'), 'sin umbral de ancho que bloquee landscape');
assert(app.includes("matchMedia('(orientation: landscape)')"), 'orientación real del sistema');
assert(app.includes('repintaInteriorAlGirar') && app.includes('[60, 250, 600]'),
    'repintado al girar sin esperar un fix GPS nuevo');
const iDesde = app.indexOf('let interiorOculta');
const iHasta = app.indexOf('/* ===================== 16. MODO AR', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla interior');
const caja = { style: { display: 'none' }, innerHTML: '' };
let orientacion = 'landscape';
const ventana = {
    innerWidth: 500, innerHeight: 900,   // medidas aún de vertical
    visualViewport: { width: 500, height: 900, addEventListener: () => {} },
    matchMedia: q => ({ matches: q.includes(orientacion) }),
    addEventListener: () => {},
    screen: { orientation: { addEventListener: () => {} } }
};
const paradasR15 = [
    { name: 'Altafulla-Tamarit', lat: 41.13665, lon: 1.37341 },
    { name: 'Torredembarra', lat: 41.14279, lon: 1.40578 },
    { name: 'Sant Vicenç de Calders', lat: 41.189, lon: 1.527 },
    { name: 'Barcelona Estació de França', lat: 41.384, lon: 2.185 }
];
// along monótono por orden de recorrido, como el trazado real
const alongDe = lat => paradasR15.findIndex(p => p.lat === lat) * 10000;
const ctxInt = vm.createContext({
    console, window: ventana,
    document: { getElementById: () => caja, addEventListener: () => {} },
    activeTrip: {
        arrived: false,
        estado: { fase: 'bordo', legIdx: 0 },
        lastProj: { along: 10000, seg: 1 },
        paradas: [],   // aún sin cálculo asíncrono: manda leg._stops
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
    esc: x => String(x), t: (x, p) => x.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    fmtTime: () => '10:21', lang: 'ca',
    setTimeout: () => 0
});
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(iDesde, iHasta), ctxInt);
ctxInt.pintaInterior();
assert.strictEqual(caja.style.display, 'flex',
    'landscape a bordo muestra la pantalla interior aunque innerWidth venga obsoleto');
assert(caja.innerHTML.includes('R15'), 'pastilla de línea R15');
assert(caja.innerHTML.includes('Barcelona Estació de França'), 'destino grande');
assert(caja.innerHTML.includes('Sant Vicenç de Calders'), 'próxima parada desde leg._stops');
assert(caja.innerHTML.includes('Próxima parada'), 'banda de estado a bordo');
// Portrait: vuelve el mapa normal.
orientacion = 'portrait';
ventana.innerWidth = 412; ventana.innerHeight = 915;
ventana.visualViewport.width = 412; ventana.visualViewport.height = 915;
ctxInt.pintaInterior();
assert.strictEqual(caja.style.display, 'none', 'portrait: sin pantalla interior');

console.log('✓ v201: una sola marca, tren con pulse a bordo, persona a pie, interior al girar');
