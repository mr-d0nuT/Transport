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
// v223: además del botón, el índice catalán pide ver Catalunya.
assert(parSrc.includes("activo('altres') && miraCatalunya(b)) quiereCat = true"),
    "paradas.js debe activar quiereCat con 'altres' y solo mirando Catalunya");
assert(parSrc.includes('slice(0, 4)'), 'paradas.js debe admitir hasta 4 colores de línea en intercambiadores');
const netSrc = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
assert(netSrc.includes("=== 'amb'"), "network.js debe tratar 'amb' con trazo fino de autobús");
const estSrc = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(estSrc.includes('destaca'), 'estimados.js debe exponer destaca() para atenuar líneas ajenas');
assert(!estSrc.includes('class="veh-aprox"'), 'estimados.js no debe pintar el símbolo ≈ en la píldora del vehículo');
assert(estSrc.includes('tramoVia'), 'estimados.js debe coser y seguir el trazado real entre paradas');
assert(vehSrc.includes('reparteVehiculos'), 'vehicles.js debe exponer reparteVehiculos para evitar solapes');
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
assert((html.match(/class="fab-ico"/g) || []).length >= 4,
    'GPS, AR, capas y recentrado llevan SVG del mismo sistema');
for (const capa of ['capa-transporte', 'capa-callejero', 'capa-satelite']) {
    assert(html.includes(capa), `el botón de capas debe tener variante ${capa}`);
}
assert(appSrc.includes('b.dataset.capa = mapaBase'),
    'pintaBotonCapaMapa cambia el estado data-capa, no reescribe el botón');
// v231: la casa salió del raíl y se mudó dentro del buscador, pero es el MISMO
// icono dibujado (hb-casa + la flecha que entra), no un emoji de relleno.
assert(html.includes('class="home-btn" id="homeBtn"') && html.includes('hb-casa')
    && html.includes('hb-flecha') && !html.includes('class="map-fab casa"'),
    'el icono de casa sigue presente tal cual, ahora dentro del buscador');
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
assert(!appSrc.includes('heroParadaHTML') && !appSrc.includes('hero-grupos'),
    'v214: sin listado inicial duplicado en la ficha de parada');
assert(appSrc.includes('container.innerHTML = avisoCon + linea + html;'),
    'v214: tarjetas expandibles directamente tras la cabecera');
assert(html.includes('fichas.js'), 'index.html debe cargar fichas.js');
assert(swSrc.includes('fichas.js'), 'el SW debe cachear fichas.js en la carcasa');
assert(html.includes('trayecto.js'), 'index.html debe cargar trayecto.js');
assert(swSrc.includes('trayecto.js'), 'el SW debe cachear trayecto.js en la carcasa');
console.log('✓ Fichas verificadas: cuenta atrás viva, edad, estado honesto y tarjetas directas');

// 3D. Intro: breve, saltable, una vez por sesión y sonido sin autoplay
const introSrc = fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8');
assert(html.includes('intro.js') && html.includes('intro-lineas') && html.includes('intro-saltar'),
    'la intro se dibuja en index.html y se puede saltar');
assert(swSrc.includes('intro.js'), 'el SW debe cachear intro.js en la carcasa');
assert(introSrc.includes('sessionStorage') && introSrc.includes('somhi_intro_v257'),
    'la intro sale una vez por sesión');
assert(introSrc.includes('AudioContext') && introSrc.includes('somhi_intro_sonido'),
    'firma sonora WebAudio con mute persistente');
assert(!introSrc.includes('firmaSonora();\n        temporizador') && introSrc.includes('suenaSiToca'),
    'nada de sonido forzado sin gesto del usuario');
assert(introSrc.includes('prefers-reduced-motion'), 'la intro respeta prefers-reduced-motion');
const durIntro = Number((introSrc.match(/DURACION_MS = (\d+)/) || [])[1]);
assert(durIntro >= 3000 && durIntro <= 3500, `v180 ventana larga para tocar y oír la firma (${durIntro} ms)`);
assert(introSrc.includes("localStorage.getItem(CLAVE_SONIDO) !== '0'") && introSrc.includes('El toque que pide la intro: pantalla completa + melodía'),
    'v180/v208: sonido por defecto, mute explícito respetado, el toque pedido reproduce');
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
assert(html.includes('<html lang="ca">') && html.includes('>v257<') &&
    swSrc.includes('transport-bcn-v257') && swSrc.includes("const VER = 'v=257'"),
    'document, versió i caché en v223 amb lang=ca');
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
assert(netSrc.includes('SobreLinea') && netSrc.includes('regGeo.registra'), 'network.js debe registrar la geometría pintada en SobreLinea');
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
assert(appSrc.includes('s.lat > 27.4') && appSrc.includes('Sin resultados para «{q}»'),
    'buscador España entera y sin-resultados honesto');
assert(appSrc.includes("Siguiente: {t} · en {m} min"),
    'Següent con hora y minutos de ESE bus, no del primero');
const capas160 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
assert(capas160.includes('CATALOGO') && capas160.includes('cl-reintenta') && !capas160.includes("'<span class=\"cl-vacio\">—</span>'"),
    'panel de líneas nunca vacío con un guion');
assert(capas160.includes('estado[m.id] = !on(m.id);') && capas160.includes('pideGeometria(m.id);'),
    'v221: toque alterna cualquier modo y al encender pide geometría');
assert(cssSrc.includes('env(safe-area-inset-right)') && cssSrc.includes('.map-fab.casa'),
    'raíl con safe-areas, casa visible');
assert(appSrc.includes('fichaTrenVivo') && appSrc.includes('<button type="button" class="lv-train'),
    'insignias En directe: botón con ficha de vehículo');
// v160 C: pantalla interior solo horizontal + trayecto activo, salida clara
assert(html.includes('id="pantallaInterior"') && appSrc.includes('function pintaInterior()'),
    'pantalla interior presente');
