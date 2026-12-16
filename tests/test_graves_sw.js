#!/usr/bin/env node
'use strict';
/* Graves relé/SW/offline: se ejecuta el código real.
   - relay/worker.js con reloj y origen simulados: fresco con edad, stale
     dentro de su tope por tipo, demasiado viejo = error, CORS que expone
     las cabeceras, flota de Renfe que ni se vacía plausible ni vive eterna.
   - db.js + los consumidores reales de app.js (etaHTML, AMB en vivo):
     la cabecera se lee, el relativo se fecha desde que nació el dato y lo
     stale se declara sin tirar el horario.
   - sw.js con CacheStorage/fetch simulados: precache atómica con CDN y
     SRI, un asset caído conserva la caché buena, navegación arbitraria o
     de otra versión no sobrescribe el index, JSON por edad, NAP fuera.
   - nap.js: una celda de otra versión no se usa ni se guarda como nueva,
     y una copia ya contaminada en IndexedDB se detecta y se re-baja. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const leer = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
    // ================= relé =================
    const worker = (await import(pathToFileURL(path.join(ROOT, 'relay', 'worker.js')).href)).default;
    const env = { AMB_API_KEY: 'x', TMB_APP_ID: 'x', TMB_APP_KEY: 'x', NAP_API_KEY: 'x' };
    const ahoraReal = Date.now;
    let reloj = ahoraReal();
    Date.now = () => reloj;
    const avanza = seg => { reloj += seg * 1000; };
    let modo = 'ok';
    const llamadas = [];
    const fetchReal = global.fetch;
    global.fetch = async (url) => {
        const u = String(url);
        llamadas.push(u);
        if (modo === 'caido') throw new Error('origen caído');
        if (modo === '500') return new Response('mal', { status: 500 });
        if (u.includes('/realtimes')) {
            return Response.json({ times: [{ lineCode: 'B24', destination: 'Paral·lel', arrivalTime: 300 }] });
        }
        if (u.includes('/disruptions')) {
            return Response.json({ _embedded: { disruptions: [{ id: 1, title: 'Obres', description: 'Desviament' }] } });
        }
        if (u.includes('tiempo-real.renfe.com')) {
            return Response.json({ fechaActualizacion: 'H1', trenes: [
                { codTren: '1', codLinea: 'R1', latitud: 41.4, longitud: 2.2, retrasoMin: 2 }] });
        }
        if (u.includes('api.tmb.cat')) return Response.json({ tmb: u.includes('/transit/') ? 'red' : 'vivo' });
        if (u.includes('opendata.tram.cat')) return Response.json([{ code: 1001 }]);
        throw new Error('fetch inesperado: ' + u);
    };
    const pide = (ruta, opts) => worker.fetch(new Request('https://relay.example' + ruta,
        { ...(opts || {}), headers: { Origin: 'https://mr-d0nut.github.io' } }), env, {});
    try {
        // CORS: sin exponerlas el navegador las esconde al JS.
        const pre = await pide('/amb/stops/123456/realtimes', { method: 'OPTIONS' });
        assert.match(pre.headers.get('Access-Control-Expose-Headers') || '',
            /X-Transport-Stale.*X-Transport-Age/);

        // Vivo AMB: fresco, edad dentro de TTL, stale dentro de 180 s, y
        // pasado el tope manda el error del origen.
        let r = await pide('/amb/stops/123456/realtimes');
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '0');
        assert.strictEqual(r.headers.get('X-Transport-Age'), '0');
        assert.match(r.headers.get('Access-Control-Expose-Headers') || '', /X-Transport-Age/);
        const nLlamadas = llamadas.length;
        avanza(10);
        r = await pide('/amb/stops/123456/realtimes');
        assert.strictEqual(r.headers.get('X-Transport-Age'), '10', 'la copia en TTL dice su edad');
        assert.strictEqual(llamadas.length, nLlamadas, 'dentro de TTL no se re-pide');
        modo = '500'; avanza(50);                       // 60 s de edad
        r = await pide('/amb/stops/123456/realtimes');
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '1');
        assert.strictEqual(r.headers.get('X-Transport-Age'), '60');
        assert.strictEqual((await r.json()).times[0].lineCode, 'B24');
        avanza(121);                                    // 181 s: demasiado viejo
        r = await pide('/amb/stops/123456/realtimes');
        assert.strictEqual(r.status, 500, 'stale vivo pasado de 180 s no se sirve');
        modo = 'caido';
        assert.strictEqual((await pide('/amb/stops/123456/realtimes')).status, 502,
            'y la copia tirada no resucita');

        // TRAM por la pasarela: mismo tope de vivo.
        modo = 'ok';
        const tram = '/?url=' + encodeURIComponent('https://opendata.tram.cat/api/v1/stopTimes');
        assert.strictEqual((await pide(tram)).headers.get('X-Transport-Stale'), '0');
        modo = 'caido'; avanza(181);
        assert.strictEqual((await pide(tram)).status, 502, 'stopTimes de hace 181 s no es vivo');

        // Avisos: aguantan horas, no eternamente.
        modo = 'ok';
        assert.strictEqual((await pide('/amb/disruptions?lang=es')).status, 200);
        modo = '500'; avanza(2 * 3600);
        r = await pide('/amb/disruptions?lang=es');
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '1', 'aviso de 2 h, declarado');
        avanza(5 * 3600);
        assert.strictEqual((await pide('/amb/disruptions?lang=es')).status, 500, 'aviso de 7 h, fuera');

        // TMB: lo vivo y la red no comparten tope (alerts entra como
        // avisos cuando la allowlist lo permita; aquí vivo contra red).
        modo = 'ok';
        await pide('/tmb/v1/imetro/estacions/111');
        await pide('/tmb/v1/transit/linies/metro');
        modo = '500'; avanza(2 * 86400);
        assert.strictEqual((await pide('/tmb/v1/imetro/estacions/111')).status, 500);
        r = await pide('/tmb/v1/transit/linies/metro');
        assert.strictEqual(r.status, 200, 'la red de hace 2 días aún sirve, declarada');
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '1');

        // Renfe: plausible se conserva declarado; eterno, no.
        modo = 'ok';
        r = await pide('/renfe/flota');
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '0');
        assert.strictEqual((await r.json()).trenes.length, 1);
        modo = 'caido'; avanza(600);                    // 10 min
        r = await pide('/renfe/flota');
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.headers.get('X-Transport-Stale'), '1');
        const flota = await r.json();
        assert.strictEqual(flota.trenes.length, 1, 'nunca cero con un tren plausible');
        assert.strictEqual(flota.obsoleto, true);
        avanza(1300);                                   // >30 min del dato
        assert.strictEqual((await pide('/renfe/flota')).status, 502,
            'una flota de hace más de 30 min no sale con 200');
    } finally {
        global.fetch = fetchReal;
        Date.now = ahoraReal;
    }
    console.log('✓ Relé: edad y stale por tipo, topes, CORS expuesto y Renfe con tope');

    // ================= cliente =================
    const ventanaDb = {};
    vm.runInContext(leer('db.js'), vm.createContext({
        window: ventanaDb, console, setTimeout, clearTimeout
    }));
    const FrescuraRele = ventanaDb.FrescuraRele;
    assert.strictEqual(typeof FrescuraRele, 'function');
    let f = FrescuraRele(new Response('x', { headers: {
        'X-Transport-Stale': '1', 'X-Transport-Age': '120' } }), 1000000);
    assert.deepStrictEqual({ ...f }, { obsoleto: true, edadSeg: 120, desde: 880000 });
    f = FrescuraRele(new Response('x'), 1000000);
    assert.deepStrictEqual({ ...f }, { obsoleto: false, edadSeg: 0, desde: 1000000 },
        'sin cabeceras (directo o relé viejo) no se inventa vejez');

    // Consumidores reales de app.js, extraídos y ejecutados.
    const app = leer('app.js');
    const trozo = (a, b) => {
        const i = app.indexOf(a), j = app.indexOf(b, i);
        assert.ok(i >= 0 && j > i, 'trozo de app.js: ' + a);
        return app.slice(i, j);
    };
    const antes = Date.now();
    const ctxApp = {
        console, setTimeout, clearTimeout, AbortController,
        window: { FrescuraRele },
        RELAY: 'https://relay.example',
        lang: 'ca',
        esc: s => String(s),
        t: (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s,
        fetch: async () => new Response(JSON.stringify({
            times: [{ lineCode: 'B24', destination: 'Paral·lel', arrivalTime: 300 }]
        }), { status: 200, headers: { 'Content-Type': 'application/json',
            'X-Transport-Stale': '1', 'X-Transport-Age': '120' } })
    };
    vm.createContext(ctxApp);
    vm.runInContext(
        trozo('function etaHTML', '\n        // Una ruta cuyo primer')
        + '\n' + trozo('const ambVivoCache', '\n        async function ambArrivals')
        + '\nthis.etaHTML = etaHTML; this.ambLiveStop = ambLiveStop; this.ambFusionVivo = ambFusionVivo;',
        ctxApp);
    const vivo = await ctxApp.ambLiveStop('123456');
    assert.strictEqual(vivo.obsoleto, true, 'el cliente lee X-Transport-Stale');
    assert.ok(Math.abs(vivo[0].at - (antes + 180000)) < 5000,
        'arrivalTime de 300 s con 120 s de edad llega en 180 s, no en 300');
    const horario = [{ line: 'N12', color: '#000', dest: 'Nit', arriveAt: antes + 900000,
                       sched: true, itin: { mode: 'amb' } }];
    const deps = ctxApp.ambFusionVivo(horario, vivo, { lines: [] }, '123456');
    const b24 = deps.find(d => d.line === 'B24');
    assert.strictEqual(b24.obsoleto, true);
    assert.strictEqual(b24.occ.label, 'Dato obsoleto', 'stale no presume de directo');
    assert.ok(deps.some(d => d.line === 'N12' && d.sched), 'el horario no se vacía');
    const htmlStale = ctxApp.etaHTML(Date.now() + 10000, false, false, false, true);
    assert.match(htmlStale, /Dato obsoleto/);
    assert.doesNotMatch(htmlStale, /Llegando|bus-time now/);
    assert.match(ctxApp.etaHTML(Date.now() + 10000, false, false, false, false), /Llegando/);
    console.log('✓ Cliente: cabeceras leídas, relativo corregido y stale declarado');

    // ================= service worker =================
    const swSrc = leer('sw.js');
    const CACHE = swSrc.match(/const CACHE = '([^']+)'/)[1];
    const VER = swSrc.match(/const VER = '([^']+)'/)[1];
    const SCOPE = 'https://mr-d0nut.github.io/Transport/';
    const claveDe = req => new URL(typeof req === 'string' ? req : req.url, SCOPE).href;

    class CacheFalsa {
        constructor() { this.m = new Map(); }
        async put(req, res) {
            this.m.set(claveDe(req), { status: res.status, statusText: res.statusText,
                headers: [...res.headers.entries()], cuerpo: await res.text(), tipo: res.type });
        }
        async match(req) {
            const e = this.m.get(claveDe(req));
            if (!e) return undefined;
            const r = new Response(e.cuerpo, { status: e.status, statusText: e.statusText,
                headers: e.headers });
            if (e.tipo && e.tipo !== 'default') Object.defineProperty(r, 'type', { value: e.tipo });
            return r;
        }
        async keys() { return [...this.m.keys()].map(url => ({ url })); }
        async delete(req) { return this.m.delete(claveDe(req)); }
    }
    class CachesFalsas {
        constructor() { this.m = new Map(); }
        async open(n) { if (!this.m.has(n)) this.m.set(n, new CacheFalsa()); return this.m.get(n); }
        async keys() { return [...this.m.keys()]; }
        async delete(n) { return this.m.delete(n); }
        async match(req) {
            for (const c of this.m.values()) { const r = await c.match(req); if (r) return r; }
            return undefined;
        }
    }

    function cargaSW(red) {
        const handlers = {};
        const estado = { skip: false, claim: false, red, pedidos: [] };
        const caches = new CachesFalsas();
        const self = {
            addEventListener: (n, fn) => { handlers[n] = fn; },
            skipWaiting: async () => { estado.skip = true; },
            clients: { claim: async () => { estado.claim = true; } },
            registration: { scope: SCOPE },
            location: { origin: 'https://mr-d0nut.github.io', href: SCOPE + 'sw.js' }
        };
        const ctx = {
            self, caches, console, URL, Headers, Response, AbortController,
            setTimeout, clearTimeout,
            fetch: (input, opts) => {
                const url = claveDe(typeof input === 'string' ? input : input.url);
                estado.pedidos.push({ url, opts: opts || {} });
                return estado.red(url, opts || {});
            }
        };
        vm.createContext(ctx);
        vm.runInContext(swSrc, ctx);
        const evento = () => {
            const e = { esperas: [], respuesta: undefined,
                waitUntil(p) { this.esperas.push(Promise.resolve(p)); },
                respondWith(p) { this.respuesta = Promise.resolve(p); } };
            return e;
        };
        return { handlers, estado, caches, evento,
            async dispara(nombre) { const e = evento(); handlers[nombre](e); await Promise.all(e.esperas); return e; },
            async pideFetch(url, extra) {
                const e = evento();
                e.request = { url: new URL(url, SCOPE).href, method: 'GET', mode: 'cors',
                              cache: 'default', ...(extra || {}) };
                handlers.fetch(e);
                const r = e.respuesta ? await e.respuesta : undefined;
                await Promise.all(e.esperas);
                return { e, r };
            } };
    }
    const redOk = async url => new Response(
        url.endsWith('/Transport/') || url.endsWith('index.html')
            ? `<html><script src="app.js?${VER}"></script>INDEX</html>` : 'X:' + url,
        { status: 200, headers: { 'Content-Type': 'text/plain' } });

    // Precache completa, CDN con SRI en CORS, sin caché de paso.
    let sw = cargaSW(redOk);
    await sw.dispara('install');
    assert.strictEqual(sw.estado.skip, true);
    const carcasa = await sw.caches.open(CACHE);
    const urls = [...carcasa.m.keys()];
    assert.strictEqual(urls.filter(u => u.includes('unpkg.com')).length, 5, 'Leaflet/MapLibre precacheados');
    assert.ok(urls.some(u => u.endsWith('app.js?' + VER)) && urls.some(u => u.endsWith('/Transport/index.html')));
    assert.ok(!(await sw.caches.keys()).some(k => k.endsWith('-tmp')));
    const pedidosCdn = sw.estado.pedidos.filter(p => p.url.includes('unpkg.com'));
    assert.ok(pedidosCdn.every(p => p.opts.mode === 'cors' && /^sha384-/.test(p.opts.integrity || '')),
        'CDN pedido en CORS con SRI, no opaco');
    // Los SRI de la precache son los de index.html cuando index los lleva.
    const sriIndex = [...leer('index.html').matchAll(/integrity="(sha384-[^"]+)"/g)].map(m => m[1]);
    if (sriIndex.length) {
        assert.deepStrictEqual(pedidosCdn.map(p => p.opts.integrity).sort(), sriIndex.sort(),
            'SRI del SW y de index.html no divergen');
    }
    // JSON de la carcasa desde la carcasa, no de la red.
    sw.estado.red = async () => new Response('RED', { status: 200 });
    let { r: rJson } = await sw.pideFetch('taxi-parades.json?' + VER);
    assert.match(await rJson.text(), /^X:/, 'taxi-parades precacheado se sirve offline');

    // Activación completa: fuera la vieja, datos y claim se quedan.
    await (await sw.caches.open('transport-bcn-v0')).put('./index.html', new Response('VIEJO'));
    await (await sw.caches.open('transport-bcn-data-v2')).put('./tram-sched.json',
        new Response('{}', { headers: { 'x-transport-cached-at': String(Date.now()) } }));
    await sw.dispara('activate');
    assert.ok(!(await sw.caches.keys()).includes('transport-bcn-v0'));
    assert.ok((await sw.caches.keys()).includes('transport-bcn-data-v2'));
    assert.strictEqual(sw.estado.claim, true);

    // Navegación: arbitraria no toca, otra versión no contamina, la propia
    // de esta versión actualiza y sin red sale la guardada.
    sw.estado.red = async () => new Response(`<html>DOCS app.js?${VER}</html>`, { status: 200 });
    let nav = await sw.pideFetch('docs/', { mode: 'navigate' });
    assert.strictEqual(nav.e.respuesta, undefined, 'navegación arbitraria ni se intercepta');
    assert.match(await (await carcasa.match('./index.html')).text(), /INDEX/);
    sw.estado.red = async () => new Response('<html>app.js?v=999 NUEVO</html>', { status: 200 });
    await sw.pideFetch('./', { mode: 'navigate' });
    assert.match(await (await carcasa.match('./index.html')).text(), /INDEX/,
        'un index de otra versión no rompe esta carcasa offline');
    sw.estado.red = async () => new Response(`<html>app.js?${VER} ALDIA</html>`, { status: 200 });
    await sw.pideFetch('./?source=pwa', { mode: 'navigate' });
    assert.match(await (await carcasa.match('./index.html')).text(), /ALDIA/);
    sw.estado.red = async () => { throw new Error('sin red'); };
    nav = await sw.pideFetch('./', { mode: 'navigate' });
    assert.match(await nav.r.text(), /ALDIA/, 'offline sale el index propio guardado');

    // JSON por edad.
    const datos = await sw.caches.open('transport-bcn-data-v2');
    const sella = (cuerpo, edadMs) => new Response(cuerpo, { status: 200,
        headers: { 'x-transport-cached-at': String(Date.now() - edadMs) } });
    await datos.put('./tram-sched.json', sella('VIEJO', 7 * 3600e3));
    sw.estado.red = async () => new Response('NUEVO', { status: 200 });
    assert.strictEqual(await (await sw.pideFetch('tram-sched.json')).r.text(), 'NUEVO',
        'JSON de 7 h: manda la red, no se sirve como nuevo el viejo');
    await datos.put('./tram-sched.json', sella('RECIENTE', 3600e3));
    sw.estado.red = async () => new Response('REVALIDADO', { status: 200 });
    assert.strictEqual(await (await sw.pideFetch('tram-sched.json')).r.text(), 'RECIENTE');
    assert.strictEqual(await (await datos.match('./tram-sched.json')).text(), 'REVALIDADO',
        'y se revalida detrás');
    await datos.put('./tram-sched.json', sella('VIEJO', 7 * 3600e3));
    sw.estado.red = async () => { throw new Error('sin red'); };
    const sinRed = (await sw.pideFetch('tram-sched.json')).r;
    assert.strictEqual(await sinRed.text(), 'VIEJO');
    assert.strictEqual(sinRed.headers.get('X-Transport-Stale'), '1');
    assert.ok(Number(sinRed.headers.get('X-Transport-Age')) >= 7 * 3600 - 5);

    // NAP: celda fuera de esta caché; manifiesto red primero aunque haya copia.
    assert.strictEqual((await sw.pideFetch('nap/200_-11.json?v=2026-12-15')).e.respuesta, undefined);
    await datos.put('./nap/celdas.json', sella('MANIFIESTO-VIEJO', 0));
    sw.estado.red = async () => new Response('MANIFIESTO-NUEVO', { status: 200 });
    assert.strictEqual(await (await sw.pideFetch('nap/celdas.json')).r.text(), 'MANIFIESTO-NUEVO');
    console.log('✓ SW: precache con CDN/SRI, navegación propia, JSON por edad y NAP fuera');

    // Un asset caído: ni instala, ni activa, ni borra la buena.
    sw = cargaSW(async url => url.includes('app.js')
        ? new Response('no', { status: 404 }) : redOk(url));
    await (await sw.caches.open('transport-bcn-v0')).put('./index.html', new Response('BUENO'));
    await assert.rejects(sw.dispara('install'), /precache/);
    assert.strictEqual(sw.estado.skip, false);
    assert.ok(!(await sw.caches.keys()).includes(CACHE), 'la carcasa a medias ni existe');
    await sw.dispara('activate');
    assert.strictEqual(sw.estado.claim, false, 'incompleta no reclama el control');
    assert.strictEqual(await (await (await sw.caches.open('transport-bcn-v0'))
        .match('./index.html')).text(), 'BUENO', 'la caché buena intacta');
    console.log('✓ SW: un asset caído conserva la caché buena entera');

    // ================= cliente NAP =================
    function cargaNap(ficheros, guardado) {
        const pedidas = [];
        const ventana = {
            t: (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
            DB: { getJSON: async k => guardado.get(k) || null,
                  setJSON: async (k, v) => { if (v == null) guardado.delete(k); else guardado.set(k, v); } },
            dispatchEvent: () => {},
            CustomEvent: class { constructor(n) { this.type = n; } }
        };
        const ctx = vm.createContext({
            window: ventana, console,
            localStorage: { _d: {}, getItem(k) { return this._d[k] || null; },
                setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } },
            fetch: async url => {
                pedidas.push(String(url));
                const d = ficheros[String(url).split('?')[0]];
                return { ok: !!d, json: async () => d };
            },
            CustomEvent: ventana.CustomEvent
        });
        vm.runInContext(leer('nap.js'), ctx);
        return { Nap: ventana.Nap, pedidas };
    }
    const manifiesto = { v: '2026-12-15', celda_grados: 0.2, paradas: 1, lineas: 1,
        celdas: { '200_-11': { n: 1, comunidades: ['Castilla-La Mancha'] } } };
    const celda = (v, nombre) => ({ v, celda: '200_-11',
        s: [['999:2', nombre, 40.07, -2.137, '200_-11', ['1'], ['LocalBus'], ['3']]] });
    const caja = { getSouth: () => 39.9, getNorth: () => 40.2, getWest: () => -2.3,
        getEast: () => -2.0, getCenter: () => ({ lat: 40.05, lng: -2.15 }) };

    // Copia contaminada en IndexedDB (v vieja bajo clave nueva): se tira.
    let guardado = new Map([['nap_celda_2026-12-15_200_-11', celda('2026-12-01', 'VIEJA')]]);
    let nap = cargaNap({ './nap/celdas.json': manifiesto,
        './nap/200_-11.json': celda('2026-12-15', 'NUEVA'),
        './nap/p/7.json': { v: '2026-12-01', nodes: [['999:2', 'A', 40, -2, 0], ['999:3', 'B', 40.1, -2, 5]] } },
        guardado);
    await nap.Nap.aseguraViewport(caja, 14);
    assert.strictEqual(nap.Nap.paradasCargadas().map(p => p.name).join(','), 'NUEVA');
    assert.strictEqual(guardado.get('nap_celda_2026-12-15_200_-11').v, '2026-12-15');
    assert.ok(nap.pedidas.includes('./nap/200_-11.json?v=2026-12-15'), 'URL versionada');
    assert.strictEqual(await nap.Nap.itinerario({ pi: 7, k: 0, code: '999:2' }), null,
        'patrón de otra compilación, fuera');

    // Red que aún sirve la compilación anterior: ni se usa ni se guarda, y
    // no queda apuntada como «sin paradas» para toda la sesión.
    guardado = new Map();
    const ficheros = { './nap/celdas.json': manifiesto,
        './nap/200_-11.json': celda('2026-12-01', 'VIEJA') };
    nap = cargaNap(ficheros, guardado);
    await nap.Nap.aseguraViewport(caja, 14);
    assert.strictEqual(nap.Nap.paradasCargadas().length, 0);
    assert.ok(!guardado.has('nap_celda_2026-12-15_200_-11'), 'no se guarda como nueva');
    ficheros['./nap/200_-11.json'] = celda('2026-12-15', 'NUEVA');
    await nap.Nap.aseguraViewport(caja, 14);
    assert.strictEqual(nap.Nap.paradasCargadas().map(p => p.name).join(','), 'NUEVA',
        'al completarse el despliegue, el reintento la carga');
    console.log('✓ NAP: otra versión rechazada en red, IndexedDB y patrones');

    console.log('test_graves_sw: todo en verde');
})().catch(e => { console.error('FALLO EN TESTS:', e); process.exit(1); });
