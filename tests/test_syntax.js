#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

const BROWSER_SCRIPTS = [
    'app.js', 'sw.js', 'db.js',
    'bottom_sheet.js', 'capas.js', 'network.js', 'nap.js', 'paradas.js',
    'nap-rt.js', 'vehicles.js', 'estimados.js', 'encuadre.js', 'logos.js', 'timeline.js', 'fichas.js', 'linea.js', 'viaje.js', 'trayecto.js', 'intro.js', 'pwa.js'
];

// 1. Validar sintaxis de todos los scripts del cliente y Service Worker
for (const rel of BROWSER_SCRIPTS) {
    const file = path.join(ROOT, rel);
    const src = fs.readFileSync(file, 'utf8');
    new vm.Script(src, { filename: rel });
}
console.log(`✓ Sintaxis JS válida en ${BROWSER_SCRIPTS.length} módulos del cliente`);

// 2. Validar bloques <script> inline de index.html
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
inlineScripts.forEach((m, i) => {
    new vm.Script(m[1], { filename: `index.html#inline-${i + 1}` });
});
assert(!html.includes('worker.js'), 'index.html no debe referenciar worker.js');
console.log(`✓ Sintaxis válida en ${inlineScripts.length} script(s) inline de index.html`);

// 3. Validar integridad de LANGS e I18N en app.js
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
assert(!appSrc.includes("new Worker('worker.js')"), 'app.js no debe instanciar worker.js sin uso');
assert(!appSrc.includes('window._refreshInterval'), 'app.js no debe tener el visibilitychange duplicado');

const langsBlock = appSrc.match(/const LANGS = (\{[\s\S]*?\n\s*\});/);
const i18nBlock = appSrc.match(/const I18N = (\{[\s\S]*?\n\s*\});/);
assert(langsBlock && i18nBlock, 'Deben existir LANGS e I18N en app.js');
const LANGS = vm.runInNewContext(`(${langsBlock[1]})`);
const I18N = vm.runInNewContext(`(${i18nBlock[1]})`);

for (const code of ['ca', 'es', 'en']) {
    assert.deepStrictEqual(Object.keys(LANGS[code]).sort(), ['flag', 'name'], `LANGS.${code} solo debe contener name y flag`);
}
for (const key of [
    'Origen', 'Destino', 'Próximas paradas', 'posición calculada', 'parado',
    'Todos', 'Ninguno', 'Con ascensor', 'Cerrar parada', '{n} operadores',
    'Pasar a modo claro', 'Pasar a modo oscuro', 'Modo claro u oscuro',
    'Cambiar capa del mapa', '🚇 Plano de transporte', '🗺️ Mapa callejero', '🛰️ Vista satélite'
]) {
    assert(I18N.ca[key], `Falta '${key}' en I18N.ca`);
    assert(I18N.en[key], `Falta '${key}' en I18N.en`);
}
console.log('✓ Diccionarios LANGS e I18N verificados (ca / es / en)');

// 3B. Validar invariantes entre capas, vehículos, paradas, red y panel lateral
const vehSrc = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(!vehSrc.includes("Capas.on('tren')"), "vehicles.js no debe usar el modo obsoleto 'tren'");
const parSrc = fs.readFileSync(path.join(ROOT, 'paradas.js'), 'utf8');
assert(parSrc.includes("activo('altres')) quiereCat = true"), "paradas.js debe activar quiereCat con 'altres'");
assert(parSrc.includes('slice(0, 4)'), 'paradas.js debe admitir hasta 4 colores de línea en intercambiadores');
const netSrc = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
assert(netSrc.includes("=== 'amb'"), "network.js debe tratar 'amb' con trazo fino de autobús");
const estSrc = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estSrc.includes('destaca'), 'estimados.js debe exponer destaca() para atenuar líneas ajenas');
assert(!estSrc.includes('class="veh-aprox"'), 'estimados.js no debe pintar el símbolo ≈ en la píldora del vehículo');
assert(estSrc.includes('tramoVia'), 'estimados.js debe coser y seguir el trazado real entre paradas');
assert(vehSrc.includes('reparteVehiculos'), 'vehicles.js debe exponer reparteVehiculos para evitar solapes');
// Críticos en vivo: ningún fetch sin timeout, refresco encolado, icono que
// sigue al dato, marca de obsoleto e IDs estables (nada de Math.random).
for (const [nombre, src] of [['vehicles.js', vehSrc], ['estimados.js', estSrc]]) {
    assert(src.includes('fetchConTimeout'), `${nombre} debe pedir datos con timeout`);
    assert(src.includes('pendiente = true'), `${nombre} debe encolar el refresco si hay uno en vuelo`);
    assert(src.includes('iconoCambia'), `${nombre} debe rehacer el icono cuando cambia lo que enseña`);
    assert(src.includes('veh-obsoleto'), `${nombre} debe marcar el dato obsoleto`);
}
assert(!vehSrc.includes('Math.random'), 'vehicles.js no debe inventar IDs aleatorios de vehículo');
assert(vehSrc.includes('offset='), 'vehicles.js debe paginar FGC más allá de 100 trenes');
assert(vehSrc.includes('coordValida'), 'vehicles.js debe validar coordenadas e IDs de Renfe/FGC');
assert(vehSrc.includes('/nap/rt/') && vehSrc.includes('conjuntosNap'),
    'vehicles.js debe pedir el GTFS-RT del NAP solo para el viewport');
