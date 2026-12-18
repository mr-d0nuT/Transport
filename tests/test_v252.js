'use strict';
/* v252 — el tren pintado en tu estación cuando aún faltan 4 minutos.
 *
 * Captura de Josep (R16 a Sant Vicenç de Calders, espera en
 * Altafulla-Tamarit para bajar en Torredembarra): la banda de abajo
 * decía «entra en 3 min 55 s» y, arriba, el icono del tren estaba
 * clavado en Altafulla-Tamarit, como si ya hubiera llegado.
 *
 * Por qué: tu ruta EMPIEZA en tu estación. Un tren que todavía no ha
 * llegado cae por detrás del primer punto, y projectOnRoute recorta
 * (t = max(0, min(1, t))), así que su `along` vale 0 y se queda en el
 * arranque. posicionVehiculoInterior remataba con
 *     if (along <= ventana[0].along) return centro(0);
 * que es el centro exacto de la primera estación. Un tren a 5 km de ti
 * se pintaba encima de tu andén, contradiciendo a la cuenta atrás de la
 * misma pantalla.
 *
 * Lo que debe pasar: mientras viene, se pinta ANTES de tu estación, en
 * el tramo gris de aproximación, y se va acercando con la cuenta. Que
 * las dos cosas de la pantalla digan lo mismo. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'no encuentro el trozo ' + desde);
    return app.slice(a, b);
};
let hechas = 0;
const prueba = (nombre, fn) => { fn(); hechas++; console.log('  ✓', nombre); };

/* --- estaciones reales, del horario de Renfe que lleva la app --- */
const MD = JSON.parse(fs.readFileSync(path.join(ROOT, 'renfe-md.json')));
const est = nombre => {
    const s = MD.stops.find(x => x[1] === nombre);
    assert(s, 'falta ' + nombre + ' en renfe-md.json');
    return { nombre: s[1], lat: s[2], lon: s[3] };
};
const ALTAFULLA = est('Altafulla-Tamarit');
const TORREDEMBARRA = est('Torredembarra');
const TARRAGONA = est('Tarragona');   // de donde viene el R16

const ctx = {
    console, Date, Math, Number, String, Object, Array, Map, Set, JSON, isNaN, parseFloat,
    window: {}, document: { getElementById: () => null },
    M_PER_DEG_LAT: 111320, M_PER_DEG_LON: 111320 * Math.cos(41.14 * Math.PI / 180)
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(trozo('function getDistance(', '// Tu paso, medido'), ctx);
vm.runInContext('const toXY = (lat, lon) => [lon * M_PER_DEG_LON, lat * M_PER_DEG_LAT];', ctx);
vm.runInContext(trozo('function buildRoutePoints(', 'function trozosRestantes('), ctx);
vm.runInContext(trozo('function projectOnRoute(', 'function cierraPanelDerecho('), ctx);
vm.runInContext(trozo('function posicionVehiculoInterior(', '// v206: hora estimada de llegada'), ctx);

/* tu viaje: subes en Altafulla, bajas en Torredembarra */
const it = { legs: [{ transitLeg: true, mode: 'RAIL', routeShortName: 'R16',
    _pts: [[ALTAFULLA.lat, ALTAFULLA.lon], [TORREDEMBARRA.lat, TORREDEMBARRA.lon]] }] };
const rt = ctx.buildRoutePoints(it);
const ventana = [ALTAFULLA, TORREDEMBARRA].map(e => {
    const p = ctx.projectOnRoute(rt, e.lat, e.lon);
    return { nombre: e.nombre, lat: e.lat, lon: e.lon, along: p.along };
});
const centro0 = ctx.posicionVehiculoInterior(ventana, ventana[0].along, false);
const centro1 = ctx.posicionVehiculoInterior(ventana, ventana[1].along, false);

console.log('v252 — el tren en tu estación cuatro minutos antes de llegar');
console.log(`  (cinta: ${ventana[0].nombre} al ${centro0}% y ${ventana[1].nombre} al ${centro1}%)`);

/* el R16 viene de Tarragona: a mitad de camino, unos 4 min de Altafulla */
const VIENE = { lat: (TARRAGONA.lat + ALTAFULLA.lat) / 2, lon: (TARRAGONA.lon + ALTAFULLA.lon) / 2 };
const pv = ctx.projectOnRoute(rt, VIENE.lat, VIENE.lon);

prueba('el tren que viene cae por detrás del arranque de tu ruta', () => {
    assert.strictEqual(pv.seg, 0, 'se engancha al primer tramo');
    assert.strictEqual(pv.t, 0, 'y recortado a su principio');
    assert.strictEqual(pv.along, 0, 'por eso su «along» vale 0');
    assert(pv.dist > 1000, 'cuando de verdad está a ' + Math.round(pv.dist) + ' m de ti');
});

prueba('un tren que aún no ha llegado NO se pinta en tu estación', () => {
    const pct = ctx.posicionVehiculoInterior(ventana, pv.along, false,
        { viene: true, falta: 3 * 60000 + 55000 });
    assert(pct != null, 'se sigue viendo: saber que viene es media respuesta');
    assert(pct < centro0 - 1,
        `tiene que ir ANTES de ${ventana[0].nombre} (${centro0}%), y salió ${pct}%`);
    assert(pct >= 0, 'pero dentro de la cinta');
});

prueba('cuanto menos falta, más cerca de tu estación', () => {
    const lejos = ctx.posicionVehiculoInterior(ventana, 0, false, { viene: true, falta: 6 * 60000 });
    const cerca = ctx.posicionVehiculoInterior(ventana, 0, false, { viene: true, falta: 30000 });
    assert(cerca > lejos, `a 30 s (${cerca}%) tiene que estar más cerca que a 6 min (${lejos}%)`);
    assert(cerca < centro0, 'y hasta que no llega, no pisa la estación');
});

prueba('sin cuenta atrás se dice que viene, sin fingir precisión', () => {
    const pct = ctx.posicionVehiculoInterior(ventana, 0, false, { viene: true, falta: null });
    assert(pct != null && pct < centro0 && pct > 0, 'en el tramo de aproximación, a medio camino');
});

prueba('el tren que YA está en tu estación sí se pinta en ella', () => {
    const p = ctx.projectOnRoute(rt, ALTAFULLA.lat, ALTAFULLA.lon);
    assert.strictEqual(ctx.posicionVehiculoInterior(ventana, p.along, false), centro0);
});

prueba('a bordo, entre estaciones, nada cambia', () => {
    const medio = { lat: (ALTAFULLA.lat + TORREDEMBARRA.lat) / 2,
                    lon: (ALTAFULLA.lon + TORREDEMBARRA.lon) / 2 };
    const p = ctx.projectOnRoute(rt, medio.lat, medio.lon);
    const pct = ctx.posicionVehiculoInterior(ventana, p.along, false);
    assert(pct > centro0 && pct < centro1, 'entre las dos, como siempre');
});

prueba('pintaInterior distingue «viene» de «ya está»', () => {
    const src = trozo('let pctVehiculo = aBordo', 'const claveVeh =');
    assert(/viene/.test(src), 'el caso «todavía viene» tiene que existir en pintaInterior');
    assert(!/if \(pv && pv\.along != null\) pctVehiculo = posicionVehiculoInterior\(ventana, pv\.along, hueco\);/.test(src),
        'el mapeo a secas es justo el que lo clavaba en tu andén');
});

console.log(`\n${hechas} comprobaciones, todas en pie.`);
