'use strict';
// v200: Josep va en el R15 salido 10:05 de Altafulla-Tamarit; a las
// 10:12 están parados en Torredembarra. Dice que el tren no sale en
// la app y no le puede decir que va en él.
//
// Causa: las salidas se filtraban a futuro (NAP y horario compilado),
// así que al salir el tren su tarjeta desaparecía de la ficha; y el
// OK «ya he subido» solo existía tras iniciar el viaje en espera.
// Ahora el último tren salido por línea+destino sigue como «en
// marcha» y entrar a bordo no depende de que exista marcador del
// vehículo. v221: sin botón «ya voy en este» arriba del recorrido.
// v223: tocar la parada basta, sin diálogo; «Ya voy dentro» vive en la
// pantalla de «¿Dónde bajas?».
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
assert(!app.includes("confirmaParadaBajada(${nodes.length - 1}, true)") &&
    !app.includes('OK · Ya voy en este'),
    'v221: sin botón Ya voy en este arriba del recorrido');
// v223 quitó el diálogo de tres botones («Sí, este mismo» / «Ya voy en él»
// / «No»): tocar la parada ya basta, y decir que vas dentro vive una sola
// vez, en la pantalla de «¿Dónde bajas?». Lo que no puede perderse es que
// tocar la parada lleve a fijar la bajada ahí.
assert(app.includes('confirmaParadaBajada(i);') && app.includes('function bajarEnParada'),
    'tocar la parada fija la bajada');
assert(app.includes("t('Ya voy dentro')") && app.includes('marcaYaDentro()'),
    'y se puede decir que ya vas dentro');
assert(app.includes('en marcha · salió hace {m} min'), 'tarjeta en marcha');

const AHORA = new Date(2026, 11, 12, 10, 12, 0); // sábado 10:12 local
class FechaFija extends Date {
    constructor(...a) { super(...(a.length ? a : [AHORA.getTime()])); }
    static now() { return AHORA.getTime(); }
}
const claveDia = d => d.getFullYear() +
    String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');

// --- 1. Ficha NAP de Altafulla a las 10:12: el 10:05 sigue, en marcha
const manifiesto = { v: '2026-12-12', celda_grados: 0.2, paradas: 1, lineas: 1,
    celdas: { '205_6': { n: 1, comunidades: ['Cataluña'] } } };
const ficheros = {
    './nap/celdas.json': manifiesto,
    './nap/h/205_6.json': {
        v: manifiesto.v,
        lines: [['R15', '8A7D6B', '', 'FFFFFF', 'RENFE OPERADORA', '2', '1536:R15']],
        heads: ['BARCELONA ESTACIÓ DE FRANÇA'],
        dates: { [claveDia(AHORA)]: [0] },
        stops: { '1536:reg_71502': [[0, 0, 0, [575, 605, 635, 665]]] }
    }
};
const ventanaNap = {
    t: (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    DB: { getJSON: async () => null, setJSON: async () => {} },
    dispatchEvent: () => {},
    CustomEvent: class { constructor(n) { this.type = n; } }
};
const ctxNap = vm.createContext({
    window: ventanaNap, Date: FechaFija, console,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    fetch: async url => { const u = String(url).split('?')[0]; return { ok: !!ficheros[u], json: async () => ficheros[u] }; },
    CustomEvent: ventanaNap.CustomEvent
});
vm.runInContext(fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8'), ctxNap);

// --- 2. Recorrido real + entrada a bordo en Torredembarra sin marcador
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'trozo ' + desde);
    return app.slice(a, b);
};
const codigo = trozo('const mismoSitio =', 'async function confirmaParadaBajada')
    + trozo('// Recorrido de una salida NAP.', 'async function renfeItinerary');
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'renfe-md.json'), 'utf8'));
d._cum = d.pats.map(p => { const c = [0]; p[3].forEach(m => c.push(c[c.length - 1] + m)); return c; });
d._at = new Map();
d.pats.forEach((p, pi) => {
    for (let k = 0; k < p[2].length - 1; k++) {
        if (!d._at.has(p[2][k])) d._at.set(p[2][k], []);
        d._at.get(p[2][k]).push(pi, k);
    }
});
const ctxApp = vm.createContext({
    console, t: s => s,
    window: { Nap: { itinerario: async () => null, paradasCargadas: () => [] } },
    ensureRenfeMD: async () => d
});
vm.runInContext(codigo, ctxApp);
const Viaje = require(path.join(ROOT, 'viaje.js'));

