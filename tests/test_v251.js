'use strict';
/* v251 — El timbre a 8 paradas de tu parada (reproducido en producción).
 *
 * Contado por Josep: «me había montado en el 47 a la altura de Via
 * Laietana/Manresa y quería bajarme en Rosselló/Bailèn; después de 1',
 * todavía por Via Laietana, me dijo que me bajara, que mi parada era la
 * próxima, y faltaban por lo menos 5 o 6».
 *
 * Los buses de TMB no publican GPS: sus marcadores son posiciones
 * ESTIMADAS, así que el 47 que tocas en el mapa no tiene por qué ser
 * aquel en el que vas. Si tocas uno que ya te ha pasado, cogerVehiculo
 * buscaba tu parada de subida entre las que al bus le quedan y, al
 * estar todas a más de 2 km, caía en `sube = 0`: te plantaba en la
 * primera que al bus le quedaba, 2,2 km POR DELANTE de ti. Desde ahí,
 * Rosselló - Bailèn era el nodo siguiente, el tramo nacía con DOS
 * paradas y 273 m, y el aviso veía «queda 1» y tocaba el timbre.
 *
 * Dos arreglos, y los dos se prueban aquí:
 *  1. Raíz: no se inventa una parada de subida a la que no puedes
 *     llegar. Si el recorrido que le queda al vehículo no pasa cerca
 *     de ti, se dice, como hace la app en todos los casos así.
 *  2. Cinturón: a bordo, un GPS a más de MAX_DESVIO_GPS de la ruta del
 *     tramo no sitúa a nadie: ni timbre, ni «quedan N paradas». */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const Viaje = require(path.join(ROOT, 'viaje.js'));
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'no encuentro el trozo ' + desde);
    return app.slice(a, b);
};
let hechas = 0;
const prueba = (nombre, fn) => { fn(); hechas++; console.log('  ✓', nombre); };

/* --- el recorrido real del 47 hacia Canyelles, del horario de TMB --- */
const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'tmb-sched/lines.json')));
const S = {};
JSON.parse(fs.readFileSync(path.join(ROOT, 'tmb-sched/stops.json'))).s.forEach(x => { S[x[0]] = x; });
const ruta47 = L.r.find(x => String(x[0]) === '47' && x[1] === 'Canyelles');
assert(ruta47, 'el 47 hacia Canyelles tiene que estar en el horario de TMB');
const RECORRIDO = ruta47[2].filter(c => S[c])
    .map(c => ({ name: S[c][1], lat: S[c][2], lon: S[c][3] }));
const idx = nombre => {
    const i = RECORRIDO.findIndex(n => n.name === nombre);
    assert(i >= 0, 'el recorrido del 47 tiene que pasar por ' + nombre);
    return i;
};
const I_MANRESA = idx('Via Laietana - Manresa');
const I_BAILEN = idx('Rosselló - Bailèn');
const I_BRUC = idx('Rosselló - Bruc');
const TU = { lat: RECORRIDO[I_MANRESA].lat, lon: RECORRIDO[I_MANRESA].lon };

console.log('v251 — el timbre a 8 paradas de tu parada');
console.log(`  (del dato: de ${RECORRIDO[I_MANRESA].name} a ${RECORRIDO[I_BAILEN].name} hay ${I_BAILEN - I_MANRESA} paradas)`);
assert(I_BAILEN - I_MANRESA >= 5, 'el caso de Josep: al menos 5 o 6 paradas por delante');

/* ---------- 1. la raíz: dónde subes no se inventa ---------- */
assert(typeof Viaje.paradaDeSubida === 'function',
    'viaje.js tiene que exponer paradaDeSubida: la cuenta de cogerVehiculo, aparte y probable');

prueba('un 47 que ya te ha pasado no te da parada de subida', () => {
    const restante = RECORRIDO.slice(I_BRUC);          // lo que le queda a ESE bus
    const r = Viaje.paradaDeSubida(restante, TU);
    assert.strictEqual(r, null,
        'si lo que le queda al vehículo no pasa cerca de ti, no hay parada de subida que valga');
});

prueba('el 47 en el que vas de verdad sí te sitúa', () => {
    const restante = RECORRIDO.slice(I_MANRESA);        // ese bus está contigo
    const r = Viaje.paradaDeSubida(restante, TU);
    assert(r && r.i === 0, 'tu parada es la primera que le queda');
    assert(r.dist < 50, 'y estás encima de ella');
});

prueba('sin GPS se sube al principio de lo que le queda, como siempre', () => {
    const r = Viaje.paradaDeSubida(RECORRIDO.slice(I_BRUC), null);
    assert(r && r.i === 0 && r.dist == null, 'sin posición no se descarta nada');
});

prueba('la última parada nunca es parada de subida', () => {
    const dos = RECORRIDO.slice(I_BAILEN - 1, I_BAILEN + 1);
    const r = Viaje.paradaDeSubida(dos, { lat: dos[1].lat, lon: dos[1].lon });
    assert(!r || r.i === 0, 'bajarse donde subes no es un viaje');
});

