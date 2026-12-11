#!/usr/bin/env node
'use strict';
/* Garantía «sobre la línea»: toda posición pintada dista <= epsilon de la
   polilínea pintada, la interpolación avanza por arco y lo que no tiene
   geometría fiable no se pinta. Geometrías sintéticas, sin red. */
const assert = require('assert');
const Linea = require('../linea.js');

const EPS = 1;   // metros: la proyección cae sobre el segmento, no cerca

function distanciaAPolilinea(lat, lon, pts) {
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

// Curva cerrada en U: la recta entre extremos corta el interior; el arco no.
{
    const reg = Linea.creaRegistro();
    const u = [[41.400, 2.100], [41.410, 2.100], [41.415, 2.105], [41.410, 2.110], [41.400, 2.110]];
    reg.registra('renfe', 'RX', u, 1);
    const a = reg.proyecta('renfe', 'RX', 41.401, 2.1005, 250);
    const b = reg.proyecta('renfe', 'RX', 41.401, 2.1095, 250);
    assert(a && b, 'proyecciones en la U');
    const cam = reg.camino('renfe', 'RX', a, b);
    assert(cam && cam.largo > 2500, 'el camino sigue la U, no la recta: ' + (cam && cam.largo));
    for (let k = 0; k <= 20; k++) {
        const p = Linea.enArco(cam, cam.largo * k / 20);
        assert(distanciaAPolilinea(p.lat, p.lon, u) <= EPS,
            `frame ${k} fuera de la línea: ${distanciaAPolilinea(p.lat, p.lon, u)} m`);
    }
    console.log('ok curva cerrada: arco sobre la vía, invariante <= 1 m');
}

// Lectura GPS fuera de la vía: cerca se pega, lejos no se pinta.
{
    const reg = Linea.creaRegistro();
    reg.registra('fgc', 'S1', [[41.40, 2.10], [41.40, 2.20]], 2);
    const cerca = reg.proyecta('fgc', 'S1', 41.4005, 2.15, Linea.MAX_DESVIO_GPS); // ~55 m
    assert(cerca && Math.abs(cerca.lat - 41.40) < 1e-9, 'GPS cercano pegado a la vía');
    const lejos = reg.proyecta('fgc', 'S1', 41.41, 2.15, Linea.MAX_DESVIO_GPS);    // ~1,1 km
    assert.strictEqual(lejos, null, 'GPS a 1 km de la vía: no se pinta');
    console.log('ok GPS fuera de la vía: pega si está cerca, oculta si no');
}

// Salto entre lecturas y trozos separados que se tocan en una estación.
{
    const reg = Linea.creaRegistro();
    reg.registra('renfe', 'R1', [[41.40, 2.10], [41.40, 2.15]], 1);
    reg.registra('renfe', 'R1', [[41.40, 2.1505], [41.41, 2.20]], 1);
    const a = reg.proyecta('renfe', 'R1', 41.40, 2.11, 250);
    const b = reg.proyecta('renfe', 'R1', 41.409, 2.19, 250);
    const cam = reg.camino('renfe', 'R1', a, b);
    assert(cam, 'camino entre trozos que se tocan');
    const pts = [[41.40, 2.10], [41.40, 2.15], [41.40, 2.1505], [41.41, 2.20]];
    for (let k = 0; k <= 10; k++) {
        const p = Linea.enArco(cam, cam.largo * k / 10);
        assert(distanciaAPolilinea(p.lat, p.lon, pts) <= 60, 'salto entre trozos sobre la vía');
    }
    // Sin camino (trozo aislado): null, el llamante salta sobre la línea.
    reg.registra('renfe', 'R9', [[41.60, 2.40], [41.61, 2.41]], 0);
    reg.registra('renfe', 'R9', [[41.80, 2.60], [41.81, 2.61]], 0);
    const c = reg.proyecta('renfe', 'R9', 41.605, 2.405, 250);
    const d = reg.proyecta('renfe', 'R9', 41.805, 2.605, 250);
    assert.strictEqual(reg.camino('renfe', 'R9', c, d), null, 'sin camino no se inventa recta');
    console.log('ok salto entre lecturas y trozos: arco o salto, nunca recta');
}

// Línea con offset de carril: el ancla se desplaza en píxeles a la derecha
// del sentido dibujado, como leaflet.polylineoffset.
{
    const reg = Linea.creaRegistro();
    reg.registra('renfe', 'R2', [[41.40, 2.10], [41.40, 2.20]], 3); // hacia el este
    const proy = reg.proyecta('renfe', 'R2', 41.40, 2.15, 250);
    assert.strictEqual(proy.carril, 3);
    const mapaFalso = {
        latLngToContainerPoint: ([lat, lon]) => ({ x: lon * 10000, y: -lat * 10000 }),
        containerPointToLatLng: ([x, y]) => ({ lat: -y / 10000, lng: x / 10000 })
    };
    const q = Linea.aplicaCarril(mapaFalso, proy, 5.2);
    assert(Math.abs(q.dx) < 1e-9 && Math.abs(q.dy - 5.2) < 1e-9,
        'offset positivo = derecha del sentido dibujado (sur yendo al este)');
    assert(q.lat < proy.lat, 'el ancla baja al carril pintado');
    console.log('ok offset de carril: ancla sobre la línea pintada');
}

// Sin geometría: no hay proyección que valga.
{
    const reg = Linea.creaRegistro();
    assert.strictEqual(reg.proyecta('bus', '47', 41.4, 2.1, 450), null);
    assert.strictEqual(reg.tiene('bus', '47'), false);
    console.log('ok sin geometría: no se pinta');
}

// Estimado en tramo curvo: el punto interpolado por arco dista <= epsilon.
{
    const reg = Linea.creaRegistro();
    const curva = [];
    for (let i = 0; i <= 24; i++) {
        const ang = Math.PI * i / 24;
        curva.push([41.40 + 0.01 * Math.sin(ang), 2.10 + 0.01 * (1 - Math.cos(ang))]);
    }
    reg.registra('bus', 'V27', curva, 0);
    const a = reg.proyecta('bus', 'V27', curva[2][0], curva[2][1], 450);
    const b = reg.proyecta('bus', 'V27', curva[22][0], curva[22][1], 450);
    const cam = reg.camino('bus', 'V27', a, b);
    for (let k = 0; k <= 30; k++) {
        const p = Linea.enArco(cam, cam.largo * k / 30);
        assert(distanciaAPolilinea(p.lat, p.lon, curva) <= EPS, 'estimado curvo sobre la vía');
    }
    console.log('ok estimado en tramo curvo: sobre la línea');
}

console.log('test_linea: todo en verde');