assert(appSrc.includes('esHorizontal()') && appSrc.includes('!activeTrip || activeTrip.arrived || interiorOculta || (!interiorManual && !esHorizontal())'),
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
assert(capas160.includes('cargaCatalogoBus') && capas160.includes("tmb-sched/lines.json"),
    'panel Bus TMB con catálogo local compilado, no depende de TMB');
assert(capas160.includes('todas.filter(n => n !== l.nombre)'),
    'seleccionar una línea la aísla (L1 no se apaga al tocarla)');
assert(appSrc.includes('function irAlLugar') && appSrc.includes('esCiudad(s)') &&
    appSrc.includes('Ver en el mapa'),
    'buscador: ciudad centra el mapa sin GPS y botón Ver en el mapa');
assert(cssSrc.includes('.leaflet-top.leaflet-left') && cssSrc.includes('max(12px, env(safe-area-inset-left))') &&
    cssSrc.includes('.dest-accion') && cssSrc.includes('.nap-aviso'),
    'controles izquierdos dentro de pantalla; aviso caducado con líneas');
const nap161 = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
assert(nap161.includes('caducado: !futura') && appSrc.includes('departures.aviso'),
    'Zaragoza: líneas caducadas declaradas con aviso, no ficha muda');
console.log('✓ v161: vehículos, panel bus, buscador-ciudad, controles y caducados');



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
console.log('✓ v164: sin mezcla de versiones, SW que se actualiza ya y reintentos');

// v165: ficha legible en móvil (destino nunca letra a letra)
const css165 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(css165.includes('.hero-quien { order: 3; flex: 1 1 100%; }') &&
    css165.includes('.hero-destino { overflow-wrap: normal;'),
    'hero en dos filas: destino entero debajo, sin partir letra a letra');
// v223: el ancho ya no se mide en vw a secas: el panel se queda ENTRE las dos
// columnas, así que descuenta la franja de filtros y el carril del raíl. Lo
// que seguimos vigilando es lo mismo: que quepa y que tenga scroll propio.
assert(css165.includes('width: min(calc(100vw - 58px - var(--carril-dreta)), 340px)') &&
    css165.includes('overscroll-behavior: contain'),
    'panel móvil con ancho sensato y scroll propio');
console.log('✓ v165: ficha de parada legible en móvil');


// v167: parada → transporte → destino en esa misma línea = directo fijado
// con OK al subir; nunca recalcular a otro transporte en ese caso.
assert(appSrc.includes('Viaje.itinerarioDirecto({') && appSrc.includes('journeyItins = [directo]') &&
    appSrc.includes('await startTrip(0);              // guiado ya, en espera de tu OK al subir'),
    'confirmaParadaBajada arranca el directo fijado, sin planificador general');
assert(!/function confirmaParadaBajada[\s\S]{0,1400}planTo\(n\.lat, n\.lon, n\.name\);\s*\}/.test(appSrc.replace('if (!directo) { planTo(n.lat, n.lon, n.name); return; }', '')),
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
const paradasSrc = fs.readFileSync(path.join(ROOT, 'paradas.js'), 'utf8');
assert(paradasSrc.includes('subway_entrance|train_station_entrance') &&
    !paradasSrc.includes("node[\"entrance\"]('"),
    'bocas Renfe: entradas ferroviarias OSM, no puertas genéricas');
console.log('✓ bocas Renfe compartidas');

// v169: vehículos en vivo visibles al abrir sin tocar nada. Bus/AMB ya no
// arrancan apagados y el estado persistido no puede apagar los modos en
// vivo ni dejar un filtro de líneas que oculte todos los vehículos.
const capasSrc = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
// v223: ya no arranca apagada ninguna RED. «altres» lo hacía por ser el
// segundo botón de bus; ahora es el único, y fuera de Catalunya es la única.
// v233: Bicing y taxi sí arrancan apagados -son 548 estaciones y 292 paradas
// que taparían el transporte-, así que no se comprueba que la lista esté
// vacía, sino lo que de verdad importa: que no haya en ella ningún modo con
// vehículos en vivo.
const apagadosSrc = (capasSrc.match(/const APAGADOS = \{([^}]*)\}/) || [, ''])[1];
Object.keys({ renfe: 1, fgc: 1, metro: 1, bus: 1, amb: 1, tram: 1, altres: 1 }).forEach(m => {
    assert(!new RegExp('\\b' + m + '\\s*:').test(apagadosSrc),
        'la red ' + m + ' no puede arrancar apagada');
});
assert(capasSrc.includes("const APAGADOS = {") &&
    capasSrc.includes("const VIVOS = { renfe: 1, fgc: 1, metro: 1, bus: 1, amb: 1, tram: 1 }") &&
    capasSrc.includes('if (VIVOS[k]) { estado[k] = true; return; }') &&
    capasSrc.includes('Object.keys(VIVOS).forEach(k => { if (ocultas[k]) ocultas[k].clear(); });'),
    'capas en vivo encendidas al abrir, sin filtro persistido');
require('child_process').execFileSync(process.execPath, [path.join(ROOT, 'tests/test_capas_arranque.js')], { stdio: 'inherit' });
console.log('✓ v169: vehículos en vivo visibles al abrir');




// v172: recapitulación y restauración del pintado original 47192e6.
// vehicles.js = Renfe/FGC GPS; estimados.js = bus TMB/metro/AMB desde
// iTransit/iMetro/AMB directo, sin relé, plazos, indicador-bucle ni
// geometría obligatoria. Solo se añadió el contador.
const est172 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const veh172 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(est172.includes('/tmb/v1/itransit/bus/parades/') &&
    est172.includes('/tmb/v1/imetro/estacions/') &&
    est172.includes('ambLiveStop') && !est172.includes('PLAZO_TOTAL') &&
    !est172.includes('pideTmb') && est172.includes('Buscando vehículos en directo'),
    'v172: estimados original restaurado con contador');
assert(veh172.includes('posicionament') || veh172.includes('dadesobertes.fgc.cat'),
    'v172: vehicles original Renfe/FGC restaurado');
console.log('✓ v172: pintado original 47192e6 restaurado');

// v174: panel de filtros sin parpadeo + trenes visibles.
const capas174 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
const veh174 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const css174 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(capas174.includes("e.detail === 'bus-error'") && capas174.includes('repintaChips') &&
    capas174.includes('cl-cerrar') && !capas174.includes('avisa(); abre(modo, boton);'),
    'v174: redlista no reabre panel con líneas, chips en el sitio, cierre claro');
assert(veh174.includes('conPlazo') && veh174.includes("zIndexOffset: v.red === 'fgc' ? 950 : 900"),
    'v174: Renfe/FGC con plazo y trenes por encima');
assert(veh174.includes('lineaFiltroFgc') && veh174.includes('conPlazo(u, 15000)') &&
    veh174.includes("fuente('FGC', () => deFgc())") && veh174.includes("'veh-icon veh-' + v.red") &&
    capas174.includes("['L8'"),
    'v174: FGC pinta al llegar, reintenta, alias R61/R5R filtran como R6/R5 y L8 en panel');
assert(!css174.includes('animation: slideUp .16s ease both;\n}') || css174.includes('touch-action: pan-y'),
    'v174: panel sin animación de reapertura');
console.log('✓ v174: filtros estables y trenes visibles');

// v175: líneas de colores visibles al abrir, sin tocar filtros.
const net175 = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
const capas175 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
assert(net175.includes("['bus', pintaBus]") && net175.includes('Promise.all(fuentes.map'),
    'v175: bus pedido desde el arranque y fuentes en paralelo');
assert(net175.includes('aplicaZoom();   // la capa, al mapa desde el primer momento'),
    'v175: capa de trazados en el mapa ya, no al final');
// v230: la misma opacidad, ahora multiplicada por el factor de zoom (lejos la
// red es contexto). Se comprueba lo mismo que antes -colores legibles, nace
// apagada si el modo lo está- más que el atenuado por zoom siga puesto.
assert(net175.includes('naceVisible ? (meta.sinTrazado ? .45 : flojo ? .88 : 1) * factorTinta(zAhora) : 0') && net175.includes('base: 4.6'),
    'v175: colores legibles, bus/AMB casi opacos y trazo grueso; v221: nace apagada si el modo lo está');
