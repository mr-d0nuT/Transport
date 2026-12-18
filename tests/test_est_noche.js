#!/usr/bin/env node
'use strict';
/* Noche estimados: coherencia icono-ficha-pill en bus TMB/AMB y metro.
   - Sonda ya pasada (seg<0): la llegada a la siguiente parada se suma
     desde la sonda, no queda en el pasado (pill 0 s / falso «parado»).
   - Retraso creciente: el icono espera de verdad, no sigue avanzando.
   - Parado: el deslizamiento no sale del dwell en la misma ventana.
   - Corrección acotada: el deslizamiento no salta el tope.
   - Dedupe matrícula vs sin matrícula; dos matrículas nunca se fusionan.
   - Recorrido: destino por palabras con mejor único; sonda en origen.
   - Pill: la firma cambia con la cuenta atrás (se repinta cada vuelta).
   - Sondas: separación según tamaño del encuadre. */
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
assert(E && E.instanteEnParada && E.destinoDesliza && E.firmaIcono && E.recorrido);

// Recorrido a-b-c-d-e, tramos de 2 min.
const r = { stops: ['a', 'b', 'c', 'd', 'e'], times: [2, 2, 2, 2] };
const ahora = 1000000000000;

// --- instanteEnParada firmado ---
// Sonda c (k=2) pasada hace 30 s: siguiente d llega en 90 s, no en el pasado.
assert.strictEqual(E.instanteEnParada(r, 2, ahora - 30000, 3), ahora + 90000,
    'sonda pasada: llegada a la siguiente en el futuro');
// Sonda d (k=3) dentro de 4 min: siguiente c (antes de la sonda) en 2 min.
assert.strictEqual(E.instanteEnParada(r, 3, ahora + 240000, 2), ahora + 120000);
// La propia sonda y sin hora API.
assert.strictEqual(E.instanteEnParada(r, 2, ahora + 60000, 2), ahora + 60000);
assert.strictEqual(E.instanteEnParada(r, 2, NaN, 3), null);
// Coherencia con avance(): posición retrocedida y llegada cuentan lo mismo.
for (const [k, seg] of [[3, 150], [2, -45], [4, 300], [1, -20]]) {
    const u = E.avance(r, k, seg / 60);
    const j = Math.min(r.stops.length - 2, Math.floor(u));
    const llega = E.instanteEnParada(r, k, ahora + seg * 1000, j + 1);
    const esperado = ahora + E.minutosEntre(r, u, j + 1) * 60000;
    assert(Math.abs(llega - esperado) < 1, `llegada coherente k=${k} seg=${seg}`);
    assert(llega >= ahora - 1, 'nunca llega en el pasado rodando');
}

// --- destinoDesliza ---
// Normal: avanza 29,5 s de horario desde u.
const vNormal = { u: 1.5, uCrudo: 1.5, parado: false, modo: 'bus' };
assert(Math.abs(E.destinoDesliza(r, vNormal, 1.5) - (1.5 + 29.5 / 120)) < 1e-9);
// Retraso creciente fuerte: pintado en 2.4, estimación en 1.8; ni al
// final de la ventana la estimación alcanza lo pintado -> espera quieto.
const vEspera = { u: 2.4, uCrudo: 1.8, parado: false, modo: 'bus' };
assert.strictEqual(E.destinoDesliza(r, vEspera, 2.4), 2.4,
    'retraso creciente: el icono espera, no avanza de mentira');
// Retraso creciente leve: la estimación alcanza y converge sin pasar
// de dónde estará la estimación al final de la ventana.
const vConverge = { u: 2.1, uCrudo: 2.0, parado: false, modo: 'bus' };
const uAConv = E.destinoDesliza(r, vConverge, 2.1);
assert(uAConv > 2.1 && uAConv <= E.conElReloj(r, 2.0, 29500) + 1e-9,
    'converge hacia la estimación sin adelantarse');
