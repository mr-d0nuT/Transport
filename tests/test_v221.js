#!/usr/bin/env node
'use strict';
/* v221: solo Renfe encendida = solo Renfe (foto de Josep: mapa lleno
   de paradas bus TMB y metro). Cada modo en solitario, triestado,
   línea aislada, parada mixta TMB/AMB y refrescos sin resurrección,
   con capas.js + paradas.js reales en un DOM/Leaflet simulado. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

class El {
    constructor(tag) {
        this.tagName = tag; this.children = []; this.parentNode = null;
        this.dataset = {}; this.attrs = {}; this.listeners = {};
        this._cls = new Set(); this._text = ''; this._html = '';
        this.style = { setProperty: (k, v) => { this.style[k] = v; } };
        this.classList = {
            add: c => this._cls.add(c), remove: c => this._cls.delete(c),
            contains: c => this._cls.has(c),
            toggle: (c, v) => { if (v === undefined ? !this._cls.has(c) : v) this._cls.add(c); else this._cls.delete(c); },
        };
    }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return [...this._cls].join(' '); }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set innerHTML(v) { this._html = String(v); if (!v) this.children = []; }
    get innerHTML() { return this._html; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    // El radar del botón (v240) lo quita cuando deja de cargar.
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    closest(sel) { let n = this; while (n) { if (sel.startsWith('.') && n._cls && n._cls.has(sel.slice(1))) return n; n = n.parentNode; } return null; }
    getBoundingClientRect() { return { top: 100, right: 60, left: 10, height: 90 }; }
    _all(out) { out.push(this); this.children.forEach(c => c._all(out)); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
        return this._all([]).filter(el => {
            if (el === this) return false;
            const m = sel.match(/^\.([\w-]+)(?:\[data-modo="(\w+)"\])?$/);
            if (m) return el._cls.has(m[1]) && (!m[2] || el.dataset.modo === m[2]);
            return false;
        });
    }
}

class Capa {
    constructor() { this.layers = new Set(); }
    addTo() { return this; }
    addLayer(m) { this.layers.add(m); return this; }
    removeLayer(m) { this.layers.delete(m); return this; }
    hasLayer(m) { return this.layers.has(m); }
    clearLayers() { this.layers.clear(); }
    eachLayer(fn) { [...this.layers].forEach(fn); }
}
class Marca {
    constructor(latlng, opts) {
        this._latlng = { lat: latlng[0], lng: latlng[1] };
        this.options = opts || {}; this._el = new El('div'); this._tt = null;
    }
    addTo(capa) { capa.addLayer(this); return this; }
    bindTooltip(txt, opts) { this._tt = { txt, options: opts || {} }; return this; }
    unbindTooltip() { this._tt = null; return this; }
    getTooltip() { return this._tt; }
    closeTooltip() { this._cerrado = true; return this; }
    on() { return this; }
    getElement() { return this._el; }
    getLatLng() { return this._latlng; }
    setIcon() { return this; }
}

async function arranca() {
    const datos = {}; const oyentes = {}; const intervalos = [];
    const root = new El('div');
    const document = {
        body: Object.assign(new El('body'), { dataset: {} }),
        head: new El('head'),
        createElement: t => new El(t),
        createTextNode: t => ({ textContent: t }),
        querySelector: sel => root.querySelector(sel),
        querySelectorAll: sel => root.querySelectorAll(sel),
    };
    document.body.contains = el => { let n = el; while (n) { if (n === root) return true; n = n.parentNode; } return false; };
    root.parentNode = document.body;
    const bounds = {
        pad() { return this; }, contains: () => true,
        getCenter: () => ({ lat: 41.38, lng: 2.17 }),
        getSouth: () => 41.3, getWest: () => 2.1, getNorth: () => 41.46, getEast: () => 2.24,
    };
    const capaParadas = new Capa();
    const window = {
        innerHeight: 800,
        map: {
            addControl(c) { const d = c.onAdd(); d.parentNode = root; root.appendChild(d); },
            on() {}, closePopup() {}, getZoom: () => 16, getBounds: () => bounds,
            latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
            hasLayer: () => true,
        },
        Logos: {
            insignia: (tipo, c, tit) => '<span title="' + tit + '"></span>',
            marca: () => '<svg></svg>', metro: () => '<svg></svg>',
        },
        Red: { capa: { eachLayer() {} }, cargaBus() {}, cargaMetro() {} },
        Nap: {
            versionCargadas: 1,
            aseguraViewport: async () => {},
            paradasCargadas: () => [{ type: 'nap', code: 'N1', name: 'Nap1', lat: 41.45, lon: 2.17, lines: ['N1'] }],
            pintaPanel() {},
        },
        addEventListener(ev, fn) { (oyentes[ev] = oyentes[ev] || []).push(fn); },
        dispatchEvent(e) { (oyentes[e.type] || []).slice().forEach(fn => fn(e)); return true; },
    };
    const L = {
        Control: { extend: o => class { onAdd() { return o.onAdd.call(this); } } },
        DomUtil: { create: (t, cls) => { const d = new El(t); d.className = cls; return d; } },
        DomEvent: { disableClickPropagation() {}, disableScrollPropagation() {} },
        marker: (ll, o) => new Marca(ll, o),
        layerGroup: () => capaParadas,
        divIcon: o => o,
    };
    window.L = L;
    const sandbox = {
        window, document, console, L,
        localStorage: { getItem: k => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); } },
        setInterval: fn => { intervalos.push(fn); return intervalos.length; },
        clearInterval() {}, setTimeout, clearTimeout,
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        fetch: async () => ({ ok: true, json: async () => ({ lines: [], pats: [] }) }),
        RENFE_STATIONS: [['71500', 'Renfe1', 41.38, 2.17, [['R2', 'x']]]],
        FGC_STATIONS: [['F1', 'Fgc1', 41.39, 2.17]],
        TRAM_STOPS: [['Tram1', 41.40, 2.17, 'T1a', 'T1b']],
        TRAM_LINES: { 1: [['Tram1', 2.17, 41.40], ['Otra', 2.18, 41.41]] },
        getMetroStations: async () => [
            { id: 1, name: 'MetroL1', lines: 'L1', lat: 41.41, lon: 2.17 },
            { id: 2, name: 'MetroL3', lines: 'L3', lat: 41.42, lon: 2.17 },
        ],
        getTmbBusStops: async () => [['100', 'Mixta', 41.43, 2.17], ['101', 'BusTmb', 41.435, 2.17]],
        ensureAmbStops: async () => [
            ['100', 'Mixta', 41.43, 2.17, 0, ['L77']],
            ['200', 'BusAmb', 41.44, 2.17, 0, ['L77']],
        ],
        ensureTmbStops: async () => [
            ['100', 'Mixta', 41.43, 2.17, 0, ['47']],
            ['101', 'BusTmb', 41.435, 2.17, 0, ['47']],
        ],
        ensureCatStops: async () => [['C1', 'Cat1', 41.445, 2.17, 0, ['C1']]],
        catBusData: null,
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(rd('capas.js'), sandbox);
    vm.runInContext(rd('paradas.js'), sandbox);
    intervalos.splice(0).forEach(fn => fn());   // monta capas + enciende paradas
    await sleep(50);
    return { window, capas: window.Capas, paradas: window.Paradas, capaParadas };
}

// v223: el botón «ES» (nap) se fundió con el interurbano, así que una
// parada de tipo 'nap' es del modo 'altres'. Bicing y taxi tienen capa
// propia y no pintan señales de parada aquí: fuera de esta lista.
const MODOS = ['renfe', 'fgc', 'metro', 'bus', 'amb', 'altres', 'nap', 'tram']; // CAT y ES, otra vez dos
const visibles = a => [...a.capaParadas.layers];
const modoDe = mk => mk._mixta ? 'mixta' : mk._modoCapa;

(async () => {
    const a = await arranca();
    const solo = async modo => {
        MODOS.forEach(m => a.capas.set(m, m === modo));
        await a.paradas.pinta();
        return visibles(a);
    };

    // Cada modo en solitario: solo sus paradas (la mixta vale bus/amb).
    for (const modo of MODOS) {
        const vs = await solo(modo);
        assert.ok(vs.length >= 1, modo + ' solo: hay paradas suyas');
        vs.forEach(mk => assert.ok(modoDe(mk) === modo
            || (modoDe(mk) === 'mixta' && (modo === 'bus' || modo === 'amb')),
            modo + ' solo: fuera ' + modoDe(mk) + ' (' + (mk._nombre || '') + ')'));
    }
    // La foto de Josep, literal: solo Renfe, ni bus TMB ni metro.
    let vs = await solo('renfe');
    assert.ok(vs.every(mk => mk._modoCapa === 'renfe'), 'solo Renfe = solo Renfe');
    // Refresco (mover el mapa) no resucita lo apagado.
    await a.paradas.pinta(); await sleep(300);
    assert.ok(visibles(a).every(mk => mk._modoCapa === 'renfe'), 'refresco sin resurrección');

    // Mixta: visible con bus solo y con amb solo; fuera con ambos apagados.
    assert.ok((await solo('bus')).some(mk => mk._mixta), 'mixta con bus solo');
    assert.ok((await solo('amb')).some(mk => mk._mixta), 'mixta con amb solo');
    assert.ok(!(await solo('metro')).some(mk => mk._mixta), 'mixta fuera sin bus ni amb');

    // Triestado: solo transportes = cero paradas; paradas = vuelven.
    MODOS.forEach(m => a.capas.set(m, true));
    await a.paradas.pinta();
    assert.ok(visibles(a).length >= 8, 'todo encendido: todas las señales');
    a.capas.setVista('transportes');
    assert.strictEqual(visibles(a).length, 0, 'solo transportes: cero paradas');
    a.capas.setVista('paradas');
    await sleep(350);
    assert.ok(visibles(a).length >= 8, 'solo paradas: vuelven las señales');
    a.capas.setVista('ambos');
    await sleep(350);

    // Línea aislada: L3 fuera, L1 y el resto de modos intactos.
    await a.paradas.pinta();
    a.capas.setLinea('metro', 'L3', false);
    vs = visibles(a);
    assert.ok(!vs.some(mk => mk._nombre === 'MetroL3'), 'L3 aislada fuera');
    assert.ok(vs.some(mk => mk._nombre === 'MetroL1'), 'L1 sigue');
    assert.ok(vs.some(mk => mk._modoCapa === 'bus'), 'bus intacto al aislar metro');
    a.capas.set('metro', true);   // encender limpia el filtro
    await a.paradas.pinta();
    assert.ok(visibles(a).some(mk => mk._nombre === 'MetroL3'), 'L3 vuelve al reencender');

    // Pines de app.js (aplicaParadas): mismo criterio, mixta y desconocido.
    const capaApp = new Capa();
    const pin = (modo, extra) => Object.assign(new Marca([41.38, 2.17]), { _modoCapa: modo, _stop: {} }, extra || {});
    const pines = {
        'train:1': pin('renfe'), 'metro:1': pin('metro'), 'bus:1': pin('bus'),
        'bus:2': pin('amb', { _stop: { mixta: true, linesTmb: '47', linesAmb: 'L77' } }),
        'raro:1': pin(null),
    };
    Object.values(pines).forEach(m => capaApp.addLayer(m));
    a.window.markersLayer = capaApp;
    a.window.stopMarkers = pines;
    MODOS.forEach(m => a.capas.set(m, m === 'renfe'));
    a.capas.aplicaParadas();
    assert.deepStrictEqual([...capaApp.layers], [pines['train:1']], 'pines: solo Renfe');
    MODOS.forEach(m => a.capas.set(m, m === 'amb'));
    a.capas.aplicaParadas();
    assert.deepStrictEqual([...capaApp.layers], [pines['bus:2']], 'pines: mixta con amb solo');

    // Sin resurrección en código: explorar no enciende modos, la traza
    // nace apagada y el repintado en vuelo se invalida al cambiar capas.
    assert.ok(!rd('app.js').includes('Capas.set(modoCapaDe'), 'exploreAt no enciende modos');
    assert.ok(rd('network.js').includes('naceVisible'), 'traza nace según filtro');
    assert.ok(rd('paradas.js').includes('generacionPinta++; aplicaLineas()'), 'capaschange invalida repintado');
    // Leída del propio index: clavar el número ponía este test rojo en cada
    // publicación, por un número y no por un fallo.
    const idx243 = rd('index.html');
    const ver = (idx243.match(/<span class="app-ver" id="appVer">v(\d+)<\/span>/) || [])[1];
    assert.ok(ver && idx243.includes('app.js?v=' + ver)
        && rd('sw.js').includes('transport-bcn-v' + ver), 'versión coherente index/sw');
    assert.ok(require('./ci_ejecuta')(rd('.github/workflows/ci.yml'), 'test_v221.js'), 'CI v221');

    console.log('test_v221 OK: cada modo solo, triestado, línea aislada, mixta, sin resurrección');
})().catch(e => { console.error(e); process.exit(1); });
