#!/usr/bin/env node
'use strict';
/* v215: fuente Renfe/Adif enferma (captura real 13-12-2026 09:03,
   anonimizada: solo servicios públicos y coordenadas de estación).
   El horario compilado ponía el R16 en Cambrils a las 09:05; el visor
   lo daba «en Tarragona» con ETA 09:12 a Vila-seca y retraso +4, y
   21 s después saltaba 8,6 km a Vila-seca. Otro tren traía la ETA
   vencida hacía 18 min. Cordura: edad del payload, plausibilidad
   física/temporal, fantasma fuera, degradado declarado y salto entre
   estaciones deslizando, no teletransportando. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let nowMs = new Date('2026-12-13T09:03:45').getTime();
let perfMs = 0;
class FakeDate extends Date {
    static now() { return nowMs; }
    constructor(...a) { super(...(a.length ? a : [nowMs])); }
}
class ClaseLista {
    constructor() { this.s = new Set(); }
    toggle(c, v) { if (v === undefined ? !this.s.has(c) : v) this.s.add(c); else this.s.delete(c); }
    add(c) { this.s.add(c); } remove(c) { this.s.delete(c); }
    contains(c) { return this.s.has(c); }
}
class El {
    constructor() { this.classList = new ClaseLista(); this.veh = null;
        this.style = { setProperty() {}, removeProperty() {} }; }
    querySelector() { return this.veh || (this.veh = new El()); }
}
class Marker {
    constructor(ll, opts) { this.latlng = { lat: ll[0], lng: ll[1] };
        this.icon = opts.icon; this.el = new El(); this.popupAbierto = false; }
    bindPopup(h) { this.popup = h; return this; }
    on() { return this; }
    addTo(c) { if (c) c.marcadores.push(this); return this; }
    getElement() { return this.el; }
    isPopupOpen() { return this.popupAbierto; }
    setIcon(i) { this.icon = i; }
    setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
    getLatLng() { return this.latlng; }
    setPopupContent(h) { this.popup = h; }
}
const bounds = { pad() { return this; }, contains: () => true,
    getSouth: () => 41.0, getWest: () => 0.9, getNorth: () => 41.8, getEast: () => 2.4,
    getNorthEast: () => ({ lat: 41.8, lng: 2.4 }), getSouthWest: () => ({ lat: 41.0, lng: 0.9 }) };

// Captura real del relé 09:03:41 (subset) + 09:04:02 para el salto.
const CAPTURA = { hora: '2026-12-13T09:03:41', obsoleto: false, trenes: [
    { id: '18123', l: 'R16', lat: 41.11129, lon: 1.25341, r: 4, act: '71500', sig: '71401',
      eta: '2026-12-13T09:12:10', dst: '65400', via: '', acc: false },
    { id: '23531', l: 'R3', lat: 41.76049, lon: 2.24912, r: 14, act: '77104', sig: '77105',
      eta: '2026-12-13T08:46:00', dst: '77200', via: '', acc: true },
    { id: '28274', l: 'R2', lat: 41.37951, lon: 2.14122, r: 2, act: '71801', sig: '71802',
      eta: '2026-12-13T09:02:45', dst: '79400', via: '', acc: false },
    { id: '99999', l: 'R16', lat: 41.60, lon: 1.90, r: 0, act: '71500', sig: '71401',
      eta: '2026-12-13T09:10:00', dst: '65400', via: '', acc: false }
] };
let payload = CAPTURA;
const sandbox = {
    console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
    Date: FakeDate, performance: { now: () => perfMs },
    AbortSignal, AbortController,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    fetch: async () => ({ ok: true, status: 200, json: async () => payload }),
    RELAY: 'https://relay.example',
    RENFE_STATIONS: [
        ['71500', 'Tarragona', 41.11156, 1.25323],
        ['71401', 'Vila-seca', 41.11282, 1.15038],
        ['65422', 'Cambrils', 41.08156, 1.04604],
        ['65400', 'Tortosa', 40.80733, 0.52301],
        ['71801', 'Barcelona-Sants', 41.37986, 2.14102],
        ['71802', 'Barcelona-Passeig de Gràcia', 41.39290, 2.16510],
        ['79400', 'Barcelona Estació De França', 41.38390, 2.18590]
    ],
    FGC_STATIONS: [],
    document: { hidden: false, body: { classList: new ClaseLista() }, addEventListener: () => {} },
    L: { divIcon: o => o, marker: (ll, o) => new Marker(ll, o),
        layerGroup: () => ({ marcadores: [], addTo() { return this; },
            clearLayers() { this.marcadores = []; },
            removeLayer(m) { this.marcadores = this.marcadores.filter(x => x !== m); } }) }
};
sandbox.renfeStation = c => {
    const e = sandbox.RENFE_STATIONS.find(x => x[0] === c);
    return e ? { name: e[1], lat: e[2], lon: e[3] } : null;
};
sandbox.addEventListener = () => {};
sandbox.window = sandbox;
sandbox.map = { getZoom: () => 12, getBounds: () => bounds,
    latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }), on: () => {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'fichas.js'), 'utf8'), sandbox);
sandbox.Linea.registra('renfe', 'R16',
    [[41.11156, 1.25323], [41.11282, 1.15038], [41.08156, 1.04604]], 0);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), sandbox);
const T = sandbox.Vehiculos._test;

(async () => {
    // --- captura enferma: fantasma e imposible fuera, resto degradado ---
    const lista = await T.deRenfe(null);
    const ids = lista.map(v => v.id);
    assert(!ids.includes('renfe:23531'), 'ETA vencida hace 18 min: fantasma, no se pinta');
    assert(!ids.includes('renfe:99999'), 'posición imposible para su tramo: no se pinta');
    const r16 = lista.find(v => v.id === 'renfe:18123');
    assert(r16, 'el R16 real sí se pinta');
    assert.strictEqual(r16.degradado, true, 'flota incoherente: degradado declarado');
    assert.strictEqual(r16.obsoleto, false, 'payload fresco: no obsoleto, degradado');
    assert(r16.datoHora, 'la edad del payload viaja con el tren');
    const html = T.ficha(r16, null);
    assert(!html.includes('GPS en vivo'), 'degradado no se vende como GPS en vivo');
    assert(html.includes('Directo no fiable hoy'), 'la ficha declara el directo no fiable');
    console.log('ok captura 13-12: fantasma/imposible fuera, degradado declarado');

    // --- payload viejo o sin hora: obsoleto, no fresco fingido ---
    payload = { hora: '2026-12-13T08:58:00', obsoleto: false,
        trenes: [CAPTURA.trenes[0]] };
    const vieja = await T.deRenfe(null);
    assert.strictEqual(vieja[0].obsoleto, true, 'hora de hace >2 min: obsoleto aunque el relé diga que no');
    payload = { obsoleto: false, trenes: [CAPTURA.trenes[0]] };
    const sinHora = await T.deRenfe(null);
    assert.strictEqual(sinHora[0].obsoleto, true, 'sin hora de origen: no se finge frescura');
    console.log('ok edad del payload manda sobre la bandera del relé');

    // --- flota sana: ni degradado ni aviso ---
    payload = { hora: '2026-12-13T09:03:41', obsoleto: false, trenes: [
        { id: '18123', l: 'R16', lat: 41.11129, lon: 1.25341, r: 4, act: '71500',
          sig: '71401', eta: '2026-12-13T09:12:10', dst: '65400', via: '', acc: false },
        { id: '28274', l: 'R2', lat: 41.37951, lon: 2.14122, r: 2, act: '71801',
          sig: '71802', eta: '2026-12-13T09:06:45', dst: '79400', via: '', acc: false }
    ] };
    const sana = await T.deRenfe(null);
    assert(sana.every(v => !v.degradado && !v.obsoleto), 'flota coherente: GPS en vivo normal');
    console.log('ok flota sana sin degradar');

    // --- salto Tarragona -> Vila-seca: desliza, no se retiene ni teletransporta ---
    sandbox.Vehiculos.enciende();
    await new Promise(r => setImmediate(r));
    const base = { id: 'renfe:18123', red: 'renfe', linea: 'R16',
        destino: 'Tortosa', retraso: 4, enHora: false, parado: '', eta: '' };
    T.coloca({ ...base, lat: 41.11129, lon: 1.25341, siguiente: 'Vila-seca',
        sigCodigo: '71401', deCodigo: '71500', saliendoDe: 'Tarragona' });
    const vivo = T.vivos.get('renfe:18123');
    assert(vivo, 'tren pintado en Tarragona');
    nowMs += 21000; perfMs += 21000;
    T.coloca({ ...base, lat: 41.11296, lon: 1.15046, siguiente: 'Cambrils',
        sigCodigo: '65422', deCodigo: '71401', saliendoDe: 'Vila-seca' });
    assert(!vivo.sospechosa, 'salto a la siguiente anunciada no se retiene como pico');
    assert.strictEqual(vivo.llegado, false, 'no teletransporta: desliza por la vía');
    assert(vivo.dur >= 8000 && vivo.dur <= 38000, 'duración de tren para 8,6 km: ' + vivo.dur);
    const p = vivo.marker.getLatLng();
    assert(Math.abs(p.lng - 1.25341) < 0.01, 'el icono sigue cerca de Tarragona al empezar a deslizar');
    console.log('ok salto entre estaciones deslizando por la vía');

    // --- invariantes de versión y relé ---
    // Sin clavar el número: la versión se lee del propio index y se exige
    // que el resto la acompañe. Clavada, este test se ponía rojo en cada
    // publicación y acababa gritando «v221» con la app en la 243.
    const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ver = (idx.match(/<span class="app-ver" id="appVer">v(\d+)<\/span>/) || [])[1];
    assert(ver, 'index.html dice su versión');
    assert(idx.includes('app.js?v=' + ver), 'index pide sus scripts con su versión');
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert(sw.includes('transport-bcn-v' + ver) && sw.includes("const VER = 'v=" + ver + "'"),
        'el service worker va a la misma versión');
    assert(fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v' + ver),
        'y la intro también');
    const relay = fs.readFileSync(path.join(ROOT, 'relay/worker.js'), 'utf8');
    assert(relay.includes('flotaHoraVista') && relay.includes('90000'),
        'relé marca obsoleta la hora congelada');
    console.log('ok versión coherente en index, sw e intro');
    console.log('test_v215 OK');
})().catch(e => { console.error(e); process.exit(1); });