assert(vehSrc.includes('napPausaHasta'), 'sin clave en el relé, el cliente NAP degrada en silencio con pausa');
assert(html.includes('nap-rt.js'), 'index.html debe cargar la tabla ligera NAP-RT');
assert(parSrc.includes('separaSolapadas'), 'paradas.js debe separar iconos de estaciones solapadas');
const sheetSrc = fs.readFileSync(path.join(ROOT, 'bottom_sheet.js'), 'utf8');
assert(!sheetSrc.includes('offsetParent'), 'bottom_sheet.js no debe depender de offsetParent bajo .vacia');
assert(html.includes('cierraFicha()'), 'index.html debe incluir botón para cerrar la parada seleccionada');
assert(html.includes('cambiaCapaMapa()'), 'index.html debe incluir botón para cambiar la capa del mapa');
// Rail de iconos del mapa: SVG propios, sin emojis; la casa no se toca.
for (const emoji of ['>📍</button>', '>📷</button>', '>🗺️</button>', '>🔍</button>', '>🧭</button>']) {
    assert(!html.includes(emoji), `el rail no debe usar el emoji ${emoji} como icono`);
}
assert((html.match(/class="fab-ico"/g) || []).length >= 5,
    'GPS, AR, capas, lupa y recentrado llevan SVG del mismo sistema');
for (const capa of ['capa-transporte', 'capa-callejero', 'capa-satelite']) {
    assert(html.includes(capa), `el botón de capas debe tener variante ${capa}`);
}
assert(appSrc.includes('b.dataset.capa = mapaBase'),
    'pintaBotonCapaMapa cambia el estado data-capa, no reescribe el botón');
assert(html.includes('class="map-fab casa"') && html.includes('hb-casa'),
    'el icono de casa sigue presente tal cual');
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
assert(swSrc.includes('nap-rt.js'), 'el SW debe cachear nap-rt.js en la carcasa');
const swVer = (swSrc.match(/transport-bcn-(v\d+)/) || [])[1];
const htmlVer = (html.match(/id="appVer">(v\d+)</) || [])[1];
assert(swVer && swVer === htmlVer, `La versión visible en index.html (${htmlVer}) debe coincidir con sw.js (${swVer})`);
console.log('✓ Invariantes de capas, paradas, red, vehículos y panel lateral verificados');


// 3C. Fichas: cuenta atrás viva, edad del dato y estado honesto
const Fichas = require('../fichas.js');
assert.strictEqual(Fichas.cuentaTexto(100000, 100000 - 272000), '4:32');
assert.strictEqual(Fichas.cuentaTexto(100000, 100000 - 38000), '38 s');
assert.strictEqual(Fichas.cuentaTexto(100000, 100000 - 5000), 'Llegando');
assert.strictEqual(Fichas.edadTexto(100000, 108000), 'hace 8 s');
assert(Fichas.estadoPill('gps', Date.now() - 90000, 50000).includes('Dato obsoleto'),
    'un dato pasado de umbral se etiqueta obsoleto, no en vivo');
assert(Fichas.estadoPill('estimado', Date.now(), 45000).includes('Posición calculada'));
assert(Fichas.cuentaHTML(Date.now() + 60000).includes('data-ficha-cuenta'),
    'la cuenta atrás debe poder avanzar cada segundo sin reabrir la ficha');
assert(Fichas.recorridoHTML([{ nombre: '<b>x</b>' }, { nombre: 'Destino' }]).includes('&lt;b&gt;'),
    'la tira de recorrido escapa nombres');
