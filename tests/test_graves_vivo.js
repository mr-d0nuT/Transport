#!/usr/bin/env node
'use strict';
/* Graves vivo (v246): comportamiento real, no cadenas.
   3)  ids externos con apóstrofo/comillas/HTML en la ficha de vehículo.
   9)  una fuente que lanza o se cuelga no mata el ciclo ni los parciales.
   10) pan/zoom en vuelo: manda la vista actual; volver de zoom bajo pinta ya.
   11) payload viejo repetido caduca por edad del dato; lo plausible se queda.
   Las URL se reconocen por el tramo de la API (itransit/imetro/flota), no
   por el origen, para que el test valga igual con TMB tras el relé. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function hasta(cond, ms, que) {
    const t0 = Date.now();
    while (!cond()) {
        if (Date.now() - t0 > (ms || 3000)) throw new Error('no llegó: ' + que);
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
const boundsDe = (s, w, n, e) => ({
    pad() { return this; },
    contains(x) { const a = Array.isArray(x) ? x : [x.lat, x.lng];
        return a[0] >= s && a[0] <= n && a[1] >= w && a[1] <= e; },
    getSouth: () => s, getWest: () => w, getNorth: () => n, getEast: () => e,
    getCenter: () => ({ lat: (s + n) / 2, lng: (w + e) / 2 }),
    getNorthEast: () => ({ lat: n, lng: e }), getSouthWest: () => ({ lat: s, lng: w })
});
function base(estado) {
    const sandbox = {
        console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
        AbortSignal, AbortController, performance,
        setTimeout, clearTimeout, clearInterval: () => {},
        // Solo el arranque (400/500 ms) corre; los intervalos de refresco no,
        // así «sin esperar al intervalo» se comprueba de verdad.
        setInterval: (fn, ms) => { if (ms === 400 || ms === 500) setTimeout(fn, 0); return 1; },
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
        RELAY: 'https://relay.example', TMB_AUTH: 'x=1',
        document: { hidden: false, body: { classList: new ClaseLista(), appendChild() {} },
            addEventListener: () => {}, getElementById: () => null,
            createElement: () => new El() },
        L: { divIcon: o => o, marker: (ll, o) => new Marker(ll, o),
            layerGroup: () => ({ marcadores: [], addTo() { return this; },
                clearLayers() { this.marcadores = []; },
                removeLayer(m) { this.marcadores = this.marcadores.filter(x => x !== m); } }) }
    };
    if (estado.nowMs != null) {
        sandbox.Date = class extends Date {
            static now() { return estado.nowMs; }
            constructor(...a) { super(...(a.length ? a : [estado.nowMs])); }
        };
    } else sandbox.Date = Date;
    sandbox.addEventListener = () => {};
    sandbox.window = sandbox;
    sandbox.map = {
        getZoom: () => estado.zoom, getBounds: () => estado.bounds,
        latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
        on: (ev, fn) => { estado.handlers[ev] = fn; }
    };
    vm.createContext(sandbox);
    return sandbox;
}
const carga = (sb, f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
const ahoraDe = e => e.nowMs != null ? e.nowMs : Date.now();

/* ---------- estimados ---------- */
const ZONA_A = boundsDe(41.3, 2.05, 41.5, 2.3);
const ZONA_B = boundsDe(41.3, 3.05, 41.5, 3.3);
function estimados(opc) {
    const e = Object.assign({ zoom: 14, bounds: ZONA_A, handlers: {}, fetches: [],
        amb: 'vacio', capas: ['bus', 'amb'], esperaA: null, segMetro: 240 }, opc || {});
    const sb = base(e);
    if (e.plazo) sb.ESTIMADOS_PLAZO_MS = e.plazo;
    const paradas = [];
    for (let i = 0; i < 6; i++) paradas.push([String(100 + i), 'A' + i, 41.38 + i * 0.01, 2.15 + i * 0.01, '', ['67']]);
    for (let i = 0; i < 6; i++) paradas.push([String(200 + i), 'B' + i, 41.38 + i * 0.01, 3.15 + i * 0.01, '', ['68']]);
    for (let i = 0; i < 5; i++) paradas.push(['m' + (i + 1), 'M' + i, 41.38 + i * 0.01, 2.15 + i * 0.01, '', ['L1']]);
    sb.ensureTmbLines = async () => ({ r: [
        ['67', 'Cornellà', ['100', '101', '102', '103', '104', '105'], [2, 2, 2, 2, 2]],
        ['68', 'Destí B', ['200', '201', '202', '203', '204', '205'], [2, 2, 2, 2, 2]],
        ['L1', 'Fondo', ['m1', 'm2', 'm3', 'm4', 'm5'], [2, 2, 2, 2]]] });
    sb.ensureTmbStops = async () => paradas;
    sb.ensureAmbLines = async () => ({ r: [['L80', 'X', ['900', '901'], [2]]] });
    sb.ensureAmbStops = async () => [['900', 'AMB0', 41.39, 2.16, '', ['L80']],
        ['901', 'AMB1', 41.40, 2.17, '', ['L80']]];
    sb.getMetroStations = async () => [1, 2, 3, 4, 5].map(i =>
        ({ id: i, name: 'M' + (i - 1), lat: 41.38 + (i - 1) * 0.01, lon: 2.15 + (i - 1) * 0.01, lines: 'L1' }));
    sb.ambLiveStop = async () => {
        if (e.amb === 'cuelga') return new Promise(() => {});
        if (e.amb === 'rota') return [null];   // deAmb explota al leerla
        return [];
    };
    sb.Capas = { on: id => e.capas.includes(id), lineaOn: () => true, verTransportes: () => true };
    sb.Red = { cargaBus: async () => 1 };
    sb.busColor = () => '#DA291C';
    sb.fetch = async url => {
        const u = String(url); e.fetches.push(u);
        const metro = u.match(/imetro\/estacions\/(\d+)/);
        if (metro) return { ok: true, json: async () => metro[1] !== '4' ? [] : [{ codi_estacio: metro[1],
            propers_trens: [{ temps_restant: e.segMetro, codi_servei: '123', codi_trajecte: '1',
                nom_linia: 'L1', desti_trajecte: 'Fondo' }] }] };
        const id = Number((u.match(/parades\/(\d+)/) || [])[1]);
        if (id < 200 && e.esperaA) await e.esperaA;
        const b = id >= 200;
        return { ok: true, json: async () => ({ parades: [{ linies_trajectes: [{
            nom_linia: b ? '68' : '67', desti_trajecte: b ? 'Destí B' : 'Cornellà', id_sentit: 1,
            propers_busos: [{ temps_arribada: ahoraDe(e) + 240000, id_bus: b ? 2681 : 2661 }] }] }] }) };
    };
    carga(sb, 'linea.js'); carga(sb, 'estimados.js');
    return { e, sb, vivos: sb.Estimados._test._vivos };
}
const lineas = vivos => [...vivos.values()].map(x => x.datos.linea);

