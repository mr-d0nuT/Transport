'use strict';
// v196: NAP fuera de git, gratis y sin método de pago. Invariantes de
// los workflows: nadie commitea nap/, Pages verifica el asset de la
// Release y el fallback al repo solo existe en la transición.
const fs = require('fs');
const assert = require('assert');
const leer = p => fs.readFileSync(p, 'utf8');

const nap = leer('.github/workflows/nap.yml');
assert(!/git add[^\n]*\bnap\b/.test(nap), 'nap.yml no commitea nap/');
assert(!/git push/.test(nap), 'nap.yml no empuja commits');
assert(nap.includes('validate_nap.py'), 'validación con umbrales intacta');
assert(nap.indexOf('validate_nap.py') < nap.indexOf('nap_release.py pack'),
    'solo se empaqueta tras validar');
assert(nap.includes('gh release upload nap-data'), 'publica en la Release');
assert(nap.includes('nap-data-current.json') || nap.includes('/tmp/nap-release/*'),
    'puntero current publicado');
assert(nap.includes('retention-days: 90'), 'artefacto de respaldo 90 días');
assert(nap.includes('gh workflow run pages.yml'), 'republica la web');
assert(nap.includes('head -n -4'), 'poda a las 4 últimas versiones');

const pages = leer('.github/workflows/pages.yml');
assert(pages.includes('gh release download nap-data'), 'Pages descarga la Release');
assert(pages.includes('nap_release.py verify'), 'Pages verifica SHA-256');
assert(pages.includes('nap_release.py unpack'), 'Pages desempaqueta en el sitio');
assert(pages.includes('upload-pages-artifact') && pages.includes('deploy-pages'),
    'despliegue Pages por Actions');
assert(pages.includes('pages: write') && pages.includes('id-token: write'),
    'permisos mínimos de Pages');
assert(pages.includes('branches: [main]') && pages.includes('workflow_dispatch'),
    'push a main y manual');
assert(pages.includes('950_000_000'), 'guardia de tamaño <1 GB de Pages');
// Fallback de transición solo si la Release aún no existe; si existe y
// está corrupta, verify corta el despliegue (sin fallback silencioso).
assert(pages.includes('Aún no existe la Release nap-data'), 'fallback de transición declarado');
assert(pages.indexOf('nap_release.py verify') < pages.indexOf('Montar el sitio'),
    'verifica antes de montar');

const catalogo = leer('.github/workflows/nap-catalog.yml');
assert(!/git push/.test(catalogo), 'el catálogo ya no se commitea');
assert(catalogo.includes('upload-artifact'), 'catálogo como artefacto');

const gitignore = leer('.gitignore');
assert(/^\/nap\/$/m.test(gitignore), 'nap/ ignorado tras la transición');
assert(/^\/_site\/$/m.test(gitignore), '_site ignorado');

const html = leer('index.html'), sw = leer('sw.js'), intro = leer('intro.js');
assert(html.includes('>v199<') && html.includes('?v=199'), 'versión v199 en la app');
assert(sw.includes('transport-bcn-v199') && sw.includes("const VER = 'v=199'"), 'SW v199');
assert(intro.includes('somhi_intro_v199'), 'intro v199');

const doc = leer('docs/nap-fuera-de-git.md');
for (const paso of ['Settings → Pages', 'GitHub Actions', 'nap-data',
                    'git rm -r --cached nap', 'rollback', '100 GB'])
    assert(doc.includes(paso), 'doc de transición menciona: ' + paso);

console.log('test_v196 OK');
