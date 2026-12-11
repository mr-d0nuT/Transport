/* Trazas GPS sintéticas de la máquina de estados del viaje guiado.
 * Reproduce el bug de Josep: montado en el transporte, la app le decía que
 * volviera a pie a la parada porque la proyección caía en el tramo a pie. */
'use strict';
const Viaje = require('../viaje.js');

const LAT0 = 41.4, LON0 = 2.17;
const xy = (x, y) => [LAT0 + y / 110540, LON0 + x / (111320 * Math.cos(LAT0 * Math.PI / 180))];

function ruta() {
    // a pie 0→500 m, bus 500→3000 m (paradas cada 500), a pie 3000→3300
    const pts = [xy(0, 0), xy(500, 0), xy(1000, 0), xy(1500, 0), xy(2000, 0), xy(2500, 0), xy(3000, 0), xy(3300, 0)];
    const cum = [0];
    for (let i = 1; i < pts.length; i++)
        cum.push(cum[i - 1] + Viaje.distM(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    return {
        pts, cum,
        segLeg: [0, 1, 1, 1, 1, 1, 2],
        legs: [{ transit: false }, { transit: true }, { transit: false }],
        paradas: [500, 1000, 1500, 2000, 2500, 3000].map((a, i) => ({ li: 1, along: a, nombre: 'P' + i })),
    };
}
const fix = (x, y, t, speed, accuracy = 12) => {
    const [lat, lon] = xy(x, y);
    return { lat, lon, t, speed, accuracy };
};
let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? '✅ ' : '❌ ') + msg); if (!cond) fallos++; };

// 1. Espera en la parada con jitter: ni embarca ni se vuelve loco
{
    const e = Viaje.crea(ruta());
    let r;
    for (let i = 0; i < 6; i++) r = Viaje.actualiza(e, fix(500 + (i % 2 ? 18 : -15), i % 2 ? 12 : -9, i * 5000, 0.2));
    ok(r.fase === 'espera', `espera con jitter (fase=${r.fase})`);
}

// 2. EL BUG: embarque con el vehículo estimado desplazado y GPS que no
//    coincide con el icono; después un fix que cae sobre el tramo a pie.
{
    const e = Viaje.crea(ruta());
    Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    let r = Viaje.actualiza(e, fix(650, 55, 10000, 8));
    r = Viaje.actualiza(e, fix(850, -48, 20000, 9));
    ok(r.fase === 'bordo' && r.legIdx === 1, `embarque detectado por velocidad+avance (fase=${r.fase})`);
    // el GPS «vuelve» junto a la parada de origen: jamás instrucción a pie
    r = Viaje.actualiza(e, fix(520, 4, 30000, 7));
    ok(r.fase === 'bordo' && r.legIdx === 1, `fix junto al origen no desmonta al usuario (fase=${r.fase})`);
    r = Viaje.actualiza(e, fix(1200, 30, 45000, 9));
    ok(r.fase === 'bordo' && r.proximaParada && r.proximaParada.nombre === 'P2',
        `a bordo, próxima parada P2 (${r.proximaParada && r.proximaParada.nombre})`);
}

// 3. Salto GPS imposible a bordo: se retiene, no teletransporta
{
    const e = Viaje.crea(ruta());
    Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    Viaje.actualiza(e, fix(800, 0, 10000, 9));
    let r = Viaje.actualiza(e, fix(1500, 0, 30000, 10));
    const antes = r.proj.along;
    r = Viaje.actualiza(e, fix(1500, 4000, 31000, 10));
    ok(Math.abs(r.proj.along - antes) < 1 && r.fase === 'bordo', 'salto imposible retenido');
    r = Viaje.actualiza(e, fix(1700, 0, 40000, 10));
    ok(r.proj.along > antes, 'tras el salto, el viaje sigue');
}

// 4. Túnel sin señal: estado mantenido y dicho con honestidad
{
    const e = Viaje.crea(ruta());
    Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    Viaje.actualiza(e, fix(900, 0, 10000, 9));
    let r = Viaje.actualiza(e, fix(1400, 0, 25000, 10));
    const antes = r.proj.along;
    r = Viaje.tick(e, 25000 + 60000);
    ok(r.sinSenal && r.fase === 'bordo' && r.proj.along === antes, 'túnel: sin señal, estado mantenido');
    // fix impreciso al salir del túnel tampoco mueve la instrucción
    r = Viaje.actualiza(e, fix(600, 300, 90000, 0, 180));
    ok(r.fase === 'bordo' && r.proj.along === antes, 'fix impreciso a bordo ignorado');
}

