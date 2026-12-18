/* v248 — timeline.js y linea.js dejan de pelearse por el mismo nombre.
 *
 * Los dos módulos se llamaban window.Linea: linea.js (registro de geometría,
 * carga pronto) y timeline.js (la cinta del trayecto, el último <script> del
 * index). Ganaba el último en cargar, así que durante los primeros segundos
 * window.Linea era el de geometría y app.js llamaba cada segundo a
 * window.Linea.reloj(), que allí no existe: «Uncaught TypeError» en la
 * consola de la web publicada, visto en v247. Y al revés, el respaldo
 * «window.SobreLinea || window.Linea» de network.js y viaje.js podía quedarse
 * con la cinta en lugar del registro.
 *
 * Esta prueba fija los nombres: la cinta es window.Timeline, el registro es
 * window.Linea/window.SobreLinea, y app.js llama a la cinta comprobando que
 * la función esté, no solo el objeto.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, f), 'utf8');

const timeline = leer('timeline.js');
const linea = leer('linea.js');
const app = leer('app.js');
const index = leer('index.html');

// 1. La cinta tiene nombre propio y no toca el del registro.
assert.ok(/window\.Timeline\s*=\s*\(function/.test(timeline),
    'timeline.js debe exportarse como window.Timeline');
assert.ok(!/window\.Linea\s*=/.test(timeline),
    'timeline.js no puede volver a apropiarse de window.Linea');

// 2. El registro de geometría conserva sus dos nombres (los usan network.js,
//    viaje.js, vehicles.js y varias pruebas).
assert.ok(/window\.SobreLinea\s*=/.test(linea) && /window\.Linea\s*=/.test(linea),
    'linea.js sigue siendo window.SobreLinea y window.Linea');
assert.ok(!/\breloj\b/.test(linea.split('const api = ')[1] || ''),
    'el registro de geometría no tiene reloj: si lo tuviera, la colisión pasaría desapercibida');

// 3. app.js llama a la cinta por su nombre y comprobando la función.
const llamadas = [...app.matchAll(/window\.(Timeline|Linea)\.(reloj|monta|dibuja)\s*\(/g)];
assert.ok(llamadas.length >= 2, 'app.js debe seguir usando la cinta');
llamadas.forEach(m => assert.strictEqual(m[1], 'Timeline',
    `app.js llama a window.${m[1]}.${m[2]}(): la cinta es window.Timeline`));
['reloj', 'monta'].forEach(fn => assert.ok(
    new RegExp(`typeof window\\.Timeline\\.${fn} === 'function'`).test(app),
    `app.js debe comprobar que window.Timeline.${fn} es una función ` +
    '(timeline.js es el último script del index: antes de que cargue no está)'));

// 4. El orden de carga sigue siendo el que obliga a comprobarlo.
const posLinea = index.indexOf('linea.js?v=');
const posTimeline = index.indexOf('timeline.js?v=');
assert.ok(posLinea > 0 && posTimeline > posLinea,
    'linea.js carga antes que timeline.js; si eso cambia, revisa esta prueba');

console.log('v248 ok: la cinta es window.Timeline y el registro window.Linea; sin colisión');