assert(net175.includes('function factorTinta(z)') && net175.includes('* factorTinta(m ? m.getZoom() : 15)'),
    'v230: la red se atenúa al alejarse y vuelve entera al acercarse');
assert(capas175.includes('tram: 1 }; // v175'),
    'v175: tram encendido al abrir como el resto');
console.log('✓ v175: líneas de colores al abrir');

// v176: panel España (NAP) compacto: opciones cortas sin truncar, título,
// cifra, interruptor con estado y ✕ que cierra de verdad.
const nap176 = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
const css176 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const capas176 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
assert(nap176.includes("T('Automática')") && !nap176.includes('Automática (la zona que miras)'),
    'v176: opción automática corta, sin truncar en el select');
assert(nap176.includes('nap-cab') && nap176.includes('data-nap-cerrar') &&
    nap176.includes('nap-cifra') && nap176.includes('nap-toggle') &&
    nap176.includes('nap-detalle') && nap176.includes('boton.hidden = true'),
    'v176: título, ✕, cifra, interruptor y detalle; precarga solo con región');
assert(capas176.includes('pintaPanel(p, () => abre(modo, boton), cierra)'),
    'v176: capas pasa su cierra al panel NAP');
assert(css176.includes('.capas-lineas.nap-caja') && css176.includes('width: min(264px') &&
    css176.includes('.nap-select') && css176.includes('min-height: 44px'),
    'v176: caja estrecha y select tocable en móvil y escritorio');
assert(appSrc.includes('"Espanya · NAP"') && appSrc.includes('"Automàtica"') &&
    appSrc.includes('"Regió sense connexió"'),
    'v176: panel en catalán por defecto');
console.log('✓ v176: panel NAP compacto y legible');

// v177: iconos de filtro 3D luminosos, selector de capa a color y trazados
// en pane propio sobre el canvas de MapLibre (no pueden quedar tapados).
const css177 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const capas177 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
const red177 = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
// v223: siete modos, no ocho: los dos botones de bus («CAT» y «ES») son uno.
assert(capas177.includes("setProperty('--modo'") && (capas177.match(/color: '#[0-9a-f]{6}'/g) || []).length >= 7,
    'v177: cada modo con su color para el icono 3D');
assert(css177.includes('.capa-btn.on') && css177.includes('radial-gradient(120% 90%') &&
    css177.includes('box-shadow:') && css177.includes('var(--modo)'),
    'v177: tesela glossy con resplandor del color del modo');
// v223: el selector de capa ya NO cambia de color según la capa (era el único
// botón del raíl que cambiaba de color al tocarlo). Lo que importa sigue
// siendo que cada capa enseñe SU dibujo, no el de otra.
assert(css177.includes('[data-capa="plano"] .capa-transporte') &&
    css177.includes('[data-capa="callejero"] .capa-callejero') &&
    css177.includes('[data-capa="satelite"] .capa-satelite'),
    'v223: el selector de capa enseña el dibujo de la capa activa');
assert(red177.includes("createPane('redPane')") && red177.includes("p.style.zIndex = '450'") &&
    red177.includes("pane: 'redPane'") && red177.includes('estado:'),
    'v177: trazados en pane propio z450 sobre MapLibre, con estado comprobable');
console.log('✓ v177: iconos 3D luminosos, capa a color y líneas sobre el fondo');

// v178: la píldora del vehículo en el mapa lleva solo la línea, sin ≈.
// La honestidad estimado/directo queda en la ficha («Posición calculada»
// / «GPS en vivo») y en el aro discontinuo de la chapa.
const css178 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(!css178.includes("content: '≈'") && !css178.includes('.veh-aprox') &&
    !css178.includes('.veh-l::after'),
    'v178: sin símbolo ≈ en la píldora del vehículo');
assert(css178.includes('.veh-est .veh-chapa { border-style: dashed; }'),
    'v178: la chapa estimada sigue distinguible sin símbolo');
assert(!estSrc.includes('≈') && !vehSrc.includes('≈'),
    'v178: ni estimados ni GPS pintan ≈ en el icono');
console.log('✓ v178: píldora solo con la línea, sin ≈');

// v179: vehículos sobre su línea, estimado coherente por tiempos.
const est179 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const veh179 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const lin179 = fs.readFileSync(path.join(ROOT, 'linea.js'), 'utf8');
const red179b = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
assert(est179.includes('function fraccionArco') && est179.includes('function uEnInstante') &&
    est179.includes('porLaVia(linea, modo, a, b, g)'),
    'v179: estimado con parada/aceleración y deslizamiento a ritmo de horario');
assert(lin179.includes('window.SobreLinea = api') &&
    red179b.includes('window.SobreLinea || window.Linea'),
    'v179: registro de geometría sin colisión con timeline (window.Linea)');
assert(veh179.includes('proyectaGPS') && veh179.includes('enArco(v.camino'),
    'v179: GPS proyectado a su vía y avance por arco, sin ocultar trenes');
console.log('✓ v179: sobre la línea, estimado coherente');

// v180: desplegable NAP usable, trazados visibles sí o sí, botones
// TMB/AMB/metro blancos con borde gris oscuro y ficha aturat primero.
const capas180 = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
const nap180 = fs.readFileSync(path.join(ROOT, 'nap.js'), 'utf8');
const red180 = fs.readFileSync(path.join(ROOT, 'network.js'), 'utf8');
const css180 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const veh180 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const est180 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
// v223: el panel de regiones cuelga ahora del botón único de bus («altres»).
assert(capas180.includes("if (abierto === 'nap') return;") &&
    capas180.includes("'pointerdown','touchstart','mousedown','click','dblclick','wheel'"),
    'v180: redlista no recrea el panel NAP ni el toque llega al mapa (select no se cierra)');
assert(nap180.includes('somhi_nap_region_elegida') &&
    nap180.includes('regionElegida = select.value') &&
    nap180.includes('select.value = regionElegida'),
    'v180: la región elegida persiste al cerrar/reabrir y recargar');
assert(red180.includes('renderRed.addTo(m)') && red180.includes("p.style.zIndex = '450'") &&
    red180.includes('cuentaTrazas() === 0') && red180.includes('rendererEnMapa') &&
    red180.includes('ZOOM_MIN = 7') && !red180.includes('intentosEspera'),
    'v180: renderer/pane/capa reafirmados, vigilante con cero trazas, sin caducidad de arranque');
assert(css180.includes('.leaflet-pane.leaflet-red-pane') &&
    css180.includes('z-index: 450 !important'),
    'v180: CSS explícito del pane de trazados sobre MapLibre');
