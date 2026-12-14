#!/usr/bin/env node
'use strict';
/* Integración viaje+línea: el mismo corredor, dos referencias distintas.
 * El vehículo se pinta sobre la geometría pintada (Linea) aunque su GPS
 * venga desplazado; el guiado sigue el progreso del usuario (Viaje)
 * aunque su GPS no coincida con el icono del vehículo. Ninguno de los
 * dos debe arrastrar al otro: si el vehículo estimado va por delante,
 * el guiado no «llega» antes; si el GPS del usuario cae junto a la
 * parada de origen, el vehículo no se mueve de su vía ni el guiado
 * manda volver a pie. Sintético, sin red ni DOM. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Viaje = require('../viaje.js');
const Linea = require('../linea.js');

const LAT0 = 41.4, LON0 = 2.17;
const xy = (x, y) => [LAT0 + y / 110540, LON0 + x / (111320 * Math.cos(LAT0 * Math.PI / 180))];

function distanciaAPolilinea(lat, lon, pts) {
    const cos = Math.cos(lat * Math.PI / 180);
    let mejor = Infinity;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = (b[1] - a[1]) * cos, dy = b[0] - a[0];
        const L = dx * dx + dy * dy;
        let t = L ? (((lon - a[1]) * cos) * dx + (lat - a[0]) * dy) / L : 0;
        t = Math.max(0, Math.min(1, t));
        mejor = Math.min(mejor, Math.hypot((lon - a[1]) * cos - t * dx, (lat - a[0]) - t * dy) * 111320);
    }
    return mejor;
}

// Corredor: a pie 0→500 m por la misma calle que el bus 500→3000 m
// (solape que causaba el bug), a pie final 3000→3300 m. La línea
// pintada del bus curva ligeramente: la recta cortaría fuera de la vía.
const ptsRuta = [xy(0, 0), xy(500, 0), xy(1000, 0), xy(1500, 0), xy(2000, 0), xy(2500, 0), xy(3000, 0), xy(3300, 0)];
const cum = [0];
for (let i = 1; i < ptsRuta.length; i++)
    cum.push(cum[i - 1] + Viaje.distM(ptsRuta[i - 1][0], ptsRuta[i - 1][1], ptsRuta[i][0], ptsRuta[i][1]));
const ruta = {
    pts: ptsRuta, cum,
    segLeg: [0, 1, 1, 1, 1, 1, 2],
    legs: [{ transit: false }, { transit: true }, { transit: false }],
    paradas: [500, 1000, 1500, 2000, 2500, 3000].map((a, i) => ({ li: 1, along: a, nombre: 'P' + i })),
};
const geometriaBus = [];
for (let x = 500; x <= 3000; x += 125) geometriaBus.push(xy(x, 60 * Math.sin((x - 500) / 2500 * Math.PI)));

const reg = Linea.creaRegistro();
reg.registra('bus', 'V27', geometriaBus, 0);
assert(reg.tiene('bus', 'V27'), 'geometría del bus registrada');

const fix = (x, y, t, speed, accuracy = 12) => {
    const [lat, lon] = xy(x, y);
    return { lat, lon, t, speed, accuracy };
};
// Posición pintada del vehículo a partir de una lectura GPS desplazada:
// proyecta sobre la línea y anima por arco hasta la siguiente lectura.
function pintaVehiculo(desdeXY, hastaXY) {
    const a = reg.proyecta('bus', 'V27', ...xy(...desdeXY), Linea.MAX_DESVIO_GPS);
    const b = reg.proyecta('bus', 'V27', ...xy(...hastaXY), Linea.MAX_DESVIO_GPS);
    assert(a && b, 'lecturas del vehículo proyectables sobre su línea');
    const cam = reg.camino('bus', 'V27', a, b);
    assert(cam, 'camino por arco entre lecturas del vehículo');
    const frames = [];
    for (let k = 0; k <= 20; k++) frames.push(Linea.enArco(cam, cam.largo * k / 20));
    for (const p of frames)
        assert(distanciaAPolilinea(p.lat, p.lon, geometriaBus) <= 1,
            `vehículo fuera de la línea pintada: ${distanciaAPolilinea(p.lat, p.lon, geometriaBus)} m`);
    return frames;
}

const e = Viaje.crea(ruta);
let r = Viaje.actualiza(e, fix(500, 0, 0, 0.2));
assert.strictEqual(r.fase, 'espera', 'esperando en la parada de origen');

// El bus llega con GPS desplazado 80 m de la vía: se pinta sobre la línea.
pintaVehiculo([420, 80], [500, -70]);

// Embarque: el usuario avanza con jitter lateral y sin coincidir con el
// icono (el vehículo estimado va 300 m por delante). El guiado sigue al
// usuario: ni embarca tarde ni «llega» a paradas que aún no ha pasado.
r = Viaje.actualiza(e, fix(680, 45, 15000, 8));
r = Viaje.actualiza(e, fix(880, -40, 30000, 9));
assert.strictEqual(r.fase, 'bordo', 'embarque detectado por progreso del usuario');
assert.strictEqual(r.proximaParada.nombre, 'P1', 'próxima parada según el usuario, no según el icono');
pintaVehiculo([1100, 90], [1400, -85]); // icono estimado por delante

// Fix del usuario junto al origen (solape a pie/bus): ni desmonta al
// usuario ni mueve el vehículo de su vía.
r = Viaje.actualiza(e, fix(515, 5, 40000, 7));
assert.strictEqual(r.fase, 'bordo', 'a bordo nunca se manda volver a la parada');
assert.strictEqual(r.legIdx, 1, 'el tramo confirmado no retrocede');
pintaVehiculo([1400, -85], [1500, 60]);

// Progreso monótono y avisos de bajada con el vehículo siempre en su vía.
let alongAnterior = r.proj.along;
for (const [x, t, v] of [[1300, 70000, 9], [1900, 110000, 10], [2400, 150000, 10]]) {
    r = Viaje.actualiza(e, fix(x, 30, t, v));
    assert.strictEqual(r.fase, 'bordo');
    assert(r.proj.along >= alongAnterior - 60, 'progreso sin regresiones grandes');
    alongAnterior = r.proj.along;
    pintaVehiculo([x + 200, 80], [x + 450, -80]);
}
r = Viaje.actualiza(e, fix(2680, 20, 180000, 9));
assert.strictEqual(r.avisoBajada, 'preparate', 'penúltima parada: prepárate');
r = Viaje.actualiza(e, fix(2980, 0, 210000, 3));
assert.strictEqual(r.avisoBajada, 'bajate', 'parada de bajada: bájate');
r = Viaje.actualiza(e, fix(3140, 0, 235000, 1.2));
assert.strictEqual(r.fase, 'pie-final', 'tras bajar, a pie al destino');
r = Viaje.actualiza(e, fix(3290, 0, 280000, 1.2));
assert.strictEqual(r.fase, 'llegado', 'llegada detectada');

// Sin geometría fiable no se pinta vehículo, pero el guiado no depende
// de ello: sigue funcionando solo con el progreso del usuario.
assert.strictEqual(reg.proyecta('bus', 'SIN-GEOMETRIA', LAT0, LON0, Linea.MAX_DESVIO_GPS), null);
const e2 = Viaje.crea(ruta);
Viaje.actualiza(e2, fix(500, 0, 0, 0.2));
assert.strictEqual(Viaje.actualiza(e2, fix(900, 0, 20000, 9)).fase, 'bordo',
    'guiado operativo aunque no haya vehículo que pintar');

// Convivencia en la carcasa: ambos módulos cargados y cacheados, fichas
// v151 intactas y una sola versión visible/caché.
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
for (const mod of ['viaje.js', 'linea.js', 'fichas.js']) {
    assert(html.includes(mod), `index.html debe cargar ${mod}`);
    assert(sw.includes(mod), `el SW debe cachear ${mod} en la carcasa`);
}
// Ojo: el orden se mide por la ETIQUETA, no por el nombre suelto. Un
// comentario de la cabecera que mencione app.js no es cargar app.js.
assert(html.indexOf('<script src="viaje.js') < html.indexOf('<script src="app.js'),
    'viaje.js carga antes que app.js (su consumidor)');
assert(html.indexOf('linea.js') < html.indexOf('vehicles.js'), 'linea.js carga antes que vehicles.js');
assert(html.indexOf('linea.js') < html.indexOf('estimados.js'), 'linea.js carga antes que estimados.js');
const swVer = (sw.match(/transport-bcn-(v\d+)/) || [])[1];
const htmlVer = (html.match(/id="appVer">(v\d+)</) || [])[1];
assert(swVer && swVer === htmlVer, `versión única index/SW (${htmlVer}/${swVer})`);

console.log('test_integracion: viaje+línea coexisten, todo en verde');
