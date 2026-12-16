#!/usr/bin/env node
/* Tests del cliente NAP (nap.js) sin navegador: fetch e IndexedDB de
   mentira. Comprueba que solo se bajan las celdas del viewport, que la
   ficha dice la verdad con servicios futuros/caducados, que la búsqueda
   se acota a lo cargado y que la región enseña tamaño antes de precargar.
   Uso: node tests/test_nap_cliente.js */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const hoy = new Date();
const claveDia = d => d.getFullYear() +
    String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const enDias = n => claveDia(new Date(hoy.getTime() + n * 864e5));
const ahoraMin = hoy.getHours() * 60 + hoy.getMinutes();

const manifiesto = {
    v: '2026-12-11', celda_grados: 0.2, paradas: 4, lineas: 3,
    celdas: {
        '200_-11': { n: 2, comunidades: ['Castilla-La Mancha'] },   // Cuenca
        '208_-5': { n: 1, comunidades: ['Aragón'] },                // Zaragoza
        '206_10': { n: 1, comunidades: ['Cataluña'] }               // Barcelona
    }
};
const ficheros = {
    './nap/celdas.json': manifiesto,
    './nap/200_-11.json': { v: manifiesto.v, celda: '200_-11', s: [
        ['1515:1', 'CUENCA FERNANDO ZOBEL', 40.035, -2.144, '200_-11', ['TGV'], ['OUIGO Espana'], ['2']],
        ['999:2', 'Plaza Mayor', 40.070, -2.137, '200_-11', ['1'], ['LocalBus'], ['3']]
    ] },
    './nap/208_-5.json': { v: manifiesto.v, celda: '208_-5', s: [
        ['975:3', 'Delicias', 41.649, -0.889, '208_-5', ['21'], ['Avanza Zaragoza'], ['3']]
    ] },
    './nap/h/200_-11.json': {
        v: manifiesto.v,
        lines: [['TGV', '', 'E20074', 'FFFFFF', 'OUIGO Espana', '2', '1515:1'],
                ['1', 'Plaza Mayor - Estación', 'AA0000', 'FFFFFF', 'LocalBus', '3', '999:1']],
        heads: ['Madrid', 'Estación'],
        dates: { [claveDia(hoy)]: [0], [enDias(30)]: [1] },
        stops: {
            '1515:1': [[0, 0, 0, [ahoraMin + 30, ahoraMin + 90]]],
            '999:2': [[1, 1, 1, [480]]]
        }
    },
    './nap/h/208_-5.json': {
        v: manifiesto.v,
        lines: [['21', '', '006B3F', 'FFFFFF', 'Avanza Zaragoza', '3', '975:21']],
        heads: ['Actur'],
        dates: { [enDias(-100)]: [0] },
        stops: { '975:3': [[0, 0, 0, [480]]] }
    }
};

