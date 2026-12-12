'use strict';
// v202: a bordo del R15 Josep pide (1) marca centrada siempre en la
// parte visible del mapa, (2) panel interior V15 al girar —la PWA
// estaba bloqueada en portrait en el manifest— y (3) sin GPS seguir
// estimando la posición sobre la línea hasta recuperar la real.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));

assert.strictEqual(manifest.orientation, 'any',
    'manifest sin bloqueo portrait: girar debe entrar en landscape');
assert(app.includes("matchMedia('(orientation: landscape)')") &&
       app.includes('mqHorizontal.addEventListener'),
    'listener de cambio de orientación');
assert(app.includes('pintaInterior();   // si ya abre en horizontal'),
    'repinta interior si abre ya en horizontal');
assert(html.includes('>v204<') && html.includes('app.js?v=204') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v204') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v204'),
    'v202 coherente');

// --- Centro visible + estimación: funciones reales de app.js ---
const desde = app.indexOf('function desplazamientoCentroVisible');
const hasta = app.indexOf('// --- 4. INICIO ---', desde);
assert(desde >= 0 && hasta > desde, 'trozo centrado visible');
let panToArgs = null;
const ctx = vm.createContext({
    console,
    window: { innerHeight: 800 },
    document: { getElementById: id => id === 'tripPanel'
        ? { style: {}, getBoundingClientRect: () => ({ height: 300, bottom: 380 }) }
        : { getBoundingClientRect: () => ({ height: 44, top: 736 }) } },
    activeTrip: { estado: { fase: 'bordo', legIdx: 0 } },
    map: {
        getContainer: () => ({ getBoundingClientRect: () => ({ height: 800, top: 80, bottom: 880 }) }),
        getZoom: () => 15,
        project: pt => ({ x: pt[1] * 1000, y: pt[0] * 1000 }),
        unproject: pt => [pt[1] / 1000, pt[0] / 1000],
        panTo: (c, o) => { panToArgs = [c, o]; }
    }
});
vm.runInContext(app.slice(desde, hasta), ctx);
// HUD arriba 300 (380-80), contador abajo 144 (880-736): centro
// visible desplazado (144-300)/2 = -78 px respecto al geométrico.
assert.strictEqual(ctx.desplazamientoCentroVisible(800, 300, 144), -78);
assert.strictEqual(ctx.desplazamientoCentroVisible(800, 0, 0), 0);
assert(ctx.aBordoAhora(), 'a bordo detectado');
assert(ctx.centraEnVisible([41.14, 1.40]), 'centra en visible');
assert(Math.abs(panToArgs[0][0] - (41.14 - 0.078)) < 1e-9,
    'centro del mapa corrige el HUD: la marca queda en el centro visible');
assert.strictEqual(panToArgs[0][1], 1.40, 'sin desplazamiento horizontal');

// --- Estimación sin GPS anclada al último fix ---
const d2 = app.indexOf('function alongSegunHorario');
const h2 = app.indexOf('function avanzaEstimadoSinGps', d2);
assert(d2 >= 0 && h2 > d2, 'trozo estimación');
const ctx2 = vm.createContext({ console });
vm.runInContext(app.slice(d2, h2), ctx2);
const t0 = Date.UTC(2026, 11, 12, 9, 5);   // salida Altafulla 10:05 CET
const paradas = [
    { along: 0, departure: t0 },
    { along: 7000, arrival: t0 + 7 * 60000 },          // Torredembarra
    { along: 14000, arrival: t0 + 17 * 60000 },        // Sant Vicenç
    { along: 80000, arrival: t0 + 98 * 60000 }         // França
];
const leg = { startTime: t0, endTime: t0 + 98 * 60000, duration: 98 * 60 };
// Último fix real en Torredembarra a su hora; 5 min sin GPS: avanza.
let est = ctx2.estimaAlongSinGps(leg, paradas,
    { t: t0 + 7 * 60000, along: 7000 }, t0 + 12 * 60000, 7000, 80000);
assert(est > 7000 && est < 14000, `estima entre paradas: ${est}`);
// Con retraso observado (fix 2 km por detrás del horario), lo conserva.
const estRetraso = ctx2.estimaAlongSinGps(leg, paradas,
    { t: t0 + 17 * 60000, along: 12000 }, t0 + 22 * 60000, 12000, 80000);
const estHorario = ctx2.estimaAlongSinGps(leg, paradas,
    { t: t0 + 17 * 60000, along: 14000 }, t0 + 22 * 60000, 14000, 80000);
assert(Math.abs((estHorario - estRetraso) - 2000) < 1, 'conserva el retraso');
// Nunca atrás ni más allá de la parada de bajada.
assert.strictEqual(ctx2.estimaAlongSinGps(leg, paradas,
    { t: t0 + 7 * 60000, along: 7000 }, t0 + 60000, 7000, 80000), 7000);
assert.strictEqual(ctx2.estimaAlongSinGps(leg, paradas,
    { t: t0 + 90 * 60000, along: 79000 }, t0 + 200 * 60000, 79000, 80000), 80000);
// Sin horas por parada: ritmo del tramo completo.
const sinHoras = paradas.map(p => ({ along: p.along }));
est = ctx2.estimaAlongSinGps(leg, sinHoras,
    { t: t0 + 49 * 60000, along: 40000 }, t0 + 59 * 60000, 40000, 80000);
assert(est > 40000 && est < 80000, `estima por ritmo del tramo: ${est}`);

assert(app.includes('setInterval(avanzaEstimadoSinGps, 2000)'), 'tick de estimación');
assert(app.includes('activeTrip.sueloAlong = along'), 'suelo anti-salto-atrás');
assert(app.includes('proj.along < activeTrip.sueloAlong'), 'GPS recuperado no salta atrás');
assert(app.includes("pintaMiPosicion(pt[0], pt[1], null, true)"), 'marca estimada honesta');
assert(app.includes('centraEnVisible(marcaPt)'), 'a bordo centra en visible con GPS');
assert(app.includes('centraEnVisible(pt);'), 'estimado también centrado');

console.log('✓ v202: centrado visible, interior al girar, estimación sin GPS');