/* ---------- vehicles ---------- */
function trenes(opc) {
    const e = Object.assign({ zoom: 12, bounds: ZONA_A, handlers: {}, fetches: [],
        payload: null, esperaA: null }, opc || {});
    const sb = base(e);
    sb.RENFE_STATIONS = []; sb.FGC_STATIONS = [];
    sb.renfeStation = () => null; sb.fgcStation = () => null;
    sb.Capas = { on: id => id === 'renfe', lineaOn: () => true, verTransportes: () => true };
    sb.fetch = async url => {
        const u = String(url); e.fetches.push(u);
        // La zona A se reconoce por el bbox que se pidió, como el relé.
        if (e.esperaA && /bbox=41\.3000,2\.0500/.test(u)) await e.esperaA;
        const d = typeof e.payload === 'function' ? e.payload(u) : e.payload;
        return { ok: true, status: 200, json: async () => d };
    };
    carga(sb, 'linea.js'); carga(sb, 'fichas.js'); carga(sb, 'vehicles.js');
    return { e, sb, T: sb.Vehiculos._test };
}
const flota = (e, lista, hora) => ({ hora: new Date(hora != null ? hora : ahoraDe(e)).toISOString(),
    obsoleto: false, trenes: lista });
const tren = (id, lon, extra) => Object.assign({ id, l: 'R2', lat: 41.40, lon,
    r: 0, act: '', sig: '', eta: '', dst: '', via: '', acc: false }, extra || {});

