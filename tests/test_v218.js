// v221: foto Passeig de Gràcia 11:34. La ficha abría con los «en
// marxa» salidos hace 110/68/47 min arriba tapando el próximo a
// llegar. Josep: todos los transportes de la parada, pero al abrir
// foco en el próximo por tiempo; el resto accesible con scroll.
// Y fuera el botón «OK · Ja vaig en aquest Regional fins a
// Portbou»: quien va en él toca su parada concreta de bajada.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = rd('index.html'), app = rd('app.js'), css = rd('styles.css');
assert(html.includes('>v280<') && html.includes('app.js?v=280') &&
    rd('sw.js').includes('transport-bcn-v280') && rd('intro.js').includes('somhi_intro_v280'),
    'v221 coherente');
assert(!app.includes('OK · Ya voy en este') && !app.includes('Ja vaig en aquest') &&
    !app.includes('itin-ya') && !css.includes('itin-ya'),
    'sin botón «ya voy en este» ni equivalentes arriba del recorrido');
// v223: el diálogo de tres botones se quitó a propósito (tocar la parada ya
// basta) y «Ya voy dentro» quedó en un solo sitio, la pantalla de «¿Dónde
// bajas?». Sigue sin poder haber un «ya voy en este» arriba del recorrido,
// que es lo que vigila la aserción de encima.
assert(app.includes('bajarEnParada(${i})') && app.includes('function bajarEnParada'),
    'se mantiene elegir la parada concreta de bajada');
assert((app.match(/marcaYaDentro\(\)/g) || []).length >= 1 && app.includes("t('Ya voy dentro')"),
    'y decir que ya vas dentro, en la pantalla de «¿Dónde bajas?»');
assert(css.includes('.bus-card.proxima'), 'próximo destacado en CSS');

// Conductual: renderDepartures real extraído de app.js.
const ini = app.indexOf('function renderDepartures');
const fin = app.indexOf('\n        // --- AVISOS DE TMB', ini);
assert(ini >= 0 && fin > ini, 'renderDepartures localizable');

function monta() {
    const panel = { scrollTop: 500 };
    const tarjeta = { scrolls: [], scrollIntoView(o) { this.scrolls.push(o); } };
    const container = {
        innerHTML: '',
        closest: sel => sel === '.sheet-content' ? panel : null,
        querySelector: sel => sel === '.bus-card.proxima' &&
            /class="bus-card[^"]*\bproxima\b/.test(container.innerHTML) ? tarjeta : null
    };
    const sandbox = {
        console,
        window: {},
        document: { getElementById: id => id === 'results' ? container : null },
        hideError() {}, setLoading() {},
        currentStop: { type: 'train', code: '71802', name: 'Barcelona-Passeig de Gràcia' },
        activeRoute: null, activeRouteHTML: '',
        timelineHTML: () => '',
        walkSeconds: () => null,
        nombreOperador: x => x,
        barrasCoches: () => '',
        t: s => s,
        esc: s => String(s == null ? '' : s),
        etaHTML: (ts, sched, caducado, enMarcha) =>
            `<span>${enMarcha ? 'en marxa' : 'futuro'} ${new Date(ts).toISOString()}</span>`,
        requestAnimationFrame: cb => cb()
    };
    vm.createContext(sandbox);
    vm.runInContext(app.slice(app.indexOf('const esRotuloRegional'), app.indexOf('// Modelo unificado de salida')) + app.slice(app.indexOf('const estacionesAV ='), ini) + app.slice(ini, fin), sandbox);
    return { sandbox, container, panel, tarjeta };
}

const ahora = Date.now();
const salida = (line, dest, min, enMarcha) => ({
    line, dest, color: '#c00', arriveAt: ahora + min * 60000,
    enMarcha: !!enMarcha, sched: true,
    itin: { mode: 'nap' }, itinKey: line + dest + min
});

