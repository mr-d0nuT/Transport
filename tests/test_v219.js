#!/usr/bin/env node
'use strict';
/* v221: Josep 13-12-2026 ~14:59 «no veo ni un solo tren de Renfe».
   Diagnóstico en vivo: el relé traía 240 trenes (44 en bbox Barcelona
   a las 15:03, hora fresca, obsoleto:false) y el filtro v215 dejaba
   39/44 pintables, todos degradados por flota enferma. El cero solo
   podía venir aguas abajo: fetch del recorte fallando sin reintento,
   flota obsoleta caducando en bucle, fuente caída evaporando los
   últimos trenes a los 2,5 min, zoom regional o una excepción
   tumbando el pintado entero. Nunca cero si la fuente trae trenes
   plausibles: se degrada y se declara, no se borra la flota. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let nowMs = new Date('2026-12-13T15:03:07').getTime();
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
        this.style = { setProperty() {}, removeProperty() {}, display: '' }; }
    querySelector() { return this.veh || (this.veh = new El()); }
}
class Marker {
    constructor(ll, opts) { this.latlng = { lat: ll[0], lng: ll[1] };
        this.icon = opts.icon; this.el = new El(); }
    bindPopup(h) { this.popup = h; return this; }
    on() { return this; }
    addTo(c) { if (c) c.marcadores.push(this); return this; }
    getElement() { return this.el; }
    isPopupOpen() { return false; }
    setIcon(i) { this.icon = i; }
    setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
    getLatLng() { return this.latlng; }
    setPopupContent(h) { this.popup = h; }
}
const bounds = { pad() { return this; }, contains: () => true,
    getSouth: () => 41.2, getWest: () => 1.8, getNorth: () => 41.7, getEast: () => 2.4,
    getNorthEast: () => ({ lat: 41.7, lng: 2.4 }), getSouthWest: () => ({ lat: 41.2, lng: 1.8 }) };

// Subset real del relé 15:03:02, bbox Barcelona (44 trenes; aquí 6).
const REAL = { hora: '2026-12-13T15:03:02', obsoleto: false, trenes: [
    { id: '77436', l: 'R4', lat: 41.46188, lon: 1.97883, r: 6, act: '72210', sig: '72211',
      eta: '2026-12-13T15:07:52', dst: '78600', via: '2', acc: true },
    { id: '15013', l: 'R15', lat: 41.38419, lon: 2.18562, r: 0, act: '79400', sig: '71802',
      eta: '2026-12-13T15:25:00', dst: '71400', via: '', acc: true },
    { id: '78648', l: 'R8', lat: 41.47595, lon: 2.03175, r: 5, act: '72501', sig: '72210',
      eta: '2026-12-13T15:12:21', dst: '72209', via: '1', acc: true },
    { id: '25436', l: 'R2', lat: 41.32297, lon: 2.06694, r: 0, act: '72400', sig: '71707',
      eta: '2026-12-13T14:45:00', dst: '79004', via: '2', acc: true },
    { id: '25438', l: 'R2', lat: 41.32297, lon: 2.06694, r: 0, act: '72400', sig: '71707',
      eta: '2026-12-13T15:15:00', dst: '79004', via: '2', acc: true },
    { id: '77540', l: 'R4', lat: 41.46098, lon: 2.18103, r: 3, act: '78801', sig: '78802',
      eta: '2026-12-13T15:07:36', dst: '72204', via: '2', acc: true }
] };
let modoFetch = 'real';
const urls = [];
const sandbox = {
    console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
    Date: FakeDate, performance: { now: () => perfMs },
    AbortSignal, AbortController,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    fetch: async url => {
        urls.push(String(url));
        const conBbox = String(url).includes('bbox=');
        if (modoFetch === 'bbox-vacio' && conBbox)
            return { ok: true, status: 200, json: async () => ({ hora: REAL.hora, obsoleto: false, trenes: [] }) };
        if (modoFetch === 'bbox-confirmado' && conBbox)
            return { ok: true, status: 200, json: async () => ({ hora: REAL.hora,
                obsoleto: false, totalFlota: 240, trenes: [] }) };
        if (modoFetch === 'bbox-obsoleto' && conBbox)
            return { ok: true, status: 200, json: async () => ({ hora: REAL.hora,
                obsoleto: true, totalFlota: 240, trenes: [] }) };
        if (modoFetch === 'bbox-falla' && conBbox)
            return { ok: false, status: 429, json: async () => ({}) };
        return { ok: true, status: 200, json: async () => payload };
    },
    RELAY: 'https://relay.example',
    RENFE_STATIONS: [
        ['71500', 'Tarragona', 41.11156, 1.25323],
        ['71401', 'Vila-seca', 41.11282, 1.15038],
        ['71801', 'Barcelona-Sants', 41.37986, 2.14102],
        ['71802', 'Barcelona-Passeig de Gràcia', 41.39290, 2.16510],
        ['79400', 'Barcelona Estació De França', 41.38390, 2.18590]
    ],
    FGC_STATIONS: [],
    Capas: { on: () => true, lineaOn: () => true, verTransportes: () => true },
    document: { hidden: false, body: { classList: new ClaseLista() }, addEventListener: () => {} },
    L: { divIcon: o => o, marker: (ll, o) => new Marker(ll, o),
        layerGroup: () => ({ marcadores: [], addTo() { return this; },
            clearLayers() { this.marcadores = []; },
            removeLayer(m) { this.marcadores = this.marcadores.filter(x => x !== m); } }) }
};
let payload = REAL;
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
vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), sandbox);
const T = sandbox.Vehiculos._test;

(async () => {
    // --- payload real: la minoría fantasma fuera, el resto se pinta ---
    const lista = await T.deRenfe([41.2, 1.8, 41.7, 2.4]);
    assert.strictEqual(lista.length, 5, 'real 15:03: 5/6 pintables, nunca cero');
    assert(!lista.some(v => v.id === 'renfe:25436'), 'ETA vencida 18 min: fantasma fuera');
    lista.forEach(v => T.coloca(v));
    assert.strictEqual(T.vivos.size, 5, 'los 5 quedan pintados');
    console.log('ok payload real 15:03: 5/6, fantasma fuera');

    // --- filtro que rechaza a la mayoría: rescate degradado, no cero ---
    payload = { hora: REAL.hora, obsoleto: false, trenes: [
        REAL.trenes[0],
        ...[1, 2, 3].map(i => ({ id: '9000' + i, l: 'R16', lat: 41.60, lon: 1.90, r: 0,
            act: '71500', sig: '71401', eta: '2026-12-13T15:10:00', dst: '79400', via: '', acc: false }))
    ] };
    const rescatada = await T.deRenfe(null);
    assert.strictEqual(rescatada.length, 4, 'mayoría rechazada: se rescata la flota');
    assert(rescatada.filter(v => v.degradado).length >= 3, 'rescatados degradados declarados');
    assert(rescatada.filter(v => v.id.startsWith('renfe:9000')).every(v => !v.eta),
        'rescatados sin ETA inventada');
    console.log('ok mayoría rechazada: rescate degradado, nunca cero');

    // --- bbox vacío o fallando: reintento sin recorte ---
    payload = REAL; urls.length = 0; modoFetch = 'bbox-vacio';
    const sinRecorte = await T.deRenfe([41.2, 1.8, 41.7, 2.4]);
    assert.strictEqual(sinRecorte.length, 5, 'bbox vacío reintenta sin recorte');
    assert.strictEqual(urls.length, 2, 'dos peticiones: recorte + flota entera');
    urls.length = 0; modoFetch = 'bbox-falla';
    const trasFallo = await T.deRenfe([41.2, 1.8, 41.7, 2.4]);
    assert.strictEqual(trasFallo.length, 5, 'bbox 429 reintenta sin recorte');
    modoFetch = 'real';
    console.log('ok bbox vacío/fallando: reintento sin recorte');
    urls.length = 0; modoFetch = 'bbox-confirmado';
    const confirmado = await T.deRenfe([41.2, 1.8, 41.7, 2.4]);
    assert.strictEqual(confirmado.length, 0, 'un recorte vacío confirmado sigue vacío');
    assert.strictEqual(urls.length, 1, 'no se descarga la flota nacional');
    urls.length = 0; modoFetch = 'bbox-obsoleto';
    assert.strictEqual((await T.deRenfe([41.2, 1.8, 41.7, 2.4])).length, 5);
    assert.strictEqual(urls.length, 2, 'un recorte obsoleto no confirma el vacío');
    modoFetch = 'real';

    const idEta = 'renfe:15013', marcaEta = T.vivos.get(idEta), claveEta = 'v:' + idEta;
    const datoEta = marcaEta.datos;
    assert(Number.isFinite(sandbox.Vehiculos.etaDe(claveEta).llegaEn), 'un ETA fiable se conserva');
    for (const flags of [{ obsoleto: true }, { degradado: true }]) {
        marcaEta.datos = { ...datoEta, ...flags };
        assert.strictEqual(sandbox.Vehiculos.etaDe(claveEta).llegaEn, null,
            'una previsión no fiable no activa la cuenta atrás');
        assert.strictEqual(sandbox.Vehiculos.etaEnParada(claveEta, datoEta.siguiente), null);
        assert.strictEqual(sandbox.Vehiculos.claveParaParada(datoEta.linea, datoEta.siguiente), null,
            'un tren no fiable no se propone como el que hay que coger');
    }
    marcaEta.datos = datoEta;


    // --- flota obsoleta presente: se aguanta, pero no es inmortal ---
    // CAMBIO DE CRITERIO (graves vivo): este test exigía que venir en el
    // payload obsoleto refrescara `visto` y con eso bastara para no
    // caducar nunca. Eso era el bug: un payload viejo repetido hacía
    // inmortal al tren. Ahora visto es solo presencia; manda la edad del
    // dato. Por debajo de la edad máxima se queda declarado (nunca cero
    // trenes plausibles), y por encima sale aunque siga viniendo.
    const obs = { ...lista[0], obsoleto: true, degradado: true,
        datoHora: nowMs - 300000 };
    T.coloca(obs);
    const vivo = T.vivos.get(obs.id);
    nowMs += 200000; perfMs += 200000;
    T.coloca(obs);   // sigue en el payload obsoleto
    assert.strictEqual(vivo.visto, nowMs, 'presencia registrada');
    assert.strictEqual(vivo.datos.datoHora, obs.datoHora,
        'pero la recepción repetida no rejuvenece el dato');
    T.barreLosIdos();
    assert(T.vivos.has(obs.id), 'obsoleto plausible (<30 min) no se evapora');
    const fantasma = { ...lista[1], obsoleto: true, degradado: true,
        datoHora: nowMs - 1900000 };
    T.coloca(fantasma);   // presente en el payload, dato de hace >30 min
    T.barreLosIdos();
    assert(!T.vivos.has(fantasma.id), 'presente pero caducado por edad: fuera');
    T.coloca(fantasma);   // el mismo payload otra vez
    assert(!T.vivos.has(fantasma.id), 'y la misma firma no resucita');
    console.log('ok flota obsoleta: declarada hasta la edad máxima, luego fuera');

    // --- fuente caída: último tren declarado hasta 30 min de dato ---
    vivo.visto = nowMs - 200000;
    vivo.datos = { ...vivo.datos, obsoleto: false, degradado: false, datoHora: nowMs - 60000 };
    T.ultimaFlotaOk.renfe = nowMs - 200000;
    T.barreLosIdos();
    assert(T.vivos.has(obs.id), 'fuente caída: el tren se queda declarado');
    assert.strictEqual(vivo.datos.obsoleto, true, 'y marcado obsoleto, no fresco');
    vivo.datos = { ...vivo.datos, datoHora: nowMs - 1900000 };
    T.barreLosIdos();
    assert(!T.vivos.has(obs.id), 'dato de >30 min: fuera, no fantasma eterno');
    console.log('ok fuente caída: declarado 30 min, luego fuera');

    // --- zoom regional y versión ---
    assert(T.ZOOM_MIN <= 8, 'zoom regional 8: trenes visibles');
    const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(idx.includes('>v279<') && idx.includes('?v=279'), 'index v221');
    assert(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v279'), 'sw v221');
    assert(fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v279'), 'intro v221');
    console.log('ok v221 coherente');
    console.log('test_v221 OK');
})().catch(e => { console.error(e); process.exit(1); });
