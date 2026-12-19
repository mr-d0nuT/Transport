'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const archivo = x => fs.readFileSync(path.join(root, x), 'utf8');
const sandbox = { window: {}, setInterval() {}, console };
vm.runInNewContext(archivo('paradas.js'), sandbox);
const { filtroNapRail } = sandbox.window.Paradas;

const alta = {type:'train', code:'71502', name:'Altafulla-Tamarit', lat:41.13665, lon:1.37341};
const paradaNap = {type:'nap', modoIcono:'train', code:'1536:reg_71502', name:'Altafulla - Tamarit',
    lat:41.13583, lon:1.37367, shard:'205_6', lines:'R16'};
const separa = filtroNapRail([alta]);
assert(separa(paradaNap), 'el registro NAP a unos 94 m es de la misma estación');
assert.equal(alta.napAbsorbidas[0].shard,'205_6', 'la ficha real mantiene el horario del NAP');
assert(separa(paradaNap));
assert.equal(alta.napAbsorbidas.length, 1, 'no se repite el mismo servicio al repintar');
assert(!filtroNapRail([])(paradaNap), 'si la capa propia está apagada, el NAP sigue siendo visible');

const sants = {type:'train', code:'71801', name:'Barcelona Sants', lat:41.3789, lon:2.1411};
const metro = {type:'metro', code:'71801', name:'Barcelona Sants', lat:41.3790, lon:2.1410};
const ave = {type:'nap', modoIcono:'train', code:'alta_velocidad:bs', name:'Barcelona-Sants',
    lat:41.3795, lon:2.1408, shard:'206_10', lines:'AVE AVLO'};
const otra = {...ave, code:'999:71801', lat:41.6};
const bus = {...ave, modoIcono:'nap', code:'bus:12'};
const rail = filtroNapRail([sants,metro]);
assert(rail(ave), 'sin código común también se integra por nombre y distancia');
assert.equal(sants.napAbsorbidas[0].lines,'AVE AVLO');
assert(!metro.napAbsorbidas, 'el metro no absorbe el AVE aunque comparta nombre o código');
assert(!rail(otra), 'un código de otra estación no tapa una parada a kilómetros');
assert(!rail(bus), 'un autobús en un intercambiador conserva su ficha');

const napSolo = filtroNapRail([]);
const a = {...ave, name:'Estación de destino'};
const b = {...a, code:'renfe:otro', lines:'RENFE'};
assert(!napSolo(a));
assert(napSolo(b));
assert.equal(a.napAbsorbidas[0].lines,'RENFE', 'si solo hay NAP, la ficha también conserva ambas fuentes');

const app = archivo('app.js'), mapa = archivo('paradas.js');
assert.match(app,/window\.Paradas\?\.filtroNapRail\?\.\(propiasRail\)/);
assert(mapa.indexOf('const absorbidas = new Set') < mapa.indexOf('const bocas = z >= (bocaFoco ? DESDE.metro : ZOOM_BOCA_METRO)'),
    'la deduplicación se calcula antes de copiar horarios a los accesos');
console.log('NAP: mismo criterio en cercanas y mapa; Altafulla, Sants, capas y horarios verificados.');

const texto = archivo('paradas.js');
const primero = texto.indexOf('    const normNombre =');
const ultimo = texto.indexOf('    let capa =', primero);
const funciones = texto.slice(primero, ultimo)
    + texto.slice(texto.indexOf('    function consultaBocas('), texto.indexOf('    async function cargaBocasRenfe('));
const acceso = vm.runInNewContext(funciones + '({ consultaBocas, accesosRenfe })', { T: x => x });
const x = [
    { type:'relation', id:8053747, tags:{ public_transport:'stop_area', name:'Altafulla - Tamarit', operator:'Adif' },
        members:[{ type:'way', ref:115911807, role:'platform' }, { type:'node', ref:5435480586 }] },
    { type:'node', id:5435480586, lat:41.1366062, lon:1.3732969, tags:{ railway:'station' } },
    { type:'way', id:115911807, tags:{ railway:'platform' }, nodes:[1308233223, 10, 11, 1308233223] },
    { type:'way', id:640310618, tags:{ highway:'footway' }, nodes:[11606221207, 1308233223] },
    { type:'node', id:11606221207, lat:41.1364557, lon:1.3744993 },
    { type:'node', id:1308233223, lat:41.1365786, lon:1.3744343 },
    { type:'way', id:900, tags:{ highway:'footway', access:'private' }, nodes:[11606221207, 10] },
    { type:'way', id:901, tags:{ highway:'footway', bridge:'yes' }, nodes:[20, 21] },
    { type:'node', id:10, lat:41.1365950, lon:1.3744300 }
];
const estaciones = [['71502','Altafulla-Tamarit',41.13665,1.37341]];
assert.match(acceso.consultaBocas(estaciones), /way\(bn\.puntos\)/);
const bocas = acceso.accesosRenfe(x, estaciones)['71502'];
assert.equal(bocas.length, 1, 'no se inventan una segunda entrada ni accesos privados');
assert.equal(bocas[0].id,1308233223);
assert.equal(bocas[0].nom,'Acceso a andén');
console.log('Altafulla 71502: camino comprobado por el nodo que comparte con el andén de OSM.');
