'use strict';
// v243: el raíl de la izquierda solo enseña los operadores que llegan a lo
// que estás mirando. Antes salían los diez botones en todas partes: en
// Lleida ofrecía Bicing, por Girona el Tram y en Mataró el bus de TMB, y
// encenderlos no traía nada porque esos operadores no pasan por ahí.
//
// Este test comprueba dos cosas distintas:
//   1. que cobertura.json dice la verdad — se reimplementa aquí el mismo
//      cálculo de celdas que hace capas.js, a propósito por separado, para
//      que un fallo en uno no se tape con el mismo fallo en el otro;
//   2. que el cliente está cableado y, sobre todo, que si el fichero NO
//      llega no se esconde nada (peor que diez botones es ninguno).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

assert(rd('index.html').includes('>v256<') && rd('index.html').includes('app.js?v=256') &&
    rd('sw.js').includes('transport-bcn-v256') && rd('sw.js').includes("const VER = 'v=256'") &&
    rd('intro.js').includes('somhi_intro_v256'), 'v243 coherente index/sw/intro');
assert(require('./ci_ejecuta')(rd('.github/workflows/ci.yml'), 'test_v243.js'), 'CI v243');

// --- 1. El fichero de cobertura -----------------------------------------
const cob = JSON.parse(rd('cobertura.json'));
assert(cob.celda > 0 && cob.celda <= 0.05, 'celda de rejilla razonable');
assert(Array.isArray(cob.estatales) && cob.estatales.includes('nap'),
    'ES es estatal: el NAP cubre toda España; CAT va por celdas');

