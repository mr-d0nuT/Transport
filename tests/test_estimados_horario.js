#!/usr/bin/env node
'use strict';
/* v170: sondas en vivo caídas (relé y directo null) => vehículos desde el
   horario compilado marcados ≈, indicador con diagnóstico, nunca vacío. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = global;
global.addEventListener = () => {};
const txtEl = { textContent: '' };
const estadoEl = { id: '', className: '', innerHTML: '', setAttribute() {}, querySelector: () => txtEl };
global.document = { hidden: false, addEventListener() {}, body: { appendChild() {} }, createElement: () => estadoEl };
global.localStorage = { getItem: () => null, setItem() {} };
const markers = [];
global.L = {
    marker(pos, opt) {
        const m = { pos, opt, el: { style: {}, classList: { toggle() {} }, querySelector: () => null },
            bindPopup() { return this; }, on() { return this; },
            addTo() { markers.push(this); return this; },
            getLatLng() { return { lat: this.pos[0], lng: this.pos[1] }; },
            setLatLng(p) { this.pos = p; }, setIcon() {}, setPopupContent() {},
            getElement() { return this.el; }, isPopupOpen: () => false };
        return m;
    },
    divIcon: o => o,
    layerGroup: () => ({ addTo() { return this; }, removeLayer() {} })
};
const bounds = { contains: ([la, lo]) => la > 41.3 && la < 41.5 && lo > 2.05 && lo < 2.3,
    pad() { return this; }, getNorth: () => 41.5, getSouth: () => 41.3,
    getEast: () => 2.3, getWest: () => 2.05, getCenter: () => ({ lat: 41.39, lng: 2.17 }) };
global.map = { getZoom: () => 14, getBounds: () => bounds, on() {} };
window.map = global.map;
global.Capas = { on: id => id === 'bus', lineaOn: () => true };
global.RELAY = 'https://rele.test';
global.TMB_AUTH = 'x=1';
global.busColor = () => '#DA291C';
global.t = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s;
const stops = [];
for (let i = 0; i < 6; i++) stops.push([String(100 + i), 'Parada ' + i, 41.38 + i * 0.01, 2.15 + i * 0.01, '', ['67']]);
const lines = { r: [['67', 'Cornellà', stops.map(s => s[0]), [2, 2, 2, 2, 2]]] };
global.ensureTmbLines = async () => lines;
// La trampa de v169: ensure* devuelve [] en el segundo uso
let llamadas = 0;
global.ensureTmbStops = async () => (++llamadas === 1 ? stops : []);
global.ensureAmbLines = async () => null;
global.ensureAmbStops = async () => [];
global.getMetroStations = async () => [];
global.ambLiveStop = async () => null;
global.tmbSchedArrivals = async () => [{ line: '67', dest: 'Cornellà', arriveAt: Date.now() + 4 * 60000, mins: 4 }];
global.fetch = async () => ({ ok: false, json: async () => null }); // relé y directo caídos
global.Red = { cargaBus: async () => 0, cargaMetro: async () => 0, desvioPx: () => 0 };
eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));
setTimeout(() => {
    assert(markers.length >= 1, 'sin vehículos de horario con sondas caídas');
    assert(/≈/.test(markers[0].opt.icon.html), 'pastilla sin marca ≈: ' + markers[0].opt.icon.html);
    assert(/Según horario/.test(txtEl.textContent), 'indicador sin horario: ' + txtEl.textContent);
    assert(/iTransit/.test(txtEl.textContent), 'indicador sin diagnóstico: ' + txtEl.textContent);
    console.log('✓ estimados horario: ' + markers.length + ' vehículo(s) ≈, indicador «' + txtEl.textContent + '»');
    process.exit(0);
}, 2500);