// v223: TMB, AMB y metro ya no son la excepción blanca de la franja. El fondo
// pasa a ser neutro para TODOS -claro de día, grafito de noche- y el color lo
// pone el logo. Lo que esta prueba vigilaba (que esos tres se lean) ahora se
// cumple para los ocho, así que se comprueba el fondo común.
assert(css180.includes('linear-gradient(165deg, #f4f6f9, #dfe4ea)') &&
    css180.includes('linear-gradient(165deg, #525a66, #39404a)') &&
    !css180.includes('border: 2px solid #3d4451'),
    'v223: franja con fondo neutro igual para todos, claro de día y grafito de noche');
const fichas180 = fs.readFileSync(path.join(ROOT, 'fichas.js'), 'utf8');
assert(fichas180.indexOf("T('Parado en')") < fichas180.indexOf("T('Próximas paradas')") &&
    veh180.includes('Fichas.vehiculoHTML') && est180.includes('Fichas.vehiculoHTML'),
    'v180: aturat a X antes de próximas paradas en ficha GPS y estimada');
assert(css180.includes('.veh-pop .vp-estado') &&
    css180.includes('.veh-pop .vp-n { overflow-wrap: normal; word-break: normal; hyphens: none; }'),
    'v180: Torredembarra no se parte en dos líneas');
const par180 = fs.readFileSync(path.join(ROOT, 'paradas.js'), 'utf8');
assert(par180.includes('duplicadaRail') && par180.includes('<= 300') &&
    par180.includes('codigoEstacion') && nap180.includes('modoIconoDe') &&
    nap180.includes("'100': 1") && nap180.includes("'900': 1"),
    'v180: Altafulla general — estación NAP rail duplicada fuera, bus real queda');
assert(nap180.includes('pastillaLegible') && nap180.includes("AVE: '6C1D7A'") &&
    nap180.includes("INTERCITY: '0D47A1'") && !nap180.includes("'5B6B7B'") &&
    css180.includes('.hero-linea,.bus-line,.dep-badge'),
    'v180: pastillas Intercity/AVE/AVLO con contraste, nada gris sobre gris');
console.log('✓ v180: select NAP, líneas, botones, aturat, Altafulla, contraste, sonido');

// v181: vehículo siempre sobre su línea sin tocarlo. El antisolape ya no
// desplaza la cápsula (antes --vdx/--vdy hasta 42 px, guía --vlen/--vang
// nunca asignada, y al abrir la ficha saltaba a su sitio).
const veh181 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const css181 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(!veh181.includes("setProperty('--vdx'") && !veh181.includes("setProperty('--vdy'") &&
    veh181.includes("removeProperty('--vdx')") && veh181.includes('veh-apinado'),
    'v181: antisolape sin desplazamiento, solo compacta');
assert(css181.includes('transform: translate(-50%, calc(-100% - 11px))') &&
    !css181.includes('var(--vdx') && !css181.includes('var(--vdy') &&
    !css181.includes('var(--vlen') && !css181.includes('var(--vang'),
    'v181: cápsula anclada sobre la línea, sin variables de desplazamiento');
assert(css181.includes('.veh.veh-apinado .veh-chapa'),
    'v181: apinado compacto, punta y punto sobre la línea');
console.log('✓ v181: vehículos sobre su línea sin tocar, sin salto al abrir ficha');

// v182: ningún vehículo fantasma. El L1 semitransparente de la captura
// venía de .veh-off (opacity .28) al abrir una parada de otra línea, y
// el estimado además aclaraba su píldora mezclando el color con blanco.
const css182 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const est182 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const veh182 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(css182.includes('.veh-icon, .veh, .veh-off, .veh-obsoleto, .veh.veh-apinado') &&
    css182.includes('opacity: 1 !important; filter: none !important;'),
    'v182: vehículos opacos en todo estado (off/obsoleto/apinado)');
assert(!css182.includes('.veh-off { opacity: .28') &&
    !css182.includes('.veh-obsoleto { opacity: .5') &&
    !css182.includes('filter: saturate(.3)') &&
    !css182.includes('filter: grayscale(.75)'),
    'v182: fuera atenuación y desaturación de vehículos');
assert(css182.includes('.veh-est .veh-l { background: var(--c); }') &&
    !css182.includes('color-mix(in srgb, var(--c) 88%, #fff)'),
    'v182: píldora estimada con color entero, sin aclarar');
assert(est182.includes("el.classList.remove('veh-off')") &&
    veh182.includes("el.classList.remove('veh-off')") &&
    !est182.includes("classList.toggle('veh-off'") &&
    !veh182.includes("classList.toggle('veh-off'"),
    'v182: destaca() ya no atenúa vehículos de otras líneas');
console.log('✓ v182: vehículos siempre opacos y legibles, sin fantasmas');

// v183: al confirmar el trayecto directo (OK al subir), el menú de la
// derecha se cierra y no tapa la guía ni el mapa (foto v180 de Josep:
// la ficha L3 seguía abierta sobre el guiado). confirmaParadaBajada cierra el
// panel al instante y startTrip lo vuelve a cerrar antes de enseñar la
// guía; body.en-viaje lo mantiene oculto salvo reapertura intencionada.
assert(appSrc.includes('function cierraPanelDerecho()') &&
    appSrc.includes('cierraFicha();') &&
    appSrc.includes('closeLineSheet();') &&
    appSrc.includes("document.getElementById('journeySection').style.display = 'none';") &&
    appSrc.includes('window.Sheet.repasa()'),
    'v183: cierraPanelDerecho cierra ficha, recorrido, buscador y rutas');
assert(/function confirmaParadaBajada[\s\S]{0,1600}cierraPanelDerecho\(\);[\s\S]{0,500}await startTrip\(0\);/.test(appSrc),
    'v183/v222: confirmaParadaBajada cierra el panel derecho antes de arrancar el guiado');
assert(/cierraPanelDerecho\(\);\s*\n\s*document\.body\.classList\.add\('en-viaje'\);\s*\n\s*document\.getElementById\('tripPanel'\)\.style\.display = 'block';/.test(appSrc),
    'v183: startTrip cierra el panel y marca en-viaje antes de enseñar la guía');
assert(appSrc.includes("document.body.classList.remove('en-viaje')"),
    'v183: Finalizar quita en-viaje y el panel vuelve a estar disponible');
assert(appSrc.includes("seccion.classList.contains('on')") &&
    appSrc.includes("resultados.innerHTML = ''"),
    'v183: cierraFicha cierra también con la sección abierta y vacía llegadas');
const css183 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(css183.includes('body.en-viaje:not(.buscando) .bottom-sheet:not(:has(.stop-section.on))') &&
    css183.includes('visibility: hidden !important;') &&
    css183.includes('body.en-viaje #tripPanel { z-index: 1300; }'),
    'v183: en guiado el panel derecho no tapa la guía ni el mapa');
console.log('✓ v183: panel derecho cerrado al iniciar el trayecto directo');