// Todos los modos del raíl tienen cobertura compilada (si se añade un
// operador y se olvida el compilador, aquí salta).
const capas = rd('capas.js');
const listaModos = capas.slice(capas.indexOf('const MODOS = ['), capas.indexOf('const LLAVE ='));
const ids = [...listaModos.matchAll(/\{ id: '([a-z]+)',/g)].map(m => m[1]);
assert(ids.length >= 9, 'leídos los modos de capas.js: ' + ids.join(','));
ids.forEach(id => {
    if (id === 'nap') return;   // ES es estatal (NAP): sin celdas, nunca se esconde
    assert(cob.modos[id], `cobertura de ${id} compilada`);
    const filas = Object.keys(cob.modos[id]);
    assert(filas.length > 0, `${id} tiene celdas`);
    filas.forEach(y => {
        assert(Number.isInteger(Number(y)), `${id}: fila ${y} es un entero`);
        assert(Array.isArray(cob.modos[id][y]) && cob.modos[id][y].length,
            `${id}: la fila ${y} trae columnas`);
    });
});

// Mismo cálculo que capas.js, escrito aparte: caja con margen -> celdas.
const C = cob.celda;
function toca(id, lat, lon, margenM) {
    const g = cob.modos[id];
    if (!g) return true;
    const dLat = margenM / 111320;
    const dLon = margenM / (111320 * Math.cos(lat * Math.PI / 180));
    const y0 = Math.floor((lat - dLat) / C), y1 = Math.floor((lat + dLat) / C);
    const x0 = Math.floor((lon - dLon) / C), x1 = Math.floor((lon + dLon) / C);
    for (let y = y0; y <= y1; y++) {
        for (const x of g[String(y)] || []) if (x >= x0 && x <= x1) return true;
    }
    return false;
}

// Lo que se puede coger en cada sitio, según la realidad de la calle.
// El margen es de 1,2 km, el mismo con el que el botón aparece.
const M = 1200;
const SITIOS = [
    // sitio                      lat        lon       sí                                                no
    ['Barcelona, Pl. Catalunya', 41.3874, 2.1686, ['renfe', 'fgc', 'metro', 'bus', 'amb', 'tram', 'bicing', 'taxi'], []],
    ['Badalona, Gorg',           41.4453, 2.2290, ['renfe', 'metro', 'tram', 'bus'],                       ['fgc']],
    ['Sabadell centre',          41.5463, 2.1086, ['renfe', 'fgc'],              ['bus', 'metro', 'tram', 'bicing', 'taxi']],
    ['Terrassa',                 41.5610, 2.0100, ['renfe', 'fgc'],              ['bus', 'metro', 'tram', 'bicing', 'taxi', 'amb']],
    ['Lleida',                   41.6176, 0.6200, ['renfe'],                     ['bus', 'metro', 'tram', 'bicing', 'taxi', 'amb', 'fgc']],
    ['Girona',                   41.9794, 2.8214, ['renfe'],                     ['bus', 'metro', 'tram', 'bicing', 'taxi', 'amb', 'fgc']],
    ['Mataró',                   41.5390, 2.4450, ['renfe'],                     ['bus', 'metro', 'tram', 'bicing', 'taxi', 'fgc']],
    ['Castelldefels',            41.2800, 1.9760, ['renfe', 'amb'],              ['metro', 'tram', 'bicing', 'taxi', 'fgc']],
    ['Madrid, Sol',              40.4168, -3.7038, [],                           ['renfe', 'fgc', 'metro', 'bus', 'amb', 'tram', 'bicing', 'taxi']]
];
SITIOS.forEach(([nombre, lat, lon, si, no]) => {
    si.forEach(id => assert(toca(id, lat, lon, M), `${nombre}: debería haber ${id}`));
    no.forEach(id => assert(!toca(id, lat, lon, M), `${nombre}: NO debería salir ${id}`));
});

// --- 2. El cliente -------------------------------------------------------
assert(capas.includes("const COBERTURA = 'cobertura.json'"), 'capas.js pide cobertura.json');
assert(/PAD_VER\s*=\s*\d+/.test(capas) && /PAD_FUERA\s*=\s*\d+/.test(capas), 'márgenes declarados');
const padVer = Number(capas.match(/PAD_VER\s*=\s*(\d+)/)[1]);
const padFuera = Number(capas.match(/PAD_FUERA\s*=\s*(\d+)/)[1]);
assert(padFuera > padVer, 'histéresis: cuesta más irse que aparecer, o parpadearía al pasear');
assert(capas.includes("m.on('moveend zoomend', repasa)"), 'se repasa al soltar el mapa');
assert(/setTimeout\(\(\) => \{ try \{ recalculaCobertura\(\)/.test(capas),
    'con respiro: a media pasada la vista está a medio camino');
assert(capas.includes("cob.estatales.has(m.id)"), 'los estatales no se esconden nunca');
assert(capas.includes("abierto !== m.id"), 'no se le quita el botón a un panel abierto');
assert(/if \(MODOS\.every\(m => nuevo\[m\.id\]\)\)/.test(capas), 'jamás el raíl vacío');

// Si el fetch falla, `cob` se queda en null, recalculaCobertura() sale antes
// de tocar nada y `fuera` se queda vacío: todos los botones visibles.
const carga = capas.slice(capas.indexOf('function cargaCobertura'), capas.indexOf('function cajaConMargen'));
assert(/\.catch\(e => \{/.test(carga) && carga.includes('cob = null'),
    'sin fichero no se esconde nada');
assert(/function recalculaCobertura\(\) \{\s*\n\s*const mapa = elMapa\(\);\s*\n\s*if \(!mapa \|\| !cob\) return;/.test(capas),
    'sin cobertura cargada, recalcular no hace nada');

// Esconder es cosmético: no puede tocar el estado de la capa.
const bloque = capas.slice(capas.indexOf('function pintaCobertura'), capas.indexOf('const on = id =>'));
assert(!/estado\[/.test(bloque) && !/avisa\(/.test(bloque),
    'pintaCobertura no apaga capas, solo esconde botones');

// --- 3. El CSS y el compilador ------------------------------------------
const css = rd('styles.css');
assert(/\.capa-btn\.capa-fuera \{ display: none; \}/.test(css), 'el botón fuera de zona no deja hueco');
assert(css.includes('.capa-btn.capa-entra') && css.includes('@keyframes capa-entra'),
    'al volver a su zona, el botón entra con fundido');
assert(/@media \(prefers-reduced-motion: reduce\) \{\s*\n\s*\.capa-btn\.capa-entra \{ animation: none; \}/.test(css),
    'quien no quiera animaciones no las tiene');

const build = rd('scripts/build_cobertura.py');
assert(build.includes('NADA DE CAJAS A OJO'), 'el compilador sale de las paradas reales');
['tmb-sched/stops.json', 'amb-bus/stops.json', 'cat-bus/stops.json', 'fgc-sched.json',
 'tram-sched.json', 'taxi-parades.json', 'andenes-metro.json', 'RENFE_STATIONS'].forEach(f =>
    assert(build.includes(f), 'el compilador lee ' + f));
assert(rd('.github/workflows/cobertura.yml').includes('build_cobertura.py'),
    'hay workflow que la mantiene al día');

const celdas = ids.filter(id => cob.modos[id]).reduce((n, id) => n + Object.values(cob.modos[id]).reduce((a, b) => a + b.length, 0), 0);
console.log(`test_v243 OK: ${ids.length} operadores, ${celdas} celdas de ${C}°, ` +
    `aparece a ${padVer} m y se va a ${padFuera} m`);
