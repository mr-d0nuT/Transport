/* v250 — lo vivo de varias paradas en UNA petición al relé.
 *
 * Por qué: medido en la web publicada, un solo usuario mirando Barcelona
 * mandaba 45 peticiones al relé cada 40 s, y 30 de ellas eran una por
 * parada, repetidas cada refresco. Con el plan gratuito de Cloudflare
 * (100.000 peticiones al día) eso ponía el techo de la app en unas 50 horas
 * de uso diarias entre todo el mundo: el cuello de botella no era TMB, era
 * el propio relé. Agrupando, el mismo dato cuesta 2 viajes en vez de 30.
 *
 * Lo que vigila esta prueba: que agrupar no cueste frescura (cada parada
 * trae su edad y su obsoleto), que una parada muda valga null y no un hueco
 * silencioso (de ahí vive el aviso honrado de v248), que no se pueda pedir
 * cualquier cosa, y que la clave de TMB no salga nunca en la respuesta.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, f), 'utf8');

(async () => {
    const worker = (await import(pathToFileURL(path.join(raiz, 'relay', 'worker.js')).href)).default;
    const env = { TMB_APP_ID: 'id-secreto', TMB_APP_KEY: 'clave-secreta' };
    const pide = (qs, e) => worker.fetch(
        new Request('https://relay.example/tmb/vivo?' + qs), e || env, {});

    // 1. Sin paradas que consultar: 400, no una tanda vacía que parezca un dato.
    assert.strictEqual((await pide('')).status, 400);
    assert.strictEqual((await pide('metro=&bus=')).status, 400);
    assert.strictEqual((await pide('metro=pepe,../etc')).status, 400,
        'ids que no son números no cuentan como paradas');

    // 2. Sin los secretos de TMB: 503 dicho, no 200 vacío.
    assert.strictEqual((await pide('metro=1', {})).status, 503);

    // 3. Una tanda de verdad, con el upstream simulado.
    const real = globalThis.fetch;
    const pedidas = [];
    globalThis.fetch = async (u) => {
        const url = String(u);
        pedidas.push(url);
        if (url.includes('/estacions/9002')) return new Response('nope', { status: 404 });
        return new Response(JSON.stringify([{ codi_estacio: 9001, propers_trens: [{ temps_restant: 120 }] }]),
            { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    try {
        const r = await pide('metro=9001,9002&bus=9003');
        assert.strictEqual(r.status, 200);
        const t = await r.json();

        // una entrada por parada pedida, en el mismo orden de claves
        assert.deepStrictEqual(Object.keys(t.metro), ['9001', '9002']);
        assert.deepStrictEqual(Object.keys(t.bus), ['9003']);

        // la que contesta trae dato, edad y obsoleto propios
        assert.ok(t.metro['9001'] && t.metro['9001'].d, 'la parada buena trae dato');
        assert.strictEqual(typeof t.metro['9001'].edadSeg, 'number',
            'cada parada lleva SU edad: en una tanda unas vienen de caché y otras no');
        assert.strictEqual(t.metro['9001'].obsoleto, false);

        // la que no contesta vale null, nunca se omite
        assert.ok('9002' in t.metro, 'la parada caída no desaparece de la tanda');
        assert.strictEqual(t.metro['9002'], null,
            'null = no he podido preguntar; el cliente lo cuenta como sonda caída');

        // el relé pone la clave; el que pregunta no la ve volver
        assert.ok(pedidas.some(u => u.includes('app_id=id-secreto')), 'el relé autentica contra TMB');
        const crudo = JSON.stringify(t);
        assert.ok(!crudo.includes('id-secreto') && !crudo.includes('clave-secreta'),
            'la clave de TMB no puede volver en el cuerpo');

        // 4. Tope de paradas por petición: una sola petición no puede
        //    encargarle trabajo ilimitado al relé.
        pedidas.length = 0;
        const muchas = Array.from({ length: 200 }, (_, i) => 7000 + i).join(',');
        const rTope = await pide('metro=' + muchas);
        assert.strictEqual(rTope.status, 200);
        const nTope = Object.keys((await rTope.json()).metro).length;
        assert.ok(nTope > 0 && nTope <= 60, `tope de paradas aplicado (han salido ${nTope})`);

        // 5. Repetir la misma parada no multiplica el trabajo.
        pedidas.length = 0;
        await pide('metro=8001,8001,8001');
        assert.strictEqual(pedidas.length, 1, 'las paradas repetidas se piden una vez');
    } finally { globalThis.fetch = real; }

    // 6. El cliente usa la tanda, cuenta las sondas igual y sabe volver atrás.
    const est = leer('estimados.js');
    assert.ok(/async function sondeaVivo\(tipo, sondas\)/.test(est),
        'estimados.js debe pedir en tanda');
    assert.ok(!/Promise\.all\(sondas\.map\(s =>\s*\n\s*fetchJson\(`\$\{RELAY\}\/tmb\/v1\//.test(est),
        'ya no queda la tanda vieja de una petición por parada');
    ['metro', 'bus'].forEach(tipo => assert.ok(
        new RegExp(`const res = await sondeaVivo\\('${tipo}', sondas\\);\\s*\\n\\s*apuntaSondas\\(res, gen\\);`).test(est),
        `${tipo}: el resultado agrupado sigue pasando por apuntaSondas (sondas caídas exactas)`));
    assert.ok(/fallosTanda >= 3/.test(est),
        'si el relé no tiene la ruta, se vuelve a una por parada y se deja de insistir');

    const app = leer('app.js');
    assert.ok(/RELAY\}\/tmb\/vivo\?metro=/.test(app),
        'el panel de línea también pide en tanda');
    assert.ok(/await unaAUna\(\)/.test(app),
        'el panel de línea conserva la vuelta atrás');
    assert.ok(/sentidos\.sondas = \{ contestadas, total: codigos\.length \}/.test(app),
        'y sigue contando cuántas estaciones contestan (v248: no inventar ceros)');

    console.log('v250 ok: una petición por refresco en vez de una por parada, sin perder frescura ni honradez');
})().catch(e => { console.error(e); process.exit(1); });
