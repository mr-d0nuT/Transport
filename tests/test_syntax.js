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

assert.deepStrictEqual(Object.keys(LANGS.en).sort(), ['flag', 'name'], 'LANGS.en solo debe contener name y flag');
for (const key of ['Origen', 'Destino', 'Próximas paradas', 'posición calculada', 'parado', 'Todos', 'Ninguno', 'Con ascensor']) {
    assert(I18N.ca[key], `Falta '${key}' en I18N.ca`);
    assert(I18N.en[key], `Falta '${key}' en I18N.en`);
}
console.log('✓ Diccionarios LANGS e I18N verificados (ca / es / en)');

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

    console.log('✓ Cloudflare Worker (relay/worker.js) verificado: salud, CORS 403, anti-SSRF y límite POST 413');
})().catch(err => {
    console.error('FALLO EN TESTS:', err);
    process.exit(1);
});
