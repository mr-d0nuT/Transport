'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const recorte = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert.ok(a >= 0 && b > a, desde);
    return app.slice(a, b);
};

const utc = Date.parse('2026-01-15T08:54:00Z');
class Reloj extends Date {
    static now() { return utc; }
}
const stop = { type: 'tram', out: 2002, ret: 2102, name: 'Auditori | Teatre Nacional' };
const directo = [
    { code: 2002, lineName: 'T5', arrivalTime: '2026-01-15 09:56:00',
        scheduledTime: '2026-01-15 09:55:00', destination: 'Glòries' },
    { code: '2102', lineName: '4', arrivalTime: '2026-01-15 09:59:00',
        destination: 'Ciutadella | Vila Olímpica' },
    { code: 2002, lineName: 'T5', arrivalTime: '2026-01-15 09:53:00', destination: 'Glòries' },
    { code: 2002, lineName: 'T5', scheduledTime: '2026-01-15 09:55:00', destination: 'Solo horario' },
    { code: 2003, lineName: 'T5', arrivalTime: '2026-01-15 09:56:00', destination: 'Otra parada' },
];
const horario = [{ line: 'T5', sched: true }];
let fuente, respaldo, caduca, lecturasHorario, salidasDe, pintadas = [];
const noop = () => {};
const contexto = vm.createContext({
    Date: Reloj, TRAM_COLOR: '#00744d', TRAM_OCC: {}, window: {},
    t: x => x, currentStop: null, fetchSeq: 0,
    tramStopTimes: () => fuente,
    tramScheduleArrivals: async () => { lecturasHorario++; return respaldo; },
    ensureTramSched: async () => null,
    setTimeout: f => { caduca = f; return 1; }, clearTimeout: noop,
    salidasDe: (...args) => salidasDe(...args),
    hideError: noop, setLoading: noop, renderStopCard: noop, showSkeleton: noop,
    routeLayer: { clearLayers: noop }, activeRoute: null, activeRouteHTML: '',
    renderDepartures: d => pintadas.push(d), pushRecent: noop, renderFavs: noop,
    highlightMarkers: noop, startCountdown: noop, drawStopContext: noop,
});
vm.runInContext(
    recorte('        const horaCivilTram =', '        // --- 10B. RODALIES') +
    recorte('        const estacionesAV =', '        const servicioAV =') +
    recorte('        async function fetchArrivals(', '        // La ficha de la parada'),
    contexto
);
const { tramHoraEpoch, tramLlegadasDelFeed, fetchTramArrivals, fetchArrivals } = contexto;

async function probar() {
    assert.equal(tramHoraEpoch('2026-01-15 09:56:00', utc), utc + 120000);
    assert.equal(tramHoraEpoch('2026-07-04 10:00:00', utc), Date.parse('2026-07-04T08:00:00Z'));
    assert.equal(tramHoraEpoch('2026-07-04T10:00:00+02:00', utc), Date.parse('2026-07-04T08:00:00Z'));
    assert.ok(Number.isNaN(tramHoraEpoch('2026-03-29 02:15:00', utc)));
    assert.equal(tramHoraEpoch('2026-10-25 02:10:00', Date.parse('2026-10-25T01:03:00Z')),
        Date.parse('2026-10-25T01:10:00Z'));

    const filas = tramLlegadasDelFeed(stop, directo);
    assert.equal(filas.length, 2);
    assert.equal(filas[0].arriveAt, utc + 120000); // la previsión, no scheduledTime
    assert.equal(filas[1].itin.stopCode, '2102');
    assert.equal(filas[1].dest, 'Ciutadella | Vila Olímpica');

    lecturasHorario = 0;
    fuente = Promise.resolve(directo);
    assert.equal((await fetchTramArrivals(stop))[0].arriveAt, utc + 120000);
    assert.equal(lecturasHorario, 0, 'si llega a tiempo, manda el directo');

    respaldo = horario;
    fuente = Promise.resolve([]);
    assert.equal(await fetchTramArrivals(stop), horario, 'respuesta vacía: se muestra el horario');
    fuente = Promise.reject(new Error('HTTP 503'));
    assert.equal(await fetchTramArrivals(stop), horario, 'red caída: se muestra el horario');
    const viejo = Object.assign([...directo], { frescura: { obsoleto: true } });
    fuente = Promise.resolve(viejo);
    assert.equal(await fetchTramArrivals(stop), horario, 'caché vieja: no se hace pasar por directo');

    for (const cambia of [false, true]) {
        pintadas = [];
        respaldo = [{ line: 'T5', sched: true }];
        let responde;
        fuente = new Promise(r => { responde = r; });
        salidasDe = fetchTramArrivals;
        const ficha = fetchArrivals(stop);
        caduca();
        await ficha;
        assert.equal(pintadas[0][0].sched, true, 'primero aparece el horario sin bloquear la ficha');
        if (cambia) { contexto.fetchSeq++; contexto.currentStop = { ...stop, out: 2003 }; }
        responde(directo);
        await new Promise(setImmediate);
        if (!cambia) {
            assert.equal(pintadas.length, 2);
            assert.equal(pintadas[1][0].arriveAt, utc + 120000);
        } else {
            assert.equal(pintadas.length, 1, 'una respuesta tardía no repinta otra parada');
        }
    }

    console.log('TRAM: previsión del operador, horario de respaldo y relevo de la ficha OK');
}

probar().catch(e => { console.error(e); process.exitCode = 1; });
