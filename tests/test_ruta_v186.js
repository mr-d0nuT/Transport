// v186: Altafulla → Diagonal 335 (Barcelona) tiene tren; la app decía que
// no había transporte. Causa: Passeig de Gràcia está a 621 m en línea recta
// de Diagonal 335 y más a pie, y el filtro «estación destino a ≤600 m a pie»
// la excluía en las dos fuentes Renfe. Además, en viajes largos las fuentes
// Renfe solo se preguntaban si TMB no daba nada.
// Y la ficha R14 decía «va sortir d'Altafulla-Tamarit» antes de llegar.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const veh = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');

assert(app.includes('pieDestino: 2000'), 'renfeSched admite estación destino a 2 km a pie');
assert(app.includes('nearestRenfe(dest, 4, 6000).filter(s => s.pie <= 2000)'),
    'renfeFallback admite estación destino a 2 km a pie');
assert(app.includes('sinTransporte || largo'),
    'viaje largo: fuentes Renfe siempre, no solo si TMB no da nada');
assert(veh.includes('mismoNombre(dice, sig)'),
    'ficha: si codEstAct es la siguiente estación, no ha salido de ahí');

// Datos reales compilados: hay trenes Altafulla-Tamarit → Passeig de Gràcia
// un viernes por la noche (después de las 21:34, que es cuando Josep lo
// pidió), y la estación destino queda fuera del viejo filtro de 600 m.
// v245: el viernes se BUSCA en el calendario compilado. Estaba clavado el
// 2026-12-11, y renfe-md.json se regenera cada lunes del GTFS de Renfe:
// en cuanto esa fecha quedó atrás, el calendario dejó de traerla y el test
// se puso rojo él solo, sin que nadie hubiera roto nada.
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'renfe-md.json'), 'utf8'));
const alta = d.stops.findIndex(s => s[1] === 'Altafulla-Tamarit');
const pg = d.stops.findIndex(s => s[1] === 'Barcelona-Passeig de Gràcia');
assert(alta >= 0 && pg >= 0, 'estaciones en renfe-md.json');
const diagonal335 = [41.3950, 2.1590];
const dist = Math.hypot((d.stops[pg][2] - diagonal335[0]) * 111320,
    (d.stops[pg][3] - diagonal335[1]) * 111320 * Math.cos(diagonal335[0] * Math.PI / 180));
assert(dist > 600 && dist <= 2000, `Pg. de Gràcia a ${Math.round(dist)} m de Diagonal 335: fuera del filtro viejo, dentro del nuevo`);

const viernes = Object.keys(d.dates).sort().find(f => {
    const dia = new Date(+f.slice(0, 4), +f.slice(4, 6) - 1, +f.slice(6, 8));
    return dia.getDay() === 5 && (d.dates[f] || []).length;
});
assert(viernes, 'renfe-md.json trae algún viernes con servicio: ' +
    Object.keys(d.dates).sort().slice(0, 3).join(', '));
const activos = new Set(d.dates[viernes]);
let salidas = [];
d.pats.forEach(p => {
    const kO = p[2].indexOf(alta), kD = p[2].indexOf(pg);
    if (kO < 0 || kD <= kO) return;
    const cum = [];
    let acc = 0;
    p[3].forEach((m, i) => { cum[i] = acc; acc += m; });
    for (let e = 0; e < p[4].length; e += 2) {
        if (!activos.has(p[4][e])) continue;
        const dep = p[4][e + 1] + cum[kO];
        if (dep >= 21 * 60 + 34) salidas.push(dep);
    }
});
salidas.sort((a, b) => a - b);
assert(salidas.length >= 1,
    `hay tren Altafulla → Pg. de Gràcia el viernes ${viernes} tras las 21:34`);

// Ficha: nunca «salió de» con hora futura.
global.window = {};
const Fichas = require(path.join(ROOT, 'fichas.js'));
const futura = Fichas.vehiculoHTML({
    linea: 'R14', destino: 'Barcelona Estació de França',
    salioDe: 'Altafulla-Tamarit', salioEn: Date.now() + 5 * 60000,
    siguiente: 'Torredembarra', llegaEn: Date.now() + 12 * 60000
});
assert(!futura.includes('Altafulla-Tamarit'), 'ficha no dice salió antes de llegar');
const pasada = Fichas.vehiculoHTML({
    linea: 'R14', destino: 'Barcelona Estació de França',
    salioDe: 'Altafulla-Tamarit', salioEn: Date.now() - 5 * 60000,
    siguiente: 'Torredembarra', llegaEn: Date.now() + 7 * 60000
});
assert(pasada.includes('Altafulla-Tamarit'), 'ficha sí dice salió cuando ya salió');

console.log('✓ v186: ruta Altafulla → Diagonal 335 con tren y ficha coherente');
