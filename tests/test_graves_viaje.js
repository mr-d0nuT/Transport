'use strict';
/* Graves de la capa de viaje (v246, reproducidos en vivo):
 *  1. L2 Passeig de Gràcia -> Sagrada Família acababa esperando en
 *     Paral·lel: orden fijo, códigos con comas y origen al índice 0.
 *  2. El R16 de las 12:35 se enseñaba saliendo de Altafulla a las 12:14
 *     (Torredembarra 12:19, Sant Vicenç 12:29): el directo perdía la
 *     hora real y se reanclaba a «ahora»; rsched ni era RAIL.
 *  3. v223 autoarrancaba al tocar el destino, sin «Sí, aquest mateix» /
 *     «Ja hi vaig» / «No».
 *  4. «Finalitza» dejaba panel fantasma vacío y el faro DESTÍ.
 *  5. Sin GPS no había ruta: la parada elegida no podía ser origen.
 *  6. Un horario NAP caducado arrancaba una guía inventada de hoy.
 * Conductual: viaje.js de verdad y trozos reales de app.js en una VM. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const Viaje = require(path.join(ROOT, 'viaje.js'));
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'trozo ' + desde);
    return app.slice(a, b);
};
const CA = {
    'Sí, este mismo': 'Sí, aquest mateix', 'Ya voy en él': 'Ja hi vaig', 'No': 'No',
    '¿Coges el {l} hacia {d} y bajas en {x}?': 'Agafes el {l} cap a {d} i baixes a {x}?',
    'Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.':
        'Horari caducat: es pot mirar, però no arrenca cap guia d\'avui.'
};
const t = (s, p) => (CA[s] || s).replace(/\{(\w+)\}/g, (_, k) => (p || {})[k] ?? '');
const esc = s => String(s == null ? '' : s);
function elemento() {
    return {
        children: [], hidden: true, innerHTML: '', innerText: '', className: '', id: '',
        style: {}, attrs: {}, listeners: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        addEventListener(ev, fn) { this.listeners[ev] = fn; },
        querySelector() { return { focus() {} }; },
        classList: { _s: new Set(),
            add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
            toggle(c, si) { si ? this._s.add(c) : this._s.delete(c); },
            contains(c) { return this._s.has(c); } }
    };
}

/* --- 1. Sentido: metro y TRAM, con el código real de app.js --------- */
const L2 = [
    [210, 'Paral·lel', 41.375, 2.16912], [211, 'Sant Antoni', 41.37983, 2.16324],
    [212, 'Universitat', 41.38477, 2.16391], [213, 'Passeig de Gràcia', 41.38942, 2.16824],
    [214, 'Tetuan', 41.39489, 2.17556], [215, 'Monumental', 41.40052, 2.17946],
    [216, 'Sagrada Família', 41.40398, 2.17511], [227, 'Badalona Pompeu Fabra', 41.44905, 2.2441]
];
async function sentido() {
    const sandbox = {
        console, Viaje, t, esc, RELAY: 'https://relay.example',  // TMB va por el relé (capa datos)
        metroColor: () => '#93248F',
        TRAM_LINES: { 4: [['Verdaguer', 41.39843, 2.16743], ['Sicília', 41.40015, 2.17429],
            ['Monumental', 41.4019, 2.18117], ['Glòries', 41.40168, 2.1869],
            ['Estació de Sant Adrià', 41.42395, 2.23055]],
            5: [['Ciutadella | Vila Olímpica', 41.38762, 2.19192], ['Marina', 41.39406, 2.18692],
            ['Glòries', 41.40168, 2.1869], ['Gorg', 41.43997, 2.23322]] },
        fetch: async () => ({ ok: true, json: async () => ({ features: L2.map(([c, n, la, lo], i) => ({
            properties: { CODI_ESTACIO: c, NOM_ESTACIO: n, ORDRE_ESTACIO: i + 1, PICTO_GRUP: 'L2' },
            geometry: { coordinates: [lo, la] } })) }) })
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(trozo('async function metroItinerary', '// --- 11B.'), sandbox);

    // Enlace con comas y andén propio: ni Paral·lel ni índice 0.
    const ida = await sandbox.metroItinerary({ lineCode: 2, stationId: '213',
        stationIds: '213,326,426', dest: 'Badalona Pompeu Fabra', stopName: 'Passeig de Gràcia' });
    assert.strictEqual(ida[0].name, 'Passeig de Gràcia', 'empieza en tu andén');
    assert(ida[0].hl && ida.slice(1).every(n => !n.hl), 'una sola parada marcada');
    assert(ida.some(n => n.name === 'Sagrada Família'), 'Sagrada Família está en la tira');
    assert(!ida.some(n => n.name === 'Paral·lel'), 'nada de esperar en Paral·lel');
    // Solo con la lista con comas también casa el andén de esta línea.
    const comas = await sandbox.metroItinerary({ lineCode: 2, stationId: '326,213,426',
        dest: 'Badalona Pompeu Fabra' });
    assert.strictEqual(comas[0].code, 213, 'códigos con comas: casa el de la L2');
    // El otro sentido se invierte y se corta en su destino.
    const vuelta = await sandbox.metroItinerary({ lineCode: 2, stationId: '216',
        dest: 'Paral·lel', stopName: 'Sagrada Família' });
    assert.deepStrictEqual(vuelta.map(n => n.name),
        ['Sagrada Família', 'Monumental', 'Tetuan', 'Passeig de Gràcia',
         'Universitat', 'Sant Antoni', 'Paral·lel'], 'sentido contrario de verdad');
    // La hoja de la línea sigue entera.
    assert.strictEqual((await sandbox.metroItinerary({ lineCode: 2, stationId: null })).length,
        L2.length, 'sin salida concreta, línea entera');
    // Andén o destino que no están: error honesto, nunca la cabecera.
    await assert.rejects(sandbox.metroItinerary({ lineCode: 2, stationId: '999',
        dest: 'Badalona Pompeu Fabra' }), /situar tu parada/, 'origen ausente no cae a 0');
    await assert.rejects(sandbox.metroItinerary({ lineCode: 2, stationId: '213',
        dest: 'Zona Universitària' }), /situar tu parada/, 'destino de otra línea no se inventa');

    const tram = await sandbox.tramItinerary({ lineId: 4, stopName: 'Glòries', dest: 'Verdaguer' });
    assert.deepStrictEqual(tram.map(n => n.name),
        ['Glòries', 'Monumental', 'Sicília', 'Verdaguer'], 'TRAM en su sentido, no en el fijo');
    const abreviado = await sandbox.tramItinerary({ lineId: 5, stopName: 'Glòries', dest: 'Ciutadella|V.O.' });
    assert.strictEqual(abreviado[abreviado.length - 1].name, 'Ciutadella | Vila Olímpica',
        'destino abreviado de AMB casa con su parada');
}

/* --- 2 y 6. Hora real del directo y caducado ------------------------- */
const ms = (h, m) => Date.UTC(2026, 11, 15, h, m);
const NODOS_R16 = [
    { name: 'Altafulla-Tamarit', lat: 41.1367, lon: 1.3734, horaMin: 755, hl: true },
    { name: 'Torredembarra', lat: 41.145, lon: 1.397, horaMin: 760 },
    { name: 'Sant Vicenç de Calders', lat: 41.189, lon: 1.527, horaMin: 770 },
    { name: 'Barcelona-Sants', lat: 41.3791, lon: 2.14, horaMin: 830 }
];
function tiempos() {
    const directo = Viaje.itinerarioDirecto({
        linea: 'R16', dest: 'Barcelona Estació de França', color: 'B51E3A',
        mode: 'rsched', nodes: NODOS_R16, desde: 0, hasta: 3,
        arriveAt: ms(12, 35), ahora: ms(12, 14) });
    assert.strictEqual(directo.legs[0].mode, 'RAIL', 'rsched es un tren');
    assert.strictEqual(directo.startTime, ms(12, 35), 'salida real, no «ahora» 12:14');
    assert.deepStrictEqual(directo.legs[0]._stops.map(s => s.arrival),
        [ms(12, 35), ms(12, 40), ms(12, 50), ms(13, 50)], 'horario real por parada');
    assert.strictEqual(directo.endTime, ms(13, 50), 'una sola ETA: la de bajada');
    assert.strictEqual(directo.legs[0].endTime, directo.endTime, 'tramo y viaje, mismo fin');
    // Sin salida conocida, horaMin no se ancla a «ahora».
    const sinSalida = Viaje.itinerarioDirecto({ linea: 'R16', mode: 'rsched',
        nodes: NODOS_R16, desde: 0, hasta: 2, ahora: ms(12, 14) });
    assert(sinSalida.legs[0]._stops.every(s => s.arrival === null),
        'sin hora de la fuente no se inventan horas de parada');
    // Caducado declarado o salida de hace días: ninguna guía.
    assert.strictEqual(Viaje.itinerarioDirecto({ linea: 'R16', mode: 'nap', vehiculo: 'tren',
        nodes: NODOS_R16, desde: 0, hasta: 2, arriveAt: ms(12, 35), ahora: ms(12, 14),
        caducado: true }), null, 'caducado no arranca');
    assert.strictEqual(Viaje.itinerarioDirecto({ linea: 'R16', mode: 'nap', vehiculo: 'tren',
        nodes: NODOS_R16, desde: 0, hasta: 2,
        arriveAt: ms(12, 35) - 40 * 864e5, ahora: ms(12, 14) }), null,
        'una salida de hace 40 días no se reancla a hoy');
    assert.strictEqual(Viaje.modoDeTransporte('fgcsched'), 'RAIL');
    assert.strictEqual(Viaje.modoDeTransporte('tmbs', 'metro'), 'SUBWAY');
    assert.strictEqual(Viaje.modoDeTransporte('nap', 'tren'), 'RAIL');
}

/* --- 3. Confirmación de embarque, con el flujo real ------------------ */
async function confirmacion() {
    const body = elemento(); body.appendChild = el => body.children.push(el);
    const eventos = [];
    const sandbox = {
        console, setTimeout, clearTimeout, Viaje, t, esc,
        document: { body, createElement: () => elemento(), addEventListener() {},
            querySelectorAll: () => [] },
        map: { closePopup() {} }, activeTrip: null, userPos: null,
        mismoSitio: (a, b) => String(a).toUpperCase() === String(b).toUpperCase(),
        getDistance: () => 0, RENFE_STATIONS: [], FGC_STATIONS: [],
        planSeq: 0, journeyDest: null, journeyItins: [], journeyManana: true,
        marcaDestino: (la, lo, n) => eventos.push('marca:' + n),
        cierraPanelDerecho: () => eventos.push('cierraPanel'),
        startTrip: async () => { eventos.push('startTrip'); },
        showToast: m => eventos.push('toast:' + m),
        claveDelQueEsperas: () => null,
        enfocaElQueEsperas: () => eventos.push('enfoca'),
        enganchaCuandoAparezca: () => eventos.push('engancha'),
        limpiaEspera: () => eventos.push('limpiaEspera'),
        confirmaParadaBajada: () => eventos.push('fallback'),
        Fichas: { cierraVehiculo: () => eventos.push('cierraVehiculo') }
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(trozo('function bajarEnParada', 'const mismoSitio =')
        + trozo('// INICIO v214 coger', '// FIN v214 coger')
        + '\nwindow.__abre = abreDondeBajas;', sandbox);

    const prepara = caducado => {
        const nodes = NODOS_R16.map(n => ({ ...n }));
        sandbox._itin = { nodes, linea: 'R16', dest: 'Barcelona Estació de França',
            color: '#B51E3A', modo: 'rsched', arriveAt: ms(12, 35),
            caducado: !!caducado, origenIdx: 0 };
        sandbox.__abre({ info: { linea: 'R16', destino: 'Barcelona Estació de França',
            color: '#B51E3A', modo: 'rsched', arriveAt: ms(12, 35),
            caducado: !!caducado, desdeParada: true, clave: null }, nodes, sube: 0 }, true);
        return nodes;
    };
    // La hora del escenario: el directo mira Date.now() de verdad, así que
    // la salida se pone en el futuro inmediato conservando los intervalos.
    const base = Date.now() + 21 * 60000;
    const preparaHoy = caducado => {
        prepara(caducado);
        sandbox._itin.arriveAt = base;
        sandbox.__abre({ info: { linea: 'R16', destino: 'Barcelona Estació de França',
            color: '#B51E3A', modo: 'rsched', arriveAt: base,
            caducado: !!caducado, desdeParada: true, clave: null },
            nodes: sandbox._itin.nodes, sube: 0 }, true);
    };

    preparaHoy(false);
    sandbox.bajarEnParada(3);
    const sheet = body.children[0];
    assert(sheet && sheet.hidden === false, 'tocar el destino pregunta, no arranca');
    assert(!eventos.includes('startTrip'), 'sin autoarranque de v223');
    assert(eventos.includes('cierraVehiculo'), 'la ficha del vehículo no queda detrás');
    for (const txt of ['Sí, aquest mateix', 'Ja hi vaig', '>No<'])
        assert(sheet.innerHTML.includes(txt), 'botón ' + txt);
    assert(sheet.innerHTML.includes('Barcelona-Sants'), 'pregunta por tu bajada');
    // «No»: salida clara, nada arrancado y el recorrido sigue elegido.
    sandbox.cierraConfirmacionEmbarque();
    assert(sheet.hidden && !eventos.includes('startTrip'), 'No cierra sin viaje');

    sandbox.bajarEnParada(3);
    await sandbox.confirmaEmbarquePendiente(false);
    assert(eventos.includes('startTrip'), 'Sí, aquest mateix arranca');
    assert(eventos.indexOf('cierraPanel') < eventos.indexOf('startTrip'),
        'panel derecho cerrado antes de la guía');
    const it = sandbox.journeyItins[0];
    assert(it._directoFijado && it._esperaOk, 'directo fijado, OK al embarcar');
    assert.strictEqual(it.legs[0].mode, 'RAIL', 'rsched -> RAIL en el flujo real');
    assert.strictEqual(it.startTime, base, 'conserva arriveAt de la tarjeta');
    assert.deepStrictEqual(it.legs[0]._stops.map(s => s.arrival - base),
        [0, 5 * 60000, 15 * 60000, 75 * 60000], 'paradas según horario, no según «ahora»');
    assert.strictEqual(it.endTime, base + 75 * 60000, 'ETA única de bajada');
    assert.strictEqual(sandbox.journeyDest.name, 'Barcelona-Sants');

    // «Ja hi vaig»: a bordo, sin OK de espera ni recalcular.
    eventos.length = 0;
    preparaHoy(false);
    sandbox.bajarEnParada(2);
    await sandbox.confirmaEmbarquePendiente(true);
    assert.strictEqual(sandbox.journeyItins[0]._esperaOk, false, 'ya dentro: a bordo');
    assert.strictEqual(sandbox.journeyDest.name, 'Sant Vicenç de Calders');

    // Caducado: se declara y no hay ni pregunta ni guía.
    eventos.length = 0;
    preparaHoy(true);
    sandbox.bajarEnParada(3);
    assert(!eventos.includes('startTrip'), 'caducado no arranca en el flujo real');
    assert(eventos.some(e => e.startsWith('toast:Horari caducat')), 'y se declara en catalán');
    assert(body.children[0].hidden, 'sin confirmación para un tren que hoy no existe');
}

/* --- 4. Finalitza limpia todo ---------------------------------------- */
function finalitza() {
    const els = {};
    const capas = { trip: 0, ruta: 0, desti: 0 };
    const sandbox = {
        console, t, esc,
        document: { body: elemento(),
            getElementById: id => els[id] || (els[id] = elemento()) },
        navigator: { geolocation: { clearWatch() {} } },
        map: { off() {}, closePopup() { capas.popup = true; } },
        activeTrip: { watchId: 7 }, userPos: { lat: 41.3, lon: 2.1 },
        interiorOculta: true, interiorManual: true,
        planSeq: 3, drawSeq: 4, journeyManana: true,
        journeyDest: { name: 'Sagrada Família', lat: 41.4, lon: 2.17 },
        journeyItins: [{ legs: [] }], pendingWalkItins: [{}],
        origenManual: { name: 'Altafulla-Tamarit' }, tripAlts: { list: [1] },
        activeRoute: { key: 'x' }, activeRouteHTML: '<div>viejo</div>',
        tripLayer: { clearLayers: () => capas.trip++ },
        tripDoneLayer: {}, tripRestLayer: {}, tripFlowLayer: {},
        routeLayer: { clearLayers: () => capas.ruta++ },
        destMarkerLayer: { clearLayers: () => capas.desti++ }, destinoMarcado: { name: 'Sagrada Família' },
        limpiaEspera() {}, pintaMiPosicion() {}, repintaMiPosicion() {},
        pintaInterior() {}, pantallaDespierta() {}, mostrarVolverAMi() {},
        ocultaMejora() {}, hideTripAlert() {}, cierraCoger() { capas.coger = true; },
        clearDest() { capas.dest = true; }, speechSynthesis: { cancel() {} },
        tripOnDrag() {}, tripOnDragEnd() {},
        Vehiculos: { marcaMio() {} },
        Fichas: { cierraVehiculo() { capas.ficha = true; } },
        Sheet: { repasa() { capas.repasa = true; }, reveal() { capas.reveal = true; } }
    };
    sandbox.window = sandbox;
    sandbox._itin = { nodes: [] };
    sandbox._lastDrawnIt = {};
    vm.createContext(sandbox);
    vm.runInContext(trozo('function quitaDestinoMapa()', '// Paradas de un tramo de transporte')
        + trozo('function stopTrip(quiet)', '/* ---- Botón "Alternativa"'), sandbox);
    ['journeySection', 'journeyResults', 'journeyTitle', 'journeySub',
     'tripNext', 'tripStops', 'tripAltPanel', 'tripPanel'].forEach(id => {
        sandbox.document.getElementById(id).innerHTML = '<div>residual</div>';
        sandbox.document.getElementById(id).style.display = 'block';
    });

    // La parada interna al arrancar otro viaje no se come el destino nuevo.
    sandbox.stopTrip(true);
    assert.strictEqual(sandbox.journeyDest.name, 'Sagrada Família', 'quiet conserva el viaje nuevo');
    assert.strictEqual(capas.desti, 0, 'quiet no borra el faro nuevo');

    sandbox.activeTrip = { watchId: 8 };
    sandbox.stopTrip();
    assert.strictEqual(sandbox.activeTrip, null);
    assert.strictEqual(sandbox.journeyDest, null, 'sin destino residual');
    assert.strictEqual(sandbox.journeyItins.length, 0);
    assert.strictEqual(sandbox.pendingWalkItins.length, 0);
    assert.strictEqual(sandbox.origenManual, null);
    assert.strictEqual(sandbox.tripAlts, null);
    assert.strictEqual(sandbox.activeRoute, null);
    assert.strictEqual(sandbox.activeRouteHTML, '');
    assert.strictEqual(sandbox._itin, null);
    assert.strictEqual(sandbox._lastDrawnIt, null);
    assert(capas.trip >= 1 && capas.ruta === 1 && capas.desti === 1,
        'viaje, ruta y faro DESTÍ fuera del mapa');
    assert(capas.coger && capas.ficha && capas.dest && capas.repasa && !capas.reveal,
        'sheets cerradas y panel repasado, no reabierto');
    assert.strictEqual(els.journeySection.style.display, 'none', 'sin panel fantasma');
    assert.strictEqual(els.tripPanel.style.display, 'none');
    for (const id of ['journeyResults', 'journeyTitle', 'journeySub', 'tripNext', 'tripStops', 'tripAltPanel'])
        assert.strictEqual(els[id].innerHTML, '', id + ' vacío de verdad');
    assert(sandbox.planSeq > 3 && sandbox.drawSeq > 4, 'lo que venía en vuelo no resucita');
}

/* --- 5. Origen manual sin GPS ---------------------------------------- */
async function origenManual() {
    const els = {};
    let pedido = null, gps = 0;
    const sandbox = {
        console, t, esc, lang: 'ca',
        document: { getElementById: id => els[id] || (els[id] = elemento()) },
        currentStop: { type: 'train', name: 'Altafulla-Tamarit', lat: 41.1367, lon: 1.3734 },
        origenManual: null, journeyDest: null, journeyManana: false,
        planSeq: 0, fetchSeq: 0, activeTrip: null,
        abreBuscador() {}, showToast() {}, closeJourney() {},
        ensureOrigin: async () => { gps++; throw new Error('sin GPS'); },
        cierraDialogoCasa() {}, hideError() {}, stopCountdown() {},
        muestraParada() {}, setLoading() {}, marcaDestino() {},
        getDistance: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 85000),
        fmtDist: m => Math.round(m) + ' m', showError: m => { throw new Error(m); },
        gatherJourneys: async (origin, dest) => {
            pedido = { origin, dest };
            return [{ legs: [{ transitLeg: true, routeShortName: 'R16' }],
                startTime: 1, endTime: 2, duration: 60 }];
        },
        primeraDeManana: async () => [],
        pintaRutas() { sandbox._pintado = true; }
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(trozo('function usaParadaComoOrigen()', '// Origen: tu GPS')
        + trozo('async function planTo(', '// Una ruta que empieza'), sandbox);

    sandbox.usaParadaComoOrigen();
    assert.strictEqual(sandbox.origenManual.name, 'Altafulla-Tamarit', 'la estación elegida es el origen');
    await sandbox.planTo(41.3986, 2.159, 'Diagonal 335, Barcelona');
    assert.strictEqual(gps, 0, 'ni se pide el GPS');
    assert.strictEqual(pedido.origin.name, 'Altafulla-Tamarit', 'la ruta sale de Altafulla');
    assert.strictEqual(pedido.origin.lat, 41.1367);
    assert.strictEqual(pedido.dest.lat, 41.3986, 'y va a Diagonal 335');
    assert(sandbox._pintado, 'hay ruta sin estar allí');
    assert(sandbox.textoOrigenRuta().includes('Altafulla-Tamarit'),
        'la cabecera dice el origen real, no «tu ubicación»');
}

(async () => {
    await sentido();
    tiempos();
    await confirmacion();
    finalitza();
    await origenManual();
    console.log('test_graves_viaje OK: sentido L2/TRAM, hora real R16, confirmación, Finalitza limpio, origen sin GPS, caducado sin guía');
})().catch(e => { console.error(e); process.exit(1); });
