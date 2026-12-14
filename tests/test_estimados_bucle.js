#!/usr/bin/env node
'use strict';
/* BUCLE v168: en navegador real el indicador se quedaba en «Arribades en
   directe» sin segundos ni contador. Causa: cada 'redlista' (incluido
   'bus-error' de la geometría que falla) durante el ciclo ponía
   `pendiente` y al acabar relanzaba otro ciclo al instante, tapando el
   contador para siempre. Aquí se dispara una tormenta de redlista y el
   indicador debe cerrar con contador y sin relanzar ciclos en cadena. */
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
const oyentes = {};
global.addEventListener = (tipo, fn) => { (oyentes[tipo] = oyentes[tipo] || []).push(fn); };
global.dispatchEvent = () => {};
global.CustomEvent = class { constructor(tipo, opt) { this.type = tipo; this.detail = opt && opt.detail; } };
const txtEl = { textContent: '' };
const estadoEl = { id: '', className: '', innerHTML: '', setAttribute() {},
    querySelector: () => txtEl };
// getElementById: el indicador «en vivo» se reaprovecha si ya existe
// (estimados.js), y sin esto la llamada rompía dentro de su try y el
// contador se quedaba mudo para siempre.
global.document = { hidden: false, addEventListener() {}, getElementById: () => null,
    body: { appendChild() {} }, createElement: () => estadoEl };
global.localStorage = { getItem: () => null, setItem() {} };

const markers = [];
global.L = {
    marker(pos, opt) {
        const m = { pos, opt, el: { style: {}, classList: listaClases(),
                querySelector: () => null },
            bindPopup() { return this; }, on() { return this; },
            addTo() { markers.push(this); return this; },
            getLatLng() { return { lat: this.pos[0], lng: this.pos[1] }; },
            setLatLng(p) { this.pos = p; }, setIcon() {}, setPopupContent() {},
            getElement() { return this.el; }, isPopupOpen: () => false };
        return m;
    },
    divIcon: o => o,
    layerGroup: () => ({ addTo() { return this; },
        removeLayer(m) { const i = markers.indexOf(m); if (i >= 0) markers.splice(i, 1); } })
};
const bounds = { contains: ([la, lo]) => la > 41.3 && la < 41.5 && lo > 2.05 && lo < 2.3,
    pad() { return this; }, getNorth: () => 41.5, getSouth: () => 41.3,
    getEast: () => 2.3, getWest: () => 2.05, getCenter: () => ({ lat: 41.39, lng: 2.17 }) };
global.map = { getZoom: () => 14, getBounds: () => bounds, on() {},
    latLngToContainerPoint: p => ({ x: p.lng * 1e4, y: p.lat * 1e4 }),
    containerPointToLatLng: p => ({ lat: p.y / 1e4, lng: p.x / 1e4 }) };
window.map = global.map;
global.Capas = { on: id => id === 'bus', lineaOn: () => true };
global.RELAY = 'https://rele.test';
global.TMB_AUTH = 'x=1';
global.busColor = () => '#DA291C';
global.t = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s;

const stops = [];
for (let i = 0; i < 6; i++) stops.push([String(100 + i), 'Parada ' + i,
    41.38 + i * 0.01, 2.15 + i * 0.01, '', ['67']]);
const lines = { r: [['67', 'Cornellà', stops.map(s => s[0]), [2, 2, 2, 2, 2]]] };
global.ensureTmbLines = async () => lines;
global.ensureTmbStops = async () => stops;
global.ensureAmbLines = async () => null;
global.ensureAmbStops = async () => [];
global.getMetroStations = async () => [];
global.ambLiveStop = async () => [];

let peticiones = 0;
global.fetch = async () => {
    peticiones++;
    await new Promise(r => setTimeout(r, 300)); // ciclo con tiempo para la tormenta
    const llegada = Date.now() + 4 * 60000;
    return { ok: true, json: async () => ({ parades: [{ linies_trajectes: [{
        nom_linia: '67', desti_trajecte: 'Cornellà', id_sentit: 1,
        propers_busos: [{ temps_arribada: llegada, id_bus: 2661 }]
    }] }] }) };
};

eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
global.Red = { cargaBus: () => new Promise(() => {}), cargaMetro: async () => 0, desvioPx: () => 0 };
eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));

// Tormenta de redlista durante el primer ciclo, como en navegador real
const tormenta = setInterval(() => {
    (oyentes.redlista || []).forEach(fn => {
        fn({ detail: 'bus-error' });
        fn({ detail: 'bus' });
        fn({ detail: 'metro' });
    });
}, 120);

setTimeout(() => {
    clearInterval(tormenta);
    assert(markers.length >= 1, 'sin marcadores pintados');
    // v216: el indicador dejó de ser un contador. Con vehículos pintados se
    // RETIRA de la pantalla (className vacío) en vez de cantar cuántos hay;
    // lo que no puede es quedarse encendido diciendo «Buscando…».
    assert(!/\bon\b/.test(estadoEl.className),
        'el indicador debe retirarse al pintar, y sigue en «' + estadoEl.className + '»');
    assert(peticiones <= 12,
        'sin ciclos en cadena: ' + peticiones + ' peticiones de llegadas');
    console.log('✓ v168 sin bucle redlista: indicador retirado, '
        + markers.length + ' marcador(es), ' + peticiones + ' peticiones');
    process.exit(0);
}, 5000);
