/* v234: el trazo del viaje sigue el recorrido REAL de la línea.

   Se dibujaba uniendo paradas con rectas: en una línea que rodea una
   manzana, el arcoíris cortaba por encima de los edificios. La geometría
   buena ya estaba en la app (la que se pinta y sobre la que se proyectan
   los vehículos); aquí se comprueba que se usa, y que cuando no se puede
   usar se queda recta en vez de inventar un camino. */
// Prueba del trazo real: una línea que da un rodeo entre dos paradas.
const assert = require('assert');
global.window = global;
require('../linea.js');
const Viaje = require('../viaje.js');

// Línea en U: baja, cruza y sube. Dos paradas en los extremos: en recta
// el trazo cortaría por el medio; por la línea tiene que dar el rodeo.
const geo = [[41.400, 2.170], [41.396, 2.170], [41.396, 2.178], [41.400, 2.178]];
window.Linea.registra('bus', 'U1', geo, 0);

const nodes = [{ name: 'A', lat: 41.400, lon: 2.170 }, { name: 'B', lat: 41.400, lon: 2.178 }];
const it = Viaje.itinerarioDirecto({ linea: 'U1', mode: 'bus', nodes, desde: 0, hasta: 1 });
const pts = it.legs[0]._pts;
assert(pts.length > 2, 'el trazo tiene que traer los puntos del rodeo, no dos');
const bajaDeVerdad = pts.some(p => p[0] < 41.3985);
assert(bajaDeVerdad, 'el trazo tiene que bajar por donde baja la línea');
const largo = pts.slice(1).reduce((a, p, i) => a + Viaje.distM(pts[i][0], pts[i][1], p[0], p[1]), 0);
const recto = Viaje.distM(41.400, 2.170, 41.400, 2.178);
assert(largo > recto * 1.5, `el rodeo (${Math.round(largo)} m) tiene que ser más largo que la recta (${Math.round(recto)} m)`);
assert(pts[0][0] === 41.400 && pts[pts.length - 1][1] === 2.178, 'empieza y acaba EN las paradas');
console.log('✓ el trazo sigue la línea:', pts.length, 'puntos,', Math.round(largo), 'm frente a', Math.round(recto), 'm en recta');

// Sin geometría registrada: recta y sin romperse.
const it2 = Viaje.itinerarioDirecto({ linea: 'NOEXISTE', mode: 'bus', nodes, desde: 0, hasta: 1 });
assert.deepStrictEqual(it2.legs[0]._pts, [[41.400, 2.170], [41.400, 2.178]], 'sin geometría, recta');
console.log('✓ sin geometría registrada se queda recto, sin inventar');

// Un camino absurdo (parada lejísimos de la línea) no se usa.
const lejos = [{ name: 'A', lat: 41.400, lon: 2.170 }, { name: 'X', lat: 41.450, lon: 2.260 }];
const it3 = Viaje.itinerarioDirecto({ linea: 'U1', mode: 'bus', nodes: lejos, desde: 0, hasta: 1 });
assert.strictEqual(it3.legs[0]._pts.length, 2, 'parada fuera del trazado: recta');
console.log('✓ parada lejos de su línea: recta, no un camino falso');
