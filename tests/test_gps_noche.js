#!/usr/bin/env node
'use strict';
/* Noche GPS (Renfe/FGC): movimiento entre lecturas de 20 s.
   Reproduce los casos auditados: arranque/frenada sin escalones de
   velocidad, cadencia real de datos (caché que repite coordenada),
   aturat solo con evidencia también en FGC y pasando de largo, pico GPS
   retenido, flota obsoleta que no se rejuvenece, identidad sin id,
   salida retrodatada por distancia, ETA vencida lejos no es «Llegando»,
   sin camino por la vía se encaja en la línea (no recta), zoom que no
   destruye identidad e icono con el retraso exacto. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let nowMs = new Date('2026-12-11T22:00:00').getTime();
let perfMs = 0;
const avanza = ms => { nowMs += ms; perfMs += ms; };
class FakeDate extends Date {
    static now() { return nowMs; }
    constructor(...a) { super(...(a.length ? a : [nowMs])); }
}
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
        this.style = { display: '', setProperty: (k, v) => { props[k] = v; },
            removeProperty: k => { delete props[k]; } };
    }
    querySelector() { return this.veh || (this.veh = new El()); }
}
class Marker {
    constructor(ll, opts) {
        this.latlng = { lat: ll[0], lng: ll[1] };
        this.icon = opts.icon;
        this.el = new El();
        this.popupAbierto = false;
    }
    bindPopup(html) { this.popup = html; return this; }
    on() { return this; }
    addTo(capa) { if (capa) capa.marcadores.push(this); return this; }
    getElement() { return this.el; }
    isPopupOpen() { return this.popupAbierto; }
    setIcon(icon) { this.icon = icon; }
    setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
    getLatLng() { return this.latlng; }
    setPopupContent(html) { this.popup = html; }
}
const M_LON = 111320 * Math.cos(41.14 * Math.PI / 180); // metros por grado lon aquí
const este = m => m / M_LON;

let zoom = 15;
let fetchImpl = async url => String(url).includes('/renfe/flota')
    ? { ok: true, status: 200, json: async () => ({ trenes: [] }) }
    : { ok: true, status: 200, json: async () => ({ total_count: 0, results: [] }) };
let rafCb = null;
const bounds = {
    pad() { return this; },
    contains: () => true,
    getSouth: () => 41.0, getWest: () => 1.2, getNorth: () => 41.6, getEast: () => 2.4,
    getNorthEast: () => ({ lat: 41.6, lng: 2.4 }), getSouthWest: () => ({ lat: 41.0, lng: 1.2 })
};
const sandbox = {
    console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
    Date: FakeDate, performance: { now: () => perfMs },
    AbortSignal, AbortController,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: cb => { rafCb = cb; return 1; },
    cancelAnimationFrame: () => { rafCb = null; },
    fetch: (...a) => fetchImpl(...a),
    RELAY: 'https://relay.example',
    RENFE_STATIONS: [
        ['79300', 'Altafulla-Tamarit', 41.14, 1.375],
        ['79301', 'Torredembarra', 41.14, 1.375 + este(3000)],
        ['79302', 'Sant Vicenç de Calders', 41.14, 1.375 + este(8000)]
    ],
    FGC_STATIONS: [
        ['PC', 'Plaça Catalunya', 41.386, 2.170],
        ['GR', 'Gràcia', 41.399, 2.157]
    ],
    document: { hidden: false, body: { classList: new ClaseLista() }, addEventListener: () => {} },
    L: {
        divIcon: opts => opts,
        marker: (ll, opts) => new Marker(ll, opts),
        layerGroup: () => ({ marcadores: [], addTo() { return this; },
            clearLayers() { this.marcadores = []; },
            removeLayer(mk) { this.marcadores = this.marcadores.filter(x => x !== mk); } })
    }
};
sandbox.renfeStation = c => {
    const e = sandbox.RENFE_STATIONS.find(x => x[0] === c);
    return e ? { name: e[1], lat: e[2], lon: e[3] } : null;
};
sandbox.fgcStation = c => {
    const e = sandbox.FGC_STATIONS.find(x => x[0] === c);
    return e ? { name: e[1], lat: e[2], lon: e[3] } : null;
};
sandbox.addEventListener = () => {};
sandbox.window = sandbox;
sandbox.map = {
    getZoom: () => zoom,
    getBounds: () => bounds,
    latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
    on: () => {}
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'fichas.js'), 'utf8'), sandbox);
// Vía recta R2 por las tres estaciones; R9 con un hueco sin conexión.
sandbox.Linea.registra('renfe', 'R2', [[41.14, 1.35], [41.14, 1.50]], 0);
sandbox.Linea.registra('renfe', 'R9', [[41.20, 1.35], [41.20, 1.38]], 0);
sandbox.Linea.registra('renfe', 'R9', [[41.20, 1.39], [41.20, 1.42]], 0);
sandbox.Linea.registra('fgc', 'S1', [[41.38, 2.16], [41.40, 2.18]], 0);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), sandbox);
const T = sandbox.Vehiculos._test;
assert(T && T.coloca && T.perfilDesliza, 'vehicles expone internals GPS');
const frame = () => { const cb = rafCb; rafCb = null; if (cb) cb(); };
const tren = (id, lon, extra) => Object.assign({
    id, red: 'renfe', linea: 'R2', lat: 41.14, lon, destino: 'Sant Vicenç de Calders',
    siguiente: 'Torredembarra', sigCodigo: '79301', deCodigo: '79300',
    eta: '', parado: '', saliendoDe: 'Altafulla-Tamarit', retraso: 0, enHora: true
}, extra || {});

(async () => {
    sandbox.Vehiculos.enciende();
    await new Promise(r => setImmediate(r));

    // --- perfil: monótono, arranque y frenada suaves, crucero lineal ---
    for (const m0 of [0, 0.5, 1, 1.7, 2]) for (const m1 of [0, 0.5, 1, 1.7, 2]) {
        let prev = 0;
        for (let k = 0; k <= 1.0001; k += 0.02) {
            const f = T.perfilDesliza(Math.min(1, k), m0, m1);
            assert(f >= prev - 1e-9 && f <= 1, `perfil monótono m0=${m0} m1=${m1} k=${k}`);
            prev = f;
        }
        assert.strictEqual(T.perfilDesliza(0, m0, m1), 0);
        assert.strictEqual(T.perfilDesliza(1, m0, m1), 1);
    }
    assert.strictEqual(T.perfilDerivada(0, 0, 1), 0, 'arranque desde velocidad 0');
    assert.strictEqual(T.perfilDerivada(1, 1, 0), 0, 'frenada hasta velocidad 0');
    assert(Math.abs(T.perfilDesliza(0.37, 1, 1) - 0.37) < 1e-9, 'crucero lineal');
    assert(T.perfilDesliza(0.1, 0, 1.4) < 0.05, 'arranque suave: al 10% del tiempo <5% del tramo');
    console.log('ok perfil Hermite monótono con velocidad continua');

    // --- duración según cadencia real y estado ---
    assert.strictEqual(T.durDesliza({ parado: true, dist: 600, dtDatosMs: 20000 }), 2500);
    assert.strictEqual(T.durDesliza({ parado: true, dist: 12, dtDatosMs: 20000 }), 1000);
    assert(T.durDesliza({ dist: 800, dtDatosMs: 40000, velPrev: 20 }) > 30000,
        'cadencia 40 s (caché repite): desliza todo el intervalo, sin congelar');
    assert.strictEqual(T.durDesliza({ dist: 300, dtDatosMs: 40000, eraParado: true }), 19000,
        'tras parada larga no desliza 38 s saliendo de la estación');
    assert.strictEqual(T.durDesliza({ dist: 400, dtDatosMs: 20000, distSig: 40, etaEnSeg: 10 }), 10000,
        'llegando: icono y cuenta atrás llegan juntos');
    assert(T.durDesliza({ dist: 800, dtDatosMs: 5000 }) > 17000,
        'sin velocidad absurda aunque el sondeo llegue pronto');
    console.log('ok durDesliza por cadencia/estado/ETA');

    // --- aturat con evidencia ---
    assert.strictEqual(T.estaParado({ dist: 30, esSiguiente: false, diceAqui: false, velocidad: null, etaEnSeg: 240 }), false,
        'pasando de largo, primera lectura: no aturat');
    assert.strictEqual(T.estaParado({ dist: 60, esSiguiente: false, diceAqui: true, velocidad: 3, etaEnSeg: 60 }), false,
        'entrando a 3 m/s a 60 m: no aturat');
    assert.strictEqual(T.estaParado({ dist: 60, esSiguiente: false, diceAqui: false, velocidad: 0.5, etaEnSeg: 60 }), true,
        'quieto en el andén: aturat');
    assert.strictEqual(T.estaParado({ dist: 40, esSiguiente: true, diceAqui: false, velocidad: null, etaEnSeg: -5 }), true,
        'ETA vencida pegado a la siguiente: aturat');
    assert.strictEqual(T.estaParado({ dist: 100, esSiguiente: true, diceAqui: true, velocidad: 0, etaEnSeg: -5 }), false,
        'siguiente a 100 m: aún no, aunque esté quieto (señal)');
    assert.strictEqual(T.estaParado({ dist: 150, maxDist: 160, esSiguiente: false, diceAqui: true, velocidad: 6, etaEnSeg: null }), false,
        'FGC entrando rápido a 150 m: no aturat');
    assert.strictEqual(T.estaParado({ dist: 150, maxDist: 160, esSiguiente: false, diceAqui: true, velocidad: 0.2, etaEnSeg: null }), true,
        'FGC quieto a 150 m del centro: aturat');
    console.log('ok estaParado con evidencia (Renfe y FGC)');

    // --- ETA: medianoche y coherencia ---
    nowMs = new Date('2026-12-12T00:01:00').getTime();
    assert(Math.abs(T.etaMs({ eta: '23:59' }) - (nowMs - 120000)) < 1000, '23:59 a las 00:01 fue hace 2 min');
    nowMs = new Date('2026-12-11T23:58:00').getTime();
    assert(Math.abs(T.etaMs({ eta: '00:05' }) - (nowMs + 420000)) < 1000, '00:05 a las 23:58 es en 7 min');
    assert.strictEqual(T.etaUtil(nowMs - 300000, nowMs, 3000), null, 'ETA vencida lejos: no «Llegando»');
    assert.strictEqual(T.etaUtil(nowMs - 300000, nowMs, 200), nowMs - 300000, 'ETA vencida cerca: llegando');
    assert.strictEqual(T.etaUtil(nowMs + 5 * 3600000, nowMs, 200), null, 'ETA a 5 h: error, fuera');
    assert.strictEqual(T.esImplausible(3000, 20), true, '3 km en 20 s es un pico');
    assert.strictEqual(T.esImplausible(1600, 20), false, '1,6 km en 20 s es un AVE');
    assert(T.iconoCambia({ linea: 'R2', destino: 'X', retraso: 2, parado: '' },
        { linea: 'R2', destino: 'X', retraso: 4, parado: '' }), 'icono con retraso exacto');
    console.log('ok ETA medianoche/coherencia, implausible, icono exacto');

    // --- arranque suave conductual + salida retrodatada ---
    nowMs = new Date('2026-12-11T22:00:00').getTime(); perfMs = 0;
    T.coloca(tren('renfe:a', 1.375, { parado: 'Altafulla-Tamarit', saliendoDe: '' }));
    avanza(20000);
    T.coloca(tren('renfe:a', 1.375 + este(300)));
    const vivoA = T.vivos.get('renfe:a');
    assert.strictEqual(vivoA.m0, 0, 'sale del andén con velocidad inicial 0');
    assert(vivoA.salida && vivoA.salida.de === 'Altafulla-Tamarit', 'salida registrada');
    assert(vivoA.salida.en < nowMs - 10000 && vivoA.salida.aprox,
        'salida retrodatada por distancia, marcada aprox.: ' + new Date(vivoA.salida.en));
    avanza(1900); frame();
    const avanceIcono = (vivoA.marker.getLatLng().lng - 1.375) / este(300);
    assert(avanceIcono < 0.06, `arranque suave en el mapa: fracción ${avanceIcono.toFixed(3)} al 10% del tiempo`);
    avanza(20000); frame();
    assert(vivoA.llegado && Math.abs(vivoA.marker.getLatLng().lng - (1.375 + este(300))) < 1e-9,
        'llega exactamente a la lectura proyectada');
    console.log('ok arranque suave y salida retrodatada');

    // --- parpadeo de parado en el andén no es haber salido ---
    T.coloca(tren('renfe:b', 1.375, { parado: 'Altafulla-Tamarit', saliendoDe: '' }));
    avanza(20000);
    T.coloca(tren('renfe:b', 1.375 + este(30)));           // bandera cae, sigue en andén
    const vivoB = T.vivos.get('renfe:b');
    assert(!vivoB.salida, 'parpadeo en el andén: aún no ha salido');
    avanza(20000);
    T.coloca(tren('renfe:b', 1.375 + este(320)));
    assert(vivoB.salida && vivoB.salida.de === 'Altafulla-Tamarit', 'al salir de verdad, salida');
    console.log('ok parpadeo de parado sin falsa salida');

    // --- cadencia de caché: coordenada repetida y luego 40 s de viaje ---
    T.coloca(tren('renfe:c', 1.375 + este(1000)));
    avanza(20000);
    T.coloca(tren('renfe:c', 1.375 + este(1400)));
    const vivoC = T.vivos.get('renfe:c');
    const datoDesdeC = vivoC.datoDesde;
    avanza(20000);
    T.coloca(tren('renfe:c', 1.375 + este(1400)));          // caché repite
    assert.strictEqual(vivoC.datoDesde, datoDesdeC, 'coordenada repetida en marcha: el dato envejece');
    avanza(20000);
    T.coloca(tren('renfe:c', 1.375 + este(2200)));          // 800 m en 40 s
    assert(vivoC.dur > 30000, `desliza a cadencia real, dur=${vivoC.dur}`);
    assert(vivoC.m0 > 0.3, 'entra con la velocidad que traía, sin escalón');
    console.log('ok cadencia real de datos sin congelar ni doblar velocidad');

    // --- pico GPS retenido; salto confirmado se acepta ---
    T.coloca(tren('renfe:d', 1.375 + este(1000)));
    avanza(20000);
    T.coloca(tren('renfe:d', 1.375 + este(1400)));
    const vivoD = T.vivos.get('renfe:d');
    avanza(20000); frame();
    T.coloca(tren('renfe:d', 1.375 + este(7000)));          // pico a 5,6 km
    assert(Math.abs(vivoD.marker.getLatLng().lng - (1.375 + este(1400))) < este(50),
        'pico retenido: el icono no se teletransporta');
    assert(Math.abs(vivoD.crudo[1] - (1.375 + este(1400))) < 1e-9, 'crudo bueno conservado');
    avanza(20000);
    T.coloca(tren('renfe:d', 1.375 + este(1800)));          // vuelve a la zona real
    assert(!vivoD.sospechosa, 'pico descartado al volver la lectura buena');
    T.coloca(tren('renfe:e', 1.375 + este(1000)));
    avanza(20000);
    T.coloca(tren('renfe:e', 1.375 + este(6500)));          // salto sospechoso
    avanza(20000);
    T.coloca(tren('renfe:e', 1.375 + este(6900)));          // confirmado en la zona nueva
    const vivoE = T.vivos.get('renfe:e');
    assert(Math.abs(vivoE.marker.getLatLng().lng - (1.375 + este(6900))) < este(50),
        'salto confirmado (túnel/id reutilizado): encajado en la vía nueva');
    console.log('ok pico GPS retenido y salto confirmado aceptado');

    // --- obsoleto del relé: no rejuvenece, caduca ---
    T.coloca(tren('renfe:f', 1.375 + este(1000)));
    const vivoF = T.vivos.get('renfe:f');
    const vistoF = vivoF.visto, datoF = vivoF.datoDesde;
    avanza(60000);
    T.coloca(tren('renfe:f', 1.375 + este(2000), { obsoleto: true }));
    // Graves vivo: visto es solo presencia. Antes este assert se leía
    // como «presente = no caduca» y eso hacía inmortal el payload viejo
    // repetido; ahora caduca por edad del dato (test_v219 y
    // test_graves_vivo), aunque siga viniendo en cada respuesta.
    assert.strictEqual(vivoF.visto, vistoF + 60000, 'obsoleto presente: presencia registrada, dato no rejuvenecido');
    assert.strictEqual(vivoF.datoDesde, datoF, 'obsoleto no rejuvenece el dato');
    assert(Math.abs(vivoF.marker.getLatLng().lng - (1.375 + este(1000))) < este(50),
        'obsoleto no mueve el icono');
    T.coloca(tren('renfe:g', 1.375 + este(1000), { obsoleto: true }));
    assert(T.vivos.get('renfe:g').datoDesde <= nowMs - 51000,
        'primera aparición obsoleta nace vieja en la ficha');
    avanza(200000);
    T.ultimaFlotaOk.renfe = nowMs;   // la fuente responde: si no viene, desapareció
    T.barreLosIdos();
    assert(!T.vivos.has('renfe:f'), 'ausente del payload 2,5 min, fuera');
    console.log('ok flota obsoleta tratada como dato viejo');

    // --- sin camino por la vía: encajar en la línea, no recta ---
    const tren9 = (lon) => tren('renfe:h', lon, { linea: 'R9', lat: 41.20 });
    T.coloca(tren9(1.375));
    avanza(20000);
    T.coloca(tren9(1.395));                                  // otro trozo, hueco sin conexión
    const vivoH = T.vivos.get('renfe:h');
    assert(vivoH.llegado && Math.abs(vivoH.marker.getLatLng().lng - 1.395) < 1e-6
        && Math.abs(vivoH.marker.getLatLng().lat - 41.20) < 1e-6,
        'sin camino razonable: encajado sobre su línea, sin recta campo a través');
    console.log('ok sin camino: snap a la vía');

    // --- banda muerta de ruido en el andén ---
    T.coloca(tren('renfe:i', 1.375, { parado: 'Altafulla-Tamarit', saliendoDe: '' }));
    const vivoI = T.vivos.get('renfe:i');
    const posI = vivoI.marker.getLatLng().lng;
    avanza(20000);
    T.coloca(tren('renfe:i', 1.375 + este(9), { parado: 'Altafulla-Tamarit', saliendoDe: '' }));
    assert.strictEqual(vivoI.marker.getLatLng().lng, posI, 'ruido de 9 m no hace temblar el icono');
    console.log('ok banda muerta anti-ruido');

    // --- identidad sin id estable entre refrescos ---
    const reclamados = new Set();
    const id1 = T.idEstableSinId('renfe', 'R2', 'Sant Vicenç de Calders', 41.14, 1.375 + este(500), reclamados);
    T.coloca(tren(id1, 1.375 + este(500)));
    avanza(20000);
    const id2 = T.idEstableSinId('renfe', 'R2', 'Sant Vicenç de Calders', 41.14, 1.375 + este(900), new Set());
    assert.strictEqual(id2, id1, 'sin id: misma identidad al moverse');
    console.log('ok identidad sin id');

    // --- deRenfe: duplicados, sin id, retraso desconocido, obsoleto ---
    fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({
        obsoleto: true,
        trenes: [
            { id: '1', l: 'R2', lat: 41.14, lon: 1.38, r: null },
            { id: '1', l: 'R2', lat: 41.14, lon: 1.39, r: 3 },
            { id: '', l: 'R2', lat: 41.14, lon: 1.40, r: 2 },
            { id: '2', l: 'R2', lat: null, lon: 1.40, r: 0 }
        ] }) });
    const listaR = await T.deRenfe(null);
    assert.strictEqual(listaR.length, 2, 'duplicado y coordenada rota fuera, sin id dentro');
    assert.strictEqual(new Set(listaR.map(v => v.id)).size, 2, 'ids únicos');
    assert.strictEqual(listaR[0].retraso, null, 'retraso desconocido no es 0');
    assert(listaR.every(v => v.obsoleto), 'marca obsoleto viaja con cada tren');
    const fichaSinRetraso = T.ficha(listaR[0], null);
    assert(!fichaSinRetraso.includes('en hora'), 'sin dato de retraso no se afirma en hora');
    console.log('ok deRenfe validado');

    // --- deFgc: estacionat entrando rápido no es aturat; quieto sí ---
    T.coloca({ id: 'fgc:1', red: 'fgc', linea: 'S1', lineaFiltro: 'S1',
        lat: 41.386, lon: 2.170 - este(500), destino: 'Gràcia', siguiente: 'Gràcia',
        sigCodigo: 'GR', eta: '', parado: '', retraso: 0, enHora: true });
    avanza(20000);
    fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({
        total_count: 1,
        results: [{ id: '1', lin: 'S1', desti: 'GR', estacionat_a: 'PC', en_hora: 'True',
            geo_point_2d: { lat: 41.386, lon: 2.170 - este(100) },
            properes_parades: '[{"parada":"GR"}]' }]
    }) });
    let listaF = await T.deFgc();
    assert.strictEqual(listaF[0].parado, '',
        'FGC entrando a 20 m/s con estacionat_a puesto: no aturat');
    // Ahora quieto junto a la estación dos lecturas seguidas.
    T.coloca(Object.assign({}, listaF[0], { parado: 'Plaça Catalunya' }));
    avanza(20000);
    listaF = await T.deFgc();
    assert.strictEqual(listaF[0].parado, 'Plaça Catalunya',
        'FGC quieto en la estación: aturat');
    console.log('ok FGC aturat con evidencia de velocidad');

    // --- ficha: ETA vencida lejos no dice Llegando ---
    const lejos = tren('renfe:z', 1.375, { eta: new Date(nowMs - 300000).toISOString() });
    const htmlLejos = T.ficha(lejos, null);
    assert(htmlLejos.includes('Torredembarra') && !htmlLejos.includes('Llegando'),
        'siguiente a 3 km con ETA vencida: sin cuenta atrás mentirosa');
    const cerca = tren('renfe:z', 1.375 + este(2900), { eta: new Date(nowMs - 300000).toISOString() });
    assert(T.ficha(cerca, null).includes('Llegando'), 'pegado a la siguiente: Llegando');
    console.log('ok ficha coherente con la posición');

    // --- icono con retraso exacto en el mismo sitio ---
    T.coloca(tren('renfe:j', 1.375 + este(1000), { retraso: 2 }));
    const vivoJ = T.vivos.get('renfe:j');
    assert(vivoJ.marker.icon.html.includes('+2'), 'icono +2');
    avanza(20000);
    T.coloca(tren('renfe:j', 1.375 + este(1000), { retraso: 4 }));
    assert(vivoJ.marker.icon.html.includes('+4'), 'retraso creciente: icono +4 sin moverse');
    console.log('ok icono sigue al retraso creciente');

    // --- salida aprox. por velocidad, sin explotar ---
    const vivoFake = { datos: tren('renfe:k', 1.375 + este(4600)), crudo: [41.14, 1.375 + este(4600)],
        crudoDesde: nowMs - 20000, paradoEn: '', salida: null, vistoAntes: nowMs - 20000 };
    T.registraSalida(vivoFake, tren('renfe:k', 1.375 + este(5000),
        { siguiente: 'Sant Vicenç de Calders', sigCodigo: '79302',
          eta: new Date(nowMs + 1800000).toISOString() }));
    assert(vivoFake.salida.en < nowMs - 180000 && vivoFake.salida.en > nowMs - 600000,
        'salida hace ~5 min por distancia/velocidad, no horas: ' + new Date(vivoFake.salida.en));
    console.log('ok salida estimada acotada');

    // --- zoom fuera no destruye identidad ---
    const antes = T.vivos.size;
    zoom = 7;   // v221: a zoom 8 regional ya se ven
    fetchImpl = async url => String(url).includes('/renfe/flota')
        ? { ok: true, status: 200, json: async () => ({ trenes: [] }) }
        : { ok: true, status: 200, json: async () => ({ total_count: 0, results: [] }) };
    await sandbox.Vehiculos.refresca();
    assert.strictEqual(T.vivos.size, antes, 'zoom-out conserva los trenes (ocultos)');
    assert.strictEqual(vivoJ.marker.getElement().style.display, 'none', 'ocultos por zoom');
    zoom = 15;
    sandbox.Vehiculos.aplicaCapas();
    assert.strictEqual(vivoJ.marker.getElement().style.display, '', 'zoom-in los devuelve, mismos marcadores');
    console.log('ok zoom sin destruir identidad');

    console.log('test_gps_noche: todo en verde');
})().catch(e => { console.error('FALLO EN TESTS:', e); process.exit(1); });