for (const [nombre, src] of [['vehicles.js', vehSrc], ['estimados.js', estSrc]]) {
    assert(src.includes('estadoPill'), `${nombre} debe decir GPS/calculada y la edad en su ficha`);
    assert(src.includes('_visto'), `${nombre} debe sellar cuándo vio el dato`);
    assert(src.includes('closeButton: true'), `${nombre} ficha cerrable con botón accesible`);
}
assert(appSrc.includes('heroParadaHTML'), 'la parada debe abrir con el siguiente paso en grande');
assert(appSrc.includes('hero-grupos') || appSrc.includes('Próximos por línea'),
    'la parada debe agrupar próximos por línea');
assert(html.includes('fichas.js'), 'index.html debe cargar fichas.js');
assert(swSrc.includes('fichas.js'), 'el SW debe cachear fichas.js en la carcasa');
assert(html.includes('trayecto.js'), 'index.html debe cargar trayecto.js');
assert(swSrc.includes('trayecto.js'), 'el SW debe cachear trayecto.js en la carcasa');
console.log('✓ Fichas verificadas: cuenta atrás viva, edad, estado honesto y héroe de parada');

// 3D. Intro: breve, saltable, una vez por sesión y sonido sin autoplay
const introSrc = fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8');
assert(html.includes('intro.js') && html.includes('intro-lineas') && html.includes('intro-saltar'),
    'la intro se dibuja en index.html y se puede saltar');
assert(swSrc.includes('intro.js'), 'el SW debe cachear intro.js en la carcasa');
assert(introSrc.includes('sessionStorage') && introSrc.includes('somhi_intro_v171'),
    'la intro sale una vez por sesión');
assert(introSrc.includes('AudioContext') && introSrc.includes('somhi_intro_sonido'),
    'firma sonora WebAudio con mute persistente');
assert(!introSrc.includes('firmaSonora();\n        temporizador') && introSrc.includes('suenaSiToca'),
    'nada de sonido forzado sin gesto del usuario');
assert(introSrc.includes('prefers-reduced-motion'), 'la intro respeta prefers-reduced-motion');
const durIntro = Number((introSrc.match(/DURACION_MS = (\d+)/) || [])[1]);
assert(durIntro > 0 && durIntro <= 1800, `la intro dura como mucho 1,8 s (${durIntro} ms)`);
console.log('✓ Intro verificada: líneas al dónut, saltable, sonido con gesto y mute');

// 3E. Català per defecte, elecció guardada respectada (app + intro)
// Sense preferència guardada s'obre en català encara que el dispositiu
// estigui en castellà/anglès; si l'usuari va triar un idioma, es respecta.
assert(appSrc.includes("let lang = 'ca';") &&
    appSrc.includes("localStorage.getItem('busbcn_lang') || 'ca'") &&
    appSrc.includes("if (!LANGS[lang]) lang = 'ca';"),
    'app.js: sense idioma guardat, català per defecte');
assert(!appSrc.includes('(navigator.language ||') && !introSrc.includes('(navigator.language ||'),
    'ni app ni intro dedueixen l’idioma de navigator.language');
assert(appSrc.includes("localStorage.setItem('busbcn_lang', code)"),
    'setLang guarda l’elecció per a la propera obertura');
assert(html.includes('<html lang="ca">') && html.includes('>v171<') &&
    swSrc.includes('transport-bcn-v171'),
    'document, versió i caché en v171 amb lang=ca');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
assert.strictEqual(manifest.lang, 'ca', 'manifest en català per defecte');

// Flux real de la intro amb DOM mínim: primera vegada sense guardar ->
// català; amb elecció guardada (recàrrega) -> aquell idioma.
function introConIdiomaGuardado(guardado) {
    const attrs = {};
    const nombre = { textContent: '' };
    const saltar = { textContent: '' };
    const sonido = {
        setAttribute() {}, addEventListener() {},
        classList: { toggle() {} }
    };
    const splash = {
        setAttribute(k, v) { attrs[k] = v; },
        querySelector(sel) {
            return sel === '.splash-name' ? nombre
                : sel === '.intro-saltar' ? saltar : sonido;
        },
        addEventListener() {}, classList: { add() {} }, remove() {}
    };
    const sandbox = {
        window: { matchMedia: () => ({ matches: false }) },
        document: {
            readyState: 'complete',
            getElementById: () => splash,
            addEventListener() {}, removeEventListener() {}
        },
        localStorage: { getItem: k => k === 'busbcn_lang' ? guardado : null, setItem() {} },
        sessionStorage: { getItem: () => null, setItem() {} },
        navigator: { language: 'es-ES' }, // el dispositiu no mana
        setTimeout: () => 1, clearTimeout() {}
    };
    sandbox.window.window = sandbox.window;
    vm.runInNewContext(introSrc, sandbox);
    return { nombre: nombre.textContent, saltar: saltar.textContent, etiqueta: attrs['aria-label'] };
}
assert.deepStrictEqual(introConIdiomaGuardado(null),
    { nombre: 'Som-hi! Amb transport públic', saltar: 'Saltar', etiqueta: 'Presentació de Som-hi!' },
    'primera obertura sense guardar: intro en català');
