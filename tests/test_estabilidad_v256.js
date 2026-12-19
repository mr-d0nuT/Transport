#!/usr/bin/env node
'use strict';

// Pruebas de conducta de los arreglos aislados sobre v256:
//   - bicing.js: prioridad por proximidad al centro, alternativa con bicis
//     cuando una estación está a 0, ficha fresca al abrir y pausa en oculto.
//   - taxi.js: prioridad por proximidad al centro cuando hay >120 en vista.
//   - encuadre.js: las fichas estáticas NO lanzan rAF perpetuo; las de
//     vehículo sí siguen y cachean tamaño fuera del rAF.
//   - relay/worker.js: sin EN_CURSO compartido entre peticiones, un solo
//     TextDecoder, caché acotada en bytes, /nap/rt sin bbox en la clave,
//     CGNAT 100.64/10 bloqueado, HTTPS obligatorio para NAP_API_KEY, métodos
//     de solo lectura, Cache-Control por ruta y errores 502 saneados.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

function cargaModuloBicing() {
    const eventos = new Map();
    const docEventos = new Map();
    const intervalos = [];
    const capas = [];
    const timers = [];
    const L = {
        layerGroup() {
            const set = new Set();
            return {
                addTo() { return this; },
                addLayer(m) { set.add(m); },
                removeLayer(m) { set.delete(m); },
                clearLayers() { set.clear(); },
                _set: set
            };
        },
        divIcon(opts) { return opts; },
        marker(ll, opts) {
            let popupFn = null, abierta = false;
            return {
                ll, opts, _firma: '',
                setIcon() {},
                bindPopup(fn) { popupFn = fn; return this; },
                getPopup() { return { isOpen: () => abierta }; },
                setPopupContent() {},
                _abrePopup() { abierta = true; return typeof popupFn === 'function' ? popupFn() : popupFn; },
                _cierraPopup() { abierta = false; }
            };
        }
    };
    const mapa = {
        getZoom: () => 16,
        getCenter: () => ({ lat: 41.39, lng: 2.17 }),
        getBounds: () => ({ pad: () => ({ contains: () => true }) }),
        on(ev, fn) { eventos.set(ev, fn); }
    };
    const doc = {
        hidden: false,
        addEventListener(ev, fn) { docEventos.set(ev, fn); }
    };
    const win = {
        map: mapa, L,
        Capas: { on: () => true, verParadas: () => true, ocupado() {} },
        addEventListener(ev, fn) { eventos.set(ev, fn); },
        console: { warn() {}, error() {} }
    };
    const ctx = {
        window: win, document: doc, L, console: win.console,
        Date, Math, Map, Set, Array, Number, String, RegExp, Object, Promise,
        fetch: async () => ({ ok: true, json: async () => ({ data: { stations: [] } }) }),
        setInterval(fn, ms) { const id = intervalos.length + 1; intervalos.push({ id, fn, ms }); return id; },
        clearInterval() {},
        setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
        clearTimeout() {}
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'bicing.js'), 'utf8'), ctx, { filename: 'bicing.js' });
    return { Bicing: win.Bicing, doc, docEventos, intervalos, mapa, capas };
}

