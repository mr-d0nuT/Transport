// v212: foto 47 de Josep en v210. La ficha seguía cortada por la
// derecha porque era un popup Leaflet dependiente de la posición del
// marcador y del autoPan. En móvil: bottom sheet fija contenida.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html'), css = rd('styles.css'), fichasSrc = rd('fichas.js');
assert(html.includes('>v282<') && html.includes('app.js?v=282') &&
    rd('sw.js').includes('transport-bcn-v282') && rd('intro.js').includes('somhi_intro_v282'),
    'v214 coherente');

// Layout móvil: anclada a ambos márgenes seguros, no a un marcador.
assert(css.includes('left: calc(10px + env(safe-area-inset-left))') &&
    css.includes('right: calc(10px + env(safe-area-inset-right))') &&
    css.includes('bottom: calc(10px + env(safe-area-inset-bottom))'),
    'sheet contenida left/right/bottom con safe-areas');
assert(css.includes('max-height: min(68dvh') && css.includes('overflow-y: auto') &&
    css.includes('overscroll-behavior: contain'), 'alto acotado con scroll propio');
assert(css.includes('.vehiculo-sheet .veh-pop') && css.includes('width: 100%'),
    'ficha a todo el ancho útil de la sheet');
assert(css.includes('body.vehiculo-sheet-abierta #installFab') &&
    css.includes('body.vehiculo-sheet-abierta #envivo-estado'),
    'banner instalar y contador no tapan la sheet');
assert(css.includes('@media (min-width: 700px)') && css.includes('.vehiculo-sheet { display: none !important; }'),
    'escritorio sin sheet: popup normal');
for (const src of [rd('estimados.js'), rd('vehicles.js')]) {
    assert(src.includes('enganchaVehiculo') && src.includes('actualizaFicha') &&
        src.includes('fichaAbierta'), 'módulo enganchado a sheet/popup');
    assert(!src.includes('.bindPopup(ficha('), 'sin popup Leaflet directo al crear marcador');
}

// DOM mínimo conductual.
class El {
    constructor(tag) {
        this.tagName = tag; this.children = []; this.handlers = {};
        this.style = {}; this.dataset = {}; this.hidden = false;
        this._innerHTML = ''; this.scrollTop = 0; this._qs = {};
        const set = new Set();
        this.classList = {
            add: (...c) => c.forEach(x => set.add(x)),
            remove: (...c) => c.forEach(x => set.delete(x)),
            contains: c => set.has(c),
            toggle: (c, v) => { if (v) set.add(c); else set.delete(c); }
        };
    }
    set innerHTML(v) { this._innerHTML = v; }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this[k] = v; }
    appendChild(c) { this.children.push(c); return c; }
    addEventListener(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); }
    querySelector(sel) {
        if (!this._qs[sel]) this._qs[sel] = new El('div');
        return this._qs[sel];
    }
    querySelectorAll() { return []; }
    focus() { this.focused = true; }
    dispara(ev, e) { (this.handlers[ev] || []).forEach(fn => fn(e || {})); }
}
let ancho = 390;
const body = new El('body');
const documentFake = {
    body, hidden: false, handlers: {},
    createElement: tag => new El(tag),
    addEventListener(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
    querySelectorAll() { return []; }
};
const windowFake = {
    innerWidth: ancho,
    matchMedia: q => ({ matches: q.includes('max-width: 699px') ? ancho <= 699 : false }),
    addEventListener() {},
    t: s => s
};
const sandbox = { window: windowFake, document: documentFake, console, setInterval: () => 0 };
vm.createContext(sandbox);
vm.runInContext(fichasSrc, sandbox);
const Fichas = windowFake.Fichas;
assert(Fichas && Fichas.enganchaVehiculo, 'API sheet expuesta');

function marcador() {
    const m = {
        handlers: {}, binds: 0, opens: 0, closes: 0, unbinds: 0, popupOpen: false,
        on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); return this; },
        click() { (this.handlers.click || []).forEach(fn => fn({ originalEvent: {} })); },
        bindPopup(html, opts) { this.binds++; this.popupHtml = html; this.popupOpts = opts; return this; },
        openPopup() { this.opens++; this.popupOpen = true; (this.handlers.popupopen || []).forEach(fn => fn()); },
        closePopup() { this.closes++; this.popupOpen = false; (this.handlers.popupclose || []).forEach(fn => fn()); },
        unbindPopup() { this.unbinds++; },
        isPopupOpen() { return this.popupOpen; },
        setPopupContent(h) { this.popupHtml = h; }
    };
    return m;
}

let aperturas = 0, cierres = 0;
const bus47 = marcador();
Fichas.enganchaVehiculo(bus47, () => '<div class="veh-pop">47 Canyelles</div>',
    () => aperturas++, () => cierres++);
bus47.click();
assert.strictEqual(bus47.binds, 0, 'móvil: ni bindPopup ni autoPan');
const sheet = body.children.find(el => el.id === 'vehiculoSheet');
assert(sheet && sheet.hidden === false, 'sheet visible');
assert(body.classList.contains('vehiculo-sheet-abierta') &&
    body.classList.contains('ficha-vehiculo'), 'clases para apartar banner/raíl');
const contenido = sheet.querySelector('.vehiculo-sheet-contenido');
assert(contenido.innerHTML.includes('47 Canyelles'), 'contenido 47 entero');
assert.strictEqual(aperturas, 1);
contenido.scrollTop = 42;
assert(Fichas.actualizaVehiculo(bus47, '<div class="veh-pop">47 actualizado</div>'));
assert(contenido.innerHTML.includes('actualizado') && contenido.scrollTop === 42,
    'actualiza en vivo conservando scroll');
// Cambiar de vehículo cierra el anterior.
const otro = marcador(); let cierresOtro = 0;
Fichas.enganchaVehiculo(otro, () => '<div>39</div>', () => {}, () => cierresOtro++);
otro.click();
assert.strictEqual(cierres, 1, 'anterior cerrado al cambiar');
assert(Fichas.vehiculoAbierto(otro) && !Fichas.vehiculoAbierto(bus47));
// Cierre claro con la ✕.
sheet.querySelector('.vehiculo-sheet-cerrar').dispara('click');
assert(sheet.hidden === true && cierresOtro === 1, '✕ cierra');
assert(!body.classList.contains('vehiculo-sheet-abierta'), 'banner vuelve');
// Tocar el mismo vehículo alterna.
bus47.click(); assert(Fichas.vehiculoAbierto(bus47));
bus47.click(); assert(!Fichas.vehiculoAbierto(bus47) && sheet.hidden === true);

// Escritorio: popup Leaflet normal, atado una sola vez.
ancho = 1280; windowFake.innerWidth = ancho;
const tren = marcador();
Fichas.enganchaVehiculo(tren, () => '<div>R15</div>', () => {}, () => {});
tren.click();
assert.strictEqual(tren.binds, 1, 'escritorio bindPopup');
assert.strictEqual(tren.opens, 1, 'escritorio abre popup');
assert(tren.popupOpts.autoPan === true && tren.popupOpts.maxWidth === 292,
    'popup escritorio con autoPan');
tren.click();
assert.strictEqual(tren.binds, 1, 'segundo click lo gobierna Leaflet, no re-ata');

console.log('✓ v212: bottom sheet móvil contenida, cierre claro, sin banner encima; escritorio popup normal');