(async () => {
    /* 3) Ficha: la clave externa es dato, nunca código */
    {
        const F = require(path.join(ROOT, 'fichas.js'));
        const desescapa = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"')
            .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        for (const clave of ["v:x');alert(1);//", 'v:a"b\'c', 'v:<script>alert(1)</script>',
            'e:67&" onclick="alert(1)', "v:');cogerVehiculo('otro"]) {
            const html = F.vehiculoHTML({ linea: '<b>R2</b>', destino: 'X<script>', coger: true,
                cogerClave: clave, color: 'red;}x{', chips: [{ texto: clave, clase: 'x" onclick="pwn' }] });
            assert(!html.includes('<script>') && !html.includes('<b>R2'), 'HTML externo escapado');
            assert(!/onclick="[^"]*alert/.test(html), 'ningún onclick lleva el dato: ' + html);
            assert(html.includes('cogerVehiculo(this.dataset.cogerClave)'), 'handler fijo');
            const m = html.match(/data-coger-clave="([^"]*)"/);
            assert(m, 'clave en atributo');
            assert.strictEqual(desescapa(m[1]), clave, 'dataset devuelve la clave exacta');
            assert(html.includes('--c:#333'), 'color no-hex fuera del style');
        }
        assert(F.recorridoHTML([{ nombre: 'A', detalle: '<i>x</i>', clase: 'a" onclick="p' },
            { nombre: 'B' }]).includes('&lt;i&gt;'), 'detalle de recorrido escapado');
        console.log('ok 3 ficha: ids con apóstrofo/comillas/HTML como dato exacto');
    }

    /* 9) Estimados: AMB lanza, el bus se pinta y el ciclo siguiente entra */
    {
        const { e, sb, vivos } = estimados({ amb: 'rota' });
        await hasta(() => lineas(vivos).includes('67'), 3000, 'bus pese a AMB rota');
        await sleep(60);
        e.amb = 'vacio';
        const n = e.fetches.length;
        await sb.Estimados.refresca();
        assert(e.fetches.length > n, 'el ciclo siguiente no queda bloqueado');
        assert(lineas(vivos).includes('67'));
        console.log('ok 9 estimados: excepción de una fuente no mata el ciclo');
    }

    /* 9) Estimados: AMB colgada; parcial pintado antes del plazo y relevo */
    {
        const { e, sb, vivos } = estimados({ amb: 'cuelga', plazo: 500 });
        await hasta(() => lineas(vivos).includes('67'), 400, 'parcial antes del plazo');
        await sleep(650);   // vence el plazo
        e.amb = 'vacio';
        const n = e.fetches.length;
        await sb.Estimados.refresca();
        assert(e.fetches.length > n, 'tras el timeout entra otro ciclo');
        console.log('ok 9 estimados: timeout conserva parciales y libera');
    }

    /* 10) Estimados: pan en vuelo, respuesta vieja fuera de orden, zoom bajo */
    {
        let suelta;
        const { e, sb, vivos } = estimados({ capas: ['bus'],
            esperaA: new Promise(r => { suelta = r; }) });
        await hasta(() => e.fetches.length > 0, 2000, 'ciclo de la zona A en vuelo');
        e.bounds = ZONA_B;
        e.handlers['moveend zoomend']();
        await hasta(() => lineas(vivos).includes('68'), 3000, 'zona B tras el pan');
        suelta();           // la respuesta de A llega tarde
        await sleep(120);
        assert(!lineas(vivos).includes('67'), 'la zona antigua no pisa la nueva');
        assert(lineas(vivos).includes('68'));
        e.zoom = 10; e.handlers['moveend zoomend']();
        assert.strictEqual(vivos.size, 0, 'zoom bajo limpia estimados');
        const n = e.fetches.length;
        e.zoom = 14; e.handlers['moveend zoomend']();
        await hasta(() => lineas(vivos).includes('68'), 2000, 'vuelta de zoom útil');
        assert(e.fetches.length > n, 'se pide ya, sin intervalo (los intervalos no corren aquí)');
        console.log('ok 10 estimados: vista actual manda y zoom útil pinta ya');
    }

    /* 10) Trenes: pan en vuelo + zoom bajo que ocultaba para siempre */
    {
        let suelta;
        const { e, T } = trenes({ esperaA: new Promise(r => { suelta = r; }),
            payload: u => flota(e, [tren(/,3\.0500/.test(u) ? 'B' : 'A', /,3\.0500/.test(u) ? 3.17 : 2.17)]) });
        await hasta(() => e.fetches.length > 0, 2000, 'flota A en vuelo');
        e.bounds = ZONA_B;
        e.handlers['moveend zoomend']();
        await hasta(() => T.vivos.has('renfe:B'), 3000, 'tren de la zona B');
        suelta();
        await sleep(120);
        assert(!T.vivos.has('renfe:A'), 'la flota tardía de A no pinta');
        e.zoom = 7; e.handlers['moveend zoomend']();
        assert.strictEqual(T.vivos.get('renfe:B').marker.getElement().style.display, 'none');
        const n = e.fetches.length;
        e.zoom = 12; e.handlers['moveend zoomend']();
        assert.strictEqual(T.vivos.get('renfe:B').marker.getElement().style.display, '',
            'al volver se ve al momento, sin esperar respuesta ni intervalo');
        await hasta(() => e.fetches.length > n, 2000, 'y se pide la vista actual');
        console.log('ok 10 trenes: pan fuera de orden y vuelta de zoom bajo');
    }

    /* 9) Trenes: Renfe colgada no secuestra el ciclo */
    {
        const { e, sb, T } = trenes({});
        sb.VEHICULOS_PLAZO_MS = 300;
        let cuelga = true;
        e.payload = () => flota(e, [tren('C', 2.17)]);
        const fetchOk = sb.fetch;
        sb.fetch = async u => { if (cuelga) { e.fetches.push(String(u)); return new Promise(() => {}); } return fetchOk(u); };
        await sleep(500);   // arranque colgado + plazo
        cuelga = false;
        await sb.Vehiculos.refresca();
        assert(T.vivos.has('renfe:C'), 'el ciclo siguiente entra tras el plazo');
        console.log('ok 9 trenes: plazo libera el ciclo');
    }

    /* 9) Trenes: FGC lanza, Renfe se pinta igual */
    {
        const { e, sb, T } = trenes({});
        sb.Capas.on = () => true;
        e.payload = () => flota(e, [tren('D', 2.17)]);
        const fetchOk = sb.fetch;
        sb.fetch = async u => String(u).includes('posicionament')
            ? { ok: false, status: 500, json: async () => ({}) } : fetchOk(u);
        await hasta(() => T.vivos.has('renfe:D'), 3000, 'Renfe pese a FGC caída');
        console.log('ok 9 trenes: excepción de FGC no tumba a Renfe');
    }

    /* 11) Payload viejo repetido: plausible declarado, caducado fuera,
           dato nuevo dentro, y Renfe nunca a cero con trenes plausibles */
    {
        const t0 = new Date('2026-12-15T10:00:00').getTime();
        const { e, sb, T } = trenes({ nowMs: t0, zoom: 7 });  // arranque sin pedir
        await sleep(40); e.zoom = 12;
        const pinta = async d => { e.payload = d;
            (await T.deRenfe(null)).forEach(v => T.coloca(v)); T.barreLosIdos(); };
        const viejo = flota(e, [tren('A', 2.17), tren('P', 2.18)], t0);
        await pinta(viejo);
        assert.strictEqual(T.vivos.size, 2);
        e.nowMs = t0 + 600000;                 // +10 min: mismo payload
        await pinta(viejo);
        assert.strictEqual(T.vivos.size, 2, 'plausibles: no se vacía Renfe');
        assert(T.vivos.get('renfe:A').datos.obsoleto, 'pero declarados obsoletos');
        e.nowMs = t0 + 1900000;                // +31,6 min: mismo payload
        await pinta(viejo);
        assert.strictEqual(T.vivos.size, 0, 'edad máxima: fuera aunque se repita');
        await pinta(viejo);
        assert.strictEqual(T.vivos.size, 0, 'la misma firma no resucita');
        await pinta(flota(e, [tren('A', 2.19)]));   // dato nuevo del mismo tren
        assert(T.vivos.has('renfe:A'), 'dato nuevo entra al momento');
        // Hora de payload fresca pero un tren en marcha clavado: su firma
        // envejece igual; el que se mueve se queda (Renfe no queda a cero).
        await pinta(flota(e, [tren('A', 2.19), tren('M', 2.17)]));
        e.nowMs += 1900000;
        await pinta(flota(e, [tren('A', 2.19), tren('M', 2.20)]));
        assert(!T.vivos.has('renfe:A'), 'firma clavada con hora fresca: caduca');
        assert(T.vivos.has('renfe:M'), 'el plausible que se mueve se queda');
        console.log('ok 11 trenes: edad del dato, no de la recepción');
    }

    /* 11) Metro relativo congelado */
    {
        const t0 = new Date('2026-12-15T10:00:00').getTime();
        const { e, sb, vivos } = estimados({ nowMs: t0, capas: ['metro'] });
        await hasta(() => lineas(vivos).includes('L1'), 3000, 'metro pintado');
        await sleep(60);
        e.nowMs = t0 + 180000;
        await sb.Estimados.refresca();
        assert(lineas(vivos).includes('L1'), 'a los 3 min aún plausible');
        e.nowMs = t0 + 420000;
        await sb.Estimados.refresca();
        assert(!lineas(vivos).includes('L1'), 'mismos segundos 7 min: fuente congelada, fuera');
        e.segMetro = 120;                      // la fuente vuelve a moverse
        await sb.Estimados.refresca();
        assert(lineas(vivos).includes('L1'), 'dato nuevo de metro entra');
        console.log('ok 11 metro: segundos relativos congelados caducan');
    }

    console.log('test_graves_vivo OK');
})().catch(e => { console.error(e); process.exit(1); });
