/* Trayecto sobre geometría real: la polilínea sigue la línea, no la recta. */
const assert = require('assert');
const Trayecto = require('../trayecto.js');

// Línea en U: baja, cruza y sube. La recta entre extremos es corta; el arco, largo.
const u = [[41.400, 2.170], [41.390, 2.170], [41.390, 2.180], [41.400, 2.180]];
const desde = { lat: 41.400, lon: 2.170 }, hasta = { lat: 41.400, lon: 2.180 };
const r = Trayecto.subPolilinea([u], desde, hasta);
assert(r, 'hay sub-polilínea');
assert(r.pts.length >= 4, 'incluye los vértices de la U');
const recta = Math.hypot((hasta.lon - desde.lon) * 84000, 0);
assert(r.longitud > recta * 2, `longitud de arco ${r.longitud} >> recta ${recta}`);
for (const p of r.pts) {
    const d = Trayecto.proyecta(u, p[0], p[1]).dist;
    assert(d <= 1, `punto sobre la línea (dist ${d} m)`);
}
// Sentido inverso: mismos puntos al revés
const inv = Trayecto.subPolilinea([u], hasta, desde);
assert(Math.abs(inv.pts[0][1] - hasta.lon) < 1e-6, 'empieza en el origen inverso');
assert(Math.abs(inv.longitud - r.longitud) < 1, 'misma longitud');
// Recorte parcial entre paradas intermedias
const parcial = Trayecto.subPolilinea([u], { lat: 41.395, lon: 2.170 }, { lat: 41.390, lon: 2.175 });
assert(parcial && parcial.pts.length >= 3, 'recorte parcial sigue la esquina');
// Sin geometría o lejos de ella: null honesto, nunca recta inventada
assert.strictEqual(Trayecto.subPolilinea([], desde, hasta), null);
assert.strictEqual(Trayecto.subPolilinea(null, desde, hasta), null);
assert.strictEqual(Trayecto.subPolilinea([u], { lat: 41.500, lon: 2.300 }, hasta), null);
// Varias piezas: elige la que contiene ambas paradas
const otra = [[41.500, 2.300], [41.510, 2.310]];
const multi = Trayecto.subPolilinea([otra, u], desde, hasta);
assert(multi && multi.longitud > recta * 2, 'elige la pieza correcta');
// Transbordo multicolor: cada tramo sigue su línea
const l2 = [[41.400, 2.180], [41.405, 2.185], [41.410, 2.180]];
const tramo2 = Trayecto.subPolilinea([l2], hasta, { lat: 41.410, lon: 2.180 });
assert(tramo2 && tramo2.pts.length >= 3, 'segundo tramo sigue su curva');
console.log('test_trayecto: OK');
