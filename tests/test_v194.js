'use strict';
/* v194: barra de menú izquierda totalmente plegable y plegada por
   defecto (Josep). Solo queda el botón de desplegar; la elección se
   guarda y un valor corrupto vuelve a plegada. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');

function arranca(guardado) {
    const datos = { ...guardado };
    const eventos = [];
    const window = {
        addEventListener() {},
        dispatchEvent(e) { eventos.push(e); },
    };
    const sandbox = {
        window,
        document: { querySelector: () => null, body: { dataset: {} } },
        localStorage: {
            getItem: k => (k in datos ? datos[k] : null),
            setItem: (k, v) => { datos[k] = String(v); },
        },
        setInterval: () => 0,
        clearInterval() {},
        setTimeout,
        clearTimeout,
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        console,
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(rd('capas.js'), sandbox);
    return { capas: window.Capas, datos, eventos, body: sandbox.document.body };
}

// 1) Sin nada guardado: plegada por defecto, marcado en el body antes
//    de montar controles (sin destello de la barra al abrir).
let a = arranca({});
assert.strictEqual(a.capas.menuPlegado, true, 'plegada por defecto');
assert.strictEqual(a.body.dataset.menuIzq, 'plegado');

// 2) Persistido: desplegada se respeta; plegada y corrupto, plegada.
assert.strictEqual(arranca({ somhi_menu_izq_v1: '0' }).capas.menuPlegado, false, 'desplegada guardada');
assert.strictEqual(arranca({ somhi_menu_izq_v1: '0' }).body.dataset.menuIzq, 'desplegado');
assert.strictEqual(arranca({ somhi_menu_izq_v1: '1' }).capas.menuPlegado, true);
assert.strictEqual(arranca({ somhi_menu_izq_v1: '###' }).capas.menuPlegado, true, 'corrupto -> plegada');

// 3) Alternar persiste, avisa y no toca capas ni vista triestado.
a.capas.setVista('paradas');
a.capas.setMenuPlegado(false);
assert.strictEqual(a.capas.menuPlegado, false);
assert.strictEqual(a.datos.somhi_menu_izq_v1, '0', 'persistente desplegada');
assert.strictEqual(a.body.dataset.menuIzq, 'desplegado');
assert.ok(a.eventos.some(e => e.type === 'menuizqchange' && e.detail.plegado === false), 'avisa');
assert.strictEqual(a.capas.vista, 'paradas', 'triestado intacto');
assert.strictEqual(a.capas.on('bus'), true, 'operadores intactos');
a.capas.setMenuPlegado(true);
assert.strictEqual(a.datos.somhi_menu_izq_v1, '1', 'persistente plegada');
assert.strictEqual(a.body.dataset.menuIzq, 'plegado');
// Reabrir con lo guardado: sigue plegada; desplegar y reabrir: desplegada.
assert.strictEqual(arranca(a.datos).capas.menuPlegado, true);
a.capas.setMenuPlegado(false);
assert.strictEqual(arranca(a.datos).capas.menuPlegado, false);

// 4) Botón claro y accesible: aria-expanded/controls, etiqueta de la
//    acción vigente retraducible, texto «Menú» y flecha.
const capas = rd('capas.js'), css = rd('styles.css'), app = rd('app.js');
assert.ok(capas.includes("b.className = 'menu-izq-toggle'"), 'un botón de plegar/desplegar');
assert.ok(capas.includes("setAttribute('aria-expanded'"), 'aria-expanded');
assert.ok(capas.includes("setAttribute('aria-controls', 'menuIzquierdo')"), 'aria-controls');
assert.ok(capas.includes("d.id = 'menuIzquierdo'"), 'id de la barra');
assert.ok(capas.includes('Desplegar el menú izquierdo') && capas.includes('Plegar el menú izquierdo'),
    'etiqueta según acción');
assert.ok(capas.includes('b.dataset.i18nLabel = clave'), 'retraducible al cambiar idioma');
// v223: el rótulo «Menú» se fue. Las dos columnas se pliegan ahora con el
// mismo botón -misma flecha, mismo gris-, y la flecha ya dice lo único que
// hace; dos columnas iguales no pueden tener dos botones distintos. Lo que
// sí hay que seguir garantizando es que el botón diga quién es para quien
// no ve la flecha: eso lo cubren el aria-label y el aria-controls de
// arriba. Aquí se vigila que la flecha exista y no se la lea en voz alta.
assert.ok(capas.includes("b.className = 'menu-izq-toggle'") &&
    capas.includes('class="menu-izq-flecha" aria-hidden="true"'),
    'botón de plegar con flecha, gemelo del raíl');
assert.ok(app.includes('Desplega el menú esquerre') && app.includes('Plega el menú esquerre'), 'ca');
assert.ok(app.includes('Expand the left menu') && app.includes('Collapse the left menu'), 'en');
assert.ok(capas.includes('if (menuPlegado) cierra();'), 'plegar cierra el panel de líneas');

// 5) CSS: plegada fuera zoom, operadores, triestado y panel; solo el
//    botón. Flecha gira al desplegar; móvil contenido y accesible.
assert.ok(css.includes('body[data-menu-izq="plegado"] .leaflet-top.leaflet-left .leaflet-control-zoom'),
    'zoom fuera al plegar');
assert.ok(css.includes('body[data-menu-izq="plegado"] .capas-ctl > :not(.menu-izq-toggle)'),
    'solo queda el botón');
assert.ok(css.includes('body[data-menu-izq="plegado"] .capas-lineas'), 'panel fuera al plegar');
assert.ok(css.includes('body[data-menu-izq="desplegado"] .menu-izq-flecha'), 'flecha gira');
assert.ok(css.includes('.menu-izq-toggle:focus-visible'), 'foco visible');
assert.ok(css.includes('max-height: 620px') && css.includes('prefers-reduced-motion')
    && css.includes('forced-colors'), 'pantallas bajas y accesibilidad');
assert.ok(css.includes('body[data-menu-izq="plegado"] .veh-pop'), 'ficha gana el espacio');

// 6) Versión coherente y CI.
const html = rd('index.html');
assert.ok(html.includes('>v277<') && html.includes('capas.js?v=277') && html.includes('styles.css?v=277'), 'v194 assets');
assert.ok(rd('sw.js').includes('transport-bcn-v277') && rd('intro.js').includes('somhi_intro_v277'), 'v194 SW/intro');
assert.ok(require('./ci_ejecuta')(rd('.github/workflows/ci.yml'), 'test_v194.js'), 'CI ejecuta v194');

console.log('✓ v194: barra izquierda plegable, plegada por defecto y persistente');