assert.strictEqual(introConIdiomaGuardado('es').nombre, '¡Vamos! En transporte público',
    'amb castellà guardat, la intro recarrega en castellà');
assert.strictEqual(introConIdiomaGuardado('en').saltar, 'Skip',
    'amb anglès guardat, la intro recarrega en anglès');
assert.strictEqual(introConIdiomaGuardado('xx').nombre, 'Som-hi! Amb transport públic',
    'valor guardat invàlid: torna al català per defecte');
console.log('✓ Idioma verificat: català per defecte, elecció guardada respectada a app i intro');


// 3F. PWA instal·lable a Android i perfecta a iPhone
assert.strictEqual(manifest.display, 'standalone', 'manifest standalone');
assert(manifest.id === './' && manifest.scope === './' && manifest.start_url.startsWith('./'),
    'id/scope/start_url relatius: correctes sota /Transport/ a GitHub Pages');
assert(manifest.name && manifest.short_name && manifest.theme_color && manifest.background_color,
    'manifest amb nom, short_name i colors');
function pngSize(rel) {
    const b = fs.readFileSync(path.join(ROOT, rel));
    assert.strictEqual(b.toString('ascii', 1, 4), 'PNG', `${rel} és PNG`);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
for (const icon of manifest.icons) {
    const [w, h] = pngSize(icon.src);
    assert.strictEqual(`${w}x${h}`, icon.sizes, `${icon.src} fa ${icon.sizes} de veritat`);
}
for (const [sizes, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['192x192', 'maskable'], ['512x512', 'maskable']]) {
    assert(manifest.icons.some(i => i.sizes === sizes && i.purpose === purpose),
        `icona ${sizes} ${purpose} al manifest`);
}
for (const shot of manifest.screenshots || []) {
    const [w, h] = pngSize(shot.src);
    assert.strictEqual(`${w}x${h}`, shot.sizes, `${shot.src} fa ${shot.sizes}`);
}
assert.deepStrictEqual(pngSize('apple-touch-icon.png'), [180, 180], 'apple-touch-icon 180x180 real');
for (const meta of ['apple-mobile-web-app-capable', 'apple-mobile-web-app-status-bar-style',
    'apple-mobile-web-app-title', 'mobile-web-app-capable', 'viewport-fit=cover',
    'rel="manifest"', 'sizes="180x180"']) {
    assert(html.includes(meta), `index.html porta ${meta}`);
}
const pwaSrc = fs.readFileSync(path.join(ROOT, 'pwa.js'), 'utf8');
assert(pwaSrc.includes('beforeinstallprompt') && pwaSrc.includes('appinstalled') &&
    pwaSrc.includes('display-mode: standalone') && pwaSrc.includes('somhi_instal_descartada'),
    'prompt d’instal·lació propi, estat instal·lada i descart no molest');
assert(html.includes('id="installFab"') && html.includes('pwa.js') && swSrc.includes('pwa.js'),
    'botó d’instal·lació a la carcasa offline');
assert(appSrc.includes("updateViaCache: 'none'") && appSrc.includes('reg.update()'),
    'el SW comprova versió nova en tornar a primer pla');
const cssSrc = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
assert(cssSrc.includes('100dvh') && cssSrc.includes('env(safe-area-inset-top)') &&
    cssSrc.includes('env(safe-area-inset-bottom)') && cssSrc.includes('env(safe-area-inset-right)'),
    'dvh i safe areas a mapa, rail, fitxes i intro');
assert(/input, select, textarea \{ font-size: max\(16px/.test(cssSrc),
    'cap camp <16px: iOS no fa zoom en enfocar');
console.log('✓ PWA verificada: manifest, icones reals, instal·lació Android i meta/safe-area iOS');

// 4. Pruebas unitarias del Cloudflare Worker (relay/worker.js)
(async () => {
    const workerUrl = pathToFileURL(path.join(ROOT, 'relay', 'worker.js')).href;
    const mod = await import(workerUrl);
    const worker = mod.default;
    const env = { AMB_API_KEY: 'test-amb', TMB_APP_ID: 'test-id', TMB_APP_KEY: 'test-key' };

    // Salud sin Origin (como curl en GitHub Actions)
    const rHealth = await worker.fetch(new Request('https://relay.example/'), env, {});
    assert.strictEqual(rHealth.status, 200);
    const jHealth = await rHealth.json();
    assert.strictEqual(jHealth.ok, true);
    assert.strictEqual(jHealth.clave, true);
    assert.strictEqual(jHealth.tmb, true);

    // Rechazo temprano 403 ante Origin externo no autorizado
    const rBadOrigin = await worker.fetch(new Request('https://relay.example/amb/disruptions', {
        headers: { Origin: 'https://evil.example' }
    }), env, {});
    assert.strictEqual(rBadOrigin.status, 403);

    // Origin permitido (GitHub Pages)
    const rGoodOrigin = await worker.fetch(new Request('https://relay.example/', {
        headers: { Origin: 'https://mr-d0nut.github.io' }
    }), env, {});
    assert.strictEqual(rGoodOrigin.status, 200);
    assert.strictEqual(rGoodOrigin.headers.get('Access-Control-Allow-Origin'), 'https://mr-d0nut.github.io');

    // Bloqueo SSRF ante host no permitido en ?url=
    const rSsrf = await worker.fetch(new Request('https://relay.example/?url=https://example.com/secret'), env, {});
    assert.strictEqual(rSsrf.status, 403);

    // Límite de tamaño en POST (> 64 KB -> 413)
    const bigBody = 'x'.repeat(70 * 1024);
    const rBig = await worker.fetch(new Request('https://relay.example/?url=https://horarios.renfe.com/cer/horarios', {
        method: 'POST',
        body: bigBody
    }), env, {});
    assert.strictEqual(rBig.status, 413);

    // Ruta desconocida: 404, no salud disfrazada
    const r404 = await worker.fetch(new Request('https://relay.example/no-existe'), env, {});
    assert.strictEqual(r404.status, 404);

    // bbox inválido o invertido: 400, no flota entera ni vacío silencioso
    const rBbox = await worker.fetch(new Request('https://relay.example/renfe/flota?bbox=41,2,40,3'), env, {});
    assert.strictEqual(rBbox.status, 400);

    // Ruta TMB fuera de la allowlist de prefijos: 403
    const rTmb = await worker.fetch(new Request('https://relay.example/tmb/v1/admin/secretos'), env, {});
    assert.strictEqual(rTmb.status, 403);

    // POST de pasarela solo a horarios de Renfe
    const rPost = await worker.fetch(new Request('https://relay.example/?url=https://opendata.tram.cat/x', {
        method: 'POST', body: '{}'
    }), env, {});
    assert.strictEqual(rPost.status, 403);

    console.log('✓ Cloudflare Worker (relay/worker.js) verificado: salud, CORS 403, anti-SSRF, límite POST 413, 404, bbox y allowlists');
})().catch(err => {
    console.error('FALLO EN TESTS:', err);
    process.exit(1);
});

// Sobre la línea, siempre: la geometría pintada manda y no hay recta de
// respaldo ni en GPS ni en estimados.
assert(netSrc.includes('Linea.registra'), 'network.js debe registrar la geometría pintada en Linea');
assert(vehSrc.includes('proyectaLectura'), 'vehicles.js debe proyectar el GPS sobre su línea');
assert(!vehSrc.includes('(v.lat - v.de[0])'), 'vehicles.js no debe interpolar en recta lat/lon');
assert(estSrc.includes('Linea.trozosDe'), 'estimados.js debe usar la geometría pintada registrada');
assert(html.includes('linea.js'), 'index.html debe cargar linea.js');
assert(swSrc.includes('linea.js'), 'el SW debe cachear linea.js en la carcasa');
console.log('✓ Sobre la línea: geometría registrada, GPS proyectado, sin rectas de respaldo');

// Viaje guiado: la máquina de estados manda sobre el progreso del usuario.
assert(appSrc.includes('Viaje.crea') && appSrc.includes('Viaje.actualiza'),
    'app.js debe guiar con la máquina de estados de viaje.js');
assert(html.includes('viaje.js'), 'index.html debe cargar viaje.js');
assert(swSrc.includes('viaje.js'), 'el SW debe cachear viaje.js en la carcasa');
console.log('✓ Viaje guiado: máquina de estados cargada y cacheada');

// v160 A: AR solo al apretar su icono — nada de tilt, permisos tras el toque
assert(!appSrc.includes('TILT-TO-AR') && !/tilt > 70/.test(appSrc),
    'la AR no se activa al levantar/inclinar el móvil');
assert(html.includes('onclick="openAR()"'), 'la AR se abre desde su icono');
assert(appSrc.indexOf('async function openAR()') < appSrc.indexOf('getUserMedia({ video:'),
    'cámara solo dentro de openAR (tras el toque)');
assert(appSrc.includes("e.key === 'Escape' && arState.open") && html.includes('ar-close'),
    'salida fácil de AR: botón Salir y Escape');
assert(cssSrc.includes('prefers-reduced-motion') && cssSrc.includes('.ar-arrow-anim'),
    'AR respeta reduced-motion');
// v160 B: placeholders, buscador España, capas, raíl, ficha En directe
for (const f of ['nap.js', 'capas.js', 'paradas.js', 'timeline.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(!/window\.t\(s\)|window\.t\(s\)/.test(src.replace(/window\.t\(s, v\)/g, '')),
        f + ': el envoltorio de traducción pasa las variables ({f}/{t} no quedan literales)');
}
assert(appSrc.includes('s.lat > 27.4') && appSrc.includes('buscaHecha'),
    'buscador España entera y sin-resultados honesto');
assert(appSrc.includes("Siguiente: {t} · en {m} min"),
    'Següent con hora y minutos de ESE bus, no del primero');
const capas160 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
assert(capas160.includes('CATALOGO') && capas160.includes('cl-reintenta') && !capas160.includes("'<span class=\"cl-vacio\">—</span>'"),
    'panel de líneas nunca vacío con un guion');
assert(capas160.includes('estado[m.id] = true; ocultas[m.id].clear(); avisa(); pideGeometria(m.id);'),
    'tocar Bus TMB apagado lo enciende y pide su geometría');
assert(cssSrc.includes('env(safe-area-inset-right)') && cssSrc.includes('.map-fab.casa'),
    'raíl con safe-areas, casa visible');
assert(appSrc.includes('fichaTrenVivo') && appSrc.includes('<button type="button" class="lv-train'),
    'insignias En directe: botón con ficha de vehículo');
// v160 C: pantalla interior solo horizontal + trayecto activo, salida clara
assert(html.includes('id="pantallaInterior"') && appSrc.includes('function pintaInterior()'),
    'pantalla interior presente');
assert(appSrc.includes('esHorizontal()') && appSrc.includes('!activeTrip || activeTrip.arrived || interiorOculta'),
    'solo en horizontal durante trayecto activo; ✕ la oculta hasta volver a vertical');
assert(appSrc.includes('correspAt({ code: p.code') && cssSrc.includes('.pi-badge.bus') && cssSrc.includes('.pi-badge.quad'),
    'correspondencias reales: bus circular, metro/Rodalies cuadrado');
assert(appSrc.includes("Prepárate para bajar en {x}") && appSrc.includes("Próxima parada: {x}"),
    'banda inferior de estado del guiado');
console.log('✓ v160: AR con icono, bugs de presentación y pantalla interior horizontal');

// v161: vehículos visibles, panel bus, buscador-ciudad, controles, caducados
const network161 = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
assert(network161.includes('/tmb/v1/transit/linies/') && network161.includes('geoTmb'),
    'geometría TMB por el relé cacheado: sin ella no hay vehículos sobre su línea');
assert(network161.includes("detail: 'bus-error'"),
    'si la geometría de bus falla se avisa: nada de cargando permanente');
const estimados161 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estimados161.includes('const ZOOM_MIN = 11'),
    'vehículos estimados visibles desde zoom 11');
assert(capas160.includes('cargaCatalogoBus') && capas160.includes("tmb-sched/lines.json"),
    'panel Bus TMB con catálogo local compilado, no depende de TMB');
assert(capas160.includes('todas.filter(n => n !== l.nombre)'),
    'seleccionar una línea la aísla (L1 no se apaga al tocarla)');
assert(appSrc.includes('function irAlLugar') && appSrc.includes('esCiudad(s)') &&
    appSrc.includes('Ver en el mapa'),
    'buscador: ciudad centra el mapa sin GPS y botón Ver en el mapa');
assert(cssSrc.includes('.leaflet-top.leaflet-left') && cssSrc.includes('max(12px, env(safe-area-inset-left))') &&
    cssSrc.includes('.dest-sug-mapa') && cssSrc.includes('.nap-aviso'),
    'controles izquierdos dentro de pantalla; aviso caducado con líneas');
const nap161 = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
assert(nap161.includes('caducado: !futura') && appSrc.includes('departures.aviso'),
    'Zaragoza: líneas caducadas declaradas con aviso, no ficha muda');
console.log('✓ v161: vehículos, panel bus, buscador-ciudad, controles y caducados');

// v162: en vivo prioritario en la zona visible + indicador honesto
assert(estimados161.includes('pideTmb') && estimados161.includes('/tmb/${ruta}'),
    'llegadas iTransit/iMetro por el relé primero, directo de respaldo');
assert(estimados161.includes('envivo-estado') && estimados161.includes('Cercant vehicles') === false &&
    appSrc.includes('Cercant vehicles en directe') && estimados161.includes('finEstado(vehiculosVisibles())'),
    'indicador de carga en vivo con pasos reales y contador, ca/es/en');
assert(network161.includes('busPidiendo = null;') && network161.includes('aseguraCapa'),
    'geometría bus reintentable: un fallo no envenena la sesión');
assert(capas160.includes("n !== 'FM'"), 'panel Bus sin líneas de metro');
assert(cssSrc.includes('#envivo-estado') && cssSrc.includes('.map-fab { z-index: 1300; }'),
    'indicador discreto y casa sobre la ficha');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados.js')], { stdio: 'inherit' });
console.log('✓ v162: vehículos en vivo prioritarios, indicador honesto y reintentos');

// v163: plazo duro — la búsqueda siempre cierra en segundos
assert(estimados161.includes('PLAZO_TOTAL') && estimados161.includes('conTimeout(trabajo, PLAZO_TOTAL)'),
    'plazo duro total de la búsqueda en vivo');
assert(!estimados161.includes('ESPERA_CARGA = 20000') && estimados161.includes('ESPERA_GEO'),
    'sin plazos de 20 s sumándose en serie');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados_cuelgue.js')], { stdio: 'inherit' });
console.log('✓ v163: plazo duro, error honesto y sin indicador colgado');

// v164: carcasa sin mezcla de versiones (HTML nuevo + JS viejo de caché
// dejaba el indicador de v162 sin segundos colgado y 0 vehículos)
const locales164 = [...html.matchAll(/(?:src|href)="(?!https?:)([^"]+\.(?:js|css)[^"]*)"/g)].map(m => m[1]);
const verActual = (html.match(/id="appVer">(v\d+)</) || [])[1];
assert(locales164.length >= 20 && verActual && locales164.every(u => u.endsWith('?v=' + verActual.slice(1))),
    'todo JS/CSS local de index.html lleva la versión visible ' + verActual + ': ' + locales164.join(','));
assert(swSrc.includes("'?' + VER") && swSrc.includes("cache: 'reload'") &&
    swSrc.includes("e.request.mode === 'navigate'") && swSrc.includes("url.searchParams.has('v')"),
    'SW: shell versionado, precache sin caché HTTP, navegación red-primero, versionados inmutables');
assert(appSrc.includes('if (!d) tmbLinesReq = null') && appSrc.includes('if (!d) ambLinesReq = null'),
    'horarios: un fallo de descarga no se memoriza, el siguiente ciclo reintenta');
assert(estimados161.includes('setInterval(pinta, 500)') && estimados161.includes('conTimeout(trabajo, PLAZO_TOTAL)'),
    'indicador con segundos en vivo y plazo duro en el arranque real');
console.log('✓ v164: sin mezcla de versiones, SW que se actualiza ya y reintentos');

// v165: ficha legible en móvil (destino nunca letra a letra)
const css165 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(css165.includes('.hero-quien { order: 3; flex: 1 1 100%; }') &&
    css165.includes('.hero-destino { overflow-wrap: normal;'),
    'hero en dos filas: destino entero debajo, sin partir letra a letra');
assert(css165.includes('width: min(78vw, 340px)') && css165.includes('overscroll-behavior: contain'),
    'panel móvil con ancho sensato y scroll propio');
console.log('✓ v165: ficha de parada legible en móvil');

// v166: regresión vehículos — c8d15c6 quitó el respaldo del recorrido y
// dejó el pintado rehén del registro de geometría: 0 vehículos en navegador
assert(estimados161.includes('v171 EMERGENCIA') && !estimados161.includes('return hayPintada ? null : recto'),
    'v171 restaura el respaldo pre-c8d15c6: nunca cero por proyección lejana');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados_regresion.js')], { stdio: 'inherit' });
console.log('✓ v166: vehículos como antes, sin renunciar a sobre-la-línea');

// v167: parada → transporte → destino en esa misma línea = directo fijado
// con OK al subir; nunca recalcular a otro transporte en ese caso.
assert(appSrc.includes('Viaje.itinerarioDirecto({') && appSrc.includes('journeyItins = [directo]') &&
    appSrc.includes('startTrip(0);                    // guiado ya, en espera de tu OK al subir'),
    'confirmaBajada arranca el directo fijado, sin planificador general');
assert(!/function confirmaBajada[\s\S]{0,900}planTo\(n\.lat, n\.lon, n\.name\);\s*\}/.test(appSrc.replace('if (!directo) { planTo(n.lat, n.lon, n.name); return; }', '')),
    'el caso directo no pasa por planTo');
assert(appSrc.includes("t('OK · Ya he subido')") && appSrc.includes('function confirmaEmbarqueOk()') &&
    appSrc.includes('Viaje.confirmaEmbarque(activeTrip.maquina'),
    'botón OK «Ja he pujat» que confirma el embarque');
assert(appSrc.includes('activeTrip.it._directoFijado) return; // fijado: no se recalcula') &&
    appSrc.includes('activeTrip.it._directoFijado) return;') &&
    appSrc.includes("btnAlt.style.display = it._directoFijado ? 'none' : ''"),
    'directo fijado: sin recálculo, sin alternativas, sin botón de alternativa');
assert(appSrc.includes("t('OK · He subido al {l}'") && appSrc.includes('Espera el {l} · pulsa OK al subir'),
    'pantalla interior coherente: espera con OK al subir');
console.log('✓ v167: directo fijado con OK al subir, sin recalcular');

// v169: indicador que cierra siempre (sin bucle redlista), contador de
// vehículos visibles y bocas Renfe compartidas de OSM.
assert(estimados161.includes("e.detail === 'bus-error') return;") &&
    estimados161.includes('estadoVivo.vigilante') &&
    estimados161.includes('finEstado(vehiculosVisibles())'),
    'bus-error no relanza, vigilante de plazo y contador visible real');
const paradasSrc = fs.readFileSync(path.join(ROOT, 'paradas.js'), 'utf8');
assert(paradasSrc.includes('subway_entrance|train_station_entrance') &&
    !paradasSrc.includes("node[\"entrance\"]('"),
    'bocas Renfe: entradas ferroviarias OSM, no puertas genéricas');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados_bucle.js')], { stdio: 'inherit' });
console.log('✓ v169: indicador cierra con contador y bocas Renfe compartidas');

// v169: vehículos en vivo visibles al abrir sin tocar nada. Bus/AMB ya no
// arrancan apagados y el estado persistido no puede apagar los modos en
// vivo ni dejar un filtro de líneas que oculte todos los vehículos.
const capasSrc = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
assert(capasSrc.includes("const APAGADOS = { altres: 1 };") &&
    capasSrc.includes("const VIVOS = { renfe: 1, fgc: 1, metro: 1, bus: 1, amb: 1 };") &&
    capasSrc.includes('if (VIVOS[k]) { estado[k] = true; return; }') &&
    capasSrc.includes('Object.keys(VIVOS).forEach(k => { if (ocultas[k]) ocultas[k].clear(); });'),
    'capas en vivo encendidas al abrir, sin filtro persistido');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_capas_arranque.js')], { stdio: 'inherit' });
console.log('✓ v169: vehículos en vivo visibles al abrir');

// v169b: una sonda caída no condena la fuente; el contador manda si hay
// vehículos aunque otra fuente falle; pastilla siempre con texto.
const estimados169 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estimados169.includes('res.every(d => !d)') &&
    estimados169.includes("T('{n} vehículos en directo', { n: total })") &&
    estimados169.includes('finEstado(vehiculosVisibles())') &&
    !estimados169.includes('finEstado(0)'),
    'fallo solo si cae la fuente entera y contador con vehículos');
