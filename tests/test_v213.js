// v214: foto Pau Claris-Aragó. La ficha abría con un hero/listado
// inicial y debajo repetía las mismas salidas en tarjetas. Josep pide
// quitar ese listado: directamente las fichas de cada línea/salida,
// ordenadas por llegada y expandibles, tras la cabecera de la parada.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html'), app = rd('app.js');
assert(html.includes('>v282<') && html.includes('app.js?v=282') &&
    rd('sw.js').includes('transport-bcn-v282') && rd('intro.js').includes('somhi_intro_v282'),
    'v214 coherente');
assert(!app.includes('heroParadaHTML') && !app.includes('stop-hero') && !app.includes('hero-grupos'),
    'sin hero ni listado inicial duplicado');
// La cabecera de parada sigue en index.html, antes de #results.
assert(html.indexOf('id="stopCard"') >= 0 &&
    html.indexOf('id="stopCard"') < html.indexOf('id="results"') &&
    html.includes('id="stopName"') && html.includes('id="stopCodeLabel"'),
    'cabecera de parada conservada antes de las tarjetas');

// Conductual: renderDepartures real extraído de app.js.
const ini = app.indexOf('function renderDepartures');
const fin = app.indexOf('\n        // --- AVISOS DE TMB', ini);
assert(ini >= 0 && fin > ini, 'renderDepartures localizable');
const container = { innerHTML: '' };
const sandbox = {
    console,
    window: {},
    document: { getElementById: id => id === 'results' ? container : null },
    hideError() {}, setLoading() {},
    currentStop: { type: 'bus', code: '174', name: 'Pau Claris - Aragó' },
    activeRoute: null, activeRouteHTML: '',
    timelineHTML: () => '',
    walkSeconds: () => null,
    nombreOperador: x => x,
    barrasCoches: () => '',
    t: s => s,
    esc: s => String(s == null ? '' : s),
    etaHTML: ts => `<span>${new Date(ts).toISOString()}</span>`
};
vm.createContext(sandbox);
vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(app.indexOf('const estacionesAV ='), ini) + app.slice(ini, fin), sandbox);

const ahora = Date.now();
const salida = (line, dest, min) => ({
    line, dest, color: '#c00', arriveAt: ahora + min * 60000,
    itin: { mode: 'bus' }, itinKey: line + dest
});
// Desordenadas como pueden llegar de las fuentes de la foto.
const departures = [
    salida('47', 'Pg. Marítim', 18),
    salida('39', 'Pl. Urquinaona', 2),
    salida('V17', 'Port Vell', 11),
    salida('B24', 'Barcelona', 14)
];
departures.aviso = 'Aviso de la parada';
sandbox.renderDepartures(departures, false);
const out = container.innerHTML;
assert(out.startsWith('<div class="nap-aviso">'), 'aviso conservado delante');
assert(!out.includes('stop-hero') && !out.includes('hero-grupos') && !out.includes('SEGÜENT'),
    'ningún listado inicial antes de las tarjetas');
const tarjetas = [...out.matchAll(/<div class="bus-card /g)];
assert.strictEqual(tarjetas.length, 4, 'una tarjeta directa por salida');
const orden = ['>39<', '>V17<', '>B24<', '>47<'].map(x => out.indexOf(x));
assert(orden.every((v, i) => v >= 0 && (i === 0 || orden[i - 1] < v)),
    'tarjetas ordenadas por llegada: 39, V17, B24, 47');
assert.strictEqual((out.match(/onclick="toggleItinerary\(/g) || []).length, 4,
    'cada tarjeta sigue expandible');
assert.strictEqual((out.match(/class="bus-chevron"/g) || []).length, 4,
    'chevron de despliegue en cada tarjeta');
assert(out.includes('Pau Claris') === false && out.includes('Pl. Urquinaona'),
    'datos de destino conservados en las tarjetas');

console.log('✓ v214: sin listado inicial; tarjetas directas ordenadas y expandibles tras la cabecera');
