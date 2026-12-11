// v189: «Mostra la ruta a casa» no cerraba el panel de casa (foto v188):
// planTo calculaba la ruta detrás del diálogo. Y al cerrar la ventana, la
// tarjeta se mudaba visible de vuelta al panel lateral, así que ni la ✕
// parecía cerrar. Cerrar casa ahora oculta la tarjeta e invalida cálculos
// en vuelo; lo mismo para rutas, ficha de parada y hoja de línea.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

// planTo cierra casa antes de cualquier espera: la ruta se ve en el mapa.
const planTo = app.slice(app.indexOf('async function planTo'), app.indexOf('const MAX_WALK_MIN'));
assert(planTo.indexOf('cierraDialogoCasa()') >= 0 &&
    planTo.indexOf('cierraDialogoCasa()') < planTo.indexOf('await ensureOrigin()') &&
    planTo.indexOf('cierraDialogoCasa()') < planTo.indexOf('marcaDestino('),
    'planTo cierra el panel de casa al instante, antes de calcular');
assert(planTo.includes('fetchSeq++'), 'planTo invalida llegadas pendientes de la parada');

// ✕ similares: cerrar invalida lo asíncrono que aún vuela.
const closeJourney = app.slice(app.indexOf('function closeJourney()'), app.indexOf('function replanJourney()'));
assert(closeJourney.includes('planSeq++'), 'cerrar rutas invalida el plan en vuelo');
const cierraFicha = app.slice(app.indexOf('function cierraFicha()'), app.indexOf('function fetchArrivalsPara'));
assert(cierraFicha.includes('fetchSeq++'), 'cerrar parada invalida llegadas en vuelo');
const closeLineSheet = app.slice(app.indexOf('function closeLineSheet()'), app.indexOf('function openSheetStop'));
assert(closeLineSheet.includes('lineSheetSeq++'), 'cerrar hoja de línea invalida su carga');

// Comportamiento real de la ventana de casa con DOM mínimo: se ejecutan las
// funciones tal cual están en app.js.
class El {
    constructor(id) {
        this.id = id; this.style = {}; this.children = [];
        this.parentNode = null; this.nextSibling = null; this.innerHTML = '';
    }
    appendChild(el) {
        if (el.parentNode) el.parentNode.children = el.parentNode.children.filter(x => x !== el);
        el.parentNode = this; el.nextSibling = null; this.children.push(el); return el;
    }
    insertBefore(el, antes) {
        if (el.parentNode) el.parentNode.children = el.parentNode.children.filter(x => x !== el);
        el.parentNode = this;
        const i = antes ? this.children.indexOf(antes) : -1;
        if (i >= 0) { this.children.splice(i, 0, el); el.nextSibling = antes; }
        else { this.children.push(el); el.nextSibling = null; }
        return el;
    }
}
const panel = new El('panel');
const homeRow = new El('homeRow'); homeRow.style.display = 'none';
const homeCard = new El('homeCard'); homeCard.style.display = 'block';
const trasCasa = new El('trasCasa');
panel.appendChild(homeRow); panel.appendChild(homeCard); panel.appendChild(trasCasa);
homeRow.nextSibling = homeCard; homeCard.nextSibling = trasCasa;
const casaDialog = new El('casaDialog'); casaDialog.style.display = 'none';
const cuerpo = new El('cuerpo');
const els = { homeRow, homeCard, casaDialog };
let origenPendiente = null;
const sandbox = {
    document: {
        getElementById: id => els[id] || null,
        querySelector: sel => sel === '#casaDialog .casa-dialog-cuerpo' ? cuerpo : null,
        addEventListener() {}
    },
    window: { Sheet: { repasa() {} } },
    localStorage: { getItem: () => null, setItem() {} },
    renderHomeRow() {}, cierraBuscador() {},
    getHome: () => ({ name: 'Avinguda Diagonal', lat: 41.395, lon: 2.159 }),
    ensureOrigin: () => new Promise(res => { origenPendiente = res; }),
    homeInfo: async () => ({ ahora: { duration: 5700, endTime: Date.now() + 5700000, legs: [{ transitLeg: true, routeShortName: 'R16' }] }, lejos: true }),
    esc: s => String(s), t: s => s, fmtTime: () => '23:58',
    leaveText: () => '', esNocturna: () => false,
    homePickMode: false, casaPendiente: null,
    showError() { throw new Error('showError no debe salir al cerrar'); }
};
const desde = app.indexOf('let homeCardDatos = null;');
const hasta = app.indexOf('// --- 11. CORRESPONDENCIAS');
assert(desde >= 0 && hasta > desde, 'segmento casa localizado en app.js');
const codigo = app.slice(desde, hasta) +
    '\n;return { abreDialogoCasa, cierraDialogoCasa, cierraCasa, renderHomeCard };';
const casa = new Function(...Object.keys(sandbox), codigo)(...Object.values(sandbox));

(async () => {
    // Abrir y cerrar con la ✕: diálogo fuera y tarjeta NO reaparece en el panel.
    casa.abreDialogoCasa(false);
    assert.strictEqual(casaDialog.style.display, 'flex', 'diálogo abierto');
    assert.strictEqual(homeCard.parentNode, cuerpo, 'tarjeta mudada al diálogo');
    casa.cierraDialogoCasa();
    assert.strictEqual(casaDialog.style.display, 'none', 'diálogo cerrado');
    assert.strictEqual(homeCard.parentNode, panel, 'tarjeta devuelta al panel');
    assert.strictEqual(homeCard.style.display, 'none', 'tarjeta oculta tras cerrar: no reaparece');

    // Cerrar mientras la tarjeta aún calcula: la respuesta tardía no resucita.
    casa.abreDialogoCasa(false);
    const calculando = casa.renderHomeCard(true);
    assert.strictEqual(homeCard.style.display, 'block', 'calculando dentro del diálogo');
    casa.cierraDialogoCasa();   // como hace planTo al mostrar la ruta
    assert.strictEqual(casaDialog.style.display, 'none', 'panel cerrado al mostrar ruta');
    assert.strictEqual(homeCard.style.display, 'none', 'tarjeta oculta al mostrar ruta');
    origenPendiente({ lat: 41.15, lon: 1.42 });
    await calculando;
    assert.strictEqual(homeCard.style.display, 'none', 'cálculo tardío no resucita la tarjeta');
    assert.strictEqual(casaDialog.style.display, 'none', 'cálculo tardío no reabre el diálogo');

    console.log('✓ v189: mostrar ruta cierra casa y nada resucita al cerrar');
})().catch(e => { console.error(e); process.exit(1); });
