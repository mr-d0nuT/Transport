#!/usr/bin/env node
'use strict';
/* v171 emergencia: arranque tipo navegador con TABLA real compilada,
   vivo caído, tmbSchedArrivals vacío y geometría pintada registrada pero
   proyectando lejos (la regresión c8d15c6) => deben pintar vehículos ≈. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = global;
global.addEventListener = () => {};
const txtEl = { textContent: '' };
const estadoEl = { id: '', className: '', innerHTML: '', setAttribute() {}, querySelector: () => txtEl };
global.document = { hidden: false, addEventListener() {}, body: { appendChild() {} }, createElement: () => estadoEl };
global.localStorage = { getItem: () => '{"corrupto":true}', setItem() {} };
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
const bounds = { contains: ([la, lo]) => la > 41.35 && la < 41.43 && lo > 2.12 && lo < 2.22,
    pad() { return this; }, getNorth: () => 41.43, getSouth: () => 41.35,
    getEast: () => 2.22, getWest: () => 2.12, getCenter: () => ({ lat: 41.39, lng: 2.17 }) };
global.map = { getZoom: () => 14, getBounds: () => bounds, on() {}, latLngToContainerPoint: () => ({ x: 0, y: 0 }), containerPointToLatLng: p => p };
window.map = global.map;
global.Capas = { on: () => true, lineaOn: () => true };
global.RELAY = 'https://rele.test';
global.TMB_AUTH = 'x=1';
global.busColor = () => '#DA291C';
global.t = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s;
// ensure* rotos como en navegador; la carga debe ir directa al compilado
global.ensureTmbLines = async () => null;
global.ensureTmbStops = async () => [];
global.ensureAmbLines = async () => null;
global.ensureAmbStops = async () => [];
global.getMetroStations = async () => [];
global.ambLiveStop = async () => null;
global.tmbSchedArrivals = async () => []; // la garantía v170 no pintó por aquí
global.fetch = async url => {
    const u = String(url);
    const m = u.match(/\.\/(tmb-sched|amb-bus)\/([\w-]+\.json)/);
    if (m) {
        try {
            const data = JSON.parse(fs.readFileSync(path.join(ROOT, m[1], m[2]), 'utf8'));
            return { ok: true, json: async () => data };
        } catch { return { ok: false, json: async () => null }; }
    }
    return { ok: false, json: async () => null }; // vivo caído
};
global.Red = { cargaBus: async () => 1, cargaMetro: async () => 1, desvioPx: () => 0 };
eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
// Geometría pintada registrada pero inútil/lejos: antes v171 => 0 vehículos
window.Linea.tiene = () => true;
window.Linea.proyecta = () => null;
eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));
setTimeout(() => {
    assert(markers.length >= 3, 'Barcelona sin vehículos ≈ con TABLA real: ' + markers.length + ' indicador=' + txtEl.textContent);
    assert(markers.some(m => /≈/.test(m.opt.icon.html)), 'pastillas sin ≈');
    console.log('✓ v171 arranque real compilado: ' + markers.length + ' vehículos, indicador «' + txtEl.textContent + '»');
    process.exit(0);
}, 4000);
