#!/usr/bin/env node
'use strict';
/* Con las sondas en vivo caídas NO se inventa ni un vehículo.
   -----------------------------------------------------------------------
   Este fichero vigilaba lo contrario: en v169-v170 los buses se pintaban
   igualmente con el horario compilado y una pastilla «≈». v172 («restaura
   vehículos originales») deshizo aquello a propósito: un icono moviéndose
   por la Diagonal que en realidad nadie ha visto es un invento, y aquí los
   datos o son de verdad o no están. El horario sigue estando donde sí
   procede, en la ficha de la parada, que dice que es horario.

   Así que lo que se comprueba ahora es la regla, no la función retirada:
   si iTransit no contesta, el mapa se queda sin vehículos y el indicador
   lo dice en vez de disimular. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = global;
// El navegador los trae: estimados.js desliza los vehículos frame a
// frame con ellos desde v173. Sin esto el módulo revienta aquí y el
// test culpa a la app de algo que solo le falta al escenario.
// classList de verdad (antes solo tenía toggle y el módulo ya usa
// add/remove/contains): un escenario que miente hace que el test acuse
// a la app de un fallo que es del escenario.
const listaClases = () => {
    const s = new Set();
    return {
        add: (...c) => c.forEach(x => s.add(x)),
        remove: (...c) => c.forEach(x => s.delete(x)),
        contains: c => s.has(c),
        toggle: (c, v) => { const q = v === undefined ? !s.has(c) : !!v; if (q) s.add(c); else s.delete(c); return q; }
    };
};
global.requestAnimationFrame = fn => setTimeout(() => fn(Date.now()), 16);
global.cancelAnimationFrame = id => clearTimeout(id);
global.addEventListener = () => {};
const txtEl = { textContent: '' };
const estadoEl = { id: '', className: '', innerHTML: '', setAttribute() {}, querySelector: () => txtEl };
// getElementById: el indicador «en vivo» se reaprovecha si ya existe
// (estimados.js), y sin esto la llamada rompía dentro de su try y el
// contador se quedaba mudo para siempre.
global.document = { hidden: false, addEventListener() {}, getElementById: () => null,
    body: { appendChild() {} }, createElement: () => estadoEl };
global.localStorage = { getItem: () => null, setItem() {} };
const markers = [];
global.L = {
    marker(pos, opt) {
        const m = { pos, opt, el: { style: {}, classList: listaClases(), querySelector: () => null },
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
global.fetch = async () => ({ ok: false, json: async () => null }); // relé y directo caídos
global.Red = { cargaBus: async () => 0, cargaMetro: async () => 0, desvioPx: () => 0 };
eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));
setTimeout(() => {
    assert(markers.length === 0,
        'con las sondas caídas no se pinta ningún vehículo, y hay ' + markers.length);
    assert(/Una fuente en directo no responde/.test(txtEl.textContent),
        'el indicador debe decir que la fuente no responde, no: «' + txtEl.textContent + '»');
    assert(/\bmal\b/.test(estadoEl.className),
        'y decirlo en estado de error: «' + estadoEl.className + '»');
    console.log('✓ estimados sin sondas: 0 vehículos inventados, indicador «'
        + txtEl.textContent + '»');
    process.exit(0);
}, 2500);
