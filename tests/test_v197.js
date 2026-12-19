'use strict';
// v197: faltaban trenes en la ficha de Altafulla-Tamarit (capturas Josep
// 2026-12-12 08:47). Adif: 09:35 R15, 10:05 R15, 10:35 R16, 11:05
// Regional, 11:35 R17, 12:05 Regional hacia Barcelona. Som-hi solo
// enseñaba 09:35/10:35/11:35: los datos compilados traían todos, pero
// la ficha agrupaba por línea+destino y dejaba una tarjeta por grupo.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const nap = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');

assert(app.includes('individuales: true'), 'Renfe horario pide salidas individuales');
assert(app.includes('cada tren es una tarjeta'), 'Renfe directo: cada tren, su tarjeta');
assert(nap.includes("const esTren = stop.modoIcono === 'train'"),
    'NAP ferroviario: salidas individuales');
assert(!app.includes('una tarjeta por línea y destino\n            const best'),
    'sin agrupar Renfe por línea+destino');

// Funciones reales de app.js con el reloj fijado al sábado de la captura.
const trozo = (desde, hasta) => {
    const a = app.indexOf(desde), b = app.indexOf(hasta, a);
    assert(a >= 0 && b > a, 'trozo ' + desde);
    return app.slice(a, b);
};
const codigo = trozo('async function renfeScheduleArrivals', '// Cortacircuitos del directo de Renfe')
    + trozo('const hbusLine', 'const fmtSchedMin')
    + trozo('function datosExpedicion', 'async function fetchHbusArrivals');

const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'renfe-md.json'), 'utf8'));
d._cum = d.pats.map(p => { const c = [0]; p[3].forEach(m => c.push(c[c.length - 1] + m)); return c; });
d._at = new Map();
d.pats.forEach((p, pi) => {
    for (let k = 0; k < p[2].length - 1; k++) {
        if (!d._at.has(p[2][k])) d._at.set(p[2][k], []);
        d._at.get(p[2][k]).push(pi, k);
    }
});
// Un sábado a las 08:47. v245: el sábado se BUSCA en el calendario
// compilado. Estaba clavado el 2026-12-12 y renfe-md.json se regenera cada
// lunes del GTFS de Renfe: en cuanto esa fecha quedó atrás el calendario
// dejó de traerla, no había servicios y el test se puso rojo él solo.
const sabado = Object.keys(d.dates).sort().find(f => {
    const dia = new Date(+f.slice(0, 4), +f.slice(4, 6) - 1, +f.slice(6, 8));
    return dia.getDay() === 6 && (d.dates[f] || []).length;
});
assert(sabado, 'renfe-md.json trae algún sábado con servicio');
const FIJO = new Date(+sabado.slice(0, 4), +sabado.slice(4, 6) - 1,
    +sabado.slice(6, 8), 8, 47, 0).getTime();
class FechaFija extends Date {
    constructor(...args) { super(...(args.length ? args : [FIJO])); }
    static now() { return FIJO; }
}
const ctx = vm.createContext({
    Date: FechaFija, console,
    t: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v || {})[k]),
    fmtSchedMin: m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
    ensureRenfeMD: async () => d,
    renfeColor: () => '#EC0000'
});
vm.runInContext(codigo, ctx);

(async () => {
    const salidas = await ctx.renfeScheduleArrivals(
        { type: 'train', code: '71502', name: 'Altafulla-Tamarit' }, 240);
    const hora = x => new Date(x.arriveAt).toTimeString().slice(0, 5);
    const haciaFranca = salidas
        .filter(x => x.dest === 'Barcelona Estació de França' && !x.enMarcha)
        .map(x => `${hora(x)} ${x.line}`);
    // v200: el último ya salido por línea sigue como «en marcha».
    assert(salidas.some(x => x.enMarcha && x.dest === 'Barcelona Estació de França'),
        'tren en marcha conservado en la ficha');
    // Los seis de Adif (Regional = R15 en Rodalies a las 11:05 y 12:05),
    // sin duplicar el mismo tren RNF/RCE.
    // El horario renovado puede incluir trenes anteriores (p.ej. 09:05).
    // Comprobar la franja de referencia completa, no los seis primeros.
    assert.deepStrictEqual([...haciaFranca.filter(x => x.slice(0, 5) >= '09:35' && x.slice(0, 5) <= '12:05')], [
        '09:35 R15', '10:05 R15', '10:35 R16',
        '11:05 R15', '11:35 R17', '12:05 R15'
    ], 'Altafulla sábado: todos los trenes a Barcelona, uno por tarjeta');
    const claves = salidas.map(x => x.dest + '@' + x.arriveAt);
    assert.strictEqual(new Set(claves).size, claves.length,
        'sin duplicar el mismo tren de los dos horarios');
    assert(salidas.every((x, i) => i === 0 || salidas[i - 1].arriveAt <= x.arriveAt),
        'orden cronológico');
    console.log('✓ v197: Altafulla 09:35/10:05/10:35/11:05/11:35/12:05, cada tren su tarjeta');
})().catch(e => { console.error(e); process.exit(1); });