// Como la foto: salidos viejos primero en la fuente, futuros después.
const { sandbox, container, panel, tarjeta } = monta();
const departures = [
    salida('R16', 'BARCELONA ESTACIÓ DE FRANÇA', -110, true),
    salida('Regional', 'PORTBOU', -103, true),
    salida('R17', 'SALOU-PORT AVENTURA', -68, true),
    salida('R13', 'BARCELONA ESTACIÓ DE FRANÇA', -47, true),
    salida('Regional', 'CERBÈRE', -43, true),
    salida('R16', 'BARCELONA ESTACIÓ DE FRANÇA', 14),
    salida('R2', 'SANT CELONI', 6),
    salida('Regional', 'PORTBOU', 22)
];
sandbox.renderDepartures(departures, false);
const out = container.innerHTML;
const orden = [...out.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1]);
assert.deepStrictEqual(orden, [
    'R2 hacia SANT CELONI · Siguiente',
    'R16 hacia BARCELONA ESTACIÓ DE FRANÇA',
    'Regional hacia PORTBOU',
    'Regional hacia CERBÈRE',
    'R13 hacia BARCELONA ESTACIÓ DE FRANÇA',
    'R17 hacia SALOU-PORT AVENTURA',
    'Regional hacia PORTBOU',
    'R16 hacia BARCELONA ESTACIÓ DE FRANÇA'
], 'próximo primero, futuros por hora, en marxa debajo del más reciente al más viejo');
assert.strictEqual((out.match(/<div class="bus-card /g) || []).length, 8,
    'todos los transportes siguen en la lista, accesibles con scroll');
assert.strictEqual((out.match(/data-proxima="1"/g) || []).length, 1,
    'solo un próximo destacado');
assert(out.indexOf('data-proxima="1"') < out.indexOf('>R2<'),
    'el destacado es la primera tarjeta, el R2 de dentro de 6 min');
assert.deepStrictEqual(sandbox.window._departures.map(d => d.line),
    ['R2', 'R16', 'Regional', 'Regional', 'R13', 'R17', 'Regional', 'R16'],
    'índices de despliegue coherentes con el orden pintado');
assert.strictEqual(panel.scrollTop, 0, 'al abrir, el panel vuelve arriba al próximo');
assert.strictEqual(tarjeta.scrolls.length, 1, 'al abrir, scroll de foco a la tarjeta próxima');
assert.strictEqual(tarjeta.scrolls[0].block, 'nearest', 'scroll mínimo, sin saltos');

// Refresco silencioso: ni scroll ni robo de foco mientras lees.
panel.scrollTop = 500; tarjeta.scrolls = [];
sandbox.renderDepartures(departures, true);
assert.strictEqual(panel.scrollTop, 500, 'refresco silencioso no mueve el scroll');
assert.deepStrictEqual(tarjeta.scrolls, [], 'refresco silencioso no enfoca');

// Inminente: acaba de llegar (20 s) aunque la fuente lo marque en
// marcha; ese es el próximo, no el de dentro de 5 min.
const m2 = monta();
m2.sandbox.renderDepartures([
    salida('R13', 'BARCELONA ESTACIÓ DE FRANÇA', -47, true),
    salida('R2', 'SANT CELONI', 5),
    salida('R16', 'BARCELONA ESTACIÓ DE FRANÇA', -1 / 3, true)
], false);
const orden2 = [...m2.container.innerHTML.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1]);
assert.strictEqual(orden2[0], 'R16 hacia BARCELONA ESTACIÓ DE FRANÇA · Siguiente',
    'inminente en la parada es el próximo destacado');
assert.strictEqual(orden2[2], 'R13 hacia BARCELONA ESTACIÓ DE FRANÇA',
    'el salido hace 47 min queda debajo');

// Sin futuros: ningún destacado inventado; el salido más reciente
// primero y todos seleccionables igual.
const m3 = monta();
m3.sandbox.renderDepartures([
    salida('R16', 'BARCELONA ESTACIÓ DE FRANÇA', -110, true),
    salida('Regional', 'CERBÈRE', -43, true)
], false);
assert(!m3.container.innerHTML.includes('data-proxima'),
    'sin futuro no se destaca ninguno');
assert(m3.container.innerHTML.indexOf('CERBÈRE') <
    m3.container.innerHTML.indexOf('BARCELONA ESTACIÓ DE FRANÇA'),
    'solo en marxa: el más reciente primero');

console.log('✓ v221: próximo en foco al abrir, en marxa debajo con scroll, sin botón «ya voy en este»');