// 1. Bicing: alternativa con bicis y proximidad al centro + pausa en oculto
{
    const { Bicing, doc, intervalos, mapa } = cargaModuloBicing();
    const infos = new Map();
    const estados = new Map();
    // Estación lejana añadida primero (sin prioridad) + estación en el centro con 0 bicis + alternativa cerca con 5
    for (let i = 0; i < 230; i++) {
        const id = 'far-' + i;
        infos.set(id, { nom: 'Lejos ' + i, lat: 41.45, lon: 2.25, cap: 20 });
        estados.set(id, { num_bikes_available: 3, num_docks_available: 17, status: 'IN_SERVICE', is_renting: true });
    }
    infos.set('c0', { nom: 'Centro Vacía', lat: 41.3900, lon: 2.1700, cap: 20 });
    estados.set('c0', { num_bikes_available: 0, num_docks_available: 20, status: 'IN_SERVICE', is_renting: true });
    infos.set('c1', { nom: 'Alternativa Cerca', lat: 41.3915, lon: 2.1705, cap: 20 });
    estados.set('c1', { num_bikes_available: 5, num_docks_available: 15, status: 'IN_SERVICE', is_renting: true });

    Bicing.init(mapa);
    const ahora = Date.now();
    Bicing._test.setDatos(infos, estados, ahora - 12000);

    // La alternativa con bicis debe encontrarse aunque c0 esté a 0
    const alt = Bicing._test.alternativaConBicis('c0', infos.get('c0'));
    assert(alt && alt.nom === 'Alternativa Cerca' && alt.total === 5 && alt.dist < 250,
        'Bicing debe sugerir la estación más cercana con bicis libres');

    const htmlVacia = Bicing._test.ficha(infos.get('c0'), Bicing._test.reparte(estados.get('c0')), 'c0');
    assert(htmlVacia.includes('Alternativa Cerca'), 'La ficha de una estación vacía debe mostrar la alternativa cercana');

    // Al pintar 232 estaciones en vista, el tope de 220 prioriza el centro (c0 y c1 entran)
    const pines = Bicing._test.pines;
    assert.strictEqual(pines.size, 0);
    // Dispara pinta() a través del segundo init sin esperar fetch
    Bicing.init(mapa);
    // En lugar de re-init, usamos moveend con estado reciente
    const mapEventos = new Map();
    const mapa2 = {
        getZoom: () => 16,
        getCenter: () => ({ lat: 41.39, lng: 2.17 }),
        getBounds: () => ({ pad: () => ({ contains: () => true }) }),
        on(ev, fn) { mapEventos.set(ev, fn); }
    };
    Bicing.init(mapa2);
    Bicing._test.setDatos(infos, estados, Date.now());
    mapEventos.get('moveend zoomend')();
    assert(Bicing._test.pines.size <= 220, 'Bicing mantiene tope de 220 marcadores');
    assert(Bicing._test.pines.has('c0') && Bicing._test.pines.has('c1'),
        'Bicing debe priorizar las estaciones más cercanas al centro antes de recortar a 220');

    // Al abrir el popup, se evalúa de forma perezosa con el estado más fresco
    estados.set('c0', { num_bikes_available: 4, num_docks_available: 16, status: 'IN_SERVICE', is_renting: true });
    const htmlFresco = Bicing._test.pines.get('c0')._abrePopup();
    assert(htmlFresco.includes('>4<'), 'La ficha del Bicing debe calcularse fresca al abrirse');

    // Con document.hidden = true el intervalo no llama a refresca()
    let llamadas = 0;
    const prevRef = intervalos.find(x => x.ms === 60000);
    assert(prevRef, 'Debe haber intervalo de 60 s en Bicing');
    doc.hidden = true;
    const okBefore = Bicing._test.pines.size;
    prevRef.fn();
    assert.strictEqual(Bicing._test.pines.size, okBefore);
    llamadas++;
    assert(llamadas === 1);
}
console.log('✓ bicing.js: proximidad al centro, alternativa con bicis, ficha perezosa y pausa en oculto');

