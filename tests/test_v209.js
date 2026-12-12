'use strict';
// v209: Josep apretaba la intro y solo parpadeaba en azul. Causa: el
// gesto se consumía en pointerdown (fullscreen denegado/audio suspendido
// y bandera compartida que impedía reintentar en el click) y faltaba
// quitar el tap highlight. Ahora el toque real completo
// (pointerdown -> pointerup -> touchend -> click) da pantalla completa
// (con reintento en click si pointerup fue denegado), melodía tras
// reanudar el AudioContext y avance visible «Entrant…» hasta cerrar.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const introSrc = fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

assert(html.includes('>v209<') && html.includes('app.js?v=209') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v209') &&
       introSrc.includes('somhi_intro_v209'),
    'v209 coherente');
const splashCss = css.slice(css.indexOf('#splash-screen {'),
                            css.indexOf('#splash-screen.intro-fuera'));
assert(splashCss.includes('-webkit-tap-highlight-color: transparent') &&
       splashCss.includes('user-select: none') &&
       splashCss.includes('-webkit-touch-callout: none') &&
       splashCss.includes('touch-action: manipulation') &&
       css.includes('#splash-screen * { -webkit-tap-highlight-color: transparent; }') &&
       css.includes('#splash-screen button:focus { outline: none; }'),
    'sin fogonazo azul: tap highlight, selección, callout y foco controlados');
assert(!introSrc.includes("addEventListener('pointerdown'") &&
       introSrc.includes("addEventListener('pointerup', alTocar)") &&
       introSrc.includes("addEventListener('touchend', alTocar") &&
       introSrc.includes("addEventListener('click', alTocar)"),
    'el gesto se escucha al soltar/click, no en la bajada');

function elemento() {
    const clases = new Set();
    return {
        textContent: '', oyentes: {},
        setAttribute() {},
        addEventListener(g, fn) { this.oyentes[g] = fn; },
        classList: {
            add: c => clases.add(c),
            toggle: (c, on) => { if (on) clases.add(c); else clases.delete(c); },
            contains: c => clases.has(c)
        },
        clases
    };
}

async function escenarioIntro() {
    const partes = {
        '.intro-saltar': elemento(), '.intro-sonido': elemento(),
        '.splash-name': elemento(), '.intro-toca-texto': elemento()
    };
    const splash = elemento();
    splash.querySelector = sel => partes[sel] || null;
    let retirada = 0;
    splash.remove = () => { retirada++; };

    let fullscreen = 0, osciladores = 0, contextos = 0;
    function AudioContextFalso() {
        contextos++;
        this.state = 'suspended'; this.currentTime = 0; this.destination = {};
    }
    AudioContextFalso.prototype.resume = function () {
        this.state = 'running';
        return Promise.resolve();
    };
    AudioContextFalso.prototype.createGain = function () {
        return { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {},
                         exponentialRampToValueAtTime() {} },
                 connect() {} };
    };
    AudioContextFalso.prototype.createOscillator = function () {
        osciladores++;
        return { type: '', frequency: { value: 0, setValueAtTime() {},
                                         exponentialRampToValueAtTime() {} },
                 connect() {}, start() {}, stop() {} };
    };
    AudioContextFalso.prototype.close = function () {};

    const ventana = {
        AudioContext: AudioContextFalso,
        navigator: {},
        matchMedia: () => ({ matches: false })
    };
    const temporizadores = [];
    const ctx = vm.createContext({
        window: ventana,
        document: {
            readyState: 'complete',
            fullscreenElement: null,
            documentElement: {
                // Chrome deniega en pointerup; el click del mismo
                // toque debe poder reintentar y conseguirlo.
                requestFullscreen: () => {
                    fullscreen++;
                    return fullscreen === 1
                        ? Promise.reject(new Error('denegada en pointerup'))
                        : Promise.resolve();
                }
            },
            getElementById: id => (id === 'splash-screen' ? splash : null),
            addEventListener() {}, removeEventListener() {}
        },
        localStorage: { getItem: () => null, setItem() {} },
        sessionStorage: { getItem: () => null, setItem() {} },
        setTimeout: (fn, ms) => { temporizadores.push({ fn, ms }); return temporizadores.length; },
        clearTimeout() {}
    });
    vm.runInContext(introSrc, ctx);
    const destino = { closest: () => null }; // toque en pleno splash/SVG
    const gesto = (type, timeStamp) => {
        const fn = splash.oyentes[type];
        if (fn) fn({ type, timeStamp, target: destino, preventDefault() {} });
    };
    return {
        splash, partes, gesto, temporizadores, ventana,
        fullscreen: () => fullscreen,
        osciladores: () => osciladores,
        contextos: () => contextos,
        retirada: () => retirada
    };
}

