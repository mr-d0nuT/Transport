#!/usr/bin/env node
'use strict';
/* Bugs graves, capa mapa/filtros/geometría/AR (v246):
   1. La AR no atrapa: salida por encima del fallback y cierre que esconde
      primero aunque la limpieza reviente. Solo se abre desde su icono.
   2. CAT verde y ES azul otra vez; CAT con trazas (discontinuas: el dato
      no trae shapes) y recorrido; NAP filtrable por modo.
   3. Apagado = apagado: modo desconocido no cuenta como encendido y el
      NAP no resucita.
   4. Vehículos: proyección a su línea, índices que no cruzan registros,
      estimado sin geometría degradado en parada, no en recta.
   5. Sin geometría real, discontinuo; clave de geometría con ámbito
      (las C1 de España no colisionan). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const Linea = require('../linea.js');
global.window = global;
window.SobreLinea = Linea;
const Viaje = require('../viaje.js');

function almacen(inicial) {
    const d = { ...(inicial || {}) };
    return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); },
             removeItem: k => { delete d[k]; }, _d: d };
}
function cargaCapas(guardado) {
    const oyentes = {};
    const sandbox = {
        console, setInterval: () => 0, clearInterval: () => {}, setTimeout, clearTimeout,
        localStorage: almacen(guardado),
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        document: { body: { dataset: {} }, querySelector: () => null, querySelectorAll: () => [] },
        window: { addEventListener: (e, fn) => { (oyentes[e] = oyentes[e] || []).push(fn); },
                  dispatchEvent: () => true },
        fetch: () => Promise.reject(new Error('sin red')),
    };
    sandbox.window.window = sandbox.window;
    vm.createContext(sandbox);
    vm.runInContext(rd('capas.js'), sandbox);
    return sandbox.window.Capas;
}

// --- 1. AR -----------------------------------------------------------------
const css = rd('styles.css'), app = rd('app.js');
const zDe = sel => {
    const i = css.indexOf(sel + ' {');
    const m = css.slice(i, i + 500).match(/z-index:\s*(\d+)/);
    return m ? Number(m[1]) : null;
};
assert.ok(zDe('.ar-topbar') > zDe('.ar-fallback'), 'la barra de salida tapa al fallback, no al revés');
assert.ok(zDe('.ar-topbar') > 3000, 'y también a las etiquetas AR enfocadas (z 3000)');
assert.ok(app.includes("if (e.key === 'Escape' && arState.open) closeAR()"), 'Escape sale');
assert.strictEqual((app.match(/openAR\(\)/g) || []).length, 1, 'openAR solo se define: ningún sensor la llama');
assert.ok((rd('index.html').match(/onclick="openAR\(\)"/g) || []).length >= 1, 'se abre desde su icono');

// Cierre de verdad, con la limpieza reventando: el overlay se esconde igual.
{
    const ini = app.indexOf('        function closeAR() {');
    const fin = app.indexOf('/* --- HUD A LA CARRERA', ini);
    const overlay = { style: { display: 'block' } };
    const sandbox = {
        console, clearInterval: () => {}, cancelAnimationFrame: () => { throw new Error('raf'); },
        navigator: {}, // sin geolocation: clearWatch reventaría
        window: { removeEventListener: () => { throw new Error('orient'); } },
        document: {
            body: { classList: { remove: () => {} } },
            getElementById: id => id === 'arOverlay' ? overlay : { style: {}, innerHTML: '' },
        },
        arState: { open: true, gen: 1, raf: 5, timer: 1, orientHandler: () => {}, watchId: 9,
                   stream: { getTracks: () => { throw new Error('cam'); } },
                   labels: new Map([['x', { remove: () => { throw new Error('el'); } }]]),
                   previoFoco: { focus: () => { throw new Error('foco'); } } },
    };
    vm.createContext(sandbox);
    vm.runInContext(app.slice(ini, fin) + '\ncloseAR();', sandbox);
    assert.strictEqual(overlay.style.display, 'none', 'salir esconde la AR aunque todo lo demás falle');
    assert.strictEqual(sandbox.arState.open, false);
}

// --- 2/3. CAT/ES, desconocido apagado, sin resurrección --------------------
{
    const c = cargaCapas({});
    assert.strictEqual(c.on('altres'), true, 'CAT existe y arranca encendido');
    assert.strictEqual(c.on('nap'), true, 'ES existe y arranca encendido');
    assert.strictEqual(c.on('inventado'), false, 'modo desconocido = apagado');
    assert.strictEqual(c.on(null), false, 'sin modo = apagado');
    c.set('nap', false);
    assert.strictEqual(c.on('nap'), false, 'ES apagado');
    assert.strictEqual(c.on('altres'), true, 'apagar ES no toca CAT');
    const capasSrc = rd('capas.js');
    assert.ok(/id: 'altres'.*sigla: 'CAT', color: '#12b76a'/.test(capasSrc), 'CAT verde con sigla');
    assert.ok(/id: 'nap'.*sigla: 'ES', color: '#3b82f6'/.test(capasSrc), 'ES azul con sigla');
    assert.ok(capasSrc.includes("nap: 'nap'"), 'parada nap es de ES, no de CAT');
    // Guardado con ES apagado y CAT encendido: ningún OR lo resucita.
    const g = cargaCapas({ somhi_capas_v2: JSON.stringify({ altres: true, nap: false }) });
    assert.strictEqual(g.on('nap'), false, 'ES apagado persiste aunque CAT siga');
    assert.strictEqual(g.on('altres'), true);
    // Guardado v223 (botón único apagado, sin nap): ese apagado era de los dos.
    const v223 = cargaCapas({ somhi_capas_v2: JSON.stringify({ altres: false }) });
    assert.strictEqual(v223.on('nap'), false, 'el apagado del botón fundido no resucita ES');
    // Solo Renfe: todo lo demás apagado sigue apagado.
    ['fgc', 'metro', 'bus', 'amb', 'tram', 'altres', 'nap'].forEach(m => c.set(m, false));
    assert.strictEqual(c.on('renfe'), true);
    ['fgc', 'metro', 'bus', 'amb', 'tram', 'altres', 'nap', 'raro'].forEach(m =>
        assert.strictEqual(c.on(m), false, 'solo Renfe: ' + m + ' apagado'));
    assert.ok(!rd('paradas.js').includes("nap: 'altres'") && !rd('nap.js').includes("on('altres')"),
        'ningún renombrado a medias deja el NAP colgando de CAT');
    assert.ok(rd('paradas.js').includes("activo('nap') && window.Nap"), 'las celdas NAP solo con ES');
}

// NAP filtrable por modo con el route_type compilado.
{
    const sandbox = {
        console, setInterval: () => 0, localStorage: almacen({}),
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        window: { dispatchEvent: () => true, addEventListener: () => {} },
        fetch: () => Promise.reject(new Error('sin red')),
    };
    vm.createContext(sandbox);
    vm.runInContext(rd('nap.js'), sandbox);
    const N = sandbox.window.Nap;
    const tren = { modos: ['2'], modoIcono: 'train' }, metro = { modos: ['1'] },
          tram = { modos: ['900'] }, bus = { modos: ['3'] }, mixta = { modos: ['2', '3'] };
    assert.strictEqual(JSON.stringify(N.categoriasDe(tren)), '["tren"]');
    assert.strictEqual(JSON.stringify(N.categoriasDe(tram)), '["tram"]');
    N.setModo('bus', false);
    assert.strictEqual(N.modoVisible(bus), false, 'bus NAP apagado');
    assert.strictEqual(N.modoVisible(tren), true, 'el tren NAP sigue');
    assert.strictEqual(N.modoVisible(mixta), true, 'mixta visible por su tren');
    N.setModo('tren', false);
    assert.strictEqual(N.modoVisible(mixta), false, 'mixta fuera con sus dos modos apagados');
    assert.strictEqual(N.modoVisible(metro), true);
}

// --- 4/5. Geometría con ámbito, índices, proyección ------------------------
{
    const reg = Linea.creaRegistro();
    const madrid = [[40.40, -3.70], [40.42, -3.68], [40.44, -3.66]];
    const asturias = [[43.36, -5.85], [43.38, -5.83], [43.40, -5.81]];
    reg.registra('renfe', 'C1', madrid, 0, 'es-10');
    reg.registra('renfe', 'C1', asturias, 0, 'es-20');
    assert.strictEqual(reg.cuantas, 2, 'dos C1, dos registros: no colisionan');
    const p = reg.proyecta('renfe', 'C1', 40.421, -3.679, 250);
    assert.ok(p && Math.abs(p.lat - 40.42) < 0.01, 'sin ámbito gana la C1 cercana, no la de otra ciudad');
    assert.strictEqual(p.llave, 'renfe:es-10:C1');
    assert.strictEqual(reg.proyecta('renfe', 'C1', 40.421, -3.679, 250, 'es-20'), null,
        'con ámbito no se proyecta sobre la ciudad equivocada');
    // Índices de otro registro: camino entre proyecciones de líneas
    // distintas es null, nunca un camino indexando la línea equivocada.
    reg.registra('renfe', 'R1', [[41.30, 2.00], [41.32, 2.02]], 0);
    reg.registra('renfe', 'R1', [[41.32, 2.02], [41.34, 2.04]], 0);
    reg.registra('renfe', 'R2', [[41.30, 2.10], [41.32, 2.12]], 0);
    reg.registra('renfe', 'R2', [[41.32, 2.12], [41.34, 2.14]], 0);
    const a = reg.proyecta('renfe', 'R1', 41.301, 2.001, 250);
    const b = reg.proyecta('renfe', 'R2', 41.339, 2.139, 250);
    assert.strictEqual(reg.camino('renfe', 'R1', a, b), null, 'índices de otra línea no hacen camino');
    const c = reg.proyecta('renfe', 'R1', 41.339, 2.039, 250);
    assert.ok(reg.camino('renfe', 'R1', a, c), 'misma línea sí hace camino por la vía');
    // GPS lejos de la vía: null (quien pinta deja el GPS real, no lo esconde).
    assert.strictEqual(reg.proyecta('renfe', 'R1', 41.50, 2.30, 250), null);
    assert.ok(rd('vehicles.js').includes('(!camino && distIcono > 120)'),
        'sin camino no se interpola en recta hasta 6 km: encaja en la lectura');
}

// Estimado sin geometría: en su última parada, visible, no campo a través.
{
    const sandbox = {
        console, setInterval: () => 0, clearInterval: () => {},
        document: { hidden: false, addEventListener: () => {} },
        window: { Red: { capa: { getLayers: () => [], eachLayer: () => {} } }, addEventListener: () => {} },
    };
    vm.createContext(sandbox);
    vm.runInContext(rd('estimados.js'), sandbox);
    const E = sandbox.window.Estimados._test;
    const tabla = E.indexa({ r: [['X1', 'Fin', ['A', 'B'], [4]]] },
        [['A', 'A', 41.40, 2.10], ['B', 'B', 41.44, 2.16]]);
    const r = tabla.rec.get('X1|Fin');
    assert.strictEqual(JSON.stringify(E.puntoDe(tabla.par, r, 0.5, 'X1', 'bus')), '[41.4,2.1]',
        'sin geometría, degradado en parada: ni recta ni vacío');
}

// Traza v234 declarada y sin trazado marcado.
{
    Linea.registra('bus', 'U9', [[41.400, 2.170], [41.396, 2.170], [41.396, 2.178], [41.400, 2.178]], 0);
    const nodes = [{ name: 'A', lat: 41.400, lon: 2.170 }, { name: 'B', lat: 41.400, lon: 2.178 }];
    const it = Viaje.itinerarioDirecto({ linea: 'U9', mode: 'bus', nodes, desde: 0, hasta: 1 });
    assert.strictEqual(it.legs[0]._real, true, 'traza real declarada: ensureLegGeometry no la reemplaza');
    assert.strictEqual(it.legs[0]._sinTrazado, false);
    const sin = Viaje.itinerarioDirecto({ linea: 'NOPE', mode: 'cat', nodes, desde: 0, hasta: 1 });
    assert.strictEqual(sin.legs[0]._sinTrazado, true, 'sin geometría: marcado para discontinuo');
    assert.ok(app.includes("l._pts.length > 1 && l._real"), 'la traza buena no se reemplaza');
    assert.ok(app.includes('tripSinLayer') && app.includes('segSin'), 'la guía separa lo sin trazado');
    assert.ok(app.includes("d.itin.mode === 'cat'") && app.includes('async function catItinerary'),
        'el recorrido CAT existe');
    assert.ok(app.includes('_sinCoordenadas'), 'pata sin coordenadas: no se inventa un sitio');
}

// Trazas CAT de verdad (network.js con Leaflet simulado): discontinuas,
// sin registrarse como geometría real, y fuera al apagar CAT.
(async () => {
    const capas = [];
    class Capa {
        constructor() { this.l = new Set(); }
        addTo() { return this; } addLayer(x) { this.l.add(x); return this; }
        removeLayer(x) { this.l.delete(x); return this; } hasLayer(x) { return this.l.has(x); }
        eachLayer(fn) { [...this.l].forEach(fn); } getLayers() { return [...this.l]; }
    }
    let catOn = true;
    const bounds = { getSouth: () => 41.3, getNorth: () => 41.5, getWest: () => 1.9, getEast: () => 2.3,
                     getCenter: () => ({ lat: 41.4, lng: 2.1 }) };
    const sandbox = {
        console, setInterval: () => 0, clearInterval: () => {}, setTimeout,
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        document: { hidden: false },
        fetch: () => Promise.reject(new Error('sin red')),
        ensureCatLines: async () => ({ r: [['L99', 'Poble', ['S1', 'S2', 'S3'], [5, 5]],
                                           ['LEJOS', 'Lluny', ['S9', 'S8'], [5]]],
                                       c: { L99: ['12B76A', 'FFFFFF'] } }),
        ensureCatStops: async () => [['S1', 'A', 41.35, 2.0], ['S2', 'B', 41.40, 2.1],
                                     ['S3', 'C', 41.45, 2.2], ['S9', 'X', 42.8, 0.2], ['S8', 'Y', 42.85, 0.25]],
        L: {
            layerGroup: () => { const c = new Capa(); capas.push(c); return c; },
            polyline: (pts, opts) => ({ pts, options: opts, bindTooltip() { return this; },
                addTo(c) { c.addLayer(this); return this; }, setStyle(o) { Object.assign(this.options, o); } }),
            svg: () => ({}),
        },
        window: {
            addEventListener: () => {}, dispatchEvent: () => true,
            SobreLinea: Linea.creaRegistro(),
            Capas: { on: m => m === 'altres' ? catOn : m !== 'bus', lineaOn: () => true, verTransportes: () => true },
            map: { getZoom: () => 14, getBounds: () => bounds, on: () => {},
                   hasLayer: () => true },
        },
    };
    sandbox.window.L = sandbox.L;
    vm.createContext(sandbox);
    vm.runInContext(rd('network.js'), sandbox);
    const n = await sandbox.window.Red.cargaCat();
    assert.strictEqual(n, 1, 'solo el patrón CAT de la vista');
    const vias = [...capas[0].l].filter(l => l._cat && l.options.color !== '#000');
    assert.ok(vias.length >= 1 && vias.every(l => l.options.dashArray === '3,9' && l._sinTrazado),
        'traza CAT discontinua y declarada sin trazado');
    assert.strictEqual(sandbox.window.SobreLinea.tiene('altres', 'L99'), false,
        'paradas unidas no se registran como geometría real');
    catOn = false;
    sandbox.window.Red.aplicaCapas();
    assert.strictEqual([...capas[0].l].filter(l => l._cat).length, 0, 'CAT apagado: ni una traza');
    console.log('test_graves_mapa: todo en verde');
})().catch(e => { console.error(e); process.exit(1); });
