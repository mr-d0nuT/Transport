#!/usr/bin/env node
'use strict';
/* v245 — MADRID NO ERA UN DESIERTO, ES QUE NO SE LO CONTÁBAMOS.
   Cuatro cosas que Josep vio abriendo la app en Madrid:
     1. El panel decía «0 paradas en toda España» cuando lo que pasaba es
        que no había podido leer el índice, y «Precargar Madrid» no hacía
        nada visible ni cuando fallaba.
     2. Una estación de metro, al abrirla, decía «Bus».
     3. El nombre del operador se salía por encima de la hora.
     4. No se dibujaba ni una línea fuera de Catalunya.
   Esto vigila las cuatro. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

// --- 1. el panel del NAP no se inventa un cero, y el botón habla ---------
const nap = rd('nap.js');
assert.ok(/if \(!manifiesto\) \{[\s\S]{0,900}data-nap-reintentar/.test(nap),
    'sin índice: panel honesto con botón de reintentar');
assert.ok(nap.includes('manifiestoReq = null;            // que vuelva a pedirlo de verdad'),
    'reintentar vuelve a pedir el índice de verdad, no la promesa fallida');
const precarga = nap.slice(nap.indexOf("boton.addEventListener('click'"));
const iPinta = precarga.indexOf('pintaBoton();');
const iAviso = precarga.indexOf("if (!ok) detalle.textContent");
assert.ok(iPinta > -1 && iAviso > -1 && iPinta < iAviso,
    'el aviso de fallo va DESPUÉS de pintaBoton(), que si no lo borra');

// --- 2. cada parada del NAP, con su modo ---------------------------------
const app = rd('app.js');
const sub = app.slice(app.indexOf('const sub = stop.type ==='), app.indexOf("      : 'Tram';") + 20);
assert.ok(/m === 'metro'[\s\S]{0,80}'Metro'/.test(sub), 'metro del NAP dice Metro');
assert.ok(/m === 'tram'[\s\S]{0,80}'Tram'/.test(sub), 'tranvía del NAP dice Tram');
assert.ok(/m === 'train'[\s\S]{0,90}t\('Tren'\)/.test(sub), 'tren del NAP dice Tren');
assert.ok(/"Tren":"Train"/.test(app) && /"Tren":"Tren"/.test(app), 'Tren traducido');
// y nap.js sigue sabiendo deducirlo del dato, no de un nombre
assert.ok(nap.includes("if (modos.includes('1')) return 'metro';"),
    'el modo sale del route_type del propio NAP');

// --- 3. el operador no puede pisar la hora -------------------------------
const css = rd('styles.css');
const etiqueta = css.slice(css.indexOf('.bus-dest-label {'), css.indexOf('.bus-next'));
assert.ok(/overflow:\s*hidden/.test(etiqueta), '.bus-dest-label recorta');
const chip = css.slice(css.indexOf('.bus-dest-label .bus-op {'));
assert.ok(/text-overflow:\s*ellipsis/.test(chip.slice(0, 400)), '.bus-op con puntos suspensivos');
assert.ok(app.includes('const opsAquí = new Set') && app.includes('opsAquí.size > 1'),
    'el operador por tarjeta, solo si hay más de uno');

// --- 4. las líneas de toda España ----------------------------------------
const net = rd('network.js');
assert.ok(net.includes('rail-lines-es.json'), 'el cliente pide el trazado de España');
assert.ok(net.includes('function miraFueraDeCatalunya'), 'se pide al salir de Catalunya');
assert.ok(/espanaPedida = null;\s*\/\/ que se pueda reintentar/.test(net),
    'si falla, se reintenta al mover: no se queda muerto para siempre');
assert.ok(net.includes("m.on('moveend zoomend', miraFueraDeCatalunya)") &&
          net.includes('miraFueraDeCatalunya();   // ya estás mirando Madrid'),
    'al mover y también al arrancar ya fuera');

const es = JSON.parse(rd('rail-lines-es.json'));
const claves = Object.keys(es);
assert.ok(claves.length >= 40, 'al menos 40 líneas: hay ' + claves.length);
assert.ok(!claves.some(k => k.startsWith('51:')),
    'el núcleo 51 (Catalunya) NO entra: ya está en rail-lines.json');
const nucleos = new Set(claves.map(k => k.split(':')[0]));
assert.ok(nucleos.size >= 10, 'al menos diez núcleos: hay ' + nucleos.size);

// Madrid, con sus líneas de verdad y en su sitio de verdad.
const mad = claves.filter(k => k.startsWith('10:')).map(k => k.split(':')[1]);
['C1', 'C2', 'C3', 'C4a', 'C5', 'C7', 'C8', 'C9', 'C10'].forEach(l =>
    assert.ok(mad.includes(l), 'Madrid tiene la ' + l));
const c1 = es['10:C1'];
assert.strictEqual(c1.red, 'renfe', 'las Cercanías son de la capa de Renfe');
assert.ok(/^#[0-9A-Fa-f]{6}$/.test(c1.color), 'color oficial, no inventado: ' + c1.color);
const pts = c1.g[0];
assert.ok(pts.length >= 10, 'la C1 de Madrid tiene trazado');
pts.forEach(([lon, lat]) => {
    assert.ok(lon >= -4.6 && lon <= -3.0, 'C1 de Madrid en su longitud: ' + lon);
    assert.ok(lat >= 40.0 && lat <= 41.2, 'C1 de Madrid en su latitud: ' + lat);
});
// [lon, lat], como el resto de geometrías de la app
const cat = JSON.parse(rd('rail-lines.json'));
assert.ok(Math.abs(cat.R1.g[0][0][0]) < 10 && cat.R1.g[0][0][1] > 35,
    'rail-lines.json es [lon, lat]: el nuevo tiene que ir igual');

// Y la cadena de montaje: quien lo genera y quien lo valida.
const build = rd('scripts/build_railes.py');
assert.ok(build.includes('ssl.renfe.com/ftransit/Fichero_CER_FOMENTO'),
    'del GTFS público de Renfe, sin clave');
assert.ok(build.includes('CATALUNYA = "51"'), 'deja fuera el núcleo de Catalunya');
assert.ok(build.includes('_INV'), 'la vuelta no se duplica');
assert.ok(rd('.github/workflows/catbus.yml').includes('scripts/build_railes.py'),
    'se refresca cada semana con el resto del GTFS de Renfe');
assert.ok(rd('.github/workflows/ci.yml').includes('rail-lines-es.json'),
    'CI valida el fichero');
assert.ok(rd('scripts/validate_data.py').includes('FUERA_DE_CATALUNYA'),
    'el validador sabe que este cae fuera de Catalunya a propósito');

// --- y la versión, leída de index.html, no clavada -----------------------
const idx = rd('index.html');
const ver = (idx.match(/<span class="app-ver" id="appVer">v(\d+)<\/span>/) || [])[1];
assert.ok(ver && idx.includes('network.js?v=' + ver) && rd('sw.js').includes('transport-bcn-v' + ver),
    'versión coherente entre index y service worker');

console.log(`test_v245 OK: panel honesto, modo real de cada parada, operador que no pisa la hora, ` +
    `${claves.length} líneas de Cercanías en ${nucleos.size} núcleos`);