// Corrección acotada por detrás: manda u, no la estimación lejana.
const vCap = { u: 1.45, uCrudo: 3.0, parado: false, modo: 'bus' };
assert(Math.abs(E.destinoDesliza(r, vCap, 1.0) - (1.45 + 29.5 / 120)) < 1e-9,
    'el tope de corrección no se salta deslizando');
// Parado en c (u=2): no pasa del fin del dwell del tramo c->d.
const vParadoBus = { u: 2, uCrudo: 1.99, parado: true, modo: 'bus' };
assert(Math.abs(E.destinoDesliza(r, vParadoBus, 1.9) - (2 + E.paradaFrac(2, 'bus'))) < 1e-9,
    'parado bus: se queda en el dwell');
const vParadoMetro = { u: 2, uCrudo: 1.99, parado: true, modo: 'metro' };
assert(E.destinoDesliza(r, vParadoMetro, 1.9) > E.destinoDesliza(r, vParadoBus, 1.9),
    'dwell metro más largo que bus');
// Parado en terminal: no pasa del final.
const vTerm = { u: 4, uCrudo: 4, parado: true, modo: 'bus' };
assert.strictEqual(E.destinoDesliza(r, vTerm, 3.9), 4);
// Nunca marcha atrás aunque la estimación caiga mucho.
assert.strictEqual(E.destinoDesliza(r, { u: 3, uCrudo: 1, parado: false, modo: 'bus' }, 3), 3);

// --- dedupe matrícula / sin matrícula ---
const veh = (salida0, u, matricula, clave) => ({
    v: { red: 'tmb', linea: 'V15', destino: 'Barceloneta', matricula: !!matricula, clave: clave || '' },
    r, salida0, u, posPrelim: [41.4 + u * 0.004, 2.17]
});
assert(E.esDuplicado(veh(1000, 1.0, true, 'B1'), veh(1000.4, 1.2, false)),
    'mismo bus con y sin matrícula se deduplica');
assert(!E.esDuplicado(veh(1000, 1.0, true, 'B1'), veh(1002.5, 2.2, false)),
    'bus sin matrícula de otra salida no se fusiona con el matriculado');
assert(!E.esDuplicado(veh(1000, 1.0, true, 'B1'), veh(1000.1, 1.05, true, 'B2')),
    'dos matrículas distintas nunca se fusionan');
assert(!E.esDuplicado(veh(1000, 1.0, false), veh(1003, 2.5, false)),
    'tres juntos siguen sin fusionarse');

// --- recorrido: palabras y origen ---
const lin = { r: [
    ['X1', 'Sant Andreu', ['a', 'b', 'c'], [2, 2]],
    ['X1', 'Sant Gervasi', ['c', 'b', 'd'], [2, 2]],
    ['X1', 'Zona Franca', ['a', 'e', 'f'], [2, 2]]
] };
const par = [['a', 'Origen A', 41.38, 2.15], ['b', 'Mig B', 41.39, 2.16],
    ['c', 'Sant Andreu', 41.40, 2.17], ['d', 'Sant Gervasi', 41.41, 2.18],
    ['e', 'Mig E', 41.39, 2.14], ['f', 'Zona Franca', 41.38, 2.13]];
E._tabla.tmb = E.indexa(lin, par);
// «Gervasi» a secas: gana el candidato correcto, no el primero con «sant».
assert.strictEqual(E.recorrido('tmb', 'X1', 'Gervasi', 'b').destNorm, 'sant gervasi');
assert.strictEqual(E.recorrido('tmb', 'X1', 'Andreu', 'b').destNorm, 'sant andreu');
// Sonda en el origen con destino exacto: recorrido válido (avance decide).
assert.strictEqual(E.recorrido('tmb', 'X1', 'Zona Franca', 'a').stops[0], 'a');
assert.strictEqual(E.avance(E.recorrido('tmb', 'X1', 'Zona Franca', 'a'), 0, 3), -1,
    'en origen sin salir no se pinta');