const pedidas = [];
const guardado = new Map();
const ventana = {
    t: (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => (p || {})[k]),
    DB: {
        getJSON: async k => guardado.get(k) || null,
        setJSON: async (k, v) => { if (v == null) guardado.delete(k); else guardado.set(k, v); }
    },
    dispatchEvent: () => {},
    CustomEvent: class { constructor(nombre) { this.type = nombre; } }
};
const contexto = vm.createContext({
    window: ventana,
    localStorage: {
        _d: {}, getItem(k) { return this._d[k] || null; },
        setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; }
    },
    fetch: async url => {
        pedidas.push(url);
        const datos = ficheros[String(url).split('?')[0]];   // la URL lleva ?v= del manifiesto
        return { ok: !!datos, json: async () => datos };
    },
    CustomEvent: ventana.CustomEvent,
    console
});
vm.runInContext(fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8'), contexto);
const Nap = ventana.Nap;
assert(Nap, 'nap.js debe exponer window.Nap');

const caja = (sur, norte, oeste, este) => ({
    getSouth: () => sur, getNorth: () => norte,
    getWest: () => oeste, getEast: () => este,
    getCenter: () => ({ lat: (sur + norte) / 2, lng: (oeste + este) / 2 })
});

(async () => {
    // 1. Viewport de Cuenca: solo su celda, no España entera.
    await Nap.aseguraViewport(caja(39.9, 40.2, -2.3, -2.0), 14);
    assert.deepStrictEqual(pedidas.sort(), ['./nap/200_-11.json?v=2026-12-11', './nap/celdas.json']);
    const paradas = Nap.paradasCargadas();
    assert.strictEqual(paradas.length, 2);
    const zobel = paradas.find(p => p.code === '1515:1');
    assert.strictEqual(zobel.type, 'nap');
    assert.strictEqual(zobel.desde, 11);          // tren: desde lejos
    assert.strictEqual(paradas.find(p => p.code === '999:2').desde, 14);

    // 2. Ficha con salida hoy: línea, destino, operador y cuenta atrás real.
    const salidas = await Nap.salidas(zobel);
    // v197: cada tren, su tarjeta (antes el segundo TGV quedaba escondido
    // tras el primero por agrupar línea+destino).
    assert.strictEqual(salidas.length, 2);
    assert(salidas[1].mins >= 89 && salidas[1].mins <= 90);
    assert.strictEqual(salidas[0].line, 'TGV');
    assert.strictEqual(salidas[0].dest, 'Madrid');
    assert.strictEqual(salidas[0].op, 'OUIGO Espana');
    assert(salidas[0].mins >= 29 && salidas[0].mins <= 30);

    // 3. Servicio que empieza en 30 días: aviso con fecha y sus líneas
    // reales de esa fecha, sin inventar cuenta atrás de hoy.
    const plaza = paradas.find(p => p.code === '999:2');
    const futuras = await Nap.salidas(plaza);
    assert.strictEqual(futuras.length, 1);
    assert.strictEqual(futuras[0].line, '1');
    assert.strictEqual(futuras[0].caducado, false);
    assert.match(futuras.aviso, /Próximo servicio/);

    // 4. Búsqueda acotada: lo cargado sí, Zaragoza (sin cargar) no.
    assert.strictEqual(Nap.busca('cuenca').length, 1);
    assert.match(Nap.busca('cuenca')[0].detail, /solo la zona cargada/);
    assert.strictEqual(Nap.busca('delicias').length, 0);

    // 5. Región: tamaño previo y precarga de celdas + horarios.
    await Nap.cargaManifiesto();
    const resumen = Nap.resumenRegion('Castilla-La Mancha');
    assert.strictEqual(resumen.paradas, 2);
    assert(resumen.bytes > 0);
    const progreso = [];
    assert.strictEqual(await Nap.precargaRegion('Aragón', (a, b) => progreso.push([a, b])), true);
    assert.strictEqual(Nap.region, 'Aragón');
    assert(progreso.length >= 1);
    assert(pedidas.includes('./nap/208_-5.json?v=2026-12-11'));
    assert(pedidas.includes('./nap/h/208_-5.json?v=2026-12-11'));

    // 6. Horario caducado hace 100 días (Zaragoza): aviso declarado Y
    // sus líneas/horas reales, no una ficha muda.
    const delicias = Nap.paradasCargadas().find(p => p.code === '975:3');
    const caducadas = await Nap.salidas(delicias);
    assert.strictEqual(caducadas.length, 1);
    assert.strictEqual(caducadas[0].line, '21');
    assert.strictEqual(caducadas[0].dest, 'Actur');
    assert.strictEqual(caducadas[0].caducado, true);
    assert.match(caducadas.aviso, /Horario caducado/);

    // 7. La caché guarda celdas con la versión del manifiesto.
    assert([...guardado.keys()].some(k => k === 'nap_celda_2026-12-11_200_-11'));

    console.log('✓ Cliente NAP: celdas por viewport, ficha honesta, búsqueda acotada y región');
})().catch(e => { console.error(e); process.exit(1); });