// --- 3. Si la fuente GPS trae el tren, deRenfe no lo esconde
const ventanaVeh = {};
const ctxVeh = vm.createContext({
    window: ventanaVeh, console,
    document: { hidden: false, body: { classList: { toggle: () => {} } },
                addEventListener: () => {} },
    navigator: {},
    setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    performance: { now: () => 0 },
    RELAY: 'https://relay.example',
    RENFE_STATIONS: [
        ['71502', 'Altafulla-Tamarit', 41.13665, 1.37341],
        ['71503', 'Torredembarra', 41.14279, 1.40578]
    ],
    fetch: async () => ({ ok: true, json: async () => ({ trenes: [{
        id: '15006', l: 'R15', lat: 41.14279, lon: 1.40578,
        act: '71503', sig: '71504', dst: '71801', eta: '', r: 0
    }] }) })
});
vm.runInContext(fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8'), ctxVeh);

(async () => {
    const salidas = await ventanaNap.Nap.salidas({
        type: 'nap', code: '1536:reg_71502', name: 'Altafulla - Tamarit',
        lat: 41.13645, lon: 1.37453, shard: '205_6', modoIcono: 'train',
        modos: ['2'], operadores: ['RENFE OPERADORA']
    });
    const enMarcha = salidas.filter(x => x.enMarcha);
    assert.strictEqual(enMarcha.length, 1,
        'solo el último salido por línea+destino, no todo el pasado');
    assert.strictEqual(enMarcha[0].line, 'R15');
    assert.strictEqual(enMarcha[0].mins, -7, 'salió hace 7 min');
    assert.strictEqual(new Date(enMarcha[0].arriveAt).getHours(), 10);
    assert.strictEqual(new Date(enMarcha[0].arriveAt).getMinutes(), 5);
    assert(salidas.some(x => !x.enMarcha && x.mins === 23),
        'el siguiente 10:35 sigue en la ficha');

    const nodes = await ctxApp.napItinerary({
        mode: 'nap', line: 'R15', head: 'BARCELONA ESTACIÓ DE FRANÇA',
        code: '1536:reg_71502', name: 'Altafulla - Tamarit',
        lat: 41.13645, lon: 1.37453, salidaMin: 605, op: 'RENFE OPERADORA'
    }, { dest: 'BARCELONA ESTACIÓ DE FRANÇA' });
    const iTorre = nodes.findIndex(n => /Torredembarra/.test(n.name));
    assert(iTorre > 0, 'Torredembarra en el recorrido real');

    const salidaAt = new Date(2026, 11, 12, 10, 5, 0).getTime();
    const directo = Viaje.itinerarioDirecto({
        linea: 'R15', dest: 'BARCELONA ESTACIÓ DE FRANÇA', color: '8A7D6B',
        mode: 'RAIL', nodes, desde: 0, hasta: nodes.length - 1,
        arriveAt: salidaAt, ahora: AHORA.getTime()
    });
    assert(directo && directo._directoFijado, 'directo fijado sin marcador');
    assert.strictEqual(directo.startTime, salidaAt,
        'conserva la salida real 10:05, no reinicia el reloj a las 10:12');

    const pts = directo.legs[0]._pts;
    const cum = [0];
    for (let i = 1; i < pts.length; i++)
        cum.push(cum[i - 1] + Viaje.distM(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    const paradas = nodes.map((n, i) => ({
        li: 0, nombre: n.name, lat: n.lat, lon: n.lon, along: cum[i]
    }));
    const maquina = Viaje.crea({
        pts, cum, segLeg: pts.slice(1).map(() => 0),
        legs: [{ transit: true }], paradas
    });
    maquina.fase = 'espera';
    let estado = Viaje.confirmaEmbarque(maquina, 0);
    assert.strictEqual(estado.fase, 'bordo', 'OK ya voy: a bordo al momento');
    estado = Viaje.actualiza(maquina, {
        lat: nodes[iTorre].lat, lon: nodes[iTorre].lon,
        accuracy: 12, speed: 0, t: AHORA.getTime()
    });
    assert.strictEqual(estado.fase, 'bordo');
    assert(estado.proj.along > cum[iTorre] - 80,
        'el GPS lo sitúa en Torredembarra, no de vuelta en Altafulla');
    assert(!estado.proximaParada || !/Altafulla/.test(estado.proximaParada.nombre),
        'jamás manda volver a la parada de origen');

    const trenes = await ventanaVeh.Vehiculos._test.deRenfe(
        ['41.10', '1.35', '41.18', '1.45']);
    assert.strictEqual(trenes.length, 1, 'GPS Renfe en Torredembarra entra');
    assert.strictEqual(trenes[0].linea, 'R15');

    console.log('✓ v200: R15 10:05 en marcha a las 10:12, bajada fijada en Torredembarra');
})().catch(e => { console.error(e); process.exit(1); });
