'use strict';
// v206: el panel interior en horizontal desperdiciaba la franja
// inferior: contenido pegado arriba, banda enorme abajo y las
// correspondencias derramadas sobre el texto de estado. Ahora el
// alto se reparte, la banda es compacta y nada se solapa.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const bloque = sel => {
    const i = css.indexOf(sel + ' {');
    assert(i >= 0, 'existe ' + sel);
    return css.slice(i, css.indexOf('}', i));
};

// Sin vacío inferior: el panel no reserva padding bajo la banda y
// la pista crece ocupando todo el alto disponible.
assert(bloque('#pantallaInterior').includes('padding: calc(10px + env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) 0'),
    'panel sin franja vacía bajo la banda');
assert(bloque('.pi-track').includes('flex: 1 1 auto') &&
       bloque('.pi-track').includes('align-items: stretch') &&
       bloque('.pi-track').includes('min-height: 0'),
    'la pista de paradas aprovecha todo el alto');
assert(!bloque('.pi-track').includes('9vh'), 'sin empuje superior desproporcionado');

// Cada parada ocupa su columna entera y contiene su contenido:
// etiqueta de bajada y correspondencias se apoyan abajo, dentro de
// la pista, sin derramarse sobre la banda.
assert(bloque('.pi-stop').includes('height: 100%') &&
       bloque('.pi-stop').includes('overflow: hidden'),
    'parada contenida en su columna');
assert(bloque('.pi-tag').includes('margin-top: auto'), 'etiqueta de bajada apoyada abajo');
assert(bloque('.pi-badges').includes('margin-top: auto'), 'correspondencias apoyadas abajo, sobre la banda sin taparla');
assert(css.includes('.pi-tag + .pi-badges { margin-top: 0; }'),
    'etiqueta y correspondencias agrupadas');

// Banda de estado compacta y legible, pegada al borde inferior.
const banda = bloque('.pi-band');
assert(banda.includes('flex: none') && banda.includes('padding: 8px 16px'),
    'banda compacta');
assert(banda.includes('font-size: clamp(1rem, 4.2vh, 1.55rem)'),
    'banda legible sin ser enorme');
assert(!banda.includes('5.5vh') && !banda.includes('14px 20px'),
    'fuera la banda enorme anterior');
assert(css.includes('@media (orientation: landscape)') &&
       css.includes('#pantallaInterior .pi-name { -webkit-line-clamp: 2; }'),
    'nombres contenidos en horizontal');

// El botón Interior de v203 sigue ahí.
assert(html.includes('class="trip-interior" onclick="abreInterior()"'),
    'botón Interior v203 intacto');
assert(html.includes('>v209<') && html.includes('app.js?v=209') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v209') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v209'),
    'v209 coherente');

console.log('✓ v206: panel interior sin franja inferior, banda compacta, correspondencias contenidas');
