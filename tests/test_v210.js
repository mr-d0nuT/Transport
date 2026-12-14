// v211: foto H10 de Josep a ~390px: ficha fuera por la derecha y raíl
// tapándola. Con menú plegado medía 100vw-76; + autoPan no cabía.
const fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const html=rd('index.html'),css=rd('styles.css'),est=rd('estimados.js'),veh=rd('vehicles.js'),fichas=rd('fichas.js');
assert(html.includes('>v245<')&&html.includes('app.js?v=245')&&rd('sw.js').includes('transport-bcn-v245')&&rd('intro.js').includes('somhi_intro_v245'),'v214 coherente');
// Aritmética 390px: ficha 278 + márgenes 54+54 = 386 <= 390.
const ancho=Math.min(292,390-112); assert.strictEqual(ancho,278);
assert(ancho+54+54<=390,'ficha+márgenes cabe a 390px');
assert(css.includes('width: min(292px, calc(100vw - 112px))'),'ancho responsive');
assert(css.includes('body[data-menu-izq="plegado"] .veh-pop'),'plegado no ensancha fuera');
assert(css.includes('max-width: calc(100vw - 108px)'),'wrapper contenido');
assert(css.includes('overflow-wrap: break-word'),'nombres wrap completos');
assert(css.includes('body.ficha-vehiculo .map-fab')&&css.includes('translateX(64px)'),'raíl se aparta');
for(const src of [est,veh]){
 assert(src.includes('enganchaVehiculo')&&src.includes('fichaAbierta'),'enganche sheet/popup');
}
assert(fichas.includes("classList.add('ficha-vehiculo')")&&fichas.includes("classList.remove('ficha-vehiculo')"),'clase abre/cierra');
assert(fichas.includes('autoPanPaddingTopLeft: [54, 82]')&&fichas.includes('autoPanPaddingBottomRight: [54, 72]'),'autoPan escritorio');
assert(fichas.includes('maxWidth: 292'),'maxWidth escritorio');
console.log('✓ v211: ficha H10 contenida a 390px, raíl apartado, nombres completos');
