#!/usr/bin/env node
'use strict';
/* v185: identidad y posición estables entre zooms (Josep: de lejos ve
   3 transportes juntos, zoom-in y uno desaparece o se mueve muchos m).
   - Sondas desde el centro: zoom-in conserva las primeras.
   - Dedupe estrecho: 3 vehículos juntos no se fusionan; el mismo visto
     desde dos sondas sí.
   - Clave determinista por salida estimada, sin contador de sesión.
   - Corrección de posición acotada por refresco. */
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
assert(E && E.reparte && E.esDuplicado && E.claveEstable && E.limitaCorreccion);

// Sondas: rejilla de paradas; encuadre lejos y cerca, mismo centro.
const paradas = [];
for (let i = 0; i < 40; i++) {
    paradas.push({ id: 'p' + i, lat: 41.38 + (i % 8) * 0.012, lon: 2.14 + Math.floor(i / 8) * 0.016, peso: 1 });
}
const bounds = (clat, clon) => ({ getCenter: () => ({ lat: clat, lng: clon }) });
const lejos = E.reparte(paradas, 5, bounds(41.422, 2.172)).map(x => x.id);
const cerca = E.reparte(paradas.filter(p => Math.abs(p.lat - 41.422) < 0.03 && Math.abs(p.lon - 2.172) < 0.04),
    5, bounds(41.422, 2.172)).map(x => x.id);
assert.strictEqual(cerca[0], lejos[0], 'zoom-in conserva la primera sonda');
assert(cerca.filter(id => lejos.includes(id)).length >= 3,
    `zoom-in conserva la mayoría de sondas (${lejos} -> ${cerca})`);

// Tres vehículos juntos misma línea: salidas a 3 min, u a 1,5 paradas.
const r = { stops: ['a', 'b', 'c', 'd', 'e', 'f'] };
const veh = (salida0, u) => ({
    v: { red: 'tmb', linea: 'V15', destino: 'Barceloneta', matricula: false },
    r, salida0, u, posPrelim: [41.4 + u * 0.004, 2.17]
});
const tres = [veh(1000, 1.0), veh(1003, 2.5), veh(1006, 4.0)];
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i !== j) assert(!E.esDuplicado(tres[i], tres[j]), `vehículos ${i}/${j} juntos no se fusionan`);
}
// El mismo desde otra sonda: salida casi igual, posición casi igual.
assert(E.esDuplicado(veh(1000, 1.0), veh(1000.6, 1.35)), 'mismo vehículo desde dos sondas se deduplica');

// Clave estable: misma salida estimada = misma clave, sin seqAuto.
assert.strictEqual(E.claveEstable(veh(1000.2, 1), 0), E.claveEstable(veh(999.8, 1.2), 0));
assert.notStrictEqual(E.claveEstable(veh(1000, 1), 0), E.claveEstable(veh(1003, 2.5), 0));

// Corrección acotada: ni teletransporte adelante ni hacia atrás.
assert.strictEqual(E.limitaCorreccion(5, 2), 2.45);
assert.strictEqual(E.limitaCorreccion(0, 2), 1.55);
assert.strictEqual(E.limitaCorreccion(2.2, 2), 2.2);

// Invariantes de código: zoom-in no re-pregunta, sin borrado instantáneo.
const est = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const vehSrc = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(est.includes('ultimaZona.contains') && vehSrc.includes('ultimaZona.contains'),
    'zoom-in dentro de la zona preguntada no re-pregunta');
assert(!est.includes('const sustituido') && !est.includes('seqAuto++'),
    'sin borrado instantáneo por sustituido ni identidad por contador');
assert(!est.includes('if (v.parado || saltoBrusco)') && !vehSrc.includes('const directo = !!v.parado'),
    'llegar a la parada deslizando, sin teletransporte');
console.log('✓ v185: identidad y posición estables entre zooms');
