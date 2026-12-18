// v214: «Voy a cogerlo» en dos toques. Josep: seleccionas el transporte
// que se acerca a tu ubicación, pulsas «El vull agafar», salen solo las
// estaciones de destino siguientes de ese transporte, eliges una y
// arranca el viaje directo en espera con OK al subir. Sin exceso de info.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html'), app = rd('app.js'), fichas = rd('fichas.js');
assert(html.includes('>v253<') && html.includes('app.js?v=253') &&
    rd('sw.js').includes('transport-bcn-v253') && rd('intro.js').includes('somhi_intro_v253'),
    'v214 coherente');
assert(app.includes("'Voy a cogerlo': 'El vull agafar'") &&
    app.includes("'¿Dónde bajas?': 'On baixes?'") &&
    app.includes("'Voy a cogerlo': 'I\\'ll take this one'"),
    'ca/es/en del flujo');
assert(fichas.includes('vp-coger') && fichas.includes("T('Voy a cogerlo')") &&
    fichas.includes('cogerVehiculo(this.dataset.cogerClave)'),
    'botón en la ficha: clave externa como dato, nunca interpolada en JS (graves vivo)');
assert(rd('estimados.js').includes('v.cogible') && rd('vehicles.js').includes('registraCogible'),
    'estimados y GPS registran su recorrido real');
const css = rd('styles.css');
assert(css.includes('.coger-sheet') && css.includes('safe-area-inset-left') &&
    css.includes('.coger-dest') && css.includes('min-height: 48px'),
    'sheet contenida con destinos tocables');

// Conductual: bloque real de app.js con DOM mínimo.
const ini = app.indexOf('// INICIO v214 coger');
const fin = app.indexOf('// FIN v214 coger', ini);
assert(ini >= 0 && fin > ini, 'bloque v214 localizable');
const Viaje = require('../viaje.js');
function elemento() {
    const el = {
        children: [], hidden: true, innerHTML: '', className: '', id: '',
        attrs: {}, listeners: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        addEventListener(ev, fn) { this.listeners[ev] = fn; },
        querySelector() { return { focus() {} }; },
        classList: { _s: new Set(),
            add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
            contains(c) { return this._s.has(c); } }
    };
    return el;
}
const body = elemento(); body.appendChild = el => { body.children.push(el); };
const llamadas = { startTrip: [], marca: [], cierraPanel: 0, cierraVehiculo: 0, toast: [] };
const sandbox = {
    // Los temporizadores los trae el navegador; el enganche del vehículo
    // que esperas los usa (reintenta cada 3 s hasta 5 veces).
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Viaje, window: { Viaje, Fichas: { cierraVehiculo: () => llamadas.cierraVehiculo++ } },
    document: { body, createElement: () => elemento(), addEventListener() {} },
    map: { closePopup() {} },
    activeTrip: null,   // sin viaje en marcha: el enganche se retira solo
    t: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v || {})[k] ?? ''),
    esc: s => String(s == null ? '' : s),
    mismoSitio: (a, b) => String(a || '').toUpperCase() === String(b || '').toUpperCase(),
    getDistance: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320),
    userPos: { lat: 41.391, lon: 2.164 },   // junto a la 2ª parada del recorrido
    RENFE_STATIONS: [], FGC_STATIONS: [],
    planSeq: 0, journeyDest: null, journeyItins: [], journeyManana: true,
    marcaDestino: (lat, lon, name) => llamadas.marca.push(name),
    cierraPanelDerecho: () => llamadas.cierraPanel++,
    startTrip: async i => llamadas.startTrip.push(i),
    showToast: m => llamadas.toast.push(m)
};
sandbox.window.Viaje = Viaje;
vm.createContext(sandbox);
// v232 metió claveDelQueEsperas (cuál de los vehículos de esa línea viene a
// TU parada) dentro del bloque, pero la función vive más abajo en app.js.
// Se lleva la de verdad al escenario, no un cascarón: sin módulos en vivo
// devuelve null, que es justo el caso que aquí se prueba.
const iClave = app.indexOf('function enganchaCuandoAparezca(');
const fClave = app.indexOf('function vehiculoDelViaje(', iClave);
assert(iClave >= 0 && fClave > iClave, 'enganchaCuandoAparezca/claveDelQueEsperas localizables');
vm.runInContext(app.slice(iClave, fClave), sandbox);
vm.runInContext(app.slice(ini, fin), sandbox);

