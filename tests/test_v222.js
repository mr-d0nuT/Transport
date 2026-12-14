'use strict';
// v222: foto v220, R16 cap a Tortosa con bajada en Altafulla-Tamarit.
// «Sí, aquest mateix» y «Ja hi vaig» no hacían nada.
//
// Causa: el handler de elegir parada se llamaba confirmaBajada(i,
// yaSubido) y el «He baixat» del guiado, confirmaBajada(). Misma
// declaración en el mismo ámbito: la segunda pisaba a la primera y
// el onclick llamaba a «He baixat», que sin viaje activo volvía en
// silencio. Ahora son confirmaParadaBajada y confirmaBajada, y este
// test hace click real sobre el onclick pintado, en el orden de
// app.js (elección primero, He baixat después), para que una futura
// colisión de nombres vuelva a fallar aquí y no en el móvil.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const app = rd('app.js');

assert(rd('index.html').includes('>v227<') && rd('index.html').includes('app.js?v=227') &&
    rd('sw.js').includes('transport-bcn-v227') && rd('sw.js').includes("const VER = 'v=227'") &&
    rd('intro.js').includes('somhi_intro_v227'), 'v222 coherente index/sw/intro');
assert(rd('.github/workflows/ci.yml').includes('test_v222.js'), 'CI v222');
assert.strictEqual((app.match(/function confirmaBajada\(/g) || []).length, 1,
    'una sola confirmaBajada: la de He baixat');
assert.strictEqual((app.match(/function confirmaParadaBajada\(/g) || []).length, 1,
    'una sola confirmaParadaBajada: la de elegir parada');
assert(app.includes('onclick="confirmaParadaBajada(${i})"') &&
    app.includes('onclick="confirmaParadaBajada(${i}, true)"'),
    'botones Sí/Ja hi vaig al handler de elección');
assert(app.includes('onclick="confirmaBajada()"'),
    'He baixat sigue en su handler sin argumentos');

// --- Click real: código real de app.js en un contexto tipo navegador
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'trozo ' + desde);
    return app.slice(a, b);
};
const codigoEleccion = trozo('function bajarEnParada', '/* ------- v214');
const codigoHeBaixat = trozo('function confirmaBajada()', '// Mientras andas');

const CA = {
    'Sí, este mismo': 'Sí, aquest mateix',
    'Ya voy en él': 'Ja hi vaig',
    'No': 'No',
    'Bajo aquí': 'Baixo aquí',
    '¿Coges el {l} hacia {d} y bajas en {x}?': 'Agafes el {l} cap a {d} i baixes a {x}?',
    'Cuando subas al {l}, pulsa OK y empieza tu trayecto hasta {x}. Sin recalcular ni cambiar de transporte.':
        'Quan pugis al {l}, prem OK i comença el teu trajecte fins a {x}. Sense recalcular ni canviar de transport.',
    '✓ Viaje fijado en el {l} hasta {x}: pulsa OK al subir':
        '✓ Trajecte fixat al {l} fins a {x}: prem OK en pujar',
    '✓ Ya vas en el {l} hasta {x}': '✓ Ja vas al {l} fins a {x}',
    '🎉 ¡Has llegado!': '🎉 Has arribat!'
};
const t = (s, p) => (CA[s] || s).replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]);
const esc = s => String(s == null ? '' : s);

const nodes = [
    { name: 'Barcelona-Passeig de Gràcia', lat: 41.3925, lon: 2.1649, hl: true },
    { name: 'Barcelona-Sants', lat: 41.3791, lon: 2.1400 },
    { name: 'Sant Vicenç de Calders', lat: 41.2667, lon: 1.5439 },
    { name: 'Altafulla-Tamarit', lat: 41.1367, lon: 1.3734 },
    { name: 'Tortosa', lat: 40.8130, lon: 0.5140 }
];
const iAltafulla = 3;

let eventos = [];
let cajaActual = null;
const filas = nodes.map(() => ({ after(caja) { cajaActual = caja; } }));
const ViajeReal = require(path.join(ROOT, 'viaje.js'));