// v184: ficha de vehículo rediseñada (foto R16 de Josep): de qué parada salió
// y cuántos minutos y segundos quedan hasta la siguiente, cuenta atrás viva.
// v230: la HORA de salida se quitó -no la pedía nadie y media vez era
// «aprox.»-, así que ahora se comprueba que NO esté.
assert.strictEqual(Fichas.cuentaLargaTexto(100000, 100000 - 272000), '4 min 32 s');
assert.strictEqual(Fichas.cuentaLargaTexto(100000, 100000 - 38000), '38 s');
assert.strictEqual(Fichas.cuentaLargaTexto(100000, 100000), 'Llegando');
const ficha184 = Fichas.vehiculoHTML({
    linea: 'R16', destino: 'Barcelona Estació De França', color: '#a6192e',
    tinta: '#fff', sobre: '#a6192e', estadoTipo: 'gps',
    salioDe: 'Altafulla-Tamarit', salioEn: Date.now() - 180000, salioAprox: true,
    siguiente: 'Torredembarra', llegaEn: Date.now() + 272000,
    proximas: [{ nombre: 'Sant Vicenç de Calders', en: Date.now() + 900000 }],
    chips: [{ texto: 'en hora', clase: 'vp-chip-ok' }]
});
assert(ficha184.includes('vp-cab') && ficha184.includes('vp-destino') &&
    ficha184.includes('Salió de') && ficha184.includes('Altafulla-Tamarit'),
    'v184: la ficha dice de qué parada salió');
assert(!ficha184.includes('aprox. ') && !/\d{2}:\d{2}:\d{2}/.test(ficha184),
    'v230: sin hora de salida en la ficha: solo la parada');
assert(ficha184.includes('Siguiente parada') && ficha184.includes('Torredembarra') &&
    ficha184.includes('data-ficha-cuenta-larga') && ficha184.includes('4 min 3') &&
    ficha184.includes('data-ficha-progreso') && ficha184.includes('vp-prox-lista'),
    'v184: siguiente parada con cuenta atrás viva min/s y progreso del tramo');
const veh184 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
const est184 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
assert(veh184.includes('function registraSalida') && veh184.includes('aprox: atras > 6000') &&
    veh184.includes('aprox: true') && veh184.includes('Fichas.vehiculoHTML'),
    'v184: trenes GPS registran salida observada o estimada marcada aprox.');
assert(est184.includes('v.salioEn') && est184.includes('v.llegaEn') &&
    est184.includes('Fichas.vehiculoHTML'),
    'v184: estimados con salida/llegada del tramo y misma ficha');
const css184 = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
assert(css184.includes('.veh-pop .vp-tramo') && css184.includes('.veh-pop .vp-cuenta') &&
    css184.includes('.veh-pop .vp-progreso'),
    'v184: ficha bonita y legible, tramo y cuenta atrás en grande');
// v184: iconos metro/TMB/AMB con borde gris clarito y más 3D (foto Josep)
assert(css184.includes('border: 1.5px solid #c3cad4') &&
    css184.includes('inset 0 1.5px 0 #ffffff') &&
    css184.includes('0 2px 0 #d5dbe3'),
    'v184: borde gris claro plateado y volumen 3D en metro/TMB/AMB');
console.log('✓ v184: ficha con salida y cuenta atrás viva; iconos gris claro 3D');

// v186: identidad y posición estables entre zooms (3 juntos, zoom-in y
// uno desaparecía o se movía muchos metros).
const est185 = fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8');
const veh185 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(est185.includes('function reparte') && est185.includes('desde el centro hacia fuera'),
    'v186: sondas estables desde el centro');
assert(est185.includes('function esDuplicado') && !est185.includes('<= 1150') && !est185.includes('const sustituido'),
    'v186: dedupe estrecho y sin borrado instantáneo');
assert(est185.includes('function claveEstable') && !est185.includes('seqAuto++'),
    'v186: identidad determinista por salida estimada');
assert(est185.includes('function limitaCorreccion') && est185.includes('ultimaZona.contains') &&
    veh185.includes('ultimaZona.contains'),
    'v186: corrección acotada y zoom-in sin re-preguntar');
console.log('✓ v185: identidad y posición estables entre zooms');

// v186: ruta Altafulla → Diagonal 335 y ficha coherente (foto R14).
const app186 = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
assert(app186.includes('pieDestino: 2000') && app186.includes('sinTransporte || largo'),
    'v186: estación destino Renfe a 2 km y fuentes Renfe en viajes largos');
console.log('✓ v186: ruta a casa con tren y ficha coherente');

// v188: móvil curioso y cuidado (foto v185): ficha dentro de pantalla,
// sin solapes y bloques de iconos más pequeños con la misma calidad.
const fichas212 = fs.readFileSync(path.join(ROOT, 'fichas.js'), 'utf8');
assert(fichas212.includes('autoPan: true') && fichas212.includes('keepInView: true') &&
    fichas212.includes('autoPanPaddingTopLeft: [54, 82]') &&
    veh185.includes('enganchaVehiculo') && est185.includes('enganchaVehiculo'),
    'v212: escritorio popup con autoPan, móvil bottom sheet');
assert(cssSrc.includes('width: min(300px, calc(100vw - 116px))') &&
    cssSrc.includes('.veh-pop .ficha-estado { order: 3;') &&
    cssSrc.includes('max-height: calc(100dvh - 150px)'),
    'v188: ficha contenida, cabecera en dos filas y alto acotado');