(async () => {
    const a = await escenarioIntro();
    // Secuencia real de un toque en Android Chrome.
    a.gesto('pointerdown', 1000);
    assert.strictEqual(a.fullscreen(), 0, 'pointerdown no consume el gesto');
    assert.strictEqual(a.contextos(), 0, 'pointerdown no crea audio suspendido');
    a.gesto('pointerup', 1080);
    assert.strictEqual(a.fullscreen(), 1, 'pointerup pide pantalla completa');
    assert.ok(a.splash.clases.has('intro-tocada'), 'avance visible al tocar');
    assert.strictEqual(a.partes['.intro-toca-texto'].textContent, 'Entrant…',
        'se ve Entrant…, no solo un parpadeo');
    assert.strictEqual(a.osciladores(), 0,
        'notas aún no programadas con el contexto suspendido');
    await Promise.resolve(); await Promise.resolve();
    assert.strictEqual(a.ventana.__somhiPantallaCompletaPedida, false,
        'fullscreen denegado libera la bandera');
    assert.ok(a.osciladores() >= 5,
        'melodía programada tras reanudar el AudioContext');
    a.gesto('touchend', 1085);
    assert.strictEqual(a.fullscreen(), 1, 'touchend del mismo toque no duplica');
    a.gesto('click', 1100);
    assert.strictEqual(a.fullscreen(), 2,
        'click del mismo toque reintenta fullscreen y lo consigue');
    assert.strictEqual(a.contextos(), 1, 'melodía una sola vez');
    assert.ok(!a.splash.clases.has('intro-fuera'),
        'el mismo toque no cierra por accidente');
    const cierre = a.temporizadores.find(t => t.ms === 750);
    assert.ok(cierre, 'avanza y cierra a los 750 ms, sin retener 1,4 s');
    cierre.fn();
    assert.ok(a.splash.clases.has('intro-fuera'), 'la intro se va y entra la app');
    const retirada = a.temporizadores[a.temporizadores.length - 1];
    retirada.fn();
    assert.strictEqual(a.retirada(), 1, 'splash retirado del DOM');

    // app.js: el primer gesto fuera de la intro es click/tecla; dentro
    // de la intro manda intro.js y app.js no consume la bandera.
    const iDesde = appSrc.indexOf('// [v207-pantalla-completa]');
    const iHasta = appSrc.indexOf('// [/v207-pantalla-completa]', iDesde);
    const trozo = appSrc.slice(iDesde, iHasta);
    assert(trozo.includes("const gestos = ['click', 'keydown']") &&
           trozo.includes("destino.closest('#splash-screen')"),
        'app.js no consume pointerdown ni los toques de la intro');
    const oyentes = new Map();
    let pedidos = 0;
    const ventana = {
        navigator: {},
        matchMedia: () => ({ matches: false }),
        addEventListener: (g, fn) => oyentes.set(g, fn),
        removeEventListener: g => oyentes.delete(g)
    };
    const ctx = vm.createContext({
        window: ventana,
        document: {
            fullscreenElement: null,
            documentElement: {
                requestFullscreen: () => { pedidos++; return Promise.reject(new Error('no')); }
            }
        }
    });
    vm.runInContext(trozo, ctx);
    assert.ok(!oyentes.has('pointerdown') && !oyentes.has('touchstart'),
        'app.js sin oyentes de bajada');
    oyentes.get('click')({ target: { closest: sel => (sel === '#splash-screen' ? {} : null) } });
    assert.strictEqual(pedidos, 0, 'click en la intro lo gobierna intro.js');
    oyentes.get('click')({ target: { closest: () => null } });
    assert.strictEqual(pedidos, 1, 'click fuera de la intro pide fullscreen');
    await Promise.resolve(); await Promise.resolve();
    assert.strictEqual(ventana.__somhiPantallaCompletaPedida, false,
        'denegada fuera de la intro también libera la bandera');

    console.log('✓ v209: toque real sin fogonazo azul, fullscreen con reintento, melodía y Entrant…');
})().catch(e => { console.error(e); process.exit(1); });
