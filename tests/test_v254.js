'use strict';
// Dos calendarios, mismo tren. El regional sí llega hasta Passeig de Gràcia.
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(require.resolve('../app.js'), 'utf8');
const env = {hbusLine: s => s};
require('node:vm').runInNewContext(src.slice(src.indexOf('function datosExpedicion('), src.indexOf('function scheduleDepartures(')),env);
const d = {
    stops: ['RNF:71502','RNF:71503','RNF:71802','RCE:71502','RCE:71503'].map(id=>[id]),
    lines: [['Regional'],['R16'],['R15']],
    pats: [[0,0,[0,1,2],[],[1,875]],[1,1,[3,4],[],[2,875,3,875]],[2,1,[3,4],[],[4,875]]],
    _at: new Map([[3,[1,0,2,0]]]), _cum:[[0],[0],[0]],
    trenes: [['18126'],['18125','18126'],['18126']]
};
function leg(...dias) { return env.datosExpedicion(d,0,0,0,new Set(dias)); }
assert.equal(leg(1,2,3).routeShortName, 'R16');
assert.equal(leg(1,2,3).numeroTren, '18126');
assert.equal(leg(1,2).routeShortName, 'Regional');
assert.equal(leg(1,3,4).routeShortName, 'Regional');
d.pats[1][4][3]++;
assert.equal(leg(1,3).routeShortName, 'Regional');
d.pats[1][4][3]--;
d.pats[1][2][1]=2;
assert.equal(leg(1,3).routeShortName, 'Regional');
// Un bloque operativo de Rodalies puede ser distinto al número comercial.
// Tres estaciones y dos horas concordantes permiten recuperar la línea.
d.stops.push(['RCE:71802']);
d.pats[1][2]=[3,4,5];
d.pats[0][3]=[5,121];
d.pats[1][3]=[5,121];
d._at.set(0,[0,0]);
assert.equal(leg(1,2).routeShortName, 'R16');
assert.equal(env.datosExpedicion(d,1,0,0,new Set([1,2])).numeroTren, '18126');
d.pats[1][3][0]++;
assert.equal(leg(1,2).routeShortName, 'Regional');
assert.equal(env.datosExpedicion(d,1,0,0,new Set([1,2])).numeroTren, undefined);
delete d.trenes;
assert.equal(leg(1,3).routeShortName, 'Regional');
assert.equal(leg(1,3).numeroTren, undefined);
console.log('✓ v254: tren, día, sentido, minuto, ambigüedad y horario antiguo');
