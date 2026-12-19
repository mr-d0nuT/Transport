'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');

// El mismo módulo que usa Leaflet, con proyección en píxeles controlada.
const src = fs.readFileSync(path.join(__dirname, '..', 'paradas.js'), 'utf8');
const sandbox = { window: {}, setInterval() {} };
vm.runInNewContext(src.replace('window.Paradas = {', `window.prueba = {
    consultaBocas, accesosRenfe, cargaBocasRenfe, BOCAS_RENFE, distribuye, clave
}; window.Paradas = {`), sandbox);
const { consultaBocas, accesosRenfe, cargaBocasRenfe, BOCAS_RENFE, distribuye, clave } = sandbox.window.prueba;

// Muestra de OpenStreetMap, relación 7782159 de Adif. Un cruce con dos
// escaleras del mismo nombre y un ascensor en otro punto del intercambio.
const estaciones = [['71802', 'Barcelona-Passeig de Gràcia', 41.39209, 2.16534]];
const consulta = consultaBocas(estaciones);
assert.match(consulta, /out body/);
assert.doesNotMatch(consulta, /out tags/);
const nodo = (id, lat, lon, tags = {}) => ({ type: 'node', id, lat, lon,
    tags: { railway: 'subway_entrance', name: 'Aragó / Pau Claris', ...tags } });
const escaleras = [
    nodo(3140188360, 41.3931842, 2.1666465),
    nodo(3933246417, 41.3935029, 2.1662349),
    nodo(1238021398, 41.3920464, 2.1653767)
];
const ascensor = nodo(4682094267, 41.3921645, 2.1652347, { highway: 'elevator' });
const acceso = [...escaleras, ascensor];
const relacion = { type: 'relation', tags: { ref: '71802', public_transport: 'stop_area' },
    members: acceso.map(n => ({ type: 'node', ref: n.id })) };
const elementos = [...acceso, relacion, ascensor,
    nodo(1238021394, 41.3915346, 2.1655025, { name: 'Consell de Cent' }),
    nodo(1, 41.392, 2.165, { railway: undefined, entrance: 'main' }),
    nodo(2, 41.392, 2.165, { railway: 'train_station_entrance', access: 'private' })];
const lista = accesosRenfe(elementos, estaciones)['71802'];
assert.equal(lista.length, 4, 'solo accesos vinculados, sin duplicados ni puertas privadas');
assert.equal(lista.filter(x => x.asc).length, 1);
const bocas = Array.from(lista, x => ({ type: 'train', code: '71802', boca: x.nom,
    bocaId: x.id, lat: x.lat, lon: x.lon }));
assert.equal(new Set(bocas.map(clave)).size, 4, 'no fusionar por nombre');
const puerta = nodo(3, 41.392, 2.165, { railway: undefined, entrance: 'main' });
const edificio = { type: 'way', nodes: [3], center: puerta, tags: { building: 'train_station' } };
assert.equal(accesosRenfe([edificio, puerta], estaciones)['71802'].length, 1);
edificio.tags.operator = 'FGC';
assert.equal(Object.keys(accesosRenfe([edificio, puerta], estaciones)).length, 0);

const mapa = { project: ([y, x]) => ({ x, y }) };
const tren = { type: 'train', code: 'A', lat: 10, lon: 10, dirs: [['R1'], ['R2']] };
const bus = { type: 'bus', code: 'B', lat: 10, lon: 20, lines: '33' };
const otro = { ...bus, code: 'C', lon: 95 };
const candidatos = [bus, otro, tren];
assert.equal(distribuye(candidatos, mapa, 15).size, 1);
assert.ok(distribuye(candidatos, mapa, 15).has('train:A'));
assert.ok(sandbox.window.Paradas.omitida(bus));
assert.ok(distribuye(candidatos, mapa, 15, 'bus:B').has('bus:B'));
assert.equal(distribuye(candidatos, mapa, 16).size, 2);
assert.equal(distribuye(candidatos, mapa, 17).size, 3);
assert.equal(distribuye(bocas, mapa, 17).size, 4);
const metro = bocas.map(x => ({ ...x, type: 'metro', id: '427,522', lines: 'L4 · L5' }));
const barrio = [bus, otro, ...metro];
assert.equal(distribuye(barrio, mapa, 16).size, 6,
    'el zoom del mapa de destino mantiene todas las bocas sin comerse los postes de bus');

sandbox.window.Capas = { on: () => true, lineaOn: (_, linea) => linea === '33' };
assert.ok(distribuye([bus, tren], mapa, 15).has('bus:B'), 'líneas apagadas no ocupan hueco');

(async () => {
    sandbox.RENFE_STATIONS = estaciones;
    const caja = { getSouth: () => 41.39, getNorth: () => 41.4,
        getWest: () => 2.16, getEast: () => 2.17 };
    let peticiones = 0;
    sandbox.fetch = async () => ({ ok: true, json: async () => {
        if (++peticiones === 1) return { remark: 'timeout', elements: [] };
        return { elements: elementos };
    } });
    await Promise.all([cargaBocasRenfe(caja), cargaBocasRenfe(caja)]);
    await cargaBocasRenfe(caja);
    assert.equal(peticiones, 2, 'reintento sin duplicar la descarga al mover el mapa');
    assert.equal(BOCAS_RENFE['71802'].length, 4);
    console.log('OK accesos Renfe, zoom, prioridad y filtros');
})().catch(err => { console.error(err); process.exitCode = 1; });
