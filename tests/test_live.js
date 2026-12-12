#!/usr/bin/env node
'use strict';
/* Test conductual del mapa en vivo (vehicles.js) con Leaflet y red simulados.
   No busca cadenas: ejecuta el módulo y comprueba qué marcadores nacen. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

class ClaseLista {
    constructor() { this.s = new Set(); }
    toggle(c, v) { if (v === undefined ? !this.s.has(c) : v) this.s.add(c); else this.s.delete(c); }
    add(c) { this.s.add(c); }
    remove(c) { this.s.delete(c); }
    contains(c) { return this.s.has(c); }
}
class El {
    constructor() {
        this.classList = new ClaseLista();
        this.veh = null;
        const props = {};
        this.style = {
            display: '',
            setProperty: (k, v) => { props[k] = v; },
            removeProperty: (k) => { delete props[k]; },
            getPropertyValue: (k) => props[k] || ''
        };
    }
    querySelector() { return this.veh || (this.veh = new El()); }
}
class Marker {
    constructor(latlng, opts) {
        this.latlng = { lat: latlng[0], lng: latlng[1] };
        this.icon = opts.icon;
        this.el = new El();
        this.iconosPuestos = 0;
    }
    bindPopup(html) { this.popup = html; return this; }
    on() { return this; }
    addTo(capa) { capa.marcadores.push(this); return this; }
    getElement() { return this.el; }
    isPopupOpen() { return false; }
    setIcon(icon) { this.icon = icon; this.iconosPuestos++; }
    setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
    getLatLng() { return this.latlng; }
    setPopupContent(html) { this.popup = html; }
}

const bounds = {
    pad() { return this; },
    contains([lat, lon]) { return lat >= 41.2 && lat <= 41.6 && lon >= 2.0 && lon <= 2.4; },
    getSouth: () => 41.2, getWest: () => 2.0, getNorth: () => 41.6, getEast: () => 2.4,
    getCenter: () => ({ lat: 41.4, lng: 2.2 })
};

let renfeRespuesta = {
    hora: new Date().toISOString(),
    trenes: [
        { id: '1', l: 'R1', lat: 41.40, lon: 2.20, r: 2, dst: '', sig: '' },
        { id: '1', l: 'R1', lat: 41.41, lon: 2.21, r: 2, dst: '', sig: '' }, // duplicado
        { id: '', l: 'R2', lat: 41.40, lon: 2.20, r: 0 },                    // sin id
        { id: '9', l: 'R2', lat: null, lon: 2.20, r: 0 },                    // coordenada rota
        { id: '10', l: 'R2', lat: 0, lon: 0, r: 0 },                         // 0,0
        { id: '2', l: 'R4', lat: 41.42, lon: 2.22, r: null, dst: '', sig: '' }
    ]
};
const llamadasFgc = [];
function fetchSimulado(url) {
    const u = String(url);
    if (u.includes('posicionament-dels-trens')) {
        const offset = Number(new URL(u).searchParams.get('offset') || 0);
        llamadasFgc.push(offset);
        const mk = i => ({
            id: 'fgc' + i, lin: 'S1', desti: 'Terrassa', en_hora: 'True',
            geo_point_2d: { lat: 41.30 + (i % 50) * 0.001, lon: 2.10 + (i % 40) * 0.001 }
        });
        const results = offset === 0
            ? Array.from({ length: 100 }, (_, i) => mk(i))
            : [mk(100), mk(100), { lin: 'S2', geo_point_2d: { lat: 41.4, lon: 2.2 } }];
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ total_count: 101, results }) });
    }
    if (u.includes('/renfe/flota')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => renfeRespuesta });
    }
    return Promise.reject(new Error('fetch inesperado: ' + u));
}

const intervalos = [];
const sandbox = {
    console, URL, Map, Set, Promise, Date, Math, JSON, Number, String, Array, Object,
    AbortSignal, AbortController, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
    performance,
    setTimeout, clearTimeout,
    setInterval: (fn, ms) => { intervalos.push({ fn, ms }); return intervalos.length; },
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    fetch: fetchSimulado,
    RELAY: 'https://relay.example',
    document: {
        hidden: false,
        body: { classList: new ClaseLista() },
        addEventListener: () => {}
    },
    L: {
        divIcon: opts => opts,
        marker: (ll, opts) => new Marker(ll, opts),
        layerGroup: () => ({
            marcadores: [],
            addTo() { return this; },
            clearLayers() { this.marcadores = []; },
            removeLayer(mk) { this.marcadores = this.marcadores.filter(x => x !== mk); }
        })
    }
};
sandbox.addEventListener = () => {};
sandbox.dispatchEvent = () => true;
sandbox.window = sandbox;
sandbox.map = {
    getZoom: () => 15,
    getBounds: () => bounds,
    latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
    on: () => {}
};
sandbox.Capas = { on: () => true, lineaOn: () => true };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'), sandbox, { filename: 'linea.js' });
// Geometría pintada sintética: sin vía registrada, ningún vehículo se pinta
// fuera de su línea. S1 cubre la rejilla del fixture FGC; R1/R4, sus trenes.
for (let i = 0; i < 50; i++) {
    const lat = 41.30 + i * 0.001;
    sandbox.Linea.registra('fgc', 'S1', [[lat, 2.09], [lat, 2.15]], 0);
}
sandbox.Linea.registra('renfe', 'R1', [[41.39, 2.19], [41.41, 2.21]], 1);
sandbox.Linea.registra('renfe', 'R4', [[41.41, 2.21], [41.43, 2.23]], 0);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), sandbox, { filename: 'vehicles.js' });

const espera = () => new Promise(r => setImmediate(r));
(async () => {
    // El intervalo de arranque enciende el módulo cuando hay mapa.
    intervalos[0].fn();
    for (let i = 0; i < 10; i++) await espera();

    assert.deepStrictEqual(llamadasFgc, [0, 100],
        'FGC pagina: la página 2 (tren 101) no desaparece');
    // FGC: 100 + 1 de la página 2 (duplicado fuera) + 1 sin id con
    // identidad estable = 102. Renfe: id 1 (duplicado fuera), sin id con
    // identidad estable e id 2 = 3; coordenada rota y 0,0 fuera.
    assert.strictEqual(sandbox.Vehiculos.cuantos, 105,
        `marcadores esperados 105, hay ${sandbox.Vehiculos.cuantos}`);

    // Flota obsoleta del relé: no se repinta como fresca ni rompe el ciclo.
    renfeRespuesta = { obsoleto: true, hora: '', trenes: renfeRespuesta.trenes };
    await sandbox.Vehiculos.refresca();
    for (let i = 0; i < 5; i++) await espera();
    assert.strictEqual(sandbox.Vehiculos.cuantos, 105, 'la flota obsoleta no debe crear ni borrar de golpe');

    console.log('✓ vehicles.js conductual: paginación FGC, IDs/coordenadas validados, duplicados fuera, obsoleto tratado');
})().catch(e => { console.error('FALLO EN TESTS:', e); process.exit(1); });
