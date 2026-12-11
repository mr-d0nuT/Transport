'use strict';
// v169: al abrir, vehículos en vivo visibles sin tocar nada.
// Arranque limpio y arranque con estado persistido vacío/corrupto
// (todas las capas apagadas y todas las líneas ocultas) deben dar
// renfe/fgc/metro/bus/amb encendidos y sin filtro de líneas.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'capas.js'), 'utf8');

function arranca(guardado) {
    const datos = { ...guardado };
    const window = {
        addEventListener() {},
        dispatchEvent() {},
    };
    const sandbox = {
        window,
        document: { querySelector: () => null, body: {} },
        localStorage: {
            getItem: k => (k in datos ? datos[k] : null),
            setItem: (k, v) => { datos[k] = String(v); },
        },
        setInterval: () => 0,
        clearInterval() {},
        setTimeout,
        clearTimeout,
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        console,
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox);
    return window.Capas;
}

const VIVOS = ['renfe', 'fgc', 'metro', 'bus', 'amb'];

// 1) Arranque limpio: todo en vivo encendido, sin filtro.
let capas = arranca({});
VIVOS.forEach(m => assert.strictEqual(capas.on(m), true, `limpio: ${m} encendido`));
assert.strictEqual(capas.lineaOn('bus', 'V15'), true, 'limpio: V15 visible');
assert.strictEqual(capas.lineaOn('metro', 'L1'), true, 'limpio: L1 visible');
assert.strictEqual(capas.filtrando('bus'), false, 'limpio: sin filtro bus');

// 2) Estado persistido vacío: todo apagado y todas las líneas ocultas.
const todoOculto = {
    renfe: ['R1', 'R2', 'R3', 'R4'], fgc: ['S1', 'S2'], metro: ['L1', 'L2', 'L3'],
    bus: ['V15', 'H12', '7', '67'], amb: ['L77', 'N14'],
};
capas = arranca({
    somhi_capas_v2: JSON.stringify({ renfe: false, fgc: false, metro: false, bus: false, amb: false, tram: false, nap: false }),
    somhi_lineas_v2: JSON.stringify(todoOculto),
});
VIVOS.forEach(m => assert.strictEqual(capas.on(m), true, `persistido vacío: ${m} vuelve encendido`));
assert.strictEqual(capas.lineaOn('bus', 'V15'), true, 'persistido vacío: V15 vuelve');
assert.strictEqual(capas.lineaOn('metro', 'L1'), true, 'persistido vacío: L1 vuelve');
assert.strictEqual(capas.lineaOn('renfe', 'R1'), true, 'persistido vacío: R1 vuelve');
VIVOS.forEach(m => assert.strictEqual(capas.filtrando(m), false, `persistido vacío: sin filtro ${m}`));

// 3) Estado corrupto (JSON roto): tampoco deja la app sin vehículos.
capas = arranca({ somhi_capas_v2: '{roto', somhi_lineas_v2: '###' });
VIVOS.forEach(m => assert.strictEqual(capas.on(m), true, `corrupto: ${m} encendido`));

// 4) Apagar en la sesión sí funciona (y solo en la sesión).
capas.set('bus', false);
assert.strictEqual(capas.on('bus'), false, 'en sesión: apagar bus funciona');
capas.setLinea('metro', 'L1', false);
assert.strictEqual(capas.lineaOn('metro', 'L1'), false, 'en sesión: ocultar L1 funciona');

console.log('✓ v169: arranque con vehículos en vivo visibles (limpio, persistido vacío y corrupto)');
