#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

const BROWSER_SCRIPTS = [
    'app.js', 'sw.js', 'db.js',
    'bottom_sheet.js', 'capas.js', 'network.js', 'paradas.js',
    'vehicles.js', 'estimados.js', 'encuadre.js', 'logos.js', 'timeline.js'
];

// 1. Validar sintaxis de todos los scripts del cliente y Service Worker
for (const rel of BROWSER_SCRIPTS) {
    const file = path.join(ROOT, rel);
    const src = fs.readFileSync(file, 'utf8');
    new vm.Script(src, { filename: rel });
}
console.log(`✓ Sintaxis JS válida en ${BROWSER_SCRIPTS.length} módulos del cliente`);

// 2. Validar bloques <script> inline de index.html
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
inlineScripts.forEach((m, i) => {
    new vm.Script(m[1], { filename: `index.html#inline-${i + 1}` });
});
assert(!html.includes('worker.js'), 'index.html no debe referenciar worker.js');
console.log(`✓ Sintaxis válida en ${inlineScripts.length} script(s) inline de index.html`);

// 3. Validar integridad de LANGS e I18N en app.js
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
assert(!appSrc.includes("new Worker('worker.js')"), 'app.js no debe instanciar worker.js sin uso');
assert(!appSrc.includes('window._refreshInterval'), 'app.js no debe tener el visibilitychange duplicado');

const langsBlock = appSrc.match(/const LANGS = (\{[\s\S]*?\n\s*\});/);
const i18nBlock = appSrc.match(/const I18N = (\{[\s\S]*?\n\s*\});/);
assert(langsBlock && i18nBlock, 'Deben existir LANGS e I18N en app.js');
const LANGS = vm.runInNewContext(`(${langsBlock[1]})`);
const I18N = vm.runInNewContext(`(${i18nBlock[1]})`);

for (const code of ['ca', 'es', 'en']) {
    assert.deepStrictEqual(Object.keys(LANGS[code]).sort(), ['flag', 'name'], `LANGS.${code} solo debe contener name y flag`);
}
for (const key of [
    'Origen', 'Destino', 'Próximas paradas', 'posición calculada', 'parado',
    'Todos', 'Ninguno', 'Con ascensor', 'Cerrar parada', '{n} operadores',
    'Pasar a modo claro', 'Pasar a modo oscuro', 'Modo claro u oscuro',
    'Cambiar capa del mapa', '🚇 Plano de transporte', '🗺️ Mapa callejero', '🛰️ Vista satélite'
]) {
    assert(I18N.ca[key], `Falta '${key}' en I18N.ca`);
    assert(I18N.en[key], `Falta '${key}' en I18N.en`);
}
console.log('✓ Diccionarios LANGS e I18N verificados (ca / es / en)');

// 3B. Validar invariantes entre capas, vehículos, paradas, red y panel lateral
const vehSrc = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(!vehSrc.includes("Capas.on('tren')"), "vehicles.js no debe usar el modo obsoleto 'tren'");
const parSrc = fs.readFileSync(path.join(ROOT, 'paradas.js'), 'utf8');
assert(parSrc.includes("activo('altres')) quiereCat = true"), "paradas.js debe activar quiereCat con 'altres'");
assert(parSrc.includes('slice(0, 4)'), 'paradas.js debe admitir hasta 4 colores de línea en intercambiadores');
const netSrc = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
assert(netSrc.includes("=== 'amb'"), "network.js debe tratar 'amb' con trazo fino de autobús");
const estSrc = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estSrc.includes('destaca'), 'estimados.js debe exponer destaca() para atenuar líneas ajenas');
assert(!estSrc.includes('class="veh-aprox"'), 'estimados.js no debe pintar el símbolo ≈ en la píldora del vehículo');
assert(estSrc.includes('tramoVia'), 'estimados.js debe coser y seguir el trazado real entre paradas');
assert(vehSrc.includes('reparteVehiculos'), 'vehicles.js debe exponer reparteVehiculos para evitar solapes');
// Críticos en vivo: ningún fetch sin timeout, refresco encolado, icono que
// sigue al dato, marca de obsoleto e IDs estables (nada de Math.random).
for (const [nombre, src] of [['vehicles.js', vehSrc], ['estimados.js', estSrc]]) {
    assert(src.includes('fetchConTimeout'), `${nombre} debe pedir datos con timeout`);
    assert(src.includes('pendiente = true'), `${nombre} debe encolar el refresco si hay uno en vuelo`);
    assert(src.includes('iconoCambia'), `${nombre} debe rehacer el icono cuando cambia lo que enseña`);
    assert(src.includes('veh-obsoleto'), `${nombre} debe marcar el dato obsoleto`);
}
assert(!vehSrc.includes('Math.random'), 'vehicles.js no debe inventar IDs aleatorios de vehículo');
assert(vehSrc.includes('offset='), 'vehicles.js debe paginar FGC más allá de 100 trenes');
assert(vehSrc.includes('coordValida'), 'vehicles.js debe validar coordenadas e IDs de Renfe/FGC');
assert(parSrc.includes('separaSolapadas'), 'paradas.js debe separar iconos de estaciones solapadas');
const sheetSrc = fs.readFileSync(path.join(ROOT, 'bottom_sheet.js'), 'utf8');
assert(!sheetSrc.includes('offsetParent'), 'bottom_sheet.js no debe depender de offsetParent bajo .vacia');
assert(html.includes('cierraFicha()'), 'index.html debe incluir botón para cerrar la parada seleccionada');
assert(html.includes('cambiaCapaMapa()'), 'index.html debe incluir botón para cambiar la capa del mapa');
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const swVer = (swSrc.match(/transport-bcn-(v\d+)/) || [])[1];
const htmlVer = (html.match(/id="appVer">(v\d+)</) || [])[1];
assert(swVer && swVer === htmlVer, `La versión visible en index.html (${htmlVer}) debe coincidir con sw.js (${swVer})`);
console.log('✓ Invariantes de capas, paradas, red, vehículos y panel lateral verificados');