assert(estimados169.includes("esc(v.linea || String(v.modo || 'bus').toUpperCase())"),
    'pastilla de línea nunca vacía');
console.log('✓ v169b: contador manda y pastilla legible');

// v170: sondas desde la tabla compilada, diagnóstico por fuente y garantía
// de horario ≈ si el vivo devuelve cero (nunca mapa vacío en Barcelona).
const estimados170 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estimados170.includes('deHorario') && estimados170.includes("motivo('iTransit')") &&
    estimados170.includes('TABLA.tmb.par') && estimados170.includes("v.horario ? '≈'"),
    'v170: horario compilado marcado y diagnóstico honesto');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados_horario.js')], { stdio: 'inherit' });
console.log('✓ v170: garantía de horario y diagnóstico por fuente');

// v171 emergencia: camino de pintado pre-c8d15c6 restaurado y garantía
// directa a shards compilados con TABLA real (arranque tipo navegador).
assert(estimados170.includes('v171 EMERGENCIA') && estimados170.includes("fetchConTimeout('./tmb-sched/' + name + '.json'") &&
    !estimados170.includes('return hayPintada ? null : recto;'),
    'v171: sin null por geometría pintada lejana y shards directos');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_estimados_v171.js')], { stdio: 'inherit' });
console.log('✓ v171: vehículos pintan con TABLA real compilada');
