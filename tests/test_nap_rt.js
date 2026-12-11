#!/usr/bin/env node
'use strict';
/* Tests del GTFS-RT del NAP: decodificador protobuf propio, rutas del relé
   y tabla generada. Los fixtures protobuf se generan aquí mismo con un
   codificador mínimo: no hace falta ningún fichero binario en el repo ni
   red ni clave del NAP para probarlo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

// --- codificador protobuf mínimo (solo para fixtures) -----------------------
function varint(n) {
    let v = BigInt.asUintN(64, BigInt(n));
    const out = [];
    do {
        let b = Number(v & 0x7fn);
        v >>= 7n;
        if (v) b |= 0x80;
        out.push(b);
    } while (v);
    return Buffer.from(out);
}
const clave = (campo, wire) => varint(campo * 8 + wire);
const campoVar = (campo, n) => Buffer.concat([clave(campo, 0), varint(n)]);
const campoBytes = (campo, bytes) => Buffer.concat([clave(campo, 2), varint(bytes.length), bytes]);
const campoTexto = (campo, s) => campoBytes(campo, Buffer.from(s, 'utf8'));
function campoFloat(campo, x) {
    const b = Buffer.alloc(4);
    b.writeFloatLE(x);
    return Buffer.concat([clave(campo, 5), b]);
}
const mensaje = (...partes) => Buffer.concat(partes);

const TS = 1765440000; // instante fijo de fixture
function feedVehiculos() {
    const viaje = mensaje(campoTexto(1, 'T1'), campoTexto(5, '53'), campoVar(6, 1));
    const posicion = mensaje(
        campoFloat(1, 42.85), campoFloat(2, -2.67),
        campoFloat(3, 90), campoFloat(5, 10)); // 10 m/s = 36 km/h
    const vehiculo = mensaje(
        campoBytes(1, viaje), campoBytes(2, posicion),
        campoVar(3, 4), campoVar(4, 1), campoVar(5, TS),
        campoTexto(7, 'P9'),
        campoBytes(8, mensaje(campoTexto(1, 'BUS7'), campoTexto(2, '7'))),
        campoVar(10, 40),
        campoVar(50, 12345)); // campo desconocido: se salta, no rompe
    const sinPosicion = mensaje(campoBytes(1, viaje));
    const coordRota = mensaje(
        campoBytes(2, mensaje(campoFloat(1, 0), campoFloat(2, 0))),
        campoBytes(8, mensaje(campoTexto(1, 'FANTASMA'))));
    const cabecera = mensaje(campoTexto(1, '2.0'), campoVar(3, TS));
    return mensaje(
        campoBytes(1, cabecera),
        campoBytes(2, mensaje(campoTexto(1, 'e1'), campoBytes(4, vehiculo))),
        campoBytes(2, mensaje(campoTexto(1, 'e2'), campoBytes(4, sinPosicion))),
        campoBytes(2, mensaje(campoTexto(1, 'e3'), campoBytes(4, coordRota))),
        campoBytes(2, mensaje(campoTexto(1, 'e4'), campoVar(2, 1), campoBytes(4, vehiculo))));
}
function feedViajes() {
    const viaje = mensaje(campoTexto(1, 'T1'), campoTexto(5, '53'));
    const parada = mensaje(
        campoVar(1, 4),
        campoBytes(2, mensaje(campoVar(1, 240), campoVar(2, TS + 600))),
        campoBytes(3, mensaje(campoVar(1, 230), campoVar(2, TS + 660))),
        campoTexto(4, 'P9'));
    const tu = mensaje(
        campoBytes(1, viaje),
        campoBytes(2, mensaje(campoTexto(1, 'BUS7'))),
        campoBytes(3, parada),
        campoVar(4, TS), campoVar(5, 240));
    const adelantado = mensaje(
        campoBytes(1, mensaje(campoTexto(1, 'T2'), campoTexto(5, '54'))),
        campoVar(5, -60)); // int32 negativo: extensión de signo a 64 bits
    const cabecera = mensaje(campoTexto(1, '2.0'), campoVar(3, TS));
    return mensaje(
        campoBytes(1, cabecera),
        campoBytes(2, mensaje(campoTexto(1, 'u1'), campoBytes(3, tu))),
        campoBytes(2, mensaje(campoTexto(1, 'u2'), campoBytes(3, adelantado))));
}
function feedAlertas() {
    const trad = (texto, idioma) => mensaje(campoTexto(1, texto), campoTexto(2, idioma));
    const alerta = mensaje(
        campoBytes(2, mensaje(campoTexto(2, '53'), campoTexto(5, 'P9'))),
        campoVar(3, 8), campoVar(4, 3),
        campoBytes(6, mensaje(campoBytes(1, trad('Line diverted', 'en')),
                              campoBytes(1, trad('Línea desviada', 'es')))),
        campoBytes(7, mensaje(campoBytes(1, trad('Obras en la calle Mayor', 'es')))));
    return mensaje(
        campoBytes(1, mensaje(campoTexto(1, '2.0'), campoVar(3, TS))),
        campoBytes(2, mensaje(campoTexto(1, 'a1'), campoBytes(5, alerta))));
}

(async () => {
    const workerMod = await import(pathToFileURL(path.join(ROOT, 'relay', 'worker.js')).href);
    const worker = workerMod.default;
    const { decodificaGtfsRt, decodificaGtfsRtJson } = workerMod;

    // --- decodificador -------------------------------------------------------
    const vp = decodificaGtfsRt(new Uint8Array(feedVehiculos()), 1161);
    assert.strictEqual(vp.ts, TS);
    assert.strictEqual(vp.entidades, 4);
    assert.strictEqual(vp.vehiculos.length, 1, 'sin posición, 0,0 y borrado fuera');
    const v = vp.vehiculos[0];
    assert.strictEqual(v.id, 'BUS7');
    assert.strictEqual(v.linea, '53');
    assert.strictEqual(v.lineaId, '1161:53', 'route_id prefijado con el conjunto');
    assert.strictEqual(v.viaje, 'T1');
    assert.ok(Math.abs(v.lat - 42.85) < 1e-4 && Math.abs(v.lon + 2.67) < 1e-4);
    assert.strictEqual(v.rumbo, 90);
    assert.strictEqual(v.velocidad, 36, 'm/s convertidos a km/h');
    assert.strictEqual(v.ts, TS);
    assert.strictEqual(v.paradaId, '1161:p9');
    assert.strictEqual(v.estado, 1);
    assert.strictEqual(v.ocupacion, 40);

    const tu = decodificaGtfsRt(new Uint8Array(feedViajes()), 1161);
    assert.strictEqual(tu.viajes.length, 2);
    assert.strictEqual(tu.viajes[0].retraso, 240);
    assert.strictEqual(tu.viajes[0].paradas[0].llegada, TS + 600);
    assert.strictEqual(tu.viajes[0].paradas[0].paradaId, '1161:p9');
    assert.strictEqual(tu.viajes[1].retraso, -60, 'retraso negativo (adelanto) con signo');

    const al = decodificaGtfsRt(new Uint8Array(feedAlertas()), 1161);
    assert.strictEqual(al.alertas.length, 1);
    assert.strictEqual(al.alertas[0].titulo, 'Línea desviada', 'traducción es antes que en');
    assert.deepStrictEqual(al.alertas[0].lineas, ['1161:53']);
    assert.deepStrictEqual(al.alertas[0].paradas, ['1161:p9']);

    assert.throws(() => decodificaGtfsRt(new Uint8Array([0x12, 0x05, 0x01]), 1),
        /truncado/, 'un feed truncado falla entero, no a medias');
    assert.throws(() => decodificaGtfsRt(new Uint8Array([0x00]), 1), /campo protobuf 0/);

    const json = decodificaGtfsRtJson({
        header: { timestamp: String(TS) },
        entity: [{
            id: 'j1',
            vehicle: {
                trip: { tripId: 'T9', routeId: '7' },
                position: { latitude: 43.26, longitude: -2.93, speed: 5 },
                timestamp: String(TS), stopId: 'S1', currentStatus: 'STOPPED_AT',
                vehicle: { id: 'B9' }
            }
        }]
    }, 1259);
    assert.strictEqual(json.vehiculos[0].lineaId, '1259:7');
    assert.strictEqual(json.vehiculos[0].velocidad, 18);
    assert.strictEqual(json.vehiculos[0].estado, 1);
    console.log('✓ Decodificador GTFS-RT: VehiclePosition, TripUpdate, Alert, JSON y truncados');

    // --- tabla generada --------------------------------------------------------
    const tabla = JSON.parse(fs.readFileSync(path.join(ROOT, 'relay', 'nap-rt.json'), 'utf8'));
    const tablaJs = (await import(pathToFileURL(path.join(ROOT, 'relay', 'nap-rt.js')).href)).default;
    assert.deepStrictEqual(tablaJs, tabla, 'relay/nap-rt.js y .json dicen lo mismo');
    const ligera = require(path.join(ROOT, 'nap-rt.js'));
    assert.strictEqual(tabla.conjuntos.length, 36);
    assert.strictEqual(tabla.conjuntos.reduce((n, c) => n + c.rt.length, 0), 86);
    assert.strictEqual(tabla.conjuntos.reduce((n, c) => n + c.siri.length, 0), 67);
    assert.strictEqual(tabla.conjuntos.filter(c => c.siri.length).length, 28);
    assert.strictEqual(tabla.conjuntos.filter(c => c.cubierto).length, 4,
        'FGC, Renfe x2 y AMB ya tienen fuente propia');
    for (const c of tabla.conjuntos) {
        assert.ok(c.gtfs.length, `conjunto ${c.id} con RT pero sin GTFS estático`);
        const [s, o, n, e] = c.bbox;
        assert.ok(s <= n && o <= e && s >= -90 && n <= 90, `bbox del conjunto ${c.id}`);
        const l = ligera.find(x => x.id === c.id);
        assert.ok(l && l.rt && l.cubierto === !!c.cubierto, `tabla ligera del conjunto ${c.id}`);
    }
    console.log('✓ Tabla NAP-RT: 36 conjuntos, 86 ficheros GTFS-RT, 67 SIRI, 4 cubiertos');

    // --- rutas del worker -------------------------------------------------------
    const env = { AMB_API_KEY: 'test-amb', TMB_APP_ID: 'x', TMB_APP_KEY: 'y', NAP_API_KEY: 'test-nap' };
    const pide = (ruta, e) => worker.fetch(new Request('https://relay.example' + ruta), e || env, {});

    const salud = await (await pide('/')).json();
    assert.strictEqual(salud.nap, true);
    assert.strictEqual(salud.napConjuntos, 36);

    assert.strictEqual((await pide('/nap/rt/999999')).status, 404, 'conjunto fuera de la allowlist');
    assert.strictEqual((await pide('/nap/rt/abc')).status, 404);
    assert.strictEqual((await pide('/nap/rt/896', { AMB_API_KEY: 'x' })).status, 503,
        'sin secreto NAP_API_KEY, 503 honesto (el cliente degrada en silencio)');
    assert.strictEqual((await pide('/nap/rt/896?bbox=41,2,40,3')).status, 400);
    const indice = await (await pide('/nap/rt')).json();
    assert.strictEqual(indice.conjuntos.length, 36);
    assert.strictEqual((await pide('/nap/siri/1259')).status, 501, 'SIRI preparado, no inventado');
    assert.strictEqual((await pide('/nap/siri/896')).status, 404, 'EMT Madrid no publica SIRI');

    // Red simulada: downloadLink del NAP → enlace al operador → protobuf.
    const llamadas = [];
    let modoRed = 'ok';
    const fetchReal = global.fetch;
    global.fetch = async (url, opts) => {
        const u = String(url);
        llamadas.push({ url: u, headers: (opts && opts.headers) || {} });
        if (u.includes('/Fichero/downloadLink/')) {
            if (modoRed === 'caido') return new Response('no', { status: 500 });
            if (modoRed === 'parcial' && u.endsWith('/2285')) return new Response('no', { status: 500 });
            const fichero = u.split('/').pop();
            return new Response(JSON.stringify({
                success: true,
                data: { enlaceDescarga: `https://operador.example/feed-${fichero}.pb` }
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (u.includes('/Fichero/download/')) return new Response('no', { status: 500 });
        if (u.startsWith('https://operador.example/')) {
            if (modoRed === 'caido') return new Response('no', { status: 502 });
            if (u.includes('feed-2284')) return new Response(feedVehiculos(), { status: 200 });
            if (u.includes('feed-2373')) {
                // Un solo fichero con vehículos y viajes mezclados no existe
                // en el manifiesto, pero la fusión debe aguantar cualquier
                // reparto: aquí el mismo feed trae las dos cosas vía dos
                // entidades… se simula con vehículos y el retraso cosido se
                // prueba en el conjunto de dos ficheros.
                return new Response(feedVehiculos(), { status: 200 });
            }
            if (u.includes('feed-2369') || u.includes('feed-2370')) {
                return new Response(u.includes('2369') ? feedVehiculos() : feedViajes(), { status: 200 });
            }
            return new Response(feedVehiculos(), { status: 200 });
        }
        throw new Error('fetch inesperado: ' + u);
    };
    try {
        // Bilbobus (1259): un fichero RT.
        llamadas.length = 0;
        const r1 = await pide('/nap/rt/1259');
        assert.strictEqual(r1.status, 200);
        const d1 = await r1.json();
        assert.strictEqual(d1.conjunto, 1259);
        assert.strictEqual(d1.vehiculos.length, 1);
        assert.strictEqual(d1.vehiculos[0].lineaId, '1259:53');
        assert.strictEqual(d1.errores, 0);
        const alNap = llamadas.find(l => l.url.includes('nap.transportes.gob.es'));
        const alOperador = llamadas.find(l => l.url.includes('operador.example'));
        assert.strictEqual(alNap.headers.ApiKey, 'test-nap', 'la clave va al NAP');
        assert.ok(!('ApiKey' in alOperador.headers), 'la clave NO va al operador');

        // Zarautz (1036): dos ficheros, vehículos + viajes; retraso cosido.
        const d2 = await (await pide('/nap/rt/1036')).json();
        assert.strictEqual(d2.vehiculos.length, 1);
        assert.strictEqual(d2.viajes.length, 2);
        assert.strictEqual(d2.vehiculos[0].retraso, 240, 'retraso del TripUpdate cosido al vehículo');

        // bbox que excluye + solo=vehiculos.
        const d3 = await (await pide('/nap/rt/1542?bbox=40,-4,41,-3&solo=vehiculos')).json();
        assert.strictEqual(d3.vehiculos.length, 0);
        assert.deepStrictEqual(d3.viajes, []);

        // Fallo parcial: un fichero caído no tumba el conjunto.
        modoRed = 'parcial';
        const d4 = await (await pide('/nap/rt/1539')).json();
        assert.strictEqual(d4.vehiculos.length, 1);
        assert.strictEqual(d4.errores, 1);
        assert.strictEqual(d4.fuentes.filter(f => !f.ok).length, 1);

        // Todos caídos sin caché previa: 502, no un JSON vacío disfrazado.
        modoRed = 'caido';
        assert.strictEqual((await pide('/nap/rt/1540')).status, 502);

        // Stale-if-error: primero bien, expira la caché y el origen cae.
        modoRed = 'ok';
        const antes = await (await pide('/nap/rt/1541')).json();
        assert.strictEqual(antes.vehiculos.length, 1);
        const ahoraReal = Date.now;
        Date.now = () => ahoraReal() + 21000;
        try {
            modoRed = 'caido';
            const rStale = await pide('/nap/rt/1541');
            assert.strictEqual(rStale.status, 200);
            assert.strictEqual(rStale.headers.get('X-Transport-Stale'), '1',
                'el último dato válido, marcado obsoleto');
            assert.strictEqual((await rStale.json()).vehiculos.length, 1);
        } finally {
            Date.now = ahoraReal;
        }
    } finally {
        global.fetch = fetchReal;
    }
    console.log('✓ Rutas /nap/rt: allowlist 404, sin clave 503, fusión, clave solo al NAP, parcial, 502 y stale');
})().catch(e => { console.error('FALLO EN TESTS:', e); process.exit(1); });

// --- cliente (vehicles.js + nap-rt.js) con Leaflet y red simulados ---------
const vm = require('vm');
function escenarioCliente(modoNap) {
    const bounds = {
        pad() { return this; },
        contains([lat, lon]) { return lat >= 43.22 && lat <= 43.32 && lon >= -3.02 && lon <= -2.88; },
        getSouth: () => 43.22, getWest: () => -3.02, getNorth: () => 43.32, getEast: () => -2.88,
        getCenter: () => ({ lat: 43.27, lng: -2.95 })
    };
    const llamadas = [];
    const ahoraSeg = Math.floor(Date.now() / 1000);
    const fetchSimulado = url => {
        const u = String(url);
        llamadas.push(u);
        if (u.includes('posicionament-dels-trens')) {
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ total_count: 0, results: [] }) });
        }
        if (u.includes('/renfe/flota')) {
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ hora: new Date().toISOString(), trenes: [] }) });
        }
        if (u.includes('/nap/rt/')) {
            if (modoNap === 'sin-clave') {
                return Promise.resolve({ ok: false, status: 503, headers: { get: () => null },
                                         json: async () => ({ error: 'falta el secreto NAP_API_KEY' }) });
            }
            const conjunto = Number(u.match(/\/nap\/rt\/(\d+)/)[1]);
            const vehiculos = conjunto === 1259 ? [
                { id: 'B1', linea: 'R53X', lineaId: '1259:R53X', lat: 43.27, lon: -2.95,
                  rumbo: 90, velocidad: 24, ts: ahoraSeg, parada: 'P1', paradaId: '1259:P1',
                  estado: 1, retraso: 240, ocupacion: 30 },
                { id: 'VIEJO', linea: '53', lineaId: '1259:53', lat: 43.27, lon: -2.94,
                  ts: ahoraSeg - 900, estado: 2, retraso: null },
                { id: '', linea: '53', lineaId: '1259:53', lat: 43.27, lon: -2.94, ts: ahoraSeg }
            ] : [];
            return Promise.resolve({ ok: true, status: 200, headers: { get: () => null },
                                     json: async () => ({ v: 1, conjunto, vehiculos, viajes: [], alertas: [] }) });
        }
        return Promise.reject(new Error('fetch inesperado: ' + u));
    };
    class El {
        constructor() {
            this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
            this.style = { setProperty() {}, removeProperty() {} };
        }
        querySelector() { return this.veh || (this.veh = new El()); }
    }
    class Marker {
        constructor(ll, opts) { this.latlng = { lat: ll[0], lng: ll[1] }; this.icon = opts.icon; this.el = new El(); }
        bindPopup(html) { this.popup = html; return this; }
        on() { return this; }
        addTo(capa) { capa.marcadores.push(this); return this; }
        getElement() { return this.el; }
        isPopupOpen() { return false; }
        setIcon(icon) { this.icon = icon; }
        setLatLng(ll) { this.latlng = { lat: ll[0], lng: ll[1] }; }
        getLatLng() { return this.latlng; }
        setPopupContent(html) { this.popup = html; }
    }
    const intervalos = [];
    const sandbox = {
        console, URL, Map, Set, Promise, Date, Math, JSON, Number, String, Array, Object,
        AbortSignal, AbortController,
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        performance, setTimeout, clearTimeout,
        setInterval: (fn, ms) => { intervalos.push({ fn, ms }); return intervalos.length; },
        clearInterval: () => {},
        requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
        fetch: fetchSimulado,
        RELAY: 'https://relay.example',
        document: { hidden: false, body: { classList: { toggle() {} } }, addEventListener: () => {} },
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
        getZoom: () => 14,
        getBounds: () => bounds,
        latLngToContainerPoint: ll => ({ x: ll.lng * 1000, y: ll.lat * 1000 }),
        on: () => {}
    };
    sandbox.Capas = { on: () => true, lineaOn: () => true };
    // Línea compilada del cliente de celdas NAP: casa por «conjunto:route_id».
    sandbox.NapLineas = new Map([['1259:R53X', { nombre: '53', color: 'E40613' }]]);
    sandbox.NapParadas = new Map([['1259:P1', 'Gran Vía']]);
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'nap-rt.js'), 'utf8'), sandbox, { filename: 'nap-rt.js' });
    // Regla sobre-la-línea: sin geometría registrada no se pinta vehículo.
    // El cliente de celdas registra la geometría NAP; aquí, la del 53.
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'), sandbox, { filename: 'linea.js' });
    sandbox.Linea.registra('nap', '53', [[43.27, -2.96], [43.27, -2.94]], 0);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), sandbox, { filename: 'vehicles.js' });
    return { sandbox, llamadas, intervalos };
}
const esperaCliente = () => new Promise(r => setImmediate(r));
(async () => {
    // Bilbao en pantalla: solo conjuntos que intersectan, con tope, sin los
    // cubiertos por fuente propia y sin pedir media España.
    const { sandbox, llamadas, intervalos } = escenarioCliente('ok');
    intervalos[0].fn();
    for (let i = 0; i < 12; i++) await esperaCliente();
    const pedidos = llamadas.filter(u => u.includes('/nap/rt/'))
        .map(u => Number(u.match(/\/nap\/rt\/(\d+)/)[1]));
    assert.ok(pedidos.length > 0 && pedidos.length <= 8, `tope de conjuntos por ciclo: ${pedidos}`);
    assert.ok(pedidos.includes(1259), 'Bilbobus se pide en Bilbao');
    assert.ok(pedidos.includes(1066), 'Metro Bilbao se pide en Bilbao');
    for (const cubierto of [897, 929, 1295, 1373]) {
        assert.ok(!pedidos.includes(cubierto), `conjunto ${cubierto} ya cubierto: no se pide`);
    }
    assert.ok(!pedidos.includes(896), 'EMT Madrid no se pide mirando Bilbao');
    assert.ok(llamadas.filter(u => u.includes('/nap/rt/')).every(u => u.includes('solo=vehiculos')),
        'el cliente pide solo vehículos, no los viajes enteros');
    assert.strictEqual(sandbox.Vehiculos.cuantos, 1,
        'un bus válido; el de hace 15 min y el sin id no se pintan');

    // Relé sin clave (503): silencio y pausa, no un martillo cada refresco.
    const s2 = escenarioCliente('sin-clave');
    s2.intervalos[0].fn();
    for (let i = 0; i < 12; i++) await esperaCliente();
    const primera = s2.llamadas.filter(u => u.includes('/nap/rt/')).length;
    assert.ok(primera > 0);
    await s2.sandbox.Vehiculos.refresca();
    for (let i = 0; i < 12; i++) await esperaCliente();
    assert.strictEqual(s2.llamadas.filter(u => u.includes('/nap/rt/')).length, primera,
        'tras un 503 el cliente NAP espera en silencio');
    assert.strictEqual(s2.sandbox.Vehiculos.cuantos, 0);
    console.log('✓ Cliente NAP-RT: viewport manda, tope y cubiertos fuera, casa lineaId, 503 en silencio');
})().catch(e => { console.error('FALLO EN TESTS:', e); process.exit(1); });