// 4. Pruebas unitarias del Cloudflare Worker (relay/worker.js)
(async () => {
    const workerUrl = pathToFileURL(path.join(ROOT, 'relay', 'worker.js')).href;
    const mod = await import(workerUrl);
    const worker = mod.default;
    const env = { AMB_API_KEY: 'test-amb', TMB_APP_ID: 'test-id', TMB_APP_KEY: 'test-key' };

    // Salud sin Origin (como curl en GitHub Actions)
    const rHealth = await worker.fetch(new Request('https://relay.example/'), env, {});
    assert.strictEqual(rHealth.status, 200);
    const jHealth = await rHealth.json();
    assert.strictEqual(jHealth.ok, true);
    assert.strictEqual(jHealth.clave, true);
    assert.strictEqual(jHealth.tmb, true);

    // Rechazo temprano 403 ante Origin externo no autorizado
    const rBadOrigin = await worker.fetch(new Request('https://relay.example/amb/disruptions', {
        headers: { Origin: 'https://evil.example' }
    }), env, {});
    assert.strictEqual(rBadOrigin.status, 403);

    // Origin permitido (GitHub Pages)
    const rGoodOrigin = await worker.fetch(new Request('https://relay.example/', {
        headers: { Origin: 'https://mr-d0nut.github.io' }
    }), env, {});
    assert.strictEqual(rGoodOrigin.status, 200);
    assert.strictEqual(rGoodOrigin.headers.get('Access-Control-Allow-Origin'), 'https://mr-d0nut.github.io');

    // Bloqueo SSRF ante host no permitido en ?url=
    const rSsrf = await worker.fetch(new Request('https://relay.example/?url=https://example.com/secret'), env, {});
    assert.strictEqual(rSsrf.status, 403);

    // Límite de tamaño en POST (> 64 KB -> 413)
    const bigBody = 'x'.repeat(70 * 1024);
    const rBig = await worker.fetch(new Request('https://relay.example/?url=https://horarios.renfe.com/cer/horarios', {
        method: 'POST',
        body: bigBody
    }), env, {});
    assert.strictEqual(rBig.status, 413);

    // Ruta desconocida: 404, no salud disfrazada
    const r404 = await worker.fetch(new Request('https://relay.example/no-existe'), env, {});
    assert.strictEqual(r404.status, 404);

    // bbox inválido o invertido: 400, no flota entera ni vacío silencioso
    const rBbox = await worker.fetch(new Request('https://relay.example/renfe/flota?bbox=41,2,40,3'), env, {});
    assert.strictEqual(rBbox.status, 400);

    // Ruta TMB fuera de la allowlist de prefijos: 403
    const rTmb = await worker.fetch(new Request('https://relay.example/tmb/v1/admin/secretos'), env, {});
    assert.strictEqual(rTmb.status, 403);

    // POST de pasarela solo a horarios de Renfe
    const rPost = await worker.fetch(new Request('https://relay.example/?url=https://opendata.tram.cat/x', {
        method: 'POST', body: '{}'
    }), env, {});
    assert.strictEqual(rPost.status, 403);

    console.log('✓ Cloudflare Worker (relay/worker.js) verificado: salud, CORS 403, anti-SSRF, límite POST 413, 404, bbox y allowlists');
})().catch(err => {
    console.error('FALLO EN TESTS:', err);
    process.exit(1);
});