// v223: el raíl ya no se coloca botón a botón ni mide 42 px: es UNA columna
// de discos. Lo que seguimos vigilando es lo mismo de la v188, que en pantalla
// pequeña los bloques de iconos no se coman el mapa.
// v233: la medida exacta ya no se clava, porque lo que importa no es que
// sean 36x32 sino que sean CUADRADOS, que no pasen de 44 de alto (si no se
// comen el mapa) y que el anagrama de dentro aproveche el botón: medían
// 36x44 con el logo a 21px y más de la mitad era aire.
// La que manda es la ÚLTIMA declaración del fichero, no la primera: hay
// varias y la de abajo pisa a las de arriba.
const capaTodas = [...cssSrc.matchAll(/\.capa-btn \{ width: (\d+)px; height: (\d+)px;/g)];
assert(capaTodas.length, 'v233: .capa-btn tiene que declarar ancho y alto');
const capaBtn = capaTodas[capaTodas.length - 1];
assert(+capaBtn[1] === +capaBtn[2], 'v233: los botones de capa son cuadrados');
assert(+capaBtn[2] <= 44, 'v233: no más de 44px de alto, que se comen el mapa');
const capaMk = cssSrc.match(/\.capa-btn \.mk \{ width: (\d+)px/g) || [];
const mayorMk = Math.max(...capaMk.map(x => +x.match(/(\d+)px/)[1]));
assert(mayorMk >= +capaBtn[1] * 0.6,
    'v233: el anagrama tiene que llenar el botón, no perderse en medio');
assert(cssSrc.includes('.capa-btn { min-height: 0; }'),
    'v233: el mínimo global de 44px no puede volver a estirar estos botones');
assert(cssSrc.includes('.map-fab { width: 40px; height: 40px; }'),
    'v188/v223: bloques de iconos más pequeños en pantalla baja');
console.log('✓ v188: ficha contenida y bloques de iconos compactos');

// v188: aturat solo cuando realmente parado (foto v185) e intro con el
// título encima del logo, sin líneas cruzándolo.
const veh188 = fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8');
assert(veh188.includes('function estaParado') && veh188.includes('DESLIZA_PARADO'),
    'v188: parada con evidencia GPS/velocidad, icono que llega ya');
// v224: la clase pasó a img-marca. El distintivo del dónut busca
// img[class*="donut"] y se enganchaba a esta imagen del arranque, que
// desaparece con la intro; el gancho ahora es #logo-donut en la cabecera.
assert(html.indexOf('class="splash-name"') < html.indexOf('class="img-marca"') &&
    cssSrc.includes('top: calc(50% + 42px)'),
    'v188: título de intro encima del logo, líneas convergiendo en el dónut');
console.log('✓ v188: aturat coherente e intro sin título tapado');

// v189: «Mostra la ruta a casa» cierra el panel de casa y se ve la ruta.
assert(appSrc.includes('function ocultaHomeCard') && appSrc.includes('homeCardSeq'),
    'v189: cerrar casa oculta la tarjeta e invalida cálculos en vuelo');
console.log('✓ v189: mostrar ruta cierra casa');

// --- v233: Bicing y paradas de taxi -------------------------------------
// Dos capas nuevas que NO son transporte de línea. Lo que se vigila aquí es
// de dónde sale cada dato, que es lo que las distingue: el Bicing se pregunta
// en vivo (cuántas bicis hay cambia cada minuto) y el taxi se compila (dónde
// está una parada no cambia, y el fichero del Ayuntamiento son 3,8 MB).
const bicingSrc = fs.readFileSync(path.join(ROOT, 'bicing.js'), 'utf8');
const taxiSrc = fs.readFileSync(path.join(ROOT, 'taxi.js'), 'utf8');
assert(bicingSrc.includes('gbfs/v2/en/station_information') &&
    bicingSrc.includes('gbfs/v2/en/station_status'),
    'v233: el Bicing sale del GBFS en vivo');
assert(!/lat:\s*41\.\d{3}/.test(bicingSrc),
    'v233: ninguna estación de Bicing escrita a mano en el código');
assert(bicingSrc.includes("/electric/i.test(v.propulsion_type"),
    'v233: cuál es eléctrica lo dice el feed, no una lista nuestra');
assert(taxiSrc.includes("'taxi-parades.json'"),
    'v233: el taxi lee el fichero compilado');
assert(/no se sabe cuántos taxis hay ahora/.test(taxiSrc),
    'v233: la ficha del taxi dice lo que NO se sabe, en vez de inventarlo');

// Las dos, con botón de solo encender y apagar: no tienen líneas que elegir.
['bicing', 'taxi'].forEach(m => {
    assert(new RegExp("id: '" + m + "'[^}]*sinLineas: true").test(capasSrc),
        'v233: ' + m + ' no abre panel de líneas');
    assert(html.includes('./' + m + '.js?v='), 'v233: ' + m + '.js cargado en index.html');
    assert(swSrc.includes("'" + m + ".js'"), 'v233: ' + m + '.js en la caché del service worker');
});
assert(capasSrc.includes('const APAGADOS = { bicing: 1, taxi: 1 };'),
    'v233: las dos arrancan apagadas, que si no tapan el transporte');
assert(swSrc.includes("'taxi-parades.json'"),
    'v233: las paradas de taxi, en la caché: sin red también se ven');

// El fichero compilado: que esté, que tenga las paradas y que caigan dentro
// de Barcelona (un par de coordenadas del revés las manda al mar).
const taxiJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'taxi-parades.json'), 'utf8'));
assert(Array.isArray(taxiJson.p) && taxiJson.p.length >= 250,
    'v233: el fichero de taxi trae las ~293 paradas');
const fueraBcn = taxiJson.p.filter(x => !(x[1] >= 41.3 && x[1] <= 41.5 && x[2] >= 2.0 && x[2] <= 2.3));
assert(fueraBcn.length === 0, 'v233: ninguna parada de taxi fuera de Barcelona');
assert(taxiJson.p.every(x => x[0] && !/parada de taxi/i.test(x[0])),
    'v233: el nombre es la dirección, sin repetir «parada de taxi» 292 veces');

// Y que se actualice solo, como el resto de ficheros compilados.
assert(fs.existsSync(path.join(ROOT, '.github/workflows/taxi.yml')) &&
    fs.readFileSync(path.join(ROOT, '.github/workflows/taxi.yml'), 'utf8').includes('schedule:'),
    'v233: las paradas de taxi tienen su cron, no se quedan congeladas');
console.log('✓ v233: Bicing en vivo y paradas de taxi');

// --- v234: una sola pregunta de «¿dónde bajas?» --------------------------
// Desplegar el recorrido de una salida abría DOS listas de las mismas
// paradas a la vez: la del recorrido y, encima, la pantalla de «¿dónde
// bajas?» tapándola junto con el mapa recién dibujado. Ahora esa pantalla
// se prepara callada y contestan las paradas del recorrido, que tienen que
// hacer lo MISMO que hacía ella (fijar el viaje a ese vehículo, enfocarlo
// y abrir su ficha), no la mitad.
assert(appSrc.includes('function abreDondeBajas({ info, nodes, sube }, callada)') &&
    /nodes, sube: iSube\s*\n\s*\}, true\);/.test(appSrc),
    'v234: desde el recorrido desplegado, la pantalla se prepara callada');
