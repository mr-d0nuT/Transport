#!/usr/bin/env node
'use strict';
/* Conductual v163: una fuente que acepta y nunca contesta (fetch colgado
   que ignora el abort) no puede dejar el indicador «Cercant vehicles…»
   colgado: el plazo duro cierra con error honesto en segundos. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

global.window = global;
// El navegador los trae: estimados.js desliza los vehículos frame a
// frame con ellos desde v173. Sin esto el módulo revienta aquí y el
// test culpa a la app de algo que solo le falta al escenario.
global.requestAnimationFrame = fn => setTimeout(() => fn(Date.now()), 16);
global.cancelAnimationFrame = id => clearTimeout(id);
window.ESTIMADOS_PLAZO_MS = 1200; // plazo corto solo para el test
global.addEventListener = () => {};
global.dispatchEvent = () => {};
global.CustomEvent = class {};
const txtEl = { textContent: '' };
const estadoEl = { id: '', className: '', innerHTML: '', setAttribute() {},
    querySelector: () => txtEl };
// getElementById: el indicador «en vivo» se reaprovecha si ya existe
// (estimados.js), y sin esto la llamada rompía dentro de su try y el
// contador se quedaba mudo para siempre.
global.document = { hidden: false, addEventListener() {}, getElementById: () => null,
    body: { appendChild() {} }, createElement: () => estadoEl };
global.localStorage = { getItem: () => null, setItem() {} };
global.L = {
    marker: () => ({ bindPopup() { return this; }, on() { return this; },
        addTo() { return this; }, getElement: () => null, isPopupOpen: () => false }),
    divIcon: o => o,
    layerGroup: () => ({ addTo() { return this; }, removeLayer() {} })
};
const bounds = { contains: () => true, pad() { return this; },
    getNorth: () => 41.5, getSouth: () => 41.3, getEast: () => 2.3, getWest: () => 2.05,
    getCenter: () => ({ lat: 41.39, lng: 2.17 }) };
global.map = { getZoom: () => 14, getBounds: () => bounds, on() {} };
window.map = global.map;
global.Capas = { on: id => id === 'bus', lineaOn: () => true };
global.RELAY = 'https://rele.test';
global.TMB_AUTH = 'x=1';
global.t = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s;

const stops = [[String(100), 'Parada 0', 41.38, 2.15, '', ['67']],
               [String(101), 'Parada 1', 41.39, 2.16, '', ['67']]];
global.ensureTmbLines = async () => ({ r: [['67', 'Cornellà', ['100', '101'], [2]]] });
global.ensureTmbStops = async () => stops;
global.ensureAmbLines = async () => null;
global.ensureAmbStops = async () => [];
global.getMetroStations = async () => [];
global.ambLiveStop = async () => [];
global.Red = { cargaBus: () => new Promise(() => {}), // geometría colgada
               cargaMetro: async () => 0, desvioPx: () => 0 };
// Llegadas colgadas para siempre, ignorando la señal de aborto:
global.fetch = () => new Promise(() => {});

eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
const t0 = Date.now();
eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));

const vigila = setInterval(() => {
    if (/Una fuente en directo no responde/.test(txtEl.textContent)) {
        clearInterval(vigila);
        const dt = Date.now() - t0;
        assert(dt < 4000, 'el plazo duro tardó demasiado: ' + dt + ' ms');
        assert(/mal/.test(estadoEl.className), 'indicador en estado de error honesto');
        console.log('✓ estimados cuelgue: plazo duro cierra en ' + dt
            + ' ms con «' + txtEl.textContent + '», sin indicador colgado');
        process.exit(0);
    }
    if (Date.now() - t0 > 6000) {
        console.error('✗ indicador colgado >6 s: «' + txtEl.textContent + '»');
        process.exit(1);
    }
}, 100);
