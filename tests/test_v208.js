'use strict';
// v208: la intro pide tocar la pantalla (ca por defecto, es/en si hay
// idioma guardado) y ese toque concede pantalla completa + melodía.
// No atrapa: Saltar cierra al momento. Standalone: el toque solo hace
// sonar la melodía. Coordinado con el primer-gesto de app.js (v207):
// si ya se pidió la pantalla completa, la intro no la repite.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const introSrc = fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8');

assert(html.includes('>v209<') && html.includes('app.js?v=209') &&
       fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes('transport-bcn-v209') &&
       introSrc.includes('somhi_intro_v209'),
    'v209 coherente');
assert(html.includes('class="intro-toca"') &&
       html.includes('Toca la pantalla per començar'),
    'aviso de tocar en la intro, catalán por defecto en el HTML');
assert(css.includes('.intro-toca') && css.includes('intro-toca-pulso') &&
       /prefers-reduced-motion[\s\S]*\.intro-toca/.test(css),
    'aviso atractivo con pulso y respeto a reduced-motion');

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

function escenario({ lang, standalone = false, sonido, yaPedida = false } = {}) {
    const almacen = new Map();
    if (lang) almacen.set('busbcn_lang', lang);
    if (sonido !== undefined) almacen.set('somhi_intro_sonido', sonido);
    const sesion = new Map();
    let fullscreen = 0, audios = 0, retirada = 0;
    const partes = {
        '.intro-saltar': elemento(), '.intro-sonido': elemento(),
        '.splash-name': elemento(), '.intro-toca-texto': elemento()
    };
    const splash = elemento();
    splash.querySelector = sel => partes[sel] || null;
    splash.remove = () => { retirada++; };

    function AudioContextFalso() {
        audios++;
        this.state = 'running'; this.currentTime = 0; this.destination = {};
    }
    AudioContextFalso.prototype.createGain = function () {
        return { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {},
                         exponentialRampToValueAtTime() {} },
                 connect() {} };
    };
    AudioContextFalso.prototype.createOscillator = function () {
        return { type: '', frequency: { value: 0, setValueAtTime() {},
                                         exponentialRampToValueAtTime() {} },
                 connect() {}, start() {}, stop() {} };
    };
    AudioContextFalso.prototype.resume = function () {};
    AudioContextFalso.prototype.close = function () {};

    const ventana = {
        AudioContext: AudioContextFalso,
        navigator: { standalone },
        matchMedia: q => ({ matches: standalone && q.includes('standalone') }),
        __somhiPantallaCompletaPedida: yaPedida || undefined
    };
    const temporizadores = new Map();
    let siguienteTimer = 1;
    const ctx = vm.createContext({
        window: ventana,
        document: {
            readyState: 'complete',
            fullscreenElement: null,
            documentElement: {
                requestFullscreen: () => { fullscreen++; return Promise.resolve(); }
            },
            getElementById: id => (id === 'splash-screen' ? splash : null),
            addEventListener() {}, removeEventListener() {}
        },
        localStorage: {
            getItem: k => (almacen.has(k) ? almacen.get(k) : null),
            setItem: (k, v) => almacen.set(k, String(v))
        },
        sessionStorage: {
            getItem: k => (sesion.has(k) ? sesion.get(k) : null),
            setItem: (k, v) => sesion.set(k, String(v))
        },
        setTimeout: fn => { const id = siguienteTimer++; temporizadores.set(id, fn); return id; },
        clearTimeout: id => temporizadores.delete(id)
    });
    vm.runInContext(introSrc, ctx);
    // v209: el gesto válido es al soltar/click, no pointerdown.
    const toque = en => splash.oyentes.pointerup({
        type: 'pointerup', timeStamp: 1000,
        target: { closest: sel => (sel === en ? {} : null) }
    });
    return {
        splash, partes, toque,
        fullscreen: () => fullscreen,
        audios: () => audios,
        retirada: () => retirada
    };
}

// Catalán por defecto: aviso en catalán; tocar = fullscreen + melodía,
// la intro se queda para oírla y el segundo toque cierra.
const a = escenario();
assert.strictEqual(a.partes['.intro-toca-texto'].textContent,
    'Toca la pantalla per començar', 'aviso en catalán por defecto');
a.toque(null);
assert.strictEqual(a.fullscreen(), 1, 'el toque pide pantalla completa');
assert.strictEqual(a.audios(), 1, 'el toque hace sonar la melodía');
assert.ok(a.splash.clases.has('intro-tocada'), 'el aviso se retira al tocar');
assert.ok(!a.splash.clases.has('intro-fuera'), 'avanza sin cerrarse de golpe');
assert.strictEqual(a.partes['.intro-toca-texto'].textContent, 'Entrant…',
    'el avance se ve: Entrant…');
// El click del mismo toque no repite ni cierra por accidente
a.splash.oyentes.click({ type: 'click', timeStamp: 1050,
    target: { closest: () => null } });
assert.ok(!a.splash.clases.has('intro-fuera'), 'mismo toque: sin cierre accidental');
assert.strictEqual(a.fullscreen(), 1, 'sin repetir la petición de fullscreen');
assert.strictEqual(a.audios(), 1, 'sin repetir la melodía');

// Idioma guardado manda en el aviso
assert.strictEqual(escenario({ lang: 'es' }).partes['.intro-toca-texto'].textContent,
    'Toca la pantalla para empezar', 'aviso en español si está guardado');
assert.strictEqual(escenario({ lang: 'en' }).partes['.intro-toca-texto'].textContent,
    'Tap the screen to start', 'aviso en inglés si está guardado');

// Standalone instalada: no se pide fullscreen; el toque solo suena
const b = escenario({ standalone: true });
b.toque(null);
assert.strictEqual(b.fullscreen(), 0, 'standalone no pide fullscreen');
assert.strictEqual(b.audios(), 1, 'standalone: el toque hace sonar la melodía');

// Saltar no atrapa: cierra al momento, sin esperar la melodía
const c = escenario();
c.toque('.intro-saltar');
assert.ok(c.splash.clases.has('intro-fuera'), 'Saltar cierra al momento');
assert.strictEqual(c.audios(), 0, 'Saltar no hace esperar la melodía');
assert.strictEqual(c.fullscreen(), 1, 'Saltar entra igualmente en pantalla completa');

// Mute guardado: tocar da pantalla completa y cierra, sin melodía
const d = escenario({ sonido: '0' });
d.toque(null);
assert.strictEqual(d.fullscreen(), 1, 'con mute el toque da pantalla completa');
assert.strictEqual(d.audios(), 0, 'con mute no suena');
assert.ok(!d.splash.clases.has('intro-fuera'), 'con mute también avanza visible');
assert.strictEqual(d.partes['.intro-toca-texto'].textContent, 'Entrant…',
    'con mute se ve Entrant…');

// app.js (v207) ya la pidió en el primer gesto: la intro no repite
const e = escenario({ yaPedida: true });
e.toque(null);
assert.strictEqual(e.fullscreen(), 0, 'bandera compartida: sin doble petición');
assert.strictEqual(e.audios(), 1, 'la melodía suena igual');

console.log('✓ v208: intro pide tocar (ca/es/en); el toque da pantalla completa y melodía, sin atrapar');
