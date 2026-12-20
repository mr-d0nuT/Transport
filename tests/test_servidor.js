const assert = require('node:assert/strict');
const { once } = require('node:events');
(async () => {
    const { servidor } = await import('../servidor/somhi.mjs');
    const api = (await import('../servidor/index.mjs')).default;
    const health = await api.fetch(new Request('https://localhost/'));
    assert.equal((await health.json()).ok, true);
    assert.equal((await api.fetch(new Request('https://localhost/tmb/vivo?metro=111',
        { headers: { origin: 'https://example.org' } }))).status, 403);
    const real = global.fetch;
    const origen = 'https://mr-d0nut.github.io';
    const server = servidor({ TMB_APP_ID: 'fixture', TMB_APP_KEY: 'solo-prueba' });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const get = (path, origin = origen) => real('http://127.0.0.1:' + server.address().port + path,
        { headers: { Origin: origin } });
    try {
        assert.equal((await get('/', 'https://example.org')).status, 403);
        assert.equal((await (await get('/')).json()).tmb, true);
        const rutas = [];
        global.fetch = async url => {
            const u = new URL(url);
            assert.equal(u.origin, 'https://api.tmb.cat');
            assert.equal(u.searchParams.get('app_key'), 'solo-prueba');
            rutas.push(u.pathname);
            return Response.json({ ruta: u.pathname });
        };
        const r = await get('/tmb/vivo?metro=111&bus=123');
        assert.equal(r.headers.get('access-control-allow-origin'), origen);
        assert.equal(r.headers.get('cache-control'), 'no-store');
        const datos = await r.json();
        assert.equal(datos.metro['111'].d.ruta, '/v1/imetro/estacions/111');
        assert.equal(datos.bus['123'].d.ruta, '/v1/itransit/bus/parades/123');
        assert.equal(rutas.length, 2);
        assert(!JSON.stringify(datos).includes('solo-prueba'));
    } finally { global.fetch = real; server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
