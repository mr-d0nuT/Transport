#!/usr/bin/env node
'use strict';
/* REGRESIÓN v166: sin geometría pintada registrada (network.js aún no
   llegó, como en navegador real) los vehículos deben pintar igual sobre
   el recorrido compilado, como antes de c8d15c6, y el indicador cerrar
   con contador. Antes: 0 vehículos e indicador colgado. */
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

// Línea 67 sintética: 6 paradas en recta, geometría con curva real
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

let urls = [];
// Relé falso. Desde v250 el cliente pide lo vivo de TODAS las paradas del
// refresco en una sola petición (/tmb/vivo?bus=…), así que este relé la
// sirve igual que el de verdad: una entrada por parada, con su edad y su
// obsoleto propios. Conserva también la ruta parada a parada, que es la
// vuelta atrás si el relé aún no tiene la agrupada.
const cuerpoParada = () => {
    const llegada = Date.now() + 4 * 60000; // a 4 min de la sonda: entre paradas 1 y 2... (2 min/tramo)
    return { parades: [{ linies_trajectes: [{
        nom_linia: '67', desti_trajecte: 'Cornellà', id_sentit: 1,
        propers_busos: [{ temps_arribada: llegada, id_bus: 2661 }]
    }] }] };
};
global.fetch = async url => {
    const u = String(url);
    urls.push(u);
    const tanda = u.match(/\/tmb\/vivo\?bus=([^&]*)/);
    if (tanda) {
        const bus = {};
        decodeURIComponent(tanda[1]).split(',').filter(Boolean)
            .forEach(id => { bus[id] = { d: cuerpoParada(), obsoleto: false, edadSeg: 0 }; });
        return { ok: true, json: async () => ({ v: 1, metro: {}, bus }) };
    }
    return { ok: true, json: async () => cuerpoParada() };
};

eval(fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8'));
// Geometría pintada con curva: los marcadores deben caer sobre ella
const curva = stops.map(s => [s[2], s[3]]);
curva.splice(2, 0, [41.405, 2.165]);
// SIN registrar geometría pintada: es el estado real al arrancar en navegador
global.Red = { cargaBus: () => new Promise(() => {}), cargaMetro: async () => 0, desvioPx: () => 0 };

eval(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'));

setTimeout(() => {
    assert(markers.length >= 1, 'sin marcadores: la cadena capa+llegadas+geometría no pinta');
    // Desde v247 la clave de TMB no va en el cliente: todo lo vivo de TMB
    // pasa por el relé. Y desde v250 va agrupado: lo que no puede cambiar es
    // que las llegadas se pidan de verdad a iTransit, y que las cinco
    // paradas cuesten UNA petición y no cinco (ese era el techo de la app).
    const aTmb = urls.filter(u => u.includes('/tmb/'));
    assert(aTmb.length && aTmb.every(u =>
        /^https:\/\/rele\.test\/tmb\/vivo\?bus=/.test(u) ||
        /^https:\/\/rele\.test\/tmb\/v1\/itransit\/bus\/parades\/\d+$/.test(u)),
        'las llegadas deben pedirse a iTransit, agrupadas o una a una: ' + aTmb[0]);
    const tandas = aTmb.filter(u => u.includes('/tmb/vivo?'));
    assert(tandas.length === aTmb.length && tandas.length < 5,
        'las paradas del refresco deben costar una petición, no una cada una: ' + aTmb.length);
    const [la, lo] = markers[0].pos;
    assert(la >= 41.38 && la <= 41.44 && lo >= 2.15 && lo <= 2.21,
        'marcador sobre el recorrido compilado: ' + la + ',' + lo);
    // v216: con vehículos pintados el indicador se retira; antes cantaba
    // el número. Que se quede encendido sí sería un fallo.
    assert(!/\bon\b/.test(estadoEl.className),
        'el indicador debe retirarse al pintar, y sigue en «' + estadoEl.className + '»');
    console.log('✓ regresión v166 sin geometría registrada: ' + markers.length + ' marcador(es) sobre la línea, llegadas a iTransit, indicador retirado');
    process.exit(0);
}, 6000);
