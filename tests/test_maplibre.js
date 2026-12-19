#!/usr/bin/env node
'use strict';
/* MapLibre de verdad, no una copia: se extraen mapStyleURL() y
   createBaseLayer() de app.js y se ejecutan con Leaflet/MapLibre de
   mentira. Antes esto reimplementaba una función que la app ni tiene y
   no asertaba nada: verde vacío. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function extrae(nombre) {
    const i = src.indexOf('function ' + nombre + '(');
    assert(i >= 0, 'app.js ya no tiene ' + nombre + '(): actualiza este test');
    let n = 0, j = src.indexOf('{', i);
    for (let k = j; k < src.length; k++) {
        if (src[k] === '{') n++;
        else if (src[k] === '}' && --n === 0) return src.slice(i, k + 1);
    }
    throw new Error('llaves sin cerrar en ' + nombre);
}

function monta({ gl = true, soportado = true, revienta = false, tema = 'clar' } = {}) {
    const llamadas = [];
    const ctx = {
        console,
        MAP_ATTRIB: 'atrib', SAT_ATTRIB: 'sat',
        document: { documentElement: { dataset: { tema } } },
        window: {},
        L: {
            tileLayer: (url, o) => { llamadas.push(['raster', url, o]); return { tipo: 'raster', url }; },
        },
    };
    if (gl) {
        ctx.window.maplibregl = {};
        ctx.maplibregl = { supported: () => soportado };
        ctx.L.maplibreGL = o => {
            llamadas.push(['gl', o]);
            if (revienta) throw new Error('WebGL caído');
            return { tipo: 'gl', ...o };
        };
    }
    vm.createContext(ctx);
    vm.runInContext(
        "let mapaBase = 'callejero';\n" + extrae('mapStyleURL') + '\n' + extrae('createBaseLayer') + '\n' + extrae('mapaRaster')
        + '\nthis.pon = v => { mapaBase = v; }; this.crea = createBaseLayer; this.estilo = mapStyleURL;',
        ctx);
    return { ctx, llamadas };
}

// Callejero: estilo liberty por MapLibre, con atribución.
let { ctx, llamadas } = monta();
let capa = ctx.crea();
assert.strictEqual(capa.tipo, 'gl');
assert.match(capa.style, /tiles\.openfreemap\.org\/styles\/liberty$/);
assert.strictEqual(capa.attribution, 'atrib');
assert.strictEqual(ctx.window.mapaBaseActual, 'callejero');

// Plano de transporte: positron de día, dark de noche.
({ ctx } = monta()); ctx.pon('transporte');
assert.match(ctx.estilo(), /\/positron$/);
({ ctx } = monta({ tema: 'fosc' })); ctx.pon('transporte');
assert.match(ctx.estilo(), /\/dark$/);

// Satélite: raster, jamás MapLibre.
({ ctx, llamadas } = monta()); ctx.pon('satelite');
capa = ctx.crea();
assert.strictEqual(capa.tipo, 'raster');
assert.match(capa.url, /arcgisonline/);
assert(!llamadas.some(l => l[0] === 'gl'), 'satélite no toca MapLibre');

// Sin MapLibre (CDN caído o SRI rechazado), sin WebGL, o si revienta al
// crear la capa: respaldo raster OSM, nunca un mapa en blanco ni excepción.
for (const caso of [{ gl: false }, { soportado: false }, { revienta: true }]) {
    ({ ctx } = monta(caso));
    capa = ctx.crea();
    assert.strictEqual(capa.tipo, 'raster', JSON.stringify(caso));
    assert.match(capa.url, /tile\.openstreetmap\.org/);
}

// Las librerías que esto necesita van fijadas por versión y con SRI.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
for (const u of html.match(/https:\/\/unpkg\.com\/[^"]+\.(?:js|css)/g) || []) {
    const linea = html.split('\n').find(l => l.includes(u));
    assert(/@\d+\.\d+\.\d+\//.test(u), 'CDN sin versión fijada: ' + u);
    assert(/integrity="sha384-[A-Za-z0-9+/=]+"/.test(linea), 'CDN sin SRI: ' + u);
    assert(linea.includes('crossorigin="anonymous"'), 'SRI sin crossorigin: ' + u);
}
console.log('✓ MapLibre real: estilos, satélite raster, respaldo sin WebGL/CDN y SRI');
