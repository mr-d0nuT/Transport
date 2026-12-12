'use strict';
// v207: al arrancar, la app fuerza pantalla completa en el primer
// gesto (los navegadores no la conceden sin gesto). Una sola vez por
// sesión: si se deniega o Josep sale a mano, no se re-fuerza en bucle.
// Instalada standalone no se molesta. El botón Interior mantiene su
// fullscreen y cerrar el panel no sale de la de toda la app.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

assert(html.includes('>v209<') && html.includes('app.js?v=209') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v209') &&
       fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8').includes('somhi_intro_v209'),
    'v209 coherente');
assert(app.includes('document.fullscreenElement === c'),
    'cerrar Interior no sale de la pantalla completa de la app');

const iDesde = app.indexOf('// [v207-pantalla-completa]');
const iHasta = app.indexOf('// [/v207-pantalla-completa]', iDesde);
assert(iDesde >= 0 && iHasta > iDesde, 'trozo pantalla completa v207');
const trozo = app.slice(iDesde, iHasta);

function escenario({ standalone = false, pedir } = {}) {
    const oyentes = new Map();
    let pedidos = 0;
    const ventana = {
        navigator: {},
        matchMedia: q => ({ matches: standalone && q.includes('standalone') }),
        addEventListener: (g, fn) => oyentes.set(g, fn),
        removeEventListener: g => oyentes.delete(g)
    };
    const ctx = vm.createContext({
        window: ventana,
        document: {
            fullscreenElement: null,
            documentElement: {
                requestFullscreen: () => { pedidos++; return pedir ? pedir() : Promise.resolve(); }
            }
        }
    });
    vm.runInContext(trozo, ctx);
    return {
        oyentes,
        pedidos: () => pedidos,
        gesto: (g, ev) => { const fn = oyentes.get(g); if (fn) fn(ev || {}); }
    };
}

// Primer gesto en cualquier sitio: pide fullscreen del documento una vez
const a = escenario();
// v209: pointerdown/touchstart no consumen el gesto (Chrome denegaba
// fullscreen en la bajada y no se podía reintentar en el click).
assert.strictEqual(a.oyentes.size, 2, 'escucha clic/tecla al arrancar');
assert.ok(!a.oyentes.has('pointerdown') && !a.oyentes.has('touchstart'),
    'la bajada del dedo no consume el gesto');
a.gesto('click');
assert.strictEqual(a.pedidos(), 1, 'primer clic pide pantalla completa');
assert.strictEqual(a.oyentes.size, 0, 'oyentes retirados tras el primer gesto');
// Josep sale a mano: ningún gesto posterior la vuelve a forzar
a.gesto('click'); a.gesto('keydown');
assert.strictEqual(a.pedidos(), 1, 'salir a mano no re-fuerza en bucle');

// Tecla como primer gesto también vale
const b = escenario();
b.gesto('keydown');
assert.strictEqual(b.pedidos(), 1, 'primera tecla pide pantalla completa');

// Instalada standalone: ni oyentes ni petición
const c = escenario({ standalone: true });
assert.strictEqual(c.oyentes.size, 0, 'standalone no instala oyentes');
c.gesto('click');
assert.strictEqual(c.pedidos(), 0, 'standalone no pide fullscreen');

// Denegada (promesa rechazada o throw síncrono): no rompe ni reintenta
const d = escenario({ pedir: () => Promise.reject(new Error('denegada')) });
d.gesto('click');
assert.strictEqual(d.pedidos(), 1, 'denegada: un intento');
d.gesto('click');
assert.strictEqual(d.pedidos(), 1, 'denegada: sin reintentos en la sesión');
const e = escenario({ pedir: () => { throw new Error('sin gesto válido'); } });
e.gesto('click');
assert.strictEqual(e.pedidos(), 1, 'throw síncrono no rompe el arranque');

console.log('✓ v207: pantalla completa al primer gesto, una vez, sin molestar en standalone');