(async () => {
    const ahora = Date.now();
    const nodes = [
        { name: 'Pau Claris - Aragó', lat: 41.393, lon: 2.168, en: ahora + 2 * 60000 },
        { name: 'Gran Via - Bruc', lat: 41.391, lon: 2.164, en: ahora + 5 * 60000 },
        { name: 'Pl. Urquinaona', lat: 41.389, lon: 2.173, en: ahora + 9 * 60000 },
        { name: 'Pg. Marítim', lat: 41.383, lon: 2.183, en: ahora + 16 * 60000 }
    ];
    sandbox.window.registraCogible({ linea: '47', destino: 'Pg. Marítim',
        color: '#da291c', modo: 'BUS', nodes });
    sandbox.window.cogerVehiculo();
    const sheet = body.children[0];
    assert(sheet && sheet.hidden === false, 'selector visible tras el toque 1');
    assert(llamadas.cierraVehiculo === 1, 'la ficha del vehículo se cierra: solo la elección');
    // Subida = parada más cercana a ti (Gran Via - Bruc); destinos solo
    // los siguientes, sin la de subida ni las anteriores.
    assert(sheet.innerHTML.includes('Sube en Gran Via - Bruc'), 'subida junto a tu ubicación');
    assert(sheet.innerHTML.includes('¿Dónde bajas?'), 'pregunta única, sin relleno');
    const dests = [...sheet.innerHTML.matchAll(/eligeDestinoCoger\((\d+)\)/g)].map(m => +m[1]);
    assert.deepStrictEqual(dests, [2, 3], 'solo destinos siguientes a tu parada');
    assert(!sheet.innerHTML.includes('Pau Claris'), 'nada de paradas ya pasadas para ti');

    await sandbox.window.eligeDestinoCoger(3);
    assert(sheet.hidden === true, 'selector cerrado al elegir');
    assert.deepStrictEqual(llamadas.startTrip, [0], 'viaje directo arranca (espera + OK al subir)');
    assert(llamadas.cierraPanel === 1, 'paneles cerrados');
    assert.deepStrictEqual(llamadas.marca, ['Pg. Marítim'], 'destino marcado');
    assert.strictEqual(sandbox.journeyDest.name, 'Pg. Marítim');
    const leg = sandbox.journeyItins[0].legs[0];
    assert.strictEqual(sandbox.journeyItins[0]._directoFijado, true, 'directo fijado, sin recalcular');
    assert.strictEqual(sandbox.journeyItins[0]._esperaOk, true, 'espera tu OK al subir');
    assert.strictEqual(leg.from.name, 'Gran Via - Bruc', 'subes en tu parada');
    assert.strictEqual(leg.to.name, 'Pg. Marítim', 'bajas donde elegiste');
    assert.strictEqual(leg.routeShortName, '47');

    // Sin recorrido real no se inventa: aviso honesto y nada arranca.
    sandbox.window.registraCogible({ linea: 'X', destino: 'Nada', modo: 'RAIL',
        red: 'renfe', siguiente: 'No existe', sigCodigo: '' });
    sandbox.window.cogerVehiculo();
    assert.strictEqual(llamadas.toast.length, 1, 'sin recorrido, aviso honesto');
    assert.deepStrictEqual(llamadas.startTrip, [0], 'no arranca ningún viaje inventado');

    console.log('✓ v214: dos toques — «El vull agafar», solo destinos siguientes y viaje directo en espera');
})().catch(e => { console.error(e); process.exit(1); });