assert(/if \(cogerSel && cogerSel\.nodes === it\.nodes && i > cogerSel\.sube\) \{\s*\n\s*eligeDestinoCoger\(i, yaSubido\);/.test(appSrc)
    && appSrc.includes('abreConfirmacionEmbarque({'),
    'v234+graves: tras confirmar, una parada del recorrido entra por el camino completo');
assert(appSrc.includes("class=\"itin-pie\"") && appSrc.includes('marcaYaDentro()'),
    'v234: «ya voy dentro» no se pierde al quitar la pantalla');
assert(appSrc.includes("document.querySelectorAll('.coger-dentro').forEach"),
    'v234: se marca esté donde esté el botón');
// La cuenta hasta tu parada, cuando la salida no trae hora: se la pregunta
// al propio vehículo en vez de quedarse sin enseñarla.
assert(/fuente\.etaEnParada/.test(appSrc) &&
    fs.readFileSync(path.join(ROOT, 'estimados.js'), 'utf8').includes('function etaEnParada') &&
    fs.readFileSync(path.join(ROOT, 'vehicles.js'), 'utf8').includes('function etaEnParada'),
    'v234: la hora a tu parada se le pide al vehículo si la salida no la trae');

// La estrella del buscador: lista las favoritas en la MISMA lista que los
// resultados, y no duplica el id de la ★ que guarda una parada.
assert(html.includes('id="favsBtn"') && (html.match(/id="favBtn"/g) || []).length === 1,
    'v234: la estrella del buscador no pisa el id de la ★ de guardar');
assert(appSrc.includes('function muestraFavoritos()') &&
    appSrc.includes("showToast(t('Aún no tienes favoritas: abre una parada y toca su ★'))"),
    'v234: sin favoritas, la estrella dice cómo se guardan');
console.log('✓ v234: una sola lista de bajada y estrella de favoritas');

// --- v236: el buscador de «on vas» ---------------------------------------
// Tres fallos reales, medidos con consultas de verdad:
//   «sagrada famila» (una letra de menos)  -> 0 resultados
//   «Carrer de Mallorca 401»               -> la fila decía «Carrer de Mallorca»
//   «Gran Vía 1» con el mapa en Madrid     -> un estanco de Salamanca
assert(appSrc.includes('function coincideBusca(') && appSrc.includes('function pareceA(') &&
    appSrc.includes('function distanciaCorta('),
    'v236: el buscador tolera erratas y el orden de las palabras');
assert(/if \(!out\.length\) \{ tolerante = true; await barre\(\); \}/.test(appSrc),
    'v236: la pasada con erratas solo se hace si la exacta no dio nada');
assert(appSrc.includes("buscada.length >= 7 ? 2 : 1"),
    'v236: una letra a partir de cuatro, dos a partir de siete; más convierte Sants en Santa');
// Las direcciones, del callejero oficial de TODA España (IGN), no de un
// servicio que va bien en una ciudad y mal en otra.
assert(appSrc.includes("cartociudad.es/geocoder/api/geocoder/candidates") &&
    appSrc.includes("cartociudad.es/geocoder/api/geocoder/reverseGeocode"),
    'v236: direcciones del IGN, que cubre toda España igual');
assert(appSrc.includes("map.on('moveend', () => { try { municipioDelCentro(); } catch {} });"),
    'v236: el municipio se pregunta al mover el mapa, no al escribir');
assert(appSrc.includes('const exacto = x => (nPedido != null && x.portal === nPedido ? 0 : 1);'),
    'v236: el portal que has escrito va antes que el de al lado');
assert(appSrc.includes('const conNumero = p.street && p.housenumber'),
    'v236: la fila enseña el número de portal');
assert(appSrc.includes('function mezclaSitios(') && appSrc.includes('const esDireccion = /\\d/.test(q);'),
    'v236: con número mandan las calles; sin número, los sitios con nombre');
assert(appSrc.includes('getDistance(a.lat, a.lon, b.lat, b.lon) > 35'),
    'v236: el mismo portal de dos fuentes no sale dos veces');
console.log('✓ v236: buscador con erratas, portal exacto y toda España');

// --- v237: ninguna variable de color inventada -----------------------------
// En v229 y v232 se usó var(--text-dim), que no existe en ninguna parte.
// Una variable sin definir no es un aviso: el navegador tira la línea
// entera, así que esos subtítulos salían con el color del padre, a todo
// trapo, y en modo oscuro a saber. Se comprueban TODAS de una vez.
{
    const cssSrc = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
    // Las definiciones no están solo en el CSS: hay variables que pone cada
    // módulo en el propio elemento, como el --bc del marcador del Bicing,
    // que lleva el color según cuántas bicis quedan. Se miran todas.
    const fuentes = ['styles.css', 'index.html']
        .concat(fs.readdirSync(ROOT).filter(f => f.endsWith('.js')))
        .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    const definidas = new Set();
    for (const m of fuentes.matchAll(/(--[a-z0-9-]+)\s*:/gi)) definidas.add(m[1]);
    const huerfanas = new Set();
    for (const m of cssSrc.matchAll(/var\((--[a-z0-9-]+)\s*(,)?/gi)) {
        if (!m[2] && !definidas.has(m[1])) huerfanas.add(m[1]);   // sin valor de respaldo
    }
    assert.deepStrictEqual([...huerfanas], [],
        'v237: variables usadas en styles.css que no están definidas en ningún sitio: ' + [...huerfanas].join(', '));
}

// --- v237: el relé no se deja engañar con una IPv6 -------------------------
// url.hostname conserva los corchetes, así que «http://[::1]/» llegaba al
// filtro como «[::1]» y no coincidía con nada: pasaban ::1, fd00::1 y la
// IPv4 disfrazada ::ffff:127.0.0.1.
{
    const relaySrc = fs.readFileSync(path.join(ROOT, 'relay/worker.js'), 'utf8');
    const esUrlPublica = new Function('return ' + relaySrc.match(/function esUrlPublica[\s\S]*?\n\}/)[0])();
    for (const u of ['http://[::1]/x', 'http://[fd00::1]/x', 'http://[::ffff:127.0.0.1]/x',
                     'http://[0:0:0:0:0:0:0:1]/x', 'http://127.0.0.1/x', 'http://10.0.0.5/x',
                     'http://169.254.169.254/latest/meta-data/', 'http://localhost:8080/x']) {
        assert.strictEqual(esUrlPublica(new URL(u)), false, 'v237: el relé debe rechazar ' + u);
    }
    for (const u of ['https://nap.transportes.gob.es/x', 'https://api.tmb.cat/x']) {
        assert.strictEqual(esUrlPublica(new URL(u)), true, 'v237: el relé debe aceptar ' + u);
    }
}
console.log('✓ v237: sin variables de color inventadas y el relé cierra la puerta a las IPv6');

// --- v237: los datos nuevos llegan a publicarse ---------------------------
// GitHub no dispara workflows con pushes hechos con su propio token, para
// que nadie monte un bucle. Consecuencia real: los nueve workflows que
// compilan datos commiteaban horarios nuevos en main y la web NO se
// republicaba. Comprobado en el historial: el commit del TRAM del bot no
// tenía despliegue de Pages; todos los commits humanos sí. Los horarios
// solo salían cuando alguien subía otra cosa a mano.
{
    const dirW = path.join(ROOT, '.github', 'workflows');
    const sinPedirlo = [];
    for (const f of fs.readdirSync(dirW).filter(x => x.endsWith('.yml'))) {
        const w = fs.readFileSync(path.join(dirW, f), 'utf8');
        if (!/git commit -m/.test(w)) continue;              // no toca el repo
        const pide = /actions\/workflows\/pages\.yml\/dispatches/.test(w)
                  || /gh workflow run pages\.yml/.test(w);
        if (!pide) sinPedirlo.push(f);
    }
    assert.deepStrictEqual(sinPedirlo, [],
        'v237: estos workflows commitean datos pero no piden publicar la web: ' + sinPedirlo.join(', '));
}
console.log('✓ v237: todo workflow que commitea datos pide publicar la web');

// --- v238: la ficha del Bicing no se cierra sola --------------------------
// pinta() borraba la capa entera y la rehacía; con refresca() cada 60 s, la
// ficha que estabas leyendo se cerraba en la cara. Reabrirla después no
// vale: Leaflet se queda con la ficha huérfana del marcador destruido y al
// abrir la siguiente revienta por dentro. Se actualizan los marcadores.
for (const f of ['bicing.js', 'taxi.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(src.includes('const pines = new Map()'), `v238: ${f} debe reutilizar sus marcadores`);
    assert(!/function pinta\(\) \{\n[^}]*?capa\.clearLayers\(\);/.test(src),
        `v238: ${f} no puede empezar pinta() borrando la capa entera`);
    assert(/m\.getPopup\(\) && m\.getPopup\(\)\.isOpen\(\)/.test(src),
        `v238: ${f} debe conservar el marcador cuya ficha está abierta`);
}
console.log('✓ v238: Bicing y taxi conservan la ficha abierta');

// --- v239: window.map podía ser el <div id="map"> -------------------------
// El navegador publica cada elemento con id como variable global. Los
// módulos preguntaban «¿hay mapa ya?», recibían el DIV, pasaban el «existe»
// y reventaban al llamarle addControl/on/getZoom. En producción (v238) eso
// dejaba la pantalla a medias: sin menú de capas, sin vehículos en vivo y
// con las paradas apareciendo y desapareciendo. Y según el módulo, o
// reintentaba el error cada 400 ms para siempre, o se moría en silencio.
{
    const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const iMap = htmlSrc.indexOf('window.map = null');
    assert(iMap > 0, 'v239: index.html debe tapar el window.map del div');
    assert(iMap < htmlSrc.indexOf('<script src="app.js'),
        'v239: taparlo DESPUÉS de cargar los módulos no sirve de nada');

    const conMapa = ['capas.js', 'encuadre.js', 'estimados.js', 'network.js',
                     'paradas.js', 'vehicles.js', 'bicing.js', 'taxi.js'];
    for (const f of conMapa) {
        const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
        const crudo = /window\.map \|\| \(typeof map/.test(src);
        const comprobado = /typeof (m|bruto)\.getZoom === 'function'/.test(src)
                        || /typeof m\.getZoom === 'function'/.test(src);
        assert(!crudo || comprobado,
            `v239: ${f} coge window.map sin comprobar que sepa hacer de mapa`);
    }

    // Y los bucles de espera: con tope, y el clearInterval después de
    // arrancar, no antes. Clavado el patrón, un fallo al arrancar deja la
    // capa muerta sin decir nada.
    for (const f of ['capas.js', 'estimados.js', 'vehicles.js', 'paradas.js',
                     'network.js', 'encuadre.js']) {
        const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
        const i = src.indexOf('const espera = setInterval');
        assert(i > 0, `v239: ${f} debe esperar al mapa`);
        const bucle = src.slice(i, i + 900);
        assert(/> 150/.test(bucle), `v239: ${f} debe dejar de esperar en algún momento`);
        assert(/try \{/.test(bucle) && /catch/.test(bucle),
            `v239: ${f} no puede tragarse ni repetir eternamente un fallo de arranque`);
    }
}
console.log('✓ v239: ningún módulo confunde el div del mapa con el mapa');

// --- v240: el radar de carga en el botón de capa --------------------------
// Al tocar un filtro, el dato puede tardar (geometría de buses, celdas del
// NAP, bicis libres) y un botón que no responde parece un botón roto. El
// radar dura lo que dura la petición de verdad: no es un temporizador.
{
    const capasSrc = fs.readFileSync(path.join(ROOT, 'capas.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
    assert(/cargando\(modo, tarea\)/.test(capasSrc) && /ocupado\(modo, si\)/.test(capasSrc),
        'v240: Capas debe ofrecer cargando(modo, promesa) y ocupado(modo, bool)');
    assert(/sueltas\[modo\]\.push\(ocupa\(modo\)\)/.test(capasSrc),
        'v240: las sueltas van en pila; con un solo hueco el radar se queda girando');
    assert(/TOPE_RADAR/.test(capasSrc),
        'v240: un radar girando para siempre dice lo contrario de lo que debe');
    assert(/\.capa-btn\.cargando::before/.test(cssSrc) && /capa-radar/.test(cssSrc),
        'v240: el barrido va en ::before, que ::after ya es el punto de encendida');
    assert(/prefers-reduced-motion[\s\S]{0,400}capa-late/.test(cssSrc),
        'v240: sin animaciones, late en vez de girar');
    assert(/\.capa-btn > \* \{ position: relative; z-index: 1; \}/.test(cssSrc),
        'v240: el logo por encima del barrido, que para eso está');
    // Y que el radar salga de cargas reales, no de adornos
    for (const [f, quien] of [['paradas.js', 'nap'], ['network.js', 'altres'], ['bicing.js', 'bicing'], ['taxi.js', 'taxi']]) {
        const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
        // Da igual si se llama por Capas o por un alias: lo que importa es
        // que la carga real encienda el radar de esa capa.
        assert(new RegExp(`\\.(cargando|ocupado)\\('${quien}'`).test(src),
            `v240: ${f} debe encender el radar de ${quien} con su carga real`);
    }
}
console.log('✓ v240: el botón de capa dice cuándo está trayendo datos');

// --- v240: la app no carga por encima de la intro -------------------------
// La intro dura un segundo y medio y es lo primero que se ve. Si la app
// arranca a la vez, la animación da tirones y la firma sonora se corta.
{
    const introSrc = fs.readFileSync(path.join(ROOT, 'intro.js'), 'utf8');
    assert(/function viaLibre\(\)/.test(introSrc) && /dispatchEvent\(new CustomEvent\('introfuera'\)\)/.test(introSrc),
        'v240: la intro debe avisar de que se ha ido');
    // Y por TODOS los caminos, o la app se queda esperando un aviso que no llega
    assert((introSrc.match(/viaLibre\(\);/g) || []).length >= 3,
        'v240: sin intro, ya vista, y al cerrarse: los tres caminos avisan');

    assert(/window\.addEventListener\('introfuera', sueltaElMapa/.test(appSrc),
        'v240: window.map se suelta cuando la intro se va');
    assert(/setTimeout\(sueltaElMapa, 5000\)/.test(appSrc),
        'v240: red de seguridad; si el aviso no llega, la app arranca igual');
    assert(/conLaIntroFuera\(\(\) => searchGPS\(false\)\)/.test(appSrc),
        'v240: el GPS tampoco se pide encima de la intro');

    // Una sola puerta al mapa: el atajo por la variable global se saltaba
    // el portero, porque app.js declara map en el ámbito del script.
    for (const f of ['capas.js', 'encuadre.js', 'estimados.js', 'network.js',
                     'paradas.js', 'vehicles.js', 'bicing.js', 'taxi.js']) {
        const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
        assert(!/typeof map !== 'undefined' \? map : null/.test(src),
            `v240: ${f} entra por window.map y solo por ahí`);
    }
}
console.log('✓ v240: la intro se ve y se oye antes de que la app cargue nada');
