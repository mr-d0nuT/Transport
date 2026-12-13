// v188: «aturat a Torredembarra» 5-10 s antes de llegar (foto v185 de
// Josep). v186 arregló el «va sortir» anticipado, no este: Renfe declaraba
// parado por entrar en el radio de 130 m de la estación, FGC fiándose de
// «estacionat a» sin mirar el GPS, y los estimados 20 s antes de llegar.
// Ahora aturat exige evidencia: GPS en el andén, velocidad casi nula o
// progreso cumplido. Y el título de la intro va encima del logo, sin que
// las líneas animadas lo crucen.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const veh = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const est = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

// --- lógica pura de parada (Renfe) -------------------------------------
global.window = { setInterval: () => 0 };
global.document = { hidden: false };
global.setInterval = () => 0;
require(path.join(ROOT, 'vehicles.js'));
const { estaParado } = global.window.Vehiculos._test;
assert.strictEqual(typeof estaParado, 'function', 'estaParado exportado para tests');

// Llegando a Torredembarra: dentro del radio viejo, rodando, ETA futura.
assert.strictEqual(estaParado({ dist: 110, esSiguiente: true, diceAqui: false, velocidad: 12, etaEnSeg: 9 }), false,
    'llegando a 110 m rodando: no aturat');
assert.strictEqual(estaParado({ dist: 60, esSiguiente: true, diceAqui: false, velocidad: 6, etaEnSeg: 7 }), false,
    'llegando a 60 m rodando: no aturat');
assert.strictEqual(estaParado({ dist: 100, esSiguiente: true, diceAqui: true, velocidad: null, etaEnSeg: 10 }), false,
    'siguiente estación con ETA futura: no aturat aunque el visor la nombre');
// Pasando de largo por una estación sin parar.
assert.strictEqual(estaParado({ dist: 80, esSiguiente: false, diceAqui: false, velocidad: 22, etaEnSeg: 240 }), false,
    'pasando de largo: no aturat');
// Realmente parado.
assert.strictEqual(estaParado({ dist: 30, esSiguiente: true, diceAqui: false, velocidad: 0.4, etaEnSeg: 0 }), true,
    'en el andén y quieto: aturat');
assert.strictEqual(estaParado({ dist: 95, esSiguiente: false, diceAqui: true, velocidad: 0.2, etaEnSeg: 300 }), true,
    'parado a 95 m del centro, GPS quieto: aturat');
assert.strictEqual(estaParado({ dist: 95, esSiguiente: false, diceAqui: true, velocidad: null, etaEnSeg: 300 }), true,
    'visor y posición de acuerdo, no es la siguiente: aturat');
assert.strictEqual(estaParado({ dist: 200, esSiguiente: false, diceAqui: true, velocidad: 0, etaEnSeg: 300 }), false,
    'fuera del andén: no aturat');

// --- cableado ------------------------------------------------------------
assert(veh.includes('situacionSegura(t, previoDeId(id))') && veh.includes('velocidadEntre'),
    'Renfe: velocidad entre lecturas para decidir la parada');
assert(veh.includes('paradoFgc') && veh.includes('> 160'),
    'FGC: estacionat a validado contra el GPS');
assert(veh.includes('DESLIZA_PARADO = 2500'),
    'si consta parado, el icono termina de llegar en 2,5 s, no en 19');
assert(est.includes('v.faltanSig * 60 <= 3') && !est.includes('v.faltanSig * 60 <= 20'),
    'estimados: aturat al llegar, no 20 s antes');

// --- intro: título encima del logo, líneas sin taparlo -------------------
const iNombre = html.indexOf('class="splash-name"');
// v225: la clase pasó a img-marca. El distintivo del dónut busca
// img[class*="donut"] y se enganchaba a esta imagen del arranque, que
// desaparece con la intro; el gancho ahora es #logo-donut en la cabecera.
const iDonut = html.indexOf('class="img-marca"');
assert(iNombre > 0 && iDonut > iNombre, 'intro: título antes (encima) del logo');
assert(css.includes('.splash-name {') && css.includes('z-index: 2') &&
    css.includes('backdrop-filter: saturate(160%) blur(10px)'),
    'intro: título en pastilla de cristal sobre las líneas');
assert(css.includes('top: calc(50% + 42px)'),
    'intro: las líneas convergen en el dónut, bajo el título');

console.log('✓ v188: aturat solo cuando realmente parado e intro con título encima del logo');