const sandbox = { console, t, esc };
sandbox.window = sandbox;              // window === global, como en el navegador
sandbox.document = {
    querySelectorAll(sel) {
        if (sel === '.node-ask') return cajaActual ? [cajaActual] : [];
        if (sel === '.bus-card.open .itinerary-node') return filas;
        return [];
    },
    querySelector() { return null; },
    createElement() {
        return {
            className: '', innerHTML: '',
            addEventListener() {}, scrollIntoView() {},
            remove() { if (cajaActual === this) cajaActual = null; }
        };
    }
};
sandbox.Viaje = Object.assign({}, ViajeReal, {
    confirmaBajada: () => ({ fase: 'llegado' })   // He baixat al destino
});
sandbox.planSeq = 0;
sandbox.journeyDest = null;
sandbox.journeyItins = [];
sandbox.journeyManana = false;
sandbox.userPos = { lat: 41.3925, lon: 2.1649 };
sandbox.map = { panTo() { eventos.push('pan'); }, closePopup() {} };
sandbox.showToast = msg => eventos.push('toast:' + msg);
sandbox.cierraPanelDerecho = () => eventos.push('cierraPanel');
sandbox.marcaDestino = () => eventos.push('marcaDestino');
sandbox.planTo = () => eventos.push('planTo');
sandbox.startTrip = async () => {
    eventos.push('startTrip');
    sandbox.activeTrip = { maquina: {}, estado: { fase: 'espera' } };
};
sandbox.confirmaEmbarqueOk = () => {
    eventos.push('embarqueOk');
    if (sandbox.activeTrip) sandbox.activeTrip.estado = { fase: 'bordo' };
};
sandbox.tripArrived = () => eventos.push('llegado');
sandbox.stopTrip = () => eventos.push('stopTrip');
sandbox.updateTripPanel = () => {};
sandbox.pintaInterior = () => {};
sandbox._itin = {
    key: 'r16', nodes, linea: 'R16', dest: 'TORTOSA', color: 'c8102e',
    modo: 'nap', vehiculo: 'tren',
    arriveAt: Date.now() + 16 * 60000, enMarcha: false, origenIdx: 0
};
vm.createContext(sandbox);
vm.runInContext(codigoEleccion, sandbox);   // orden real de app.js
vm.runInContext(codigoHeBaixat, sandbox);   // He baixat después: no pisa

assert.strictEqual(typeof sandbox.confirmaParadaBajada, 'function',
    'handler de elección expuesto');
assert.strictEqual(typeof sandbox.confirmaBajada, 'function',
    'handler He baixat expuesto');
assert.notStrictEqual(sandbox.confirmaParadaBajada, sandbox.confirmaBajada,
    'handlers distintos, sin colisión de nombre');

function pintaPregunta() {
    cajaActual = null;
    sandbox.bajarEnParada(iAltafulla);
    assert(cajaActual, 'pregunta pintada junto a Altafulla-Tamarit');
    assert(cajaActual.innerHTML.includes('Sí, aquest mateix'), 'botón Sí pintado');
    assert(cajaActual.innerHTML.includes('Ja hi vaig'), 'botón Ja hi vaig pintado');
    const onclick = clase => {
        const m = cajaActual.innerHTML.match(
            new RegExp('class="' + clase + '" onclick="([^"]+)"'));
        assert(m, 'onclick de ' + clase);
        return m[1];
    };
    return { si: onclick('na-si'), ya: onclick('na-ya') };
}
const click = onclick => vm.runInContext(onclick, sandbox);  // click real

(async () => {
    // --- «Sí, aquest mateix»: directo fijado en espera, OK al subir
    eventos = [];
    sandbox.activeTrip = null;
    const b1 = pintaPregunta();
    await click(b1.si);
    assert(eventos[0].startsWith('toast:✓ Trajecte fixat al R16 fins a Altafulla-Tamarit'),
        'feedback visible inmediato al tocar Sí: ' + eventos.join(' | '));
    assert(eventos.indexOf('cierraPanel') > 0 &&
        eventos.indexOf('cierraPanel') < eventos.indexOf('startTrip'),
        'panel cierra antes de arrancar la guía');
    assert(!eventos.includes('planTo'), 'sin recalcular a otro transporte');
    assert(!eventos.includes('embarqueOk'), 'Sí no entra a bordo: espera tu OK');
    assert.strictEqual(sandbox.journeyDest.name, 'Altafulla-Tamarit');
    assert.strictEqual(sandbox.journeyItins.length, 1);
    assert(sandbox.journeyItins[0]._directoFijado && sandbox.journeyItins[0]._esperaOk,
        'viaje directo fijado con espera OK');
    assert.strictEqual(sandbox.activeTrip.estado.fase, 'espera',
        'guía en espera tras Sí');

    // --- «Ja hi vaig»: a bordo ya
    eventos = [];
    sandbox.activeTrip = null;
    const b2 = pintaPregunta();
    await click(b2.ya);
    assert(eventos[0].startsWith('toast:✓ Ja vas al R16 fins a Altafulla-Tamarit'),
        'feedback visible inmediato al tocar Ja hi vaig: ' + eventos.join(' | '));
    assert(eventos.indexOf('cierraPanel') < eventos.indexOf('startTrip'),
        'panel cierra antes de la guía también yendo a bordo');
    assert(eventos.indexOf('embarqueOk') > eventos.indexOf('startTrip'),
        'embarque confirmado tras arrancar la guía');
    assert.strictEqual(sandbox.activeTrip.estado.fase, 'bordo',
        'a bordo al momento tras Ja hi vaig');
    assert.strictEqual(sandbox.journeyDest.name, 'Altafulla-Tamarit');

    // --- «He baixat» sigue siendo suyo y no se ha roto
    eventos = [];
    sandbox.activeTrip = { maquina: {}, estado: { fase: 'bajada' } };
    await click('confirmaBajada()');
    assert(eventos.includes('llegado') && eventos.includes('stopTrip'),
        'He baixat cierra el viaje al destino');

    console.log('test_v222 OK: Sí espera OK, Ja hi vaig a bordo, He baixat intacto, sin colisión');
})().catch(e => { console.error(e); process.exit(1); });
