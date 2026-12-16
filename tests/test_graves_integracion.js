#!/usr/bin/env node
'use strict';
/* Cierre entre capas de la integración de graves (v247): comportamiento.
   estimados.js lee FrescuraRele (db.js): una copia stale del relé de hasta
   180 s no alimenta estimados como vivo sin declarar. El metro relativo se
   fecha desde que nació el dato (la firma de congelado usa el crudo), bus y
   AMB conservan su hora absoluta declarando edad/stale, lo plausible no se
   vacía y lo congelado caduca. Y en el SW, la red de TMB por el relé
   conserva la caché de metadatos que tenía yendo directa. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function hasta(cond, que) {
    const t0 = Date.now();
    while (!cond()) {
        if (Date.now() - t0 > 3000) throw new Error('no llegó: ' + que);
        await sleep(15);
    }
}
class ClaseLista {
    constructor() { this.s = new Set(); }
    toggle(c, v) { if (v === undefined ? !this.s.has(c) : v) this.s.add(c); else this.s.delete(c); }
    add(c) { this.s.add(c); } remove(c) { this.s.delete(c); }
    contains(c) { return this.s.has(c); }
}
class El {
    constructor() { this.classList = new ClaseLista(); this.veh = null; this.textContent = '';
        this.style = { setProperty() {}, removeProperty() {}, display: '' }; }
    querySelector() { return this.veh || (this.veh = new El()); }
    setAttribute() {}
}
class Marker {
    constructor(ll, opts) { this.latlng = { lat: ll[0], lng: ll[1] };
        this.icon = opts && opts.icon; this.el = new El(); }
    bindPopup(h) { this.popup = h; return this; }
    on() { return this; }
    addTo(c) { if (c && c.marcadores) c.marcadores.push(this); return this; }
    getElement() { return this.el; }
    isPopupOpen() { return false; }
    setIcon(i) { this.icon = i; }
    setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
    getLatLng() { return this.latlng; }
    setPopupContent(h) { this.popup = h; }
}
const ZONA = {
    pad() { return this; },
    contains(x) { const a = Array.isArray(x) ? x : [x.lat, x.lng];
        return a[0] >= 41.3 && a[0] <= 41.5 && a[1] >= 2.05 && a[1] <= 2.3; },
    getSouth: () => 41.3, getWest: () => 2.05, getNorth: () => 41.5, getEast: () => 2.3,
    getCenter: () => ({ lat: 41.4, lng: 2.175 }),
    getNorthEast: () => ({ lat: 41.5, lng: 2.3 }), getSouthWest: () => ({ lat: 41.3, lng: 2.05 })
};
const cabeceras = (stale, edad) => ({ get: k =>
    k === 'X-Transport-Stale' ? (stale ? '1' : '0')
    : k === 'X-Transport-Age' ? String(edad) : null });

function estimados(opc) {
    const e = Object.assign({ capas: ['metro'], stale: true, edad: 120,
        segMetro: 360, busEn: 240000, amb: null, handlers: {} }, opc || {});
    const t0 = e.t0;
    e.nowMs = t0;
    const sandbox = {
        console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
        AbortSignal, AbortController, performance,
        setTimeout, clearTimeout, clearInterval: () => {},
        setInterval: (fn, ms) => { if (ms === 400 || ms === 500) setTimeout(fn, 0); return 1; },
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
        RELAY: 'https://relay.example',
        Date: class extends Date {
            static now() { return e.nowMs; }
            constructor(...a) { super(...(a.length ? a : [e.nowMs])); }
        },
        document: { hidden: false, body: { classList: new ClaseLista(), appendChild() {} },
            addEventListener: () => {}, getElementById: () => null,
            createElement: () => new El() },
        L: { divIcon: o => o, marker: (ll, o) => new Marker(ll, o),
            layerGroup: () => ({ marcadores: [], addTo() { return this; },
                clearLayers() { this.marcadores = []; },
                removeLayer(m) { this.marcadores = this.marcadores.filter(x => x !== m); } }) }
    };
    sandbox.addEventListener = () => {};
    sandbox.window = sandbox;
    sandbox.map = { getZoom: () => 14, getBounds: () => ZONA,
        latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
        on: (ev, fn) => { e.handlers[ev] = fn; } };
    vm.createContext(sandbox);
    const paradas = [];
    for (let i = 0; i < 6; i++) paradas.push([String(100 + i), 'A' + i, 41.38 + i * 0.01, 2.15 + i * 0.01, '', ['67']]);
    for (let i = 0; i < 5; i++) paradas.push(['m' + (i + 1), 'M' + i, 41.38 + i * 0.01, 2.15 + i * 0.01, '', ['L1']]);
    sandbox.ensureTmbLines = async () => ({ r: [
        ['67', 'Cornellà', ['100', '101', '102', '103', '104', '105'], [2, 2, 2, 2, 2]],
        ['L1', 'Fondo', ['m1', 'm2', 'm3', 'm4', 'm5'], [2, 2, 2, 2]]] });
    sandbox.ensureTmbStops = async () => paradas;
    sandbox.ensureAmbLines = async () => ({ r: [['L80', 'X', ['900', '901', '902'], [2, 2]]] });
    sandbox.ensureAmbStops = async () => [0, 1, 2].map(i =>
        [String(900 + i), 'AMB' + i, 41.39 + i * 0.01, 2.16 + i * 0.01, '', ['L80']]);
    sandbox.getMetroStations = async () => [1, 2, 3, 4, 5].map(i =>
        ({ id: i, name: 'M' + (i - 1), lat: 41.38 + (i - 1) * 0.01, lon: 2.15 + (i - 1) * 0.01, lines: 'L1' }));
    sandbox.ambLiveStop = async id => {
        if (!e.amb || String(id) !== '902') return [];
        const v = [{ line: 'L80', dest: 'X', at: t0 + e.amb.en }];
        v.obsoleto = e.amb.stale;
        v.frescura = { obsoleto: e.amb.stale, edadSeg: e.amb.edad, desde: t0 - e.amb.edad * 1000 };
        return v;
    };
    sandbox.Capas = { on: id => e.capas.includes(id), lineaOn: () => true, verTransportes: () => true };
    sandbox.Red = { cargaBus: async () => 1 };
    sandbox.busColor = () => '#DA291C';
    sandbox.fetch = async url => {
        const u = String(url);
        const metro = u.match(/imetro\/estacions\/(\d+)/);
        if (metro) return { ok: true, headers: cabeceras(e.stale, e.edad),
            json: async () => metro[1] !== '4' ? [] : [{ codi_estacio: metro[1],
                propers_trens: [{ temps_restant: e.segMetro, codi_servei: '123', codi_trajecte: '1',
                    nom_linia: 'L1', desti_trajecte: 'Fondo' }] }] };
        return { ok: true, headers: cabeceras(e.stale, e.edad),
            json: async () => ({ parades: [{ linies_trajectes: [{
                nom_linia: '67', desti_trajecte: 'Cornellà', id_sentit: 1,
                propers_busos: [{ temps_arribada: t0 + e.busEn, id_bus: 2661 }] }] }] }) };
    };
    for (const f of ['db.js', 'linea.js', 'fichas.js', 'estimados.js'])
        vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
    return { e, sb: sandbox, vivos: sandbox.Estimados._test._vivos,
        ficha: sandbox.Estimados._test.ficha };
}
const unico = vivos => { assert.strictEqual(vivos.size, 1, 'un vehículo, ni cero ni duplicado');
    return [...vivos.values()][0].datos; };

(async () => {
    const t0 = new Date('2026-12-15T10:00:00').getTime();

    /* Metro stale 120 s: «faltan 360» al nacer son 240 reales, declarado,
       y el tren plausible sigue pintado. La misma firma, vieja, caduca. */
    {
        const { e, sb, vivos, ficha } = estimados({ t0, stale: true, edad: 120 });
        await hasta(() => vivos.size === 1, 'metro stale pintado');
        const v = unico(vivos);
        assert.strictEqual(v.at, t0 + 240000, 'relativo fechado desde el nacimiento');
        assert.strictEqual(v.datoDesde, t0 - 120000, 'edad real, no de recepción');
        assert.strictEqual(v.obsoletoRele, true);
        assert(ficha(v).includes('Dato obsoleto'), 'la ficha lo declara');
        await sleep(60);
        e.nowMs = t0 + 300000; e.edad = 420;   // mismo payload, 7 min de dato
        await sb.Estimados.refresca();
        assert.strictEqual(vivos.size, 0, 'firma congelada caduca aunque se repita');
        console.log('ok metro stale: fechado, declarado, plausible y caduca');
    }

    /* Metro fresco dentro de TTL (edad 10 s, sin stale): se corrige el
       relativo y NO se degrada. */
    {
        const { vivos, ficha } = estimados({ t0, stale: false, edad: 10 });
        await hasta(() => vivos.size === 1, 'metro fresco');
        const v = unico(vivos);
        assert.strictEqual(v.at, t0 + 350000);
        assert.strictEqual(v.datoDesde, t0 - 10000);
        assert(!ficha(v).includes('Dato obsoleto') && ficha(v).includes('Posición calculada'));
        console.log('ok metro en TTL: corregido sin degradar');
    }

    /* Bus stale joven (20 s, bajo el umbral de 75): la declaración del relé
       manda. La hora absoluta de iTransit no se toca. */
    {
        const { vivos, ficha } = estimados({ t0, capas: ['bus'], stale: true, edad: 20 });
        await hasta(() => vivos.size >= 1, 'bus stale');
        const v = [...vivos.values()][0].datos;
        assert.strictEqual(v.at, t0 + 240000, 'absoluta intacta');
        assert.strictEqual(v.datoDesde, t0 - 20000);
        assert(ficha(v).includes('Dato obsoleto'), 'stale joven también se declara');
        console.log('ok bus stale: absoluta intacta y declarado');
    }

    /* AMB: la frescura que adjunta ambLiveStop llega a la ficha. */
    {
        const { vivos, ficha } = estimados({ t0, capas: ['amb'],
            amb: { stale: true, edad: 60, en: 180000 } });
        await hasta(() => vivos.size === 1, 'AMB stale');
        const v = unico(vivos);
        assert.strictEqual(v.datoDesde, t0 - 60000);
        assert(ficha(v).includes('Dato obsoleto'));
        console.log('ok AMB stale: declarado sin vaciar');
    }

    /* SW: transit de TMB por el relé = network-first con caché de datos;
       lo vivo del relé sigue directo a red, sin respondWith. */
    {
        const handlers = {}, puestas = [];
        const cache = { match: async () => undefined,
            put: async (req) => { puestas.push(String(req.url || req)); },
            keys: async () => [], delete: async () => true };
        const sandbox = {
            console, URL, Promise, Math, JSON, Number, String, Array, Object, Date,
            AbortController, setTimeout, clearTimeout, Headers, Response, Request,
            caches: { open: async () => cache, delete: async () => true,
                keys: async () => [], match: async () => undefined },
            fetch: async () => new Response('{"red":1}', { status: 200,
                headers: { 'Content-Type': 'application/json' } }),
            location: { href: 'https://mr-d0nut.github.io/Transport/sw.js',
                origin: 'https://mr-d0nut.github.io' },
            registration: { scope: 'https://mr-d0nut.github.io/Transport/' },
            addEventListener: (ev, fn) => { handlers[ev] = fn; },
            skipWaiting: () => {}, clients: { claim: async () => {} }
        };
        sandbox.self = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), sandbox, { filename: 'sw.js' });
        const pide = url => {
            let respuesta = null;
            handlers.fetch({ request: { url, method: 'GET', mode: 'cors' },
                respondWith: p => { respuesta = p; }, waitUntil: () => {} });
            return respuesta;
        };
        const r = pide('https://transport-relay.example.workers.dev/tmb/v1/transit/linies/metro');
        assert(r, 'transit por el relé pasa por el SW');
        assert.strictEqual((await r).status, 200);
        await sleep(30);
        assert(puestas.some(u => u.includes('/tmb/v1/transit/')), 'y queda en la caché de datos');
        assert.strictEqual(pide('https://transport-relay.example.workers.dev/tmb/v1/imetro/estacions/111'),
            null, 'lo vivo del relé jamás desde caché');
        console.log('ok SW: transit del relé cacheado, vivo a red');
    }

    console.log('test_graves_integracion OK');
})().catch(e => { console.error(e); process.exit(1); });
