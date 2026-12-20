'use strict';
// v191: botón de tres posiciones — solo transportes / solo paradas /
// transportes y paradas. Persistente, accesible y ortogonal a las
// capas de operador y línea (no las toca).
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

// 1) Sin nada guardado: todo visible (como hasta ahora).
let a = arranca({});
assert.strictEqual(a.capas.vista, 'ambos');
assert.strictEqual(a.capas.verTransportes(), true);
assert.strictEqual(a.capas.verParadas(), true);
assert.strictEqual(a.body.dataset.vistaMapa, 'ambos');

// 2) Persistido válido se respeta; corrupto vuelve a «ambos».
assert.strictEqual(arranca({ somhi_vista_mapa_v1: 'paradas' }).capas.vista, 'paradas');
assert.strictEqual(arranca({ somhi_vista_mapa_v1: 'transportes' }).capas.verParadas(), false);
assert.strictEqual(arranca({ somhi_vista_mapa_v1: '###' }).capas.vista, 'ambos');

// 3) Cambiar persiste, avisa con la vista y no toca operador/línea.
a.capas.setLinea('bus', 'V15', false);
a.capas.setVista('transportes');
assert.strictEqual(a.datos.somhi_vista_mapa_v1, 'transportes', 'persistente');
assert.strictEqual(a.capas.verTransportes(), true);
assert.strictEqual(a.capas.verParadas(), false);
assert.strictEqual(a.body.dataset.vistaMapa, 'transportes');
assert.strictEqual(a.capas.on('bus'), true, 'operador intacto');
assert.strictEqual(a.capas.lineaOn('bus', 'V15'), false, 'filtro de línea intacto');
assert.ok(a.eventos.some(e => e.type === 'capaschange' && e.detail.vista === 'transportes'),
    'capaschange lleva la vista');
a.capas.setVista('paradas');
assert.strictEqual(a.capas.verTransportes(), false);
assert.strictEqual(a.capas.verParadas(), true);
a.capas.setVista('inventada');
assert.strictEqual(a.capas.vista, 'paradas', 'valor inválido no cambia nada');
a.capas.setVista('ambos');
assert.strictEqual(a.datos.somhi_vista_mapa_v1, 'ambos');

// 4) UI accesible: v193 UN interruptor deslizante (slider), no tres botones.
const capas = rd('capas.js'), css = rd('styles.css'), app = rd('app.js');
assert.ok(capas.includes("role', 'slider'") && capas.includes('vista-switch'), 'interruptor único');
assert.ok(!capas.includes('vista-btn'), 'sin tres iconos separados');
assert.ok(capas.includes("'ArrowDown'") && capas.includes("'ArrowUp'")
    && capas.includes("'Home'") && capas.includes("'End'"), 'teclado completo');
['Ver solo transportes', 'Ver solo paradas', 'Ver transportes y paradas'].forEach(s =>
    assert.ok(capas.includes(s) && app.includes(s), 'etiqueta traducida: ' + s));
assert.ok(app.includes('Veure només transports') && app.includes('Show stops only'), 'ca/en');
assert.ok(css.includes('.vista-switch') && css.includes('.vista-thumb')
    && css.includes('max-height: 620px') && css.includes('prefers-reduced-motion'),
    'CSS contenido en móvil y con movimiento reducido');
assert.ok(css.includes('body[data-vista-mapa="paradas"] #envivo-estado'), 'contador oculto sin transportes');

// 5) Cada capa obedece la vista sin romper la suya.
assert.ok(rd('paradas.js').includes('verParadas()'), 'paradas.js obedece');
assert.ok(rd('vehicles.js').includes('verTransportes()'), 'vehicles.js obedece');
assert.ok(rd('estimados.js').includes('verTransportes()'), 'estimados.js obedece');
assert.ok(rd('network.js').includes('verTransportes()'), 'trazados obedecen');
assert.ok(capas.includes('function paradaVisible') && capas.includes('if (!verParadas()) return false;'), 'pines de app.js obedecen');

// 6) Versión coherente y CI.
const html = rd('index.html');
assert.ok(html.includes('>v278<') && html.includes('capas.js?v=278') && html.includes('styles.css?v=278'), 'v201 assets');
assert.ok(rd('sw.js').includes('transport-bcn-v278') && rd('intro.js').includes('somhi_intro_v278'), 'v201 SW/intro');
assert.ok(require('./ci_ejecuta')(rd('.github/workflows/ci.yml'), 'test_v191.js'), 'CI ejecuta v191');

console.log('✓ v191: tres posiciones persistentes y accesibles, capas intactas');
