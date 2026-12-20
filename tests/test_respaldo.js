const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require.resolve('../respaldo.js'), 'utf8');
const prim = 'https://transport-bcn-relay.mr-d0nut.workers.dev';
const sec = 'https://fixture.vercel.app';
const ruta = '/tmb/vivo?metro=111';
const llamadas = [];
let tiempo = Date.now(), falla = true;
const window = { fetch: async url => {
    llamadas.push(url);
    if (falla && url.startsWith(prim)) throw new Error('red');
    return Response.json({});
} };
const document = { querySelector: () => ({content:sec, dataset:{hasta:tiempo+60000}}) };
vm.runInNewContext(script,{window, document, AbortController, setTimeout, clearTimeout, Date:{now:()=>tiempo}});
(async () => {
    await window.fetch(prim+ruta);
    await window.fetch(prim+ruta);
    assert.deepEqual(llamadas,[prim+ruta,sec+ruta,sec+ruta]);
    tiempo+=46000;
    falla=false;
    await window.fetch(prim+ruta);
    assert.equal(llamadas.at(-1),prim+ruta);
    falla=true;
    for (const r of ['/tmb/gtfs','/tmb/v1/planner/plan','/?url=test']) {
        await assert.rejects(window.fetch(prim+r),/red/);
    }
    tiempo+=15000;
    await assert.rejects(window.fetch(prim+ruta),/red/);
    assert.equal(llamadas.length,8);
})().catch(e=>{ console.error(e); process.exitCode=1; });
