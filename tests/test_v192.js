#!/usr/bin/env node
'use strict';
/* v192: estimaciones de bus/metro sin GPS afinadas.
   - Ya pasó la sonda (seg<0): avanza más allá, no pegado como parado.
   - Aún no salió del origen: no se pinta.
   - conElReloj cruza paradas a ritmo de horario (llega, espera, sale).
   - Parada en estación según modo: metro 24 s, bus 15 s.
   - Deslizamiento hacia la posición futura: sin retraso perpetuo. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const sandbox = {
    console, setInterval: () => 0, clearInterval: () => {},
    document: { hidden: false, addEventListener: () => {} },
    window: { addEventListener: () => {} }
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8'), sandbox);
const E = sandbox.window.Estimados._test;
assert(E && E.avance && E.conElReloj && E.fraccionArco);

// Recorrido: tramos de 2, 2 y 4 min entre a-b-c-d.
const r = { stops: ['a', 'b', 'c', 'd'], times: [2, 2, 4] };

// Retroceso normal y coherencia con minutosEntre.
assert(Math.abs(E.avance(r, 2, 1) - 1.5) < 1e-9);
assert(Math.abs(E.minutosEntre(r, E.avance(r, 2, 3.5), 2) - 3.5) < 1e-9);

// Ya pasó la sonda b hace 1 min: está a mitad del tramo b->c, no en b.
assert(Math.abs(E.avance(r, 1, -1) - 1.5) < 1e-9, 'pasada la sonda avanza');
// Pasó c hace 2 min (tramo c->d de 4): u=2.5.
assert(Math.abs(E.avance(r, 2, -2) - 2.5) < 1e-9);
// No más allá del final.
assert.strictEqual(E.avance(r, 3, -10), 3);

// Aún no salió: faltan 10 min para c pero origen->c son 4 min.
assert.strictEqual(E.avance(r, 2, 10), -1, 'sin salir del origen no se pinta');
assert.strictEqual(E.avance(r, 2, 4), 0, 'justo saliendo del origen sí');

// conElReloj: 1 min desde u=0.75 (tramo 2 min) llega a b (u=1) y entra
// en el siguiente tramo hasta u=1.25: cruza la parada sin freno artificial.
assert(Math.abs(E.conElReloj(r, 0.75, 60000) - 1.25) < 1e-9, 'cruza parada a ritmo de horario');
// 30 s desde u=0.9: llega a b en 12 s y avanza 18 s del tramo siguiente.
assert(Math.abs(E.conElReloj(r, 0.9, 30000) - (1 + 0.3 / 2)) < 1e-9);
// Nunca pasa del final ni retrocede.
assert.strictEqual(E.conElReloj(r, 2.9, 3600000), 3);
assert.strictEqual(E.conElReloj(r, 1.5, 0), 1.5);
// Coherencia: minutosEntre(u, conElReloj(u, ms)) == ms en minutos.
for (const [u, ms] of [[0.2, 45000], [1.9, 90000], [2.5, 60000]]) {
    assert(Math.abs(E.minutosEntre(r, u, E.conElReloj(r, u, ms)) - ms / 60000) < 1e-9,
        `reloj coherente en u=${u}`);
}

// Parada según modo en tramo de 2 min: metro quieto 24 s (f=0.2),
// bus quieto 15 s (f=0.125) y ya rodando a f=0.2.
assert.strictEqual(E.fraccionArco(0.2, 2, 'metro'), 0, 'metro aún en puertas a 24 s');
assert.strictEqual(E.fraccionArco(0.125, 2, 'bus'), 0, 'bus aún en parada a 15 s');
assert(E.fraccionArco(0.2, 2, 'bus') > 0, 'bus ya rodando a 24 s');
assert.strictEqual(E.fraccionArco(1, 2, 'metro'), 1);
assert.strictEqual(E.fraccionArco(1, 2, 'bus'), 1);
// Monótona en ambos modos.
for (const modo of ['metro', 'bus']) {
    let prev = 0;
    for (let f = 0; f <= 1; f += 0.01) {
        const g = E.fraccionArco(f, 1.5, modo);
        assert(g >= prev - 1e-9, modo + ' monótona');
        prev = g;
    }
}

// Invariantes de código: destino del deslizamiento futuro, ficha
// anclada a v.at, espera sin marcha atrás, 3 buses por sonda.
const src = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(src.includes('destinoDesliza(r, v, uAntes)'), 'desliza hacia la posición futura (o espera)');
assert(src.includes('instanteEnParada(r, k, v.at, j + 1)'), 'ficha anclada a la hora API (firmada)');
assert(src.includes('if (u < uVista) u = uVista'), 'sin marcha atrás: espera');
assert(src.includes('slice(0, 3)'), 'tres buses por línea y sonda');
assert(src.includes('v.u = j + 1'), 'parado con u exactamente en la parada');

console.log('ok v192 estimaciones: sonda pasada, origen, reloj, parada por modo');
