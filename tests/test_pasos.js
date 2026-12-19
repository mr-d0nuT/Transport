'use strict';
// Separar la salida desde el origen de la de cada vehículo.
const assert = require('node:assert/strict');
const src = require('node:fs').readFileSync(require.resolve('../app.js'), 'utf8');
const nodes = {};
const env = {
    document: {body:{classList:{contains:()=>false}}, getElementById:id=>nodes[id] ||= {style:{}}},
    window:{}, ensureAndenes(){}, journeyDest:{name:'Destino'}, journeyManana:false,
    textoOrigenRuta:()=>'', getHome:()=>null, origenManual:false, esc:String,
    t:key=>key, fmtTime:String, leaveText:String, duracionRuta:String, legStrip:()=>'', journeyRibbon:()=>''
};
require('node:vm').runInNewContext(src.slice(src.indexOf('const esRotuloRegional'), src.indexOf('// Modelo unificado de salida')) + src.slice(src.indexOf('function renderJourneys('),src.indexOf('function slackHTML(')),env);
function render(legs) {
    env.journeyItins = [{legs,startTime:100,endTime:900,duration:800}];
    env.renderJourneys();
    return nodes.journeyResults.innerHTML;
}
const walk = {startTime:100};
const bus = {transitLeg:true,routeShortName:'B',startTime:200};
const train = {transitLeg:true,routeShortName:'R',numeroTren:'123',from:{name:'Estación'},startTime:400};
const html = render([walk,bus,train]);
assert.match(html,/Inicio<strong>100[\s\S]*Llegada<strong>900/);
assert.match(html,/B · 200[\s\S]*data-leave="200"[\s\S]*Estación[\s\S]*data-leave="400"/);
assert.match(html,/aria-controls="journey-detail-0"[\s\S]*Ver pasos[\s\S]*Ocultar pasos[\s\S]*id="journey-detail-0"/);
assert.equal(render([walk,train]).match(/data-leave=/g).length,1);
assert.doesNotMatch(render([walk]),/data-leave=/);