assert(E.avance(E.recorrido('tmb', 'X1', 'Zona Franca', 'a'), 0, -0.5) > 0,
    'recién salido del origen sí se pinta');

// --- firma de la pill ---
const base = { linea: 'V15', destino: 'Barceloneta', parado: false, faltanSig: 2.4 };
assert.notStrictEqual(E.firmaIcono(base), E.firmaIcono({ ...base, faltanSig: 1.4 }),
    'la pill se repinta al bajar la cuenta atrás');
assert.notStrictEqual(E.firmaIcono(base), E.firmaIcono({ ...base, parado: true }));
assert.strictEqual(E.firmaIcono(base), E.firmaIcono({ ...base, faltanSig: 2.45 }),
    'misma pill mostrada, sin repintar');

// --- sondas según encuadre ---
const paradas = [];
for (let i = 0; i < 81; i++) {
    paradas.push({ id: 'p' + i, lat: 41.38 + (i % 9) * 0.01, lon: 2.13 + Math.floor(i / 9) * 0.013, peso: 1 });
}
const bounds = (dLat, dLon) => ({
    getCenter: () => ({ lat: 41.42, lng: 2.182 }),
    getNorthEast: () => ({ lat: 41.42 + dLat, lng: 2.182 + dLon }),
    getSouthWest: () => ({ lat: 41.42 - dLat, lng: 2.182 - dLon })
});
const sepMin = sondas => {
    let m = Infinity;
    for (let i = 0; i < sondas.length; i++) for (let j = i + 1; j < sondas.length; j++) {
        m = Math.min(m, Math.hypot(sondas[i].lat - sondas[j].lat,
            (sondas[i].lon - sondas[j].lon) * 0.75) * 111320);
    }
    return m;
};
const lejos = E.reparte(paradas, 5, bounds(0.06, 0.08));
const cerca = E.reparte(paradas, 5, bounds(0.008, 0.01));
assert.strictEqual(lejos.length, 5);
assert(sepMin(lejos) > sepMin(cerca),
    `de lejos sondas más abiertas (${Math.round(sepMin(lejos))} m) que de cerca (${Math.round(sepMin(cerca))} m)`);

// --- invariantes de código ---
const src = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(src.includes('destinoDesliza(r, v, uAntes)') && src.includes('destinoDesliza(r, v, v.u)'),
    'todo deslizamiento pasa por destinoDesliza');
assert(!src.includes('x.de[0] + (x.a[0] - x.de[0])'),
    'sin interpolación en línea recta fuera de la vía');
// v250: las sondas de TMB se piden agrupadas (una petición por refresco en
// vez de una por parada), así que la URL de cada parada ya no está escrita
// en el sitio de la llamada sino en la tabla UNA. Lo que no puede cambiar es
// lo que esta comprobación vigilaba: que metro y bus se pidan por el relé,
// porque desde v247 la clave de TMB no está en el cliente.
assert(src.includes('`${RELAY}/tmb/vivo?'),
    'las sondas de TMB van agrupadas por el relé');
assert(src.includes("metro: '/tmb/v1/imetro/estacions/'") &&
    src.includes("bus: '/tmb/v1/itransit/bus/parades/'") &&
    src.includes('fetchJson(`${RELAY}${UNA[tipo]}'),
    'y conservan la vuelta atrás parada a parada, también por el relé');
assert(src.includes('enTerminal ? 12000'), 'fantasma en terminal caduca antes');
assert(src.includes('Math.max(llegaApi, llegaIcono)'),
    'cuenta atrás nunca por delante del icono pintado');
assert(src.includes('salioEn <= ahoraMs'), '«salió de» solo si ya salió');
assert(!src.includes('dentro.length > 600'),
    'sin truncar paradas del encuadre por orden de datos');
assert(src.includes('if (n > 3) return'), 'AMB: 3 por línea y sonda');

console.log('ok noche estimados: sonda pasada, espera, dwell, dedupe, recorrido, pill, sondas');