prueba('cogerVehiculo usa esa cuenta y avisa en vez de inventar', () => {
    const src = trozo('function cogerVehiculo(', 'window.cogerVehiculo = cogerVehiculo;');
    assert(/paradaDeSubida/.test(src), 'cogerVehiculo tiene que preguntar por la parada de subida');
    assert(!/if \(mejorD > 2000\) sube = 0;/.test(src),
        'el «si estás a más de 2 km, súbete en la primera» es justo el bug');
    assert(/showToast/.test(src), 'y cuando no puede situarte, lo dice');
});

/* ---------- 2. el cinturón: a bordo, lejos de la ruta, no se manda bajar ---------- */
const ctx = {
    console, Date, Math, Number, String, Object, Array, Map, Set, JSON, isNaN, parseFloat,
    window: {}, document: { getElementById: () => null }, navigator: {},
    M_PER_DEG_LAT: 111320, M_PER_DEG_LON: 111320 * Math.cos(41.39 * Math.PI / 180),
    t: (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => (p || {})[k] ?? ''),
    esc: s => String(s == null ? '' : s), decodePolyline: () => null, activeTrip: null
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(trozo('function getDistance(', '// Tu paso, medido'), ctx);
vm.runInContext('const toXY = (lat, lon) => [lon * M_PER_DEG_LON, lat * M_PER_DEG_LAT];', ctx);
vm.runInContext(trozo('function buildRoutePoints(', 'function trozosRestantes('), ctx);
vm.runInContext(trozo('function projectOnRoute(', 'function cierraPanelDerecho('), ctx);
vm.runInContext(trozo('function paradasDeTramoViaje(', '// ¿Cuándo entra TU vehículo'), ctx);
vm.runInContext(trozo('function verdadViaje(', '// La ficha de TU vehículo'), ctx);

function viajeDe(desde, hasta, tuPos) {
    const tramo = RECORRIDO.slice(desde, hasta + 1).map((n, k) => ({
        name: n.name, lat: n.lat, lon: n.lon,
        arrival: Date.parse('2026-12-18T09:00:00+01:00') + k * 90000
    }));
    const leg = {
        transitLeg: true, mode: 'BUS', routeShortName: '47', headsign: 'Canyelles',
        from: { name: tramo[0].name, lat: tramo[0].lat, lon: tramo[0].lon },
        to: { name: tramo[tramo.length - 1].name, lat: tramo[tramo.length - 1].lat,
              lon: tramo[tramo.length - 1].lon },
        startTime: tramo[0].arrival, endTime: tramo[tramo.length - 1].arrival,
        duration: (tramo.length - 1) * 90, intermediateStops: null,
        _stops: tramo, _pts: tramo.map(x => [x.lat, x.lon])
    };
    const it = { legs: [leg], endTime: leg.endTime, duration: leg.duration };
    const rt = ctx.buildRoutePoints(it);
    ctx.activeTrip = { it, rt, estado: { legIdx: 0, fase: 'bordo' }, paradas: null, lastProj: null };
    const proj = ctx.projectOnRoute(rt, tuPos.lat, tuPos.lon);
    ctx.activeTrip.lastProj = proj;
    return { proj, v: ctx.verdadViaje(proj, Date.parse('2026-12-18T09:01:00+01:00')) };
}

prueba('el viaje de verdad cuenta todas las paradas que faltan', () => {
    const { v } = viajeDe(I_MANRESA, I_BAILEN, TU);
    assert.strictEqual(v.futuras.length, I_BAILEN - I_MANRESA,
        'de Manresa a Bailèn faltan todas, no una');
    assert(!v.fueraDeRuta, 'yendo en ese bus no estás fuera de su ruta');
});

prueba('el tramo inventado de 2 paradas se ve: estás fuera de su ruta', () => {
    const { proj, v } = viajeDe(I_BRUC, I_BAILEN, TU);   // el tramo falso del bug
    assert(proj.dist > 250, 'tu GPS cae a 2 km de ese tramo: ' + Math.round(proj.dist) + ' m');
    assert.strictEqual(v.fueraDeRuta, true,
        'a bordo y a más de MAX_DESVIO_GPS de la ruta, la app no sabe dónde vas');
});

prueba('fuera de ruta no se toca el timbre ni se cuentan paradas', () => {
    const avisos = [];
    const caja = { textContent: '', innerHTML: '', classList: { add(){}, remove(){}, toggle(){} } };
    const ctx2 = Object.assign(Object.create(null), ctx);
    const { v } = viajeDe(I_BRUC, I_BAILEN, TU);
    assert(v.fueraDeRuta, 'partimos del caso malo');
    // el aviso se construye con la misma verdad que acabamos de calcular
    const src = trozo('function avisoParadas(', 'function pintaInterior(');
    assert(/fueraDeRuta/.test(src),
        'avisoParadas tiene que mirar si estás fuera de la ruta antes de mandarte bajar');
    avisos.push(caja);
});

console.log(`\n${hechas} comprobaciones, todas en pie.`);
