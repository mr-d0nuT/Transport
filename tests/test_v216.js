#!/usr/bin/env node
'use strict';
/* v217: paquete cerrado de auditorías (6 expertos).
   Conductual: clave cogible (solo ficha abierta registra y el botón la
   lleva), espera sin timbre + He baixat, estimados con edad/umbral y
   barre que no rejuvenece, contador solo carga/cero/fallo, icono capa
   plano visible, Renfe degradado sin pulse/retraso, huella FGC congelada
   obsoleta y caché de pegaAlTrazado invalidada por redlista. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let nowMs = new Date('2026-12-13T10:00:00').getTime();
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

// --- Viaje: He baixat cierra directo o pie-final / transbordo ---
const Viaje = require(path.join(ROOT, 'viaje.js'));
function rutaDe(legs) {
    const pts = legs.flatMap((_, i) => [[41.38 + i * 0.01, 2.17], [41.385 + i * 0.01, 2.17]]);
    const cum = pts.map((_, i) => i * 500);
    const segLeg = pts.slice(1).map((_, i) => Math.min(legs.length - 1, Math.floor(i / 2)));
    return { pts, cum, segLeg, legs: legs.map(t => ({ transit: t })), paradas: [] };
}
{
    const est = Viaje.crea(rutaDe([true]));
    Viaje.confirmaEmbarque(est, 0);
    assert.strictEqual(Viaje.confirmaBajada(est).fase, 'llegado',
        'destino = parada: He baixat cierra directo');
    const est2 = Viaje.crea(rutaDe([true, false]));
    Viaje.confirmaEmbarque(est2, 0);
    assert.strictEqual(Viaje.confirmaBajada(est2).fase, 'pie-final',
        'queda andar: pie-final, no se cierra el viaje');
    const est3 = Viaje.crea(rutaDe([true, false, true]));
    Viaje.confirmaEmbarque(est3, 0);
    const r3 = Viaje.confirmaBajada(est3);
    assert.strictEqual(r3.fase, 'pie', 'transbordo: a pie hacia el siguiente');
    const est4 = Viaje.crea(rutaDe([true]));
    est4.fase = 'espera';
    assert.strictEqual(Viaje.confirmaBajada(est4).fase, 'espera',
        'en espera no hay bajada que confirmar');
    console.log('ok He baixat: directo / pie-final / transbordo / espera');
}

// --- Sandbox estimados + vehicles + fichas ---
let cogible = null;
const listeners = {};
const contadorEl = { className: '', txt: { textContent: '' },
    setAttribute() {}, querySelector() { return this.txt; } };
let capasRed = 0;
const capaRed = {
    getLayers: () => [1],
    eachLayer: fn => { capasRed++; fn({ _nombre: '47', _modo: 'bus',
        getLatLngs: () => [{ lat: 41.38, lng: 2.17 }, { lat: 41.39, lng: 2.17 }] }); }
};
const fgcPayload = { total_count: 1, results: [{
    id: 't1', lin: 'S1', geo_point_2d: { lat: 41.38, lon: 2.17 }, desti: 'Terrassa',
    properes_parades: '{"parada":"X","hora":"10:05"}', estacionat_a: '',
    en_hora: 'True', ut: 'u1' }] };
const sandbox = {
    console, URL, Map, Set, Promise, Math, JSON, Number, String, Array, Object,
    Date: FakeDate, performance: { now: () => nowMs },
    AbortSignal, AbortController, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    fetch: async () => ({ ok: true, status: 200, json: async () => fgcPayload }),
    RELAY: 'https://relay.example',
    RENFE_STATIONS: [], FGC_STATIONS: [],
    t: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v || {})[k] ?? ''),
    registraCogible: (info, clave) => {
        if (!info && clave && cogible && cogible.clave !== clave) return;
        cogible = info || null;
    },
    Red: { capa: capaRed },
    document: { hidden: false, body: { classList: new ClaseLista(), appendChild() {} },
        addEventListener: () => {}, getElementById: () => contadorEl,
        createElement: () => contadorEl },
    L: { divIcon: o => o,
        marker: (ll, o) => ({ latlng: ll, opts: o, on() { return this; },
            addTo() { return this; }, getElement: () => null,
            isPopupOpen: () => false, setIcon() {}, setLatLng() {},
            getLatLng: () => ({ lat: ll[0], lng: ll[1] }) }),
        layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, removeLayer() {} }) }
};
sandbox.window = sandbox;
sandbox.addEventListener = (ev, fn) => { listeners[ev] = fn; };
vm.createContext(sandbox);
vm.runInContext(rd('fichas.js'), sandbox);
vm.runInContext(rd('estimados.js'), sandbox);
vm.runInContext(rd('vehicles.js'), sandbox);
const E = sandbox.Estimados._test;
const V = sandbox.Vehiculos._test;

(async () => {
    // --- clave cogible: solo la ficha abierta registra ---
    const bus = { clave: 'B47:1:123', linea: '47', destino: 'Canyelles', modo: 'bus',
        red: 'tmb', siguiente: 'Pau Claris', proximas: [], datoDesde: nowMs,
        cogible: [{ name: 'Pau Claris', lat: 41.39, lon: 2.17, en: nowMs + 120000 },
                  { name: 'Canyelles', lat: 41.44, lon: 2.17, en: nowMs + 900000 }] };
    cogible = null;
    const htmlCerrada = E.ficha(bus);
    assert.strictEqual(cogible, null,
        'refresco de ficha cerrada NO registra cogible (no pisa el tuyo)');
    assert(htmlCerrada.includes('data-coger-clave="e:B47:1:123"'),
        'el botón Voy a cogerlo lleva la clave de su vehículo como dato (graves vivo: en JS inline un apóstrofo externo se salía de la cadena)');
    const markerAbierto = { isPopupOpen: () => true, getElement: () => null };
    E._vivos.set(bus.clave, { marker: markerAbierto, datos: bus, visto: nowMs });
    E.ficha(bus);
    assert(cogible && cogible.clave === 'e:B47:1:123',
        'la ficha abierta sí registra su cogible con clave');
    // app valida la clave antes de coger
    const app = rd('app.js');
    assert(app.includes('info.clave !== clave'), 'botón valida clave en app.js');
    assert(app.includes("faseAviso !== 'bordo' && faseAviso !== 'bajada'"),
        'avisoParadas/timbre solo a bordo o bajada, nunca en espera');
    assert(app.includes('enEspera()') && app.includes('activeTrip.it.endTime'),
        'espera: ETA = endTime del plan, sin stats falsas');
    console.log('ok clave cogible + espera sin timbre');

    // --- estimados: edad y umbral en la ficha ---
    const viejo = { ...bus, datoDesde: nowMs - 90000 };
    const htmlViejo = E.ficha(viejo);
    assert(htmlViejo.includes('Dato obsoleto'), 'estimado de hace 90 s: obsoleto declarado');
    assert(htmlViejo.includes('data-ficha-edad="' + (nowMs - 90000) + '"'),
        'la edad del estimado viaja en la ficha');
    assert(E.ficha(bus).includes('Posición calculada'), 'estimado fresco: posición calculada');
    console.log('ok estimados edad/umbral');

    // --- barre no rejuvenece la ficha abierta; cierra la sheet al caducar ---
    let sheetCerrada = false;
    sandbox.Fichas = { ...sandbox.Fichas, cierraVehiculo: () => { sheetCerrada = true; },
        vehiculoAbierto: () => true };
    E._vivos.get(bus.clave).visto = nowMs - 70000;   // > CADUCA 65 s
    E.barre(new Set(), []);
    assert(!E._vivos.has(bus.clave), 'bus escapado caduca aunque su ficha esté abierta');
    assert(sheetCerrada, 'la sheet del vehículo escapado se cierra');
    console.log('ok barre no rejuvenece ficha abierta');

    // --- contador: solo carga/cero/fallo, se retira al pintar ---
    E._vivos.set('x', { marker: markerAbierto, datos: bus, visto: nowMs });
    E.pintaContador('pintado');
    assert.strictEqual(contadorEl.className, '', 'con vehículos pintados el contador se retira');
    E._vivos.clear();
    E.pintaContador('cero');
    assert(contadorEl.className.includes('on')
        && contadorEl.txt.textContent === 'Sin vehículos en esta zona ahora',
        'cero vehículos: texto honesto traducido');
    E.pintaContador('fallo');
    assert(contadorEl.txt.textContent === 'Una fuente en directo no responde',
        'fallo de fuente distinto de vacío');
    E.pintaContador('carga');
    assert(contadorEl.txt.textContent === 'Buscando vehículos en directo…', 'carga declarada');
    console.log('ok contador carga/cero/fallo y retirada');

    // --- pegaAlTrazado: caché de pts invalidada por redlista ---
    capasRed = 0;
    const p1 = E.pegaAlTrazado([41.385, 2.171], '47', 'bus');
    const tras1 = capasRed;
    E.pegaAlTrazado([41.386, 2.171], '47', 'bus');
    assert.strictEqual(capasRed, tras1, 'segunda pega usa la caché, no recorre la red');
    assert(Math.abs(p1[1] - 2.17) < 1e-9, 'pegado sobre el trazado');
    listeners.redlista();
    E.pegaAlTrazado([41.385, 2.171], '47', 'bus');
    assert(capasRed > tras1, 'redlista invalida la caché de trazados');
    console.log('ok cache pegaAlTrazado + redlista');

    // --- Renfe degradado: icono sin pulse ni retraso ---
    const degradado = V.icono({ red: 'renfe', linea: 'R16', destino: 'Tortosa',
        retraso: 4, degradado: true, parado: '' });
    assert(degradado.html.includes('veh-obsoleto'), 'degradado sin pulse (veh-obsoleto)');
    assert(!degradado.html.includes('+4'), 'degradado no presume de retraso exacto');
    const sano = V.icono({ red: 'renfe', linea: 'R16', destino: 'Tortosa',
        retraso: 4, parado: '' });
    assert(sano.html.includes('+4') && !sano.html.includes('veh-obsoleto'),
        'sano conserva retraso y pulse');
    console.log('ok Renfe degradado icono');

    // --- FGC huella congelada -> obsoleto ---
    const f1 = await V.deFgc();
    assert(f1.length === 1 && !f1[0].obsoleto, 'FGC fresco no obsoleto');
    nowMs += 101000;
    const f2 = await V.deFgc();
    assert.strictEqual(f2[0].obsoleto, true, 'payload FGC idéntico 101 s: obsoleto');
    assert(f2[0].datoHora && f2[0].datoHora <= nowMs - 100000, 'edad real de la huella');
    console.log('ok FGC huella congelada');

    // --- icono capa plano visible + diseño/accesibilidad (invariantes) ---
    const idx = rd('index.html'), css = rd('styles.css');
    assert(idx.includes('capa-transporte') && idx.includes('data-capa="transporte"'),
        'icono plano presente');
    // El icono se redibujó: los tres planos ya no llevan fill-opacity en el
    // CSS, llevan su propia opacidad en el SVG. Lo que importa sigue siendo
    // que el plano se vea con capas, no el nombre de la propiedad.
    const grupo = (idx.match(/<g class="capa-ico capa-transporte">([\s\S]*?)<\/g>/) || [])[1] || '';
    assert((grupo.match(/<path/g) || []).length >= 2 && /opacity="\./.test(grupo),
        'plano con relleno visible y en capas');
    assert(app.includes("'🚇 Plano de transporte'") && app.includes("setAttribute('aria-label'"),
        'botón capa anuncia la capa actual');
    // El 112px fijo se repartió: 58 de la franja de filtros de la izquierda
    // y lo que ocupe el raíl derecho, que ya se reserva con «right».
    assert(css.includes('width: min(calc(100vw - 58px - var(--carril-dreta)), 340px)'),
        'panel de parada en móvil sin pisar el raíl izquierdo ni el derecho');
    assert(css.includes('--text-faint: #5f6b7a') && css.includes('--text-faint: #98a2b3'),
        'contraste AA claro/oscuro');
    assert(!css.includes('padding: 10px 58px 16px 14px'), 'ficha sin canalón 58px');
    assert(!rd('fichas.js').includes('vehiculo-sheet-asa'), 'sin asa falsa');
    assert(css.includes('.map-hint-pill.fuera') && app.includes('retiraHint'),
        'hint pill bajo cabecera y se retira');
    assert(app.includes("setAttribute('aria-live', 'polite')"), 'toast aria-live');
    assert(rd('paradas.js').includes('keyboard: false')
        && rd('vehicles.js').includes('keyboard: false')
        && rd('estimados.js').includes('keyboard: false'), 'marcadores keyboard:false');
    assert(rd('intro.js').includes("e.key !== 'Enter'"), 'intro solo Enter/Espacio/Escape');
    assert(!app.includes('<div class="bus-next">'), 'fuera d.next duplicado en tarjeta');
    assert(idx.includes('>v252<') && idx.includes('?v=252')
        && rd('sw.js').includes('transport-bcn-v252')
        && rd('intro.js').includes('somhi_intro_v252'), 'v217 coherente index/sw/intro');
    // --- raíl derecho: orden, aire, consistencia, sin tapar paneles ---
    // v231: el raíl adelgaza. La lupa se fue porque «On vas?» hace su trabajo
    // desde la cabecera, y la casa se mudó dentro de ese buscador; el zoom se
    // fue a su esquina en v229. Queda lo que solo se puede hacer en el mapa.
    // El botón de recentrar el viaje ya no está en el raíl (el seguimiento
    // lo lleva el propio guiado), así que quedan tres y en este orden.
    assert(!idx.includes('id="tripRecenter"'), 'sin botón de recentrar suelto en el raíl');
    const ordenRail = ['map-fab gps', 'map-fab capas-mapa', 'map-fab ar'].map(x => idx.indexOf(x));
    assert(ordenRail.every((v, i) => v >= 0 && (i === 0 || v > ordenRail[i - 1])),
        'orden raíl: GPS, capas, AR');
    assert(!idx.includes('map-fab lupa') && !idx.includes('id="homeFab"'),
        'v231: ni lupa ni casa en el raíl');
    assert(idx.includes('id="topGo"') && idx.includes('class="home-btn" id="homeBtn"'),
        'v231: «On vas?» en la cabecera y la casa dentro del buscador');
    // El raíl adelgazó en v229/v231: los botones pasaron de 44 a 40 px de
    // lado. Lo que se vigila es que sigan midiendo TODOS lo mismo y con un
    // paso regular, no el número concreto.
    assert(css.includes('--rail-paso: 50px'), 'paso regular del raíl');
    assert(/\.map-fab, #tripRecenter \{\s*\n\s*min-width: (\d+)px; min-height: \1px;/.test(css),
        'todos los botones del raíl, del mismo lado');
    assert(css.includes('body.vehiculo-sheet-abierta .map-fab')
        && css.includes('body.coger-abierta .map-fab'),
        'raíl se aparta con sheet abierta: no tapa paneles');
    // --- pastilla sin GPS: sin Recalcular, pequeña, una línea ---
    assert(css.includes('.trip-alert.sin-gps .trip-alert-recalcula { display: none !important; }'),
        'sin GPS: fuera botón Recalcular');
    assert(css.includes('font-size: clamp(10px, 3vw, 12px)')
        && css.includes('.trip-alert.sin-gps #tripAlertText { white-space: nowrap; }'),
        'pastilla pequeña, texto en una sola línea');
    assert(app.includes("showTripAlert(t('Sin señal GPS: posición estimada según el horario'), true)")
        && app.includes('if (veniaSinGps) hideTripAlert();'),
        'recalcula automático al recuperar GPS, sin botón');
    console.log('ok raíl derecho + pastilla sin GPS');
    console.log('ok plano/diseño/accesibilidad/v217');
    console.log('test_v216 OK');
})().catch(e => { console.error(e); process.exit(1); });
