#!/usr/bin/env node
'use strict';
/* Humo de verdad: la app abierta en un navegador real no puede soltar ni
   un error de JavaScript al arrancar. Necesita puppeteer, que no está en
   el repo (la app no tiene dependencias); sin él, se salta diciéndolo, en
   vez de ponerse rojo por algo que no es culpa del código. */
let puppeteer;
try {
    puppeteer = require('puppeteer');
} catch {
    // Salto EXPLÍCITO, no un verde vacío: en Actions sale como warning en
    // el resumen, y quien quiera el humo de navegador obligatorio lo pide
    // con TRANSPORT_REQUIRE_PUPPETEER=1 y entonces la falta es un fallo.
    const msg = 'test_page SALTADO (no ejecutado): falta puppeteer; '
        + 'el arranque en navegador real NO se ha comprobado en esta tirada';
    if (process.env.TRANSPORT_REQUIRE_PUPPETEER === '1') {
        console.error('::error::' + msg);
        process.exit(1);
    }
    console.log('::warning::' + msg);
    process.exit(0);
}
const { exec } = require('child_process');
const assert = require('assert');

(async () => {
    const server = exec('npx --yes http-server -p 8081 -c-1', { cwd: __dirname + '/..' });
    const browser = await puppeteer.launch({ headless: 'new' });
    try {
        const page = await browser.newPage();
        const errores = [];
        page.on('pageerror', e => errores.push(String(e && e.message)));
        page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
        await new Promise(r => setTimeout(r, 2500));
        await page.goto('http://127.0.0.1:8081', { waitUntil: 'load', timeout: 30000 });
        await new Promise(r => setTimeout(r, 6000));
        // Los 404 de datos que solo existen publicados (las celdas del NAP)
        // no son un fallo del código: aquí se miran los errores de JS.
        const graves = errores.filter(e => !/404|Failed to load resource/i.test(e));
        assert.strictEqual(graves.length, 0, 'errores de JS al arrancar:\n  ' + graves.join('\n  '));
        console.log('test_page OK: la app arranca en un navegador real sin errores de JS');
    } finally {
        await browser.close();
        server.kill();
    }
})().catch(e => { console.error(e.message || e); process.exit(1); });
