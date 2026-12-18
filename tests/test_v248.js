/* v248 — timeline.js y linea.js dejan de pelearse por el mismo nombre.
 *
 * Los dos módulos se llamaban window.Linea: linea.js (registro de geometría,
 * carga pronto) y timeline.js (la cinta del trayecto, el último <script> del
 * index). Ganaba el último en cargar, así que durante los primeros segundos
 * window.Linea era el de geometría y app.js llamaba cada segundo a
 * window.Linea.reloj(), que allí no existe: «Uncaught TypeError» en la
 * consola de la web publicada, visto en v247. Y al revés, el respaldo
 * «window.SobreLinea || window.Linea» de network.js y viaje.js podía quedarse
 * con la cinta en lugar del registro.
 *
 * Esta prueba fija los nombres: la cinta es window.Timeline, el registro es
 * window.Linea/window.SobreLinea, y app.js llama a la cinta comprobando que
 * la función esté, no solo el objeto.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, f), 'utf8');

const timeline = leer('timeline.js');
const linea = leer('linea.js');
const app = leer('app.js');
const index = leer('index.html');

// 1. La cinta tiene nombre propio y no toca el del registro.
assert.ok(/window\.Timeline\s*=\s*\(function/.test(timeline),
    'timeline.js debe exportarse como window.Timeline');
assert.ok(!/window\.Linea\s*=/.test(timeline),
    'timeline.js no puede volver a apropiarse de window.Linea');

// 2. El registro de geometría conserva sus dos nombres (los usan network.js,
//    viaje.js, vehicles.js y varias pruebas).
assert.ok(/window\.SobreLinea\s*=/.test(linea) && /window\.Linea\s*=/.test(linea),
    'linea.js sigue siendo window.SobreLinea y window.Linea');
assert.ok(!/\breloj\b/.test(linea.split('const api = ')[1] || ''),
    'el registro de geometría no tiene reloj: si lo tuviera, la colisión pasaría desapercibida');

// 3. app.js llama a la cinta por su nombre y comprobando la función.
const llamadas = [...app.matchAll(/window\.(Timeline|Linea)\.(reloj|monta|dibuja)\s*\(/g)];
assert.ok(llamadas.length >= 2, 'app.js debe seguir usando la cinta');
llamadas.forEach(m => assert.strictEqual(m[1], 'Timeline',
    `app.js llama a window.${m[1]}.${m[2]}(): la cinta es window.Timeline`));
['reloj', 'monta'].forEach(fn => assert.ok(
    new RegExp(`typeof window\\.Timeline\\.${fn} === 'function'`).test(app),
    `app.js debe comprobar que window.Timeline.${fn} es una función ` +
    '(timeline.js es el último script del index: antes de que cargue no está)'));

// 4. El orden de carga sigue siendo el que obliga a comprobarlo.
const posLinea = index.indexOf('linea.js?v=');
const posTimeline = index.indexOf('timeline.js?v=');
assert.ok(posLinea > 0 && posTimeline > posLinea,
    'linea.js carga antes que timeline.js; si eso cambia, revisa esta prueba');

console.log('v248 ok: la cinta es window.Timeline y el registro window.Linea; sin colisión');

/* ------------------------------------------------------------------ *
 * v248 (2) — el relé y la honradez de lo que se dice en pantalla.
 * ------------------------------------------------------------------ */
const { pathToFileURL } = require('url');

(async () => {
    // --- El panel de línea en vivo no puede inventar «0 trenes» ---
    assert.ok(/sentidos\.sondas = \{ contestadas, total: codigos\.length \}/.test(app),
        'metroLineState debe contar cuántas estaciones han contestado');
    assert.ok(/const sinFuente = sondas\.total > 0 && sondas\.contestadas === 0/.test(app),
        'el panel debe distinguir «no hay trenes» de «no he podido preguntar»');
    ['Sense resposta de TMB: ara no sé quins trens circulen',
     "No answer from TMB: I don't know which trains are running"].forEach(txt =>
        assert.ok(app.includes(txt), 'falta la traducción: ' + txt));

    // --- Ruta /tmb/gtfs del relé: solo para la compilación ---
    const worker = (await import(pathToFileURL(path.join(raiz, 'relay', 'worker.js')).href)).default;
    const env = { TMB_APP_ID: 'id', TMB_APP_KEY: 'key', NAP_API_KEY: 'clave-de-compilacion' };
    const pide = (cab, e) => worker.fetch(
        new Request('https://relay.example/tmb/gtfs', { headers: cab || {} }), e || env, {});

    assert.strictEqual((await pide()).status, 403, 'sin clave de compilación: 403');
    assert.strictEqual((await pide({ 'X-Build-Key': 'otra' })).status, 403, 'clave mala: 403');
    assert.strictEqual((await pide({ 'X-Build-Key': 'clave-de-compilacio' })).status, 403,
        'clave más corta pero prefijo correcto: 403');
    assert.strictEqual(
        (await pide({ 'X-Build-Key': 'clave-de-compilacion' }, { TMB_APP_ID: 'id', TMB_APP_KEY: 'key' })).status,
        503, 'sin NAP_API_KEY en el relé: 503, no 403 confuso');
    assert.strictEqual(
        (await pide({ 'X-Build-Key': 'clave-de-compilacion' }, { NAP_API_KEY: 'clave-de-compilacion' })).status,
        503, 'sin los secretos de TMB: 503');

    // Con la clave buena pasa, y la clave de TMB va en la petición de salida,
    // nunca en la respuesta.
    const real = globalThis.fetch;
    let pedido = null;
    globalThis.fetch = async (u) => { pedido = String(u); return new Response('PK\u0003\u0004zip', { status: 200 }); };
    try {
        const ok = await pide({ 'X-Build-Key': 'clave-de-compilacion' });
        assert.strictEqual(ok.status, 200, 'con la clave de compilación, el zip pasa');
        assert.ok(/api\.tmb\.cat\/v1\/static\/datasets\/gtfs\.zip/.test(pedido), 'pide el GTFS de TMB');
        assert.ok(pedido.includes('app_id=id') && pedido.includes('app_key=key'),
            'el relé pone la clave de TMB, que el que compila no tiene');
        assert.ok(!(await ok.text()).includes('key'), 'la clave no vuelve en el cuerpo');
    } finally { globalThis.fetch = real; }

    // --- Los scripts de compilación saben caer al relé ---
    const btmb = leer('scripts/build_tmb.py');
    assert.ok(/TMB_APP_ID/.test(btmb) && /X-Build-Key/.test(btmb),
        'build_tmb.py: secretos primero, relé de respaldo');
    assert.ok(!/sys\.exit\("Faltan los secretos/.test(btmb),
        'build_tmb.py ya no muere si faltan los secretos de TMB');
    const bcor = leer('scripts/build_corresp.py');
    assert.ok(/tmb\/v1\/transit/.test(bcor), 'build_corresp.py: respaldo por el relé');
    assert.ok(/NAP_API_KEY/.test(leer('.github/workflows/tmbsched.yml')),
        'tmbsched.yml debe pasar NAP_API_KEY para el respaldo');

    console.log('v248 ok: el relé solo abre el GTFS a quien compila, y el panel no inventa ceros');
})().catch(e => { console.error(e); process.exit(1); });
