// v190: conexión honesta, buscador con flechas, instalador accesible,
// preconexiones y CI sin bloques duplicados.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const assert = (c, m) => { if (!c) { console.error('❌ ' + m); process.exit(1); } };

const html = rd('index.html'), app = rd('app.js'), css = rd('styles.css');
const net = rd('network.js'), ci = rd('.github/workflows/ci.yml');

// Versión coherente
assert(html.includes('>v278<') && html.includes('styles.css?v=278') && html.includes('app.js?v=278'),
    'v201 en HTML y assets');
assert(rd('sw.js').includes('transport-bcn-v278') && rd('intro.js').includes('somhi_intro_v278'),
    'v201 en SW e intro');

// Conexión: pastilla, eventos y refresco al volver la red
assert(html.includes('id="offlinePill"') && html.includes('aria-live="polite"'),
    'pastilla de conexión accesible');
assert(app.includes("addEventListener('offline'") && app.includes("addEventListener('online'"),
    'escucha offline/online');
assert(app.includes('Sin conexión: se muestran los horarios guardados')
    && app.includes('Sense connexió') && app.includes('Offline: showing saved timetables'),
    'aviso sin conexión en ca/es/en');
assert(/online[\s\S]{0,400}Estimados\.refresca/.test(app)
    && /online[\s\S]{0,500}Vehiculos\.refresca/.test(app),
    'al volver la red se refresca lo vivo');
assert(css.includes('.offline-pill') && css.includes('safe-area-inset-bottom'),
    'pastilla contenida con safe-areas');

// Buscador: combobox con flechas y Enter sobre la elegida
assert(html.includes('role="combobox"') && html.includes('aria-controls="destSuggestions"')
    && html.includes('role="listbox"'), 'buscador combobox/listbox');
assert(app.includes("'ArrowDown'") && app.includes("'ArrowUp'")
    && app.includes('aria-activedescendant') && app.includes('sugSel >= 0 ? sugSel : 0'),
    'flechas eligen y Enter confirma la elegida');
assert(css.includes('.dest-suggestion.sel'), 'sugerencia elegida resaltada');

// Instalador: sin botón dentro de botón; cerrar es botón real
assert(!/<button[^>]*id="installFab"/.test(html), 'installFab ya no es botón contenedor');
assert(html.includes('class="install-main"') && /<button type="button" class="install-tanca"/.test(html),
    'instalar y cerrar son botones reales');

// Rendimiento y tacto
assert(html.includes('rel="preconnect" href="https://unpkg.com"')
    && html.includes('tiles.openfreemap.org') && html.includes('workers.dev'),
    'preconexión a orígenes críticos');
assert(css.includes('touch-action: manipulation'), 'sin retardo de doble toque');
assert(net.includes('if (document.hidden) return;   // v190'),
    'vigilante de líneas quieto en segundo plano');
assert(css.includes('prefers-contrast: more') && css.includes('forced-colors: active'),
    'contraste y colores forzados cuidados');

// CI: sin el bloque duplicado mal indentado y con los tests que faltaban
assert((ci.match(/Sintaxis de los scripts de datos/g) || []).length === 1,
    'CI sin pasos duplicados');
assert(!/^ {10}node tests/m.test(ci.replace(/^ {10}node tests\/test_\w+\.js$/gm, '')),
    'CI sin líneas huérfanas');
assert(require('./ci_ejecuta')(ci, 'test_nap_cliente.js') && require('./ci_ejecuta')(ci, 'test_capas_arranque.js')
    && require('./ci_ejecuta')(ci, 'test_v190.js'), 'CI ejecuta nap_cliente, capas y v190');

console.log('✓ v190: conexión honesta, flechas en buscador, instalador accesible, CI reparado');
