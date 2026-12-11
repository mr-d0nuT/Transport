#!/usr/bin/env node
'use strict';
/* v179: el vehículo discurre por encima de su línea.
   - Estimado: retrocede los segundos que faltan por los tiempos entre
     paradas, con parada/aceleración/frenada, y el punto pintado dista
     <=1 m de la geometría de su línea en todo el recorrido.
   - Deslizamiento a ritmo de horario entre tramos de distinta duración.
   - GPS: proyección y avance por arco sobre la vía registrada. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Linea = require('../linea.js');

const ROOT = path.join(__dirname, '..');

function distancia(lat, lon, pts) {
    const cos = Math.cos(lat * Math.PI / 180);
    let mejor = Infinity;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const ax = a[1] * cos, ay = a[0], bx = b[1] * cos, by = b[0];
        const px = lon * cos, py = lat;
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
        t = Math.max(0, Math.min(1, t));
        mejor = Math.min(mejor, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * 111320);
    }
    return mejor;
}

// Línea curva en U: paradas en los extremos y en el fondo de la U.
const curva = [];
for (let i = 0; i <= 40; i++) {
    const ang = Math.PI * i / 40;
    curva.push([41.400 + 0.012 * Math.sin(ang), 2.100 + 0.012 * (1 - Math.cos(ang))]);
}
const paradas = [
    ['A', 'Origen', curva[0][0], curva[0][1]],
    ['B', 'Fondo U', curva[20][0], curva[20][1]],
    ['C', 'Destino', curva[40][0], curva[40][1]]
];
const capaFalsa = {
    getLayers: () => [{}],
    eachLayer: fn => fn({
        _nombre: 'V99', _modo: 'bus',
        getLatLngs: () => curva.map(p => ({ lat: p[0], lng: p[1] }))
    })
};
const sandbox = {
    console, setInterval: () => 0, clearInterval: () => {},
    document: { hidden: false, addEventListener: () => {} },
    window: { Red: { capa: capaFalsa }, addEventListener: () => {} }
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'), sandbox);
const E = sandbox.window.Estimados._test;
assert(E, 'estimados expone internals para tests');

const tabla = E.indexa({ r: [['V99', 'Destino', ['A', 'B', 'C'], [2, 4]]] }, paradas);
const r = tabla.rec.get('V99|Destino');

// 1. Todo el recorrido estimado, sobre la línea (<=1 m), sin saltos.
let prev = null;
for (let u = 0; u <= 2; u += 0.01) {
    const p = E.puntoDe(tabla.par, r, u, 'V99', 'bus');
    assert(p, 'punto en u=' + u);
    const d = distancia(p[0], p[1], curva);
    assert(d <= 1, `u=${u.toFixed(2)} fuera de la línea: ${d.toFixed(1)} m`);
    if (prev) {
        const salto = Math.hypot(p[0] - prev[0], (p[1] - prev[1]) * 0.75) * 111320;
        assert(salto < 120, `salto de ${salto.toFixed(0)} m entre frames en u=${u.toFixed(2)}`);
    }
    prev = p;
}
console.log('ok estimado en U: sobre la línea <=1 m, sin saltos');

// 2. Parada y perfil: fracción de arco 0 durante la parada, monótona,
//    velocidad acotada (<=1,8x la media del tramo).
assert.strictEqual(E.fraccionArco(0, 2), 0);
assert.strictEqual(E.fraccionArco(0.1, 2), 0, 'aún parado en la estación (18 s de 2 min)');
assert.strictEqual(E.fraccionArco(1, 2), 1);
let gPrev = 0;
for (let f = 0; f <= 1; f += 0.01) {
    const g = E.fraccionArco(f, 2);
    assert(g >= gPrev - 1e-9, 'fracción de arco monótona');
    assert(g - gPrev <= 0.018 + 1e-9, 'velocidad acotada: ' + (g - gPrev));
    gPrev = g;
}
console.log('ok parada/aceleración/frenada: monótono y velocidad acotada');

// 3. Coherencia con los tiempos: si faltan X min para la parada sonda,
//    la posición retrocedida está exactamente a X min de horario de ella.
for (const faltan of [0.2, 1, 2, 3.5, 5.9]) {
    const u = E.avance(r, 2, faltan);
    const quedan = E.minutosEntre(r, u, 2);
    assert(Math.abs(quedan - faltan) < 1e-6,
        `faltan ${faltan} min pero la posición está a ${quedan} min de horario`);
}
console.log('ok retroceso por tiempos: posición y cuenta atrás coinciden');

// 4. Deslizamiento a ritmo de horario: tramo de 2 min + tramo de 4 min;
//    a mitad del deslizamiento ha consumido la mitad del TIEMPO (3 min),
//    no la mitad de las paradas.
const uMitad = E.uEnInstante(r, 0, 2, 0.5);
assert(Math.abs(E.minutosEntre(r, 0, uMitad) - 3) < 1e-6,
    'mitad del deslizamiento = mitad del tiempo de horario, u=' + uMitad);
assert.strictEqual(E.uEnInstante(r, 0, 2, 0), 0);
assert.strictEqual(E.uEnInstante(r, 0, 2, 1), 2);
console.log('ok deslizamiento a ritmo de horario entre tramos desiguales');

// 5. Sin geometría: recorrido parada a parada, nunca campo a través
//    más allá del segmento entre paradas consecutivas.
sandbox.window.Red = null;
const pSin = E.puntoDe(tabla.par, r, 0.5, 'V98', 'bus');
assert(pSin && distancia(pSin[0], pSin[1], [curva[0], curva[20]]) <= 1,
    'sin geometría, sobre el segmento parada-parada');
console.log('ok sin geometría: parada a parada');

// 6. GPS sobre la vía registrada: proyección y arco en la U.
const reg = Linea.creaRegistro();
reg.registra('renfe', 'R99', curva, 0);
const a = reg.proyecta('renfe', 'R99', curva[2][0] + 0.0004, curva[2][1], 250);
const b = reg.proyecta('renfe', 'R99', curva[38][0] + 0.0004, curva[38][1], 250);
assert(a && b && a.d < 60 && b.d < 60, 'GPS cercano proyectado a la vía');
const cam = reg.camino('renfe', 'R99', a, b);
assert(cam && cam.largo > 2500, 'el GPS avanza por la U, no en recta');
for (let k = 0; k <= 20; k++) {
    const q = Linea.enArco(cam, cam.largo * k / 20);
    assert(distancia(q.lat, q.lon, curva) <= 1, 'frame GPS fuera de la vía');
}
console.log('ok GPS: proyectado y por arco, <=1 m de la vía');

console.log('test_sobre_linea_v179: todo en verde');
