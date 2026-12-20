#!/usr/bin/env node
'use strict';
/* v193: el triestado es UN interruptor deslizante de 3 posiciones,
   no tres iconos/botones separados (Josep). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const capas = rd('capas.js'), css = rd('styles.css');

// Un solo control: slider vertical 0..2, sin botones por posición.
assert.ok(capas.includes("sw.className = 'vista-switch'"), 'un solo interruptor');
assert.ok(capas.includes("setAttribute('role', 'slider')"), 'role slider');
assert.ok(capas.includes("aria-valuemin', '0'") && capas.includes("aria-valuemax', '2'"), 'tres detentes');
assert.ok(capas.includes("aria-orientation', 'vertical'"), 'vertical');
assert.ok(!capas.includes('vista-btn') && !capas.includes('vista-ctl'), 'sin tres botones');
assert.ok(!css.includes('.vista-btn') && !css.includes('.vista-ctl'), 'CSS sin tres botones');
assert.strictEqual((capas.match(/createElement\('button'\)/g) || []).length >= 1, true);

// Orden del raíl: transportes / todo / paradas, pulgar al detente.
assert.ok(capas.includes("ORDEN_VISTA = ['transportes', 'ambos', 'paradas']"), 'orden del carril');
assert.ok(capas.includes("setProperty('--pos'"), 'pulgar según posición');
assert.ok(css.includes('.vista-rail') && css.includes('.vista-thumb')
    && css.includes('translateY(calc(var(--pos) * 28px))'), 'carril y pulgar deslizante');
assert.ok(css.includes('touch-action: none'), 'arrastre sin mover el mapa');

// Interacción: tocar tercio, arrastrar y teclado.
assert.ok(capas.includes("'pointerdown'") && capas.includes("'pointermove'"), 'tocar y arrastrar');
assert.ok(capas.includes('desdeY(e.clientY)'), 'detente según altura tocada');
assert.ok(capas.includes("'ArrowDown'") && capas.includes("'ArrowUp'")
    && capas.includes("'Home'") && capas.includes("'End'"), 'teclado');
assert.ok(capas.includes('aria-valuetext'), 'valor leído por lector de pantalla');
assert.ok(css.includes('prefers-reduced-motion') && css.includes('forced-colors'), 'accesibilidad CSS');
assert.ok(css.includes('max-height: 620px'), 'compacto en pantallas bajas');

// Versión coherente y CI.
const html = rd('index.html');
assert.ok(html.includes('>v274<') && html.includes('capas.js?v=274') && html.includes('styles.css?v=274'), 'v201 assets');
assert.ok(rd('sw.js').includes('transport-bcn-v274') && rd('intro.js').includes('somhi_intro_v274'), 'v201 SW/intro');
assert.ok(require('./ci_ejecuta')(rd('.github/workflows/ci.yml'), 'test_v193.js'), 'CI ejecuta v193');

console.log('ok v193 interruptor único deslizante de 3 posiciones');