// 5. Sentido contrario real: retroceso grande y sostenido sí avisa
{
    const e = Viaje.crea(ruta());
    Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    Viaje.actualiza(e, fix(900, 0, 10000, 9));
    Viaje.actualiza(e, fix(2000, 0, 60000, 11));
    let r;
    r = Viaje.actualiza(e, fix(1700, 0, 80000, 8));
    ok(r.alerta !== 'sentido-contrario', 'un retroceso suelto no alarma');
    r = Viaje.actualiza(e, fix(1500, 0, 100000, 8));
    r = Viaje.actualiza(e, fix(1300, 0, 125000, 8));
    ok(r.alerta === 'sentido-contrario', `sentido contrario sostenido avisa (alerta=${r.alerta})`);
}

// 6. Avisos de bajada y llegada
{
    const e = Viaje.crea(ruta());
    Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    Viaje.actualiza(e, fix(900, 0, 10000, 9));
    let r = Viaje.actualiza(e, fix(2650, 0, 120000, 10));
    ok(r.avisoBajada === 'preparate' && r.quedanParadas === 1, `penúltima: prepárate (quedan=${r.quedanParadas})`);
    r = Viaje.actualiza(e, fix(2970, 0, 150000, 4));
    ok(r.avisoBajada === 'bajate', 'en la parada de bajada: bájate');
    r = Viaje.actualiza(e, fix(3120, 0, 175000, 1.2));
    ok(r.fase === 'pie-final', `tras bajar, a pie al destino (fase=${r.fase})`);
    r = Viaje.actualiza(e, fix(3290, 0, 220000, 1.2));
    ok(r.fase === 'llegado', `llegada detectada (fase=${r.fase})`);
}

// 7. EL CASO DE JOSEP: parada → transporte → destino parada de ese mismo
//    transporte. Trayecto directo fijado a esa línea, OK al subir y a bordo
//    sin recalcular a otro transporte ni mandar volver a la parada.
{
    const nodes = [0, 500, 1000, 1500, 2000].map((x, i) => {
        const [lat, lon] = xy(x, 0);
        return { name: 'P' + i, lat, lon };
    });
    const it = Viaje.itinerarioDirecto({
        linea: 'V15', dest: 'Av. Tibidabo', color: '#da291c', mode: 'BUS',
        nodes, desde: 1, hasta: 4, ahora: 1000000, arriveAt: 1120000,
    });
    ok(it && it._directoFijado && it._esperaOk && it.legs.length === 1,
        'directo fijado: un solo tramo, espera OK');
    ok(it.legs[0].routeShortName === 'V15' && it.legs[0].from.name === 'P1' &&
       it.legs[0].to.name === 'P4' && it.legs[0]._stops.length === 4,
        'directo fijado: esa línea, de tu parada a tu destino');
    ok(Viaje.itinerarioDirecto({ linea: 'V15', nodes, desde: 3, hasta: 1 }) === null,
        'destino detrás en ese sentido: no es directo (planificador general)');

    // máquina del trayecto directo: sin tramo a pie, espera en la parada
    const pts = it.legs[0]._pts;
    const cum = [0];
    for (let i = 1; i < pts.length; i++)
        cum.push(cum[i - 1] + Viaje.distM(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
    const e = Viaje.crea({
        pts, cum, segLeg: [0, 0, 0], legs: [{ transit: true }],
        paradas: it.legs[0]._stops.map((s, i) => ({ li: 0, along: cum[i], nombre: s.name })),
    });
    e.fase = 'espera';
    let r = Viaje.actualiza(e, fix(500, 0, 0, 0.2));
    ok(r.fase === 'espera' && r.legIdx === 0, `esperando el V15 en tu parada (fase=${r.fase})`);
    // OK «he pujat»: a bordo al instante, mande lo que mande el GPS
    r = Viaje.confirmaEmbarque(e, 0);
    ok(r.fase === 'bordo' && r.legIdx === 0 && r.proximaParada.nombre === 'P2',
        `OK al subir: a bordo, próxima P2 (fase=${r.fase})`);
    r = Viaje.actualiza(e, fix(520, 5, 10000, 0.5));
    ok(r.fase === 'bordo' && r.legIdx === 0, 'GPS junto al origen no desmonta ni manda volver');
    r = Viaje.actualiza(e, fix(1600, 20, 60000, 8));
    ok(r.fase === 'bordo' && r.proximaParada.nombre === 'P4' && r.avisoBajada === 'preparate',
        'a bordo hacia tu destino: prepárate en la penúltima');
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nViaje guiado: todas las trazas OK');
process.exit(fallos ? 1 : 0);