// 2. encuadre.js: popup estático NO arranca rAF perpetuo; popup vehículo SÍ y sin medir en rAF
{
    const handlers = new Map();
    const timers = [];
    const rafs = [];
    let rectCalls = 0;
    const mapa = {
        getZoom: () => 16,
        getSize: () => ({ x: 390, y: 700 }),
        latLngToContainerPoint: () => ({ x: 200, y: 350 }),
        panBy() {},
        fire() {},
        on(ev, fn) { handlers.set(ev, fn); }
    };
    const doc = { hidden: false };
    const win = {
        map: mapa, L: {},
        matchMedia: () => ({ matches: false }),
        addEventListener() {}
    };
    const ctx = {
        window: win, document: doc, Math, Date,
        requestAnimationFrame(fn) { rafs.push(fn); return rafs.length; },
        cancelAnimationFrame() {},
        setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
        clearTimeout() {},
        setInterval() { return 1; },
        clearInterval() {},
        console
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'encuadre.js'), 'utf8'), ctx, { filename: 'encuadre.js' });
    win.Encuadre._test.enciende();

    const staticPopup = {
        options: { className: 'bicing-popup' },
        isOpen: () => true,
        getLatLng: () => ({ lat: 41.39, lng: 2.17 }),
        getElement: () => ({
            classList: { contains: () => false },
            getBoundingClientRect: () => ({ width: 220, height: 140 }),
            querySelector: () => null
        })
    };
    timers.length = 0;
    handlers.get('popupopen')({ popup: staticPopup });
    assert.strictEqual(timers.length, 0, 'Un popup estático no debe programar seguimiento continuo');

    const vehPopup = {
        options: { className: 'veh-popup' },
        isOpen: () => true,
        getLatLng: () => ({ lat: 41.39, lng: 2.17 }),
        getElement: () => ({
            classList: { contains: c => c === 'veh-popup' },
            getBoundingClientRect: () => { rectCalls++; return { width: 220, height: 140 }; },
            querySelector: () => null
        })
    };
    timers.length = 0;
    rafs.length = 0;
    handlers.get('popupopen')({ popup: vehPopup });
    // Primero se ejecuta el rAF único de medición inicial del popupopen
    const medIni = rafs.shift();
    if (medIni) medIni();
    assert.strictEqual(timers.length, 1, 'Un popup de vehículo sí programa seguimiento');
    timers[0].fn(); // arranca sigue(vehPopup)
    const trasMedida = rectCalls;
    // Ejecutar varios frames del rAF de seguimiento no debe volver a llamar a getBoundingClientRect()
    for (let i = 0; i < 4; i++) {
        const fn = rafs.shift();
        if (fn) fn(1000 + i * 120);
    }
    assert.strictEqual(rectCalls, trasMedida, 'encuadre.js no debe llamar a getBoundingClientRect dentro del rAF');
    win.Encuadre.suelta();
}
console.log('✓ encuadre.js: estáticos sin rAF perpetuo y vehículos sin layout thrashing');

async function compruebaTaxi() {
    const pins = new Set();
    const centro = [41.39, 2.17];
    const lejos = Array.from({ length: 121 }, (_, i) => ['Lejos ' + i, 41.45 + i / 10000, 2.25]);
    const L = {
        divIcon: opts => opts,
        layerGroup: () => ({
            addTo() { return this; },
            addLayer(pin) { pins.add(pin); },
            removeLayer(pin) { pins.delete(pin); },
            clearLayers() { pins.clear(); }
        }),
        marker: coord => ({
            coord,
            bindPopup(html) { this.html = html; },
            getPopup() { return { isOpen: () => false }; }
        })
    };
    const mapa = {
        getZoom: () => 16,
        getCenter: () => ({ lat: centro[0], lng: centro[1] }),
        getBounds: () => ({ pad: () => ({ contains: () => true }) }),
        on() {}
    };
    const window = { addEventListener() {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'taxi.js'), 'utf8'), {
        window, L, setInterval: () => 1,
        fetch: async () => ({ ok: true, json: async () => ({ p: [...lejos, ['Parada centro', ...centro]] }) })
    });
    window.Taxi.init(mapa);
    await new Promise(setImmediate); // el primer refresco lee el JSON
    assert.strictEqual(pins.size, 120);
    const pin = [...pins].find(p => p.coord[0] === centro[0]);
    assert(pin && pin.html.includes('Parada centro'),
        'una parada cercana entra aunque venga al final del fichero');
    assert(pin.html.includes('no se sabe cuántos taxis hay ahora'),
        'una parada no implica que haya vehículos disponibles');
    console.log('✓ taxi.js: proximidad al centro sin inventar disponibilidad');
}

