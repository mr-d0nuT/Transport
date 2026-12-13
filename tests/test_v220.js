#!/usr/bin/env node
'use strict';
/* v221: Josep preguntó si el bus verde y el azul eran el mismo, y el
   filtro izquierdo no funcionaba bien. Verde = altres busos de
   Catalunya (CAT); azul = España · NAP (ES). Y TODOS los iconos igual:
   toque = activar/desactivar, pulsación larga = panel de líneas
   (aislar, Tots/Cap), sin parpadeo al llegar geometría tarde. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

class El {
    constructor(tag) {
        this.tagName = tag; this.children = []; this.parentNode = null;
        this.dataset = {}; this.attrs = {}; this.listeners = {};
        this._cls = new Set(); this._text = ''; this._html = '';
        this.style = { setProperty: (k, v) => { this.style[k] = v; } };
        this.classList = {
            add: c => this._cls.add(c), remove: c => this._cls.delete(c),
            contains: c => this._cls.has(c),
            toggle: (c, v) => { if (v === undefined ? !this._cls.has(c) : v) this._cls.add(c); else this._cls.delete(c); },
        };
    }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return [...this._cls].join(' '); }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set innerHTML(v) { this._html = String(v); if (!v) this.children = []; }
    get innerHTML() { return this._html; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    fire(ev, extra) {
        const e = { preventDefault() {}, stopPropagation() {}, key: '', ...(extra || {}) };
        (this.listeners[ev] || []).slice().forEach(fn => fn(e));
    }
    closest(sel) { let n = this; while (n) { if (sel.startsWith('.') && n._cls && n._cls.has(sel.slice(1))) return n; n = n.parentNode; } return null; }
    getBoundingClientRect() { return { top: 100, right: 60, left: 10 }; }
    _all(out) { out.push(this); this.children.forEach(c => c._all(out)); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
        return this._all([]).filter(el => {
            if (el === this) return false;
            const m = sel.match(/^\.([\w-]+)(?:\[data-modo="(\w+)"\])?$/);
            if (m) return el._cls.has(m[1]) && (!m[2] || el.dataset.modo === m[2]);
            return false;
        });
    }
}

function arranca(guardado) {
    const datos = { ...(guardado || {}) };
    const eventos = []; const oyentes = {}; const timers = [];
    const root = new El('div');
    const document = {
        body: Object.assign(new El('body'), { dataset: {} }),
        createElement: t => new El(t),
        querySelector: sel => root.querySelector(sel),
        querySelectorAll: sel => root.querySelectorAll(sel),
    };
    document.body.contains = el => { let n = el; while (n) { if (n === root) return true; n = n.parentNode; } return false; };
    root.parentNode = document.body;
    const lineasRed = [
        ['amb', 'L77'], ['amb', 'N14'], ['altres', 'C1'], ['altres', 'C2'],
        ['bus', 'V15'], ['bus', '47'],
    ].map(([modo, nombre]) => ({ _modo: modo, _nombre: nombre, options: { color: '#123456' } }));
    const enCapa = new Set();
    const marcaMetro = { _modoCapa: 'metro', _stop: { lines: ['L1'] } };
    enCapa.add(marcaMetro);
    const window = {
        innerHeight: 800,
        map: { addControl(c) { const d = c.onAdd(); d.parentNode = root; root.appendChild(d); }, on() {}, closePopup() {} },
        Logos: { insignia: (tipo, c, tit) => '<span class="mk" title="' + tit + '"></span>' },
        Red: { capa: { eachLayer: fn => lineasRed.forEach(fn) }, cargaBus() {}, cargaMetro() {} },
        Nap: { pintaPanel(p) { p.className += ' nap-caja'; } },
        markersLayer: {
            hasLayer: m => enCapa.has(m),
            addLayer: m => enCapa.add(m),
            removeLayer: m => enCapa.delete(m),
        },
        stopMarkers: { 'metro:1': marcaMetro },
        addEventListener(ev, fn) { (oyentes[ev] = oyentes[ev] || []).push(fn); },
        dispatchEvent(e) { eventos.push(e); },
    };
    let intervalo = null;
    const sandbox = {
        window, document, console,
        localStorage: { getItem: k => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); } },
        setInterval: fn => { intervalo = fn; return 1; }, clearInterval() {},
        setTimeout: (fn) => { timers.push(fn); return timers.length; },
        clearTimeout: () => {},
        CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
        fetch: () => Promise.resolve({ ok: false, json: async () => null }),
        L: {
            Control: { extend: o => class { onAdd() { return o.onAdd.call(this); } } },
            DomUtil: { create: (t, cls) => { const d = new El(t); d.className = cls; return d; } },
            DomEvent: { disableClickPropagation() {}, disableScrollPropagation() {} },
        },
    };
    window.L = sandbox.L;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(rd('capas.js'), sandbox);
    intervalo(); // monta el control
    const boton = modo => root.querySelector('.capa-btn[data-modo="' + modo + '"]');
    const panel = () => root.querySelector('.capas-lineas');
    const chips = () => panel() ? panel().querySelectorAll('.cl-chip') : [];
    const chip = n => chips().find(c => c.dataset.linea === n);
    const largo = modo => { boton(modo).fire('pointerdown'); timers.splice(0).forEach(fn => fn()); boton(modo).fire('click'); };
    return { capas: window.Capas, datos, eventos, oyentes, root, boton, panel, chips, chip, largo, enCapa, marcaMetro };
}

const MODOS = ['renfe', 'fgc', 'metro', 'bus', 'amb', 'altres', 'tram', 'nap'];
let a = arranca({});
MODOS.forEach(m => assert.ok(a.boton(m), 'botón ' + m));

// Iconos distintos: CAT verde / ES azul, nombres inequívocos.
assert.ok(a.boton('altres').textContent.includes('CAT'), 'verde lleva CAT');
assert.ok(a.boton('nap').textContent.includes('ES'), 'azul lleva ES');
assert.ok(a.boton('altres').getAttribute('aria-label').includes('Catalunya'), 'aria altres');
assert.ok(a.boton('nap').getAttribute('aria-label').includes('España'), 'aria nap');
assert.ok(a.boton('altres').title.includes('mantén'), 'tooltip explica pulsación larga');

// Toque corto alterna TODOS los modos, con aria/clase/evento coherentes.
MODOS.forEach(m => {
    const antes = a.capas.on(m);
    const nEventos = a.eventos.length;
    a.boton(m).fire('click');
    assert.strictEqual(a.capas.on(m), !antes, m + ': toque alterna');
    assert.strictEqual(a.boton(m).getAttribute('aria-pressed'), String(!antes), m + ': aria-pressed');
    assert.strictEqual(a.boton(m).classList.contains('on'), !antes, m + ': clase on');
    assert.ok(a.eventos.length > nEventos, m + ': avisa capaschange');
    a.boton(m).fire('click');
    assert.strictEqual(a.capas.on(m), antes, m + ': segundo toque restaura');
});

// Pulsación larga abre panel de líneas; aislar, Tots y Cap (metro).
a.largo('metro');
assert.ok(a.panel(), 'panel metro abierto');
assert.strictEqual(a.capas.on('metro'), true, 'pulsación larga no alterna el modo');
assert.ok(a.chip('L1') && a.chip('L3'), 'chips metro');
a.chip('L1').fire('click');
assert.strictEqual(a.capas.lineaOn('metro', 'L1'), true, 'L1 aislada visible');
assert.strictEqual(a.capas.lineaOn('metro', 'L3'), false, 'L3 oculta al aislar');
assert.strictEqual(a.chip('L1').getAttribute('aria-pressed'), 'true', 'chip aria');
assert.strictEqual(a.enCapa.has(a.marcaMetro), true, 'parada L1 sigue');
a.chip('L3').fire('click'); // ahora L1+L3
assert.strictEqual(a.capas.lineaOn('metro', 'L3'), true, 'tocar oculta la suma');
a.panel().querySelector('.cl-todas').fire('click'); // Cap
assert.strictEqual(a.capas.on('metro'), false, 'Cap apaga el modo');
assert.strictEqual(a.enCapa.has(a.marcaMetro), false, 'parada fuera con Cap');
a.panel().querySelector('.cl-todas').fire('click'); // Tots
assert.strictEqual(a.capas.on('metro'), true, 'Tots enciende');
assert.strictEqual(a.capas.filtrando('metro'), false, 'Tots sin filtro');
assert.strictEqual(a.enCapa.has(a.marcaMetro), true, 'parada vuelve con Tots');

// Sin parpadeo: redlista actualiza el MISMO panel y conserva scroll.
const panelAntes = a.panel();
const rejilla = panelAntes.querySelector('.cl-rejilla');
rejilla.scrollTop = 42;
(a.oyentes.redlista || []).forEach(fn => fn({ detail: null }));
assert.strictEqual(a.panel(), panelAntes, 'redlista no recrea el panel');
assert.strictEqual(a.panel().querySelector('.cl-rejilla').scrollTop, 42, 'scroll conservado');

// Cada modo con líneas: panel, aislar y Tots.
[['renfe', 'R1', 'R3'], ['fgc', 'S1', 'S2'], ['bus', 'V15', '47'],
 ['amb', 'L77', 'N14'], ['altres', 'C1', 'C2'], ['tram', 'T1', 'T2']].forEach(([m, l1, l2]) => {
    a.largo(m);
    assert.ok(a.chip(l1) && a.chip(l2), m + ': chips ' + l1 + '/' + l2);
    a.chip(l1).fire('click');
    assert.strictEqual(a.capas.lineaOn(m, l1), true, m + ' ' + l1 + ' visible');
    assert.strictEqual(a.capas.lineaOn(m, l2), false, m + ' ' + l2 + ' oculta');
    a.panel().querySelector('.cl-todas').fire('click'); // Cap
    assert.strictEqual(a.capas.on(m), false, m + ' Cap');
    a.panel().querySelector('.cl-todas').fire('click'); // Tots
    assert.strictEqual(a.capas.on(m), true, m + ' Tots');
    assert.strictEqual(a.capas.filtrando(m), false, m + ' sin filtro tras Tots');
});

// NAP: pulsación larga abre su panel; toque alterna.
a.largo('nap');
assert.ok(a.panel() && a.panel().classList.contains('nap-caja'), 'panel NAP');
assert.strictEqual(a.capas.on('nap'), true, 'larga no apaga NAP');

// Persistencia: vivos vuelven al abrir; tram/altres/nap y su filtro quedan.
a.boton('bus').fire('click');           // bus off en sesión
a.largo('altres'); a.chip('C1').fire('click'); // aisla C1 (persistente, no vivo)
a.boton('nap').fire('click');           // nap off (persistente)
const b = arranca(a.datos);
assert.strictEqual(b.capas.on('bus'), true, 'bus vivo vuelve al abrir');
assert.strictEqual(b.capas.on('nap'), false, 'nap apagado persiste');
assert.strictEqual(b.capas.lineaOn('altres', 'C1'), true, 'C1 aislada persiste');
assert.strictEqual(b.capas.lineaOn('altres', 'C2'), false, 'filtro altres persiste');
assert.strictEqual(b.capas.filtrando('bus'), false, 'filtro bus no persiste');

// Vehículos, paradas y trazas obedecen el mismo filtro.
assert.ok(rd('network.js').includes('window.Capas.lineaOn(l._modo, l._nombre)'), 'trazas por línea');
assert.ok(rd('estimados.js').includes('window.Capas.lineaOn(x.datos.modo, x.datos.linea)'), 'estimados por línea');
assert.ok(rd('vehicles.js').includes('window.Capas.lineaOn(modo, v.datos.lineaFiltro || v.datos.linea)'), 'trenes por línea');
assert.ok(rd('paradas.js').includes('window.Capas.lineaOn(mk._modoCapa, l)'), 'paradas por línea');

// CSS/versión.
const css = rd('styles.css'), app = rd('app.js');
assert.ok(css.includes('.capa-btn .capa-sigla'), 'sigla CSS');
assert.ok(app.includes('Busos de tot Espanya') && app.includes('Buses across Spain'), 'traducciones');
assert.ok(rd('index.html').includes('>v225<') && rd('sw.js').includes('v222'), 'v221 coherente');
assert.ok(rd('.github/workflows/ci.yml').includes('test_v221.js'), 'CI v221');

console.log('test_v221 OK: CAT/ES distintos, toque alterna, larga aísla, Tots/Cap, sin parpadeo');