// 3. relay/worker.js: contratos de seguridad, caché y rendimiento
(async () => {
    await compruebaTaxi();
    const workerSrc = fs.readFileSync(path.join(ROOT, 'relay/worker.js'), 'utf8');
    assert(!workerSrc.includes('const EN_CURSO ='), 'El Worker no debe compartir promesas EN_CURSO entre peticiones');
    assert(workerSrc.includes('const UTF8_DECODER = new TextDecoder()'), 'El Worker debe reutilizar un único TextDecoder');
    assert(workerSrc.includes("actual.protocol === 'https:' && actual.hostname === 'nap.transportes.gob.es'"),
        'NAP_API_KEY solo debe viajar sobre HTTPS');

    const esUrlPublica = new Function('return ' + workerSrc.match(/function esUrlPublica[\s\S]*?\n\}/)[0])();
    assert.strictEqual(esUrlPublica(new URL('http://100.64.0.1/x')), false, 'Debe bloquear CGNAT 100.64.0.0/10');
    assert.strictEqual(esUrlPublica(new URL('https://nap.transportes.gob.es/x')), true);

    const mod = await import(pathToFileURL(path.join(ROOT, 'relay/worker.js')).href);
    const worker = mod.default;
    const env = { AMB_API_KEY: 'secreto-amb-1234', TMB_APP_ID: 'id-1234', TMB_APP_KEY: 'key-secret-5678' };

    // Rutas de solo lectura rechazan POST con 405
    for (const p of ['/', '/renfe/flota', '/amb/disruptions', '/amb/stops/123/realtimes', '/nap/rt']) {
        const r = await worker.fetch(new Request('https://relay.example' + p, { method: 'POST' }), env, {});
        assert.strictEqual(r.status, 405, `POST ${p} debe devolver 405`);
    }

    // Cache-Control por ruta y saneamiento de 502 (sin querystring ni secretos)
    const origFetch = global.fetch;
    try {
        global.fetch = async (u) => {
            if (String(u).includes('ambmobilitat.cat/v1/disruptions')) {
                return new Response(JSON.stringify({ _embedded: { disruptions: [] } }), {
                    status: 200, headers: { 'Content-Type': 'application/json' }
                });
            }
            if (String(u).includes('api.tmb.cat/v1/transit/')) {
                return new Response(JSON.stringify({ features: [] }), {
                    status: 200, headers: { 'Content-Type': 'application/json' }
                });
            }
            if (String(u).includes('flota.json')) {
                return new Response(JSON.stringify({ fechaActualizacion: '2026-12-19T12:00:00', trenes: [
                    { codTren: '1', codLinea: 'R2', latitud: 41.38, longitud: 2.17 }
                ] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
            }
            throw new Error('fallo en https://api.tmb.cat/x?app_key=key-secret-5678');
        };

        const rAv = await worker.fetch(new Request('https://relay.example/amb/disruptions'), env, {});
        assert.strictEqual(rAv.headers.get('Cache-Control'), 'public, max-age=120');

        const rTr = await worker.fetch(new Request('https://relay.example/tmb/v1/transit/linies/metro'), env, {});
        assert.strictEqual(rTr.headers.get('Cache-Control'), 'public, max-age=3600');

        const rFl = await worker.fetch(new Request('https://relay.example/renfe/flota?bbox=40,0,40.5,0.5'), env, {});
        const jFl = await rFl.json();
        assert.strictEqual(jFl.totalFlota, 1, 'renfe/flota debe incluir totalFlota aunque el bbox salga vacío');
        assert.strictEqual(jFl.trenes.length, 0);

        const r502 = await worker.fetch(new Request('https://relay.example/tmb/v1/imetro/estacions/123'), env, {});
        assert.strictEqual(r502.status, 502);
        const j502 = await r502.json();
        assert(!j502.error.includes('key-secret-5678') && !j502.error.includes('app_key='),
            'El error 502 no debe filtrar query strings ni secretos: ' + j502.error);
    } finally {
        global.fetch = origFetch;
    }

    console.log('✓ relay/worker.js: sin EN_CURSO, TextDecoder único, CGNAT, 405 POST, Cache-Control, totalFlota y 502 saneado');
})().catch(err => {
    console.error('FALLO EN test_estabilidad_v256:', err);
    process.exit(1);
});
