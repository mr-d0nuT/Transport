/* ============================================================================
   RODALIES · FGC · METRO · TMB · AMB · ALTRES · TRAM — uno por operador
   ----------------------------------------------------------------------------
   Debajo del + y el − del zoom. Cada uno enciende o apaga, de ese modo a la vez:
   su trazado, sus vehículos en vivo y sus paradas en el mapa. Así se puede
   dejar el mapa con lo único que importa en ese momento.

   Cada botón lleva la marca de su operador, la misma que se ve en la calle y
   en la señal de la parada (logos.js): el rombo del metro, el anagrama de FGC,
   el de Renfe, el del TRAM y la mancha de TMB para el bus.

   Lo que hay detrás de cada botón:
     renfe   trazado de Rodalies (compilado) · trenes en vivo
     fgc     trazado de FGC (compilado) · trenes en vivo
     metro   trazado de la API de TMB · sin posiciones (TMB no las publica)
     bus     las 116 líneas de TMB, que son 620 KB y se piden la primera vez
             que se abre su desplegable o se enciende la capa
     amb     las líneas de AMB, del NAP · minutos calculados por parada
     altres  el resto de buses de Catalunya (197 operadores)
     tram    trazado por sus paradas · sin posiciones (la API v2 de AMB
             lleva congelada desde junio)

   Renfe y FGC iban juntos en un solo botón «tren», y TMB, AMB y el resto de
   Catalunya en un solo botón «bus». Se separaron porque son redes distintas,
   con títulos distintos: querer una no es querer las otras. El bus de TMB y el
   de AMB comparten el mismo tipo de parada, así que quien dice de qué capa es
   cada una es la propia parada (paradas.js), no su tipo.

   El estado se guarda, salvo los modos en vivo: al abrir siempre están
   encendidos y sin filtro de líneas (v169); apagarlos vale en la sesión.
   ========================================================================== */
(function () {
    'use strict';

    // `marca` es la clave con la que logos.js dibuja el anagrama; `icono` es
    // el apaño de emergencia por si logos.js no llegara a cargar.
    const MODOS = [
        { id: 'renfe',  marca: 'train', icono: '🚆', nombre: 'Rodalies',     color: '#b0308f', paradas: ['train'] },
        { id: 'fgc',    marca: 'fgc',   icono: '🚆', nombre: 'FGC',          color: '#7ac70c', paradas: ['fgc'] },
        { id: 'metro',  marca: 'metro', icono: 'Ⓜ', nombre: 'Metro',        color: '#e03131', paradas: ['metro'] },
        { id: 'bus',    marca: 'tmb',   icono: '🚌', nombre: 'Bus TMB',      color: '#f03e3e', paradas: ['bus'] },
        { id: 'amb',    marca: 'amb',   icono: '🚌', nombre: 'Bus AMB',      color: '#f76707', paradas: [] },
        { id: 'tram',   marca: 'tram',  icono: '🚋', nombre: 'Tram',         color: '#00a896', paradas: ['tram'] },
        // CAT verde y ES azul, otra vez dos botones (orden de Josep v220,
        // deshecha por v223 al fundirlos en «bus interurbano»): CAT es la
        // red propia de Catalunya y ES el NAP de toda España. Fundirlos
        // dejó CAT sin trazas ni recorrido y el NAP infiltrable fuera de
        // Catalunya; separados, apagar uno no toca al otro.
        { id: 'altres', marca: 'cbus',  icono: '🚌', nombre: 'Altres busos de Catalunya', sigla: 'CAT', color: '#12b76a', paradas: ['hbus', 'cbus'] },
        { id: 'nap',    marca: 'cbus',  icono: '🚌', nombre: 'Busos de toda España · NAP', sigla: 'ES', color: '#3b82f6', paradas: ['nap'] },
        // v233: las dos que no son transporte de línea. No tienen líneas que
        // elegir, así que su botón solo enciende y apaga: la pulsación larga
        // no abre nada (ver `sinLineas`). Arrancan apagadas porque son 548
        // estaciones y 292 paradas: encendidas por defecto taparían el
        // transporte, que es a lo que viene la app.
        { id: 'bicing', marca: 'bicing', icono: '🚲', nombre: 'Bicing', color: '#E30613', paradas: [], sinLineas: true },
        { id: 'taxi',   marca: 'taxi',   icono: '🚕', nombre: 'Taxi',   color: '#FFB300', paradas: [], sinLineas: true }
    ];
    // v2: antes 'tren' era un único botón para Renfe y FGC.
    const LLAVE = 'somhi_capas_v2';
    const LLAVE_L = 'somhi_lineas_v2';
    // v191: botón de tres posiciones, ortogonal a operador/línea:
    // transportes = vehículos + trazados; paradas = solo señales;
    // ambos = todo. Persistente; un valor corrupto vuelve a «ambos».
    const LLAVE_VISTA = 'somhi_vista_mapa_v1';
    const VISTAS = ['transportes', 'paradas', 'ambos'];
    let vista = 'ambos';
    try {
        const g = localStorage.getItem(LLAVE_VISTA);
        if (VISTAS.includes(g)) vista = g;
    } catch { /* primera vez / modo privado */ }
    const verTransportes = () => vista !== 'paradas';
    const verParadas = () => vista !== 'transportes';
    function marcaVistaEnBody() {
        if (document.body && document.body.dataset) document.body.dataset.vistaMapa = vista;
    }
    marcaVistaEnBody();

    // v194: barra de menú izquierda totalmente plegable, plegada por
    // defecto (Josep). Plegada solo queda el botón de desplegar: fuera
    // zoom, operadores e interruptor triestado, y el mapa gana el
    // espacio. La elección se guarda: quien la despliegue la encuentra
    // desplegada al volver; un valor corrupto vuelve a plegada.
    const LLAVE_MENU = 'somhi_menu_izq_v1';
    let menuPlegado = true;
    try {
        if (localStorage.getItem(LLAVE_MENU) === '0') menuPlegado = false;
    } catch { /* primera vez / modo privado: plegada */ }
    function marcaMenuEnBody() {
        if (document.body && document.body.dataset) {
            document.body.dataset.menuIzq = menuPlegado ? 'plegado' : 'desplegado';
        }
    }
    marcaMenuEnBody();
    function refrescaMenu() {
        marcaMenuEnBody();
        if (!document.querySelector) return;
        const b = document.querySelector('.menu-izq-toggle');
        if (!b) return;
        const T = (t, v) => (typeof window.t === 'function' ? window.t(t, v) : t);
        const clave = menuPlegado ? 'Desplegar el menú izquierdo' : 'Plegar el menú izquierdo';
        b.setAttribute('aria-expanded', String(!menuPlegado));
        b.setAttribute('aria-label', T(clave));
        b.title = T(clave);
        // applyI18n (app.js) retraduce desde data-i18n-label al cambiar
        // de idioma: la clave guardada es siempre la acción vigente.
        b.dataset.i18nLabel = clave;
    }
    function setMenuPlegado(v) {
        menuPlegado = !!v;
        try { localStorage.setItem(LLAVE_MENU, menuPlegado ? '1' : '0'); } catch { /* modo privado */ }
        if (menuPlegado) cierra();   // sin panel de líneas huérfano
        refrescaMenu();
        window.dispatchEvent(new CustomEvent('menuizqchange', { detail: { plegado: menuPlegado } }));
        return menuPlegado;
    }

    // v169: los vehículos en vivo se ven al abrir, sin tocar nada. Bus y
    // AMB arrancaban apagados y en el móvil no se veía ni un transporte en
    // movimiento: esa era la app «vacía». Solo «altres» (sin posiciones en
    // vivo) arranca apagado.
    // v223: el bus interurbano arranca ENCENDIDO. Antes lo hacía apagado
    // porque era «el otro botón»; ahora es el único bus de fuera del área
    // metropolitana, y fuera de Catalunya es la única red que hay.
    const APAGADOS = { bicing: 1, taxi: 1 };
    // Modos con vehículos en vivo: apagarlos vale para ESTA sesión. Lo
    // persistido no puede dejar la app sin vehículos al reabrirla (un
    // estado guardado corrupto o de una sesión de pruebas apagaba bus,
    // metro y trenes para siempre y parecía que no había transporte).
    const VIVOS = { renfe: 1, fgc: 1, metro: 1, bus: 1, amb: 1, tram: 1 }; // v175: tram y sus líneas, al abrir
    const estado = {};
    MODOS.forEach(m => { estado[m.id] = !APAGADOS[m.id]; });
    // Lo guardado con el botón «tren» de antes vale para los dos que salieron
    // de él: quien lo tuviera apagado no se encuentra la red de vuelta.
    function heredado(llave, vieja, esMio) {
        let g = null;
        try { g = JSON.parse(localStorage.getItem(llave) || 'null'); } catch { /* nada */ }
        if (g) return g;
        try { g = JSON.parse(localStorage.getItem(vieja) || 'null'); } catch { return null; }
        if (!g || !esMio(g.tren)) return g;
        return { ...g, renfe: g.tren, fgc: g.tren };
    }
    try {
        const g = heredado(LLAVE, 'somhi_capas_v1', v => typeof v === 'boolean') || {};
        Object.keys(estado).forEach(k => {
            if (VIVOS[k]) { estado[k] = true; return; } // en vivo: siempre al abrir
            if (typeof g[k] === 'boolean') estado[k] = g[k];
        });
        // Guardado de v223 (un solo botón): si no hay elección de ES y el
        // botón único estaba apagado, ese apagado era de los dos. Con
        // elección propia de cada uno, manda cada uno: nada de OR que
        // resucite el NAP apagado porque CAT sigue encendido.
        if (typeof g.nap !== 'boolean' && g.altres === false) estado.nap = false;
    } catch { /* primera vez */ }

    // --- líneas sueltas ------------------------------------------------------
    // Dentro de cada modo se puede apagar línea a línea. Se guarda lo APAGADO,
    // no lo encendido: así una línea nueva (un bus que AMB estrene mañana)
    // aparece sola en vez de quedarse invisible para siempre.
    const ocultas = {};
    MODOS.forEach(m => { ocultas[m.id] = new Set(); });
    try {
        const g = heredado(LLAVE_L, 'somhi_lineas_v1', Array.isArray) || {};
        Object.keys(ocultas).forEach(k => { if (Array.isArray(g[k])) ocultas[k] = new Set(g[k]); });
    } catch { /* primera vez */ }
    // v169: un filtro de líneas persistido (aislar una línea oculta todas
    // las demás; un estado corrupto puede ocultarlas TODAS) no puede dejar
    // la app sin vehículos al abrir. Los filtros de modos en vivo valen
    // para la sesión en que se ponen; al reabrir, todas las líneas vuelven.
    Object.keys(VIVOS).forEach(k => { if (ocultas[k]) ocultas[k].clear(); });

    const clave = n => String(n || '').trim().toUpperCase();

    const esMapa = m => !!m && typeof m.getZoom === 'function' && typeof m.on === 'function';
    /* OJO: el navegador publica cualquier elemento con id como variable
     * global, y el contenedor del mapa es <div id="map">, así que window.map
     * ES EL DIV hasta que app.js asigna el mapa de verdad. Sin comprobar que
     * sepa hacer de mapa, los módulos recibían el div, pasaban el «ya
     * existe» y reventaban al llamarle addControl/on/getZoom dentro de su
     * setInterval de espera; como el fallo saltaba antes del clearInterval,
     * reintentaban cada 400 ms para siempre y la pantalla quedaba a medias:
     * sin menú de capas, sin vehículos en vivo y con las paradas
     * apareciendo y desapareciendo. */
    const elMapa = () => {
        /* SOLO window.map, y comprobado. El atajo «o la variable global map»
         * que había aquí se saltaba el portero de la intro: app.js declara
         * map en el ámbito del script, así que los módulos lo encontraban
         * por detrás y se ponían a cargar datos encima de la animación.
         * Una sola puerta, que es la que app.js abre cuando toca. */
        const m = window.map;
        return esMapa(m) ? m : null;
    };
    /* --- Dónde trabaja cada operador --------------------------------------
     * v243. El raíl enseñaba los diez botones en todas partes. En Lleida no
     * hay Bicing, por Girona no pasa el Tram y el bus de TMB no sale de la
     * conurbación de Barcelona: tener ahí su botón no es una opción, es una
     * promesa falsa — lo enciendes y no aparece nada, y parece que la app
     * está rota cuando lo que pasa es que ese operador no llega.
     *
     * Así que el raíl enseña lo que de verdad se puede coger donde estás
     * mirando. La cobertura NO es una caja a ojo: sale de las paradas reales
     * que ya tiene compiladas la app, en rejilla de 0,02° (unos 2,2 × 1,7 km),
     * de scripts/build_cobertura.py a cobertura.json.
     *
     * Esconder es SOLO cosmético: no apaga la capa ni para los datos. Un modo
     * escondido que estuviera encendido sigue encendido, y su botón vuelve tal
     * como estaba en cuanto vuelves a su zona. Si el fichero no llega, no se
     * esconde nada: peor que diez botones es ninguno. */
    const COBERTURA = 'cobertura.json';
    const PAD_VER = 1200;      // m de margen para que un botón aparezca
    const PAD_FUERA = 2200;    // ...y para que se vaya: histéresis, que
                               // paseando por el borde de una celda no se
                               // pongan a entrar y salir a cada arrastre
    let cob = null;            // { celda, estatales:Set, modos:{id:Map<y,Set<x>>} }
    let cobPedida = null;
    const fuera = {};          // id -> ¿fuera de cobertura ahora mismo?

    function cargaCobertura() {
        if (cobPedida) return cobPedida;
        cobPedida = fetch(COBERTURA)
            .then(r => (r.ok ? r.json() : Promise.reject(new Error(COBERTURA + ' ' + r.status))))
            .then(d => {
                const modos = {};
                Object.keys(d.modos || {}).forEach(id => {
                    const g = new Map();
                    Object.keys(d.modos[id]).forEach(y => g.set(Number(y), new Set(d.modos[id][y])));
                    modos[id] = g;
                });
                // cobertura.json es de v223: llama estatal a «altres» porque
                // era el botón fundido. La estatal de verdad es ES (nap);
                // CAT se esconde por sus celdas catalanas como los demás.
                const estatales = new Set(d.estatales || []);
                if (estatales.delete('altres')) estatales.add('nap');
                cob = { celda: Number(d.celda) || 0.05, estatales, modos };
                // Su propio try: un tropiezo al repasar (mapa a medio montar,
                // por ejemplo) no puede tirar a la basura una cobertura que
                // ya está bien cargada. Al siguiente movimiento se repasa.
                try { recalculaCobertura(); } catch (e) { console.warn('[capas] primer repaso:', e.message); }
                return cob;
            })
            .catch(e => {
                // Sin cobertura se enseña todo, que es como estaba antes.
                console.warn('[capas] sin cobertura por regiones:', e.message);
                cob = null;
                return null;
            });
        return cobPedida;
    }

    function cajaConMargen(mapa, metros) {
        const b = mapa.getBounds();
        const sur = b.getSouth(), norte = b.getNorth();
        const dLat = metros / 111320;
        // La latitud, de la propia caja y no de getCenter(): un trozo menos
        // de mapa que hace falta que exista para poder esconder un botón.
        const cos = Math.cos((sur + norte) / 2 * Math.PI / 180) || 1;
        const dLon = metros / (111320 * cos);
        return [sur - dLat, norte + dLat, b.getWest() - dLon, b.getEast() + dLon];
    }

    /* Se recorre lo más corto de los dos: las filas de la vista o las del
     * operador. Alejado del todo la vista son miles de filas y el operador
     * nunca pasa de unos cientos; de cerca es al revés. Así el bucle está
     * acotado se mire desde donde se mire. */
    function tocaCobertura(id, caja) {
        const g = cob && cob.modos[id];
        if (!g) return true;             // de ese modo no hay dato: no se esconde
        const c = cob.celda;
        const y0 = Math.floor(caja[0] / c), y1 = Math.floor(caja[1] / c);
        const x0 = Math.floor(caja[2] / c), x1 = Math.floor(caja[3] / c);
        const dentro = fila => {
            for (const x of fila) if (x >= x0 && x <= x1) return true;
            return false;
        };
        if (y1 - y0 < g.size) {
            for (let y = y0; y <= y1; y++) {
                const fila = g.get(y);
                if (fila && dentro(fila)) return true;
            }
            return false;
        }
        for (const [y, fila] of g) {
            if (y >= y0 && y <= y1 && dentro(fila)) return true;
        }
        return false;
    }

    function recalculaCobertura() {
        const mapa = elMapa();
        if (!mapa || !cob) return;
        const cajaVer = cajaConMargen(mapa, PAD_VER);
        const cajaFuera = cajaConMargen(mapa, PAD_FUERA);
        const nuevo = {};
        MODOS.forEach(m => {
            if (cob.estatales.has(m.id)) { nuevo[m.id] = false; return; }
            nuevo[m.id] = fuera[m.id] === false
                ? !tocaCobertura(m.id, cajaFuera)   // está puesto: cuesta irse
                : !tocaCobertura(m.id, cajaVer);    // está fuera: basta rozar
        });
        // Jamás el raíl vacío: si nada cubre esto, es que estamos donde la app
        // no sabe nada, y ahí es mejor enseñarlo todo que no enseñar nada.
        if (MODOS.every(m => nuevo[m.id])) MODOS.forEach(m => { nuevo[m.id] = false; });
        let cambio = false;
        MODOS.forEach(m => {
            if (fuera[m.id] !== nuevo[m.id]) { fuera[m.id] = nuevo[m.id]; cambio = true; }
        });
        if (cambio) pintaCobertura();
    }

    function pintaCobertura() {
        if (!document.querySelector) return;
        MODOS.forEach(m => {
            const b = document.querySelector(`.capa-btn[data-modo="${m.id}"]`);
            if (!b) return;
            // El panel abierto manda: no se le quita el botón de debajo a un
            // desplegable que el usuario está mirando.
            const f = !!fuera[m.id] && abierto !== m.id;
            if (b.classList.contains('capa-fuera') === f) return;
            b.classList.toggle('capa-fuera', f);
            if (!f) {           // al volver, entra con un fundido corto
                b.classList.add('capa-entra');
                setTimeout(() => b.classList.remove('capa-entra'), 300);
            }
        });
    }

    // Modo desconocido = APAGADO. Con `!== false`, un nombre renombrado o
    // mal escrito (on('nap') tras fundir el botón) contaba como encendido
    // y el NAP resucitaba con su capa apagada.
    const on = id => estado[id] === true;
    const lineaOn = (modo, nombre) => {
        const o = ocultas[modo];
        return !o || !o.has(clave(nombre));
    };
    // ¿Se está filtrando por línea en este modo? Lo necesita paradas.js para
    // decidir qué hacer con una parada de la que no sabe qué líneas tiene.
    const filtrando = modo => !!(ocultas[modo] && ocultas[modo].size);

    function guarda() {
        try {
            localStorage.setItem(LLAVE, JSON.stringify(estado));
            const l = {}; Object.keys(ocultas).forEach(k => { l[k] = [...ocultas[k]]; });
            localStorage.setItem(LLAVE_L, JSON.stringify(l));
        } catch { /* modo privado */ }
    }

    // El catálogo de líneas sale de lo que HAY pintado, no de una lista
    // escrita a mano: lo que se puede encender es exactamente lo que el mapa
    // sabe dibujar. Se le suman las que vayan apareciendo en vivo.
    const CATALOGO = {
        metro: [['L1','#CE3E33'],['L2','#92278F'],['L3','#6CBD45'],['L4','#F7B500'],['L5','#007BC3'],['L9N','#F39200'],['L9S','#F39200'],['L10N','#00AEEF'],['L10S','#00AEEF'],['L11','#8BC53F'],['FM','#8BC53F']],
        renfe: [['R1','#8ED2F2'],['R2','#009B77'],['R2N','#009B77'],['R2S','#009B77'],['R3','#E30613'],['R4','#F7B500'],['R7','#8A6D3B'],['R8','#92278F'],['R11','#8ED2F2'],['R12','#6CBD45'],['R13','#F39200'],['R14','#007BC3'],['R15','#CE3E33'],['R16','#92278F'],['R17','#009B77']],
        fgc: [['L6','#92278F'],['L7','#8A6D3B'],['L8','#E94E9C'],['L12','#6CBD45'],['S1','#007BC3'],['S2','#CE3E33'],['S3','#F7B500'],['S4','#F39200'],['S5','#009B77'],['S6','#8ED2F2'],['S7','#E30613'],['S8','#92278F'],['S9','#6CBD45'],['R5','#007BC3'],['R6','#CE3E33'],['R50','#007BC3'],['R53','#007BC3'],['R60','#CE3E33'],['R63','#CE3E33']],
        tram: [['T1','#008E78'],['T2','#008E78'],['T3','#008E78'],['T4','#008E78'],['T5','#008E78'],['T6','#008E78']]
    };
    // Catálogo local de bus TMB: las líneas compiladas en tmb-sched. El
    // panel no puede depender de que la geometría de TMB conteste: con
    // esto la lista sale siempre y los filtros mandan en cuanto haya traza.
    let catalogoBus = null, catalogoBusReq = null;
    function cargaCatalogoBus() {
        if (catalogoBus) return Promise.resolve(catalogoBus);
        if (!catalogoBusReq) {
            catalogoBusReq = fetch('./tmb-sched/lines.json')
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                    const nombres = new Set();
                    ((d && d.r) || []).forEach(r => { const n = r && r[0] && String(r[0]).toUpperCase();
                        // lines.json trae bus Y metro: el panel de bus no lista L1…FM
                        if (n && !/^L\d+N?S?$/.test(n) && n !== 'FM') nombres.add(n); });
                    catalogoBus = [...nombres].map(n => [n,
                        typeof busColor === 'function' ? busColor(n) : '#DA291C']);
                    return catalogoBus;
                })
                .catch(() => { catalogoBusReq = null; return []; });
        }
        return catalogoBusReq;
    }
    function lineasDe(modo) {
        const vistas = new Map();
        const apunta = (nombre, color) => {
            const k = clave(nombre);
            if (!k || k === '?' || vistas.has(k)) return;
            vistas.set(k, color || '#888');
        };
        const capa = window.Red && window.Red.capa;
        if (capa && capa.eachLayer) capa.eachLayer(l => {
            if (l._modo !== modo || !l.options || l.options.color === '#000') return;
            apunta(l._nombre, l.options.color);
        });
        [...ocultas[modo]].forEach(n => apunta(n, '#888'));
        // Reserva honesta: si el trazado aún no ha cargado (o TMB falló), el
        // panel no puede salir vacío con un «—»: las líneas conocidas de la
        // red se pueden encender/apagar igual y mandan en cuanto haya geometría.
        if (CATALOGO[modo]) CATALOGO[modo].forEach(([n,c]) => apunta(n,c)); // siempre: aislar no puede borrar la visible de la lista
        if (modo === 'bus' && catalogoBus) catalogoBus.forEach(([n,c]) => { if (!/^L\d+N?S?$/.test(n) && n !== 'FM') apunta(n,c); });
        return [...vistas.entries()]
            .map(([nombre, color]) => ({ nombre, color }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'ca', { numeric: true }));
    }

    // Las paradas las repinta app.js cada vez que buscas: por eso esto se
    // vuelve a aplicar desde allí, y no solo al pulsar un botón.
    // v221: una parada manda por SU modo, sin excepciones que resuciten.
    // La mixta TMB+AMB es de los dos: se ve si cualquiera de los dos
    // operadores está encendido (y alguna de sus líneas de ese operador
    // pasa el filtro); con los dos apagados, fuera. Un tipo desconocido
    // no se pinta: antes `!== false` lo dejaba pasar siempre.
    const TIPO_MODO = { train: 'renfe', fgc: 'fgc', metro: 'metro', tram: 'tram',
                        bus: 'bus', hbus: 'altres', cbus: 'altres', nap: 'nap' };
    const listaLineas = raw => (Array.isArray(raw) ? raw : String(raw || '').split(/[^A-Za-z0-9.]+/))
        .map(x => String(x).trim()).filter(Boolean);
    function paradaVisible(marca, clave) {
        if (!verParadas()) return false;
        const s = marca._stop || {};
        if (s.mixta || marca._mixta) {
            const de = (modo, raw) => {
                if (!on(modo)) return false;
                if (!filtrando(modo)) return true;
                const ls = listaLineas(raw);
                return ls.length ? ls.some(l => lineaOn(modo, l)) : false;
            };
            return de('bus', marca._lineasTmb || s.linesTmb)
                || de('amb', marca._lineasAmb || s.linesAmb || s.lines);
        }
        const modo = marca._modoCapa || TIPO_MODO[String(clave || '').split(':')[0]] || null;
        if (!modo || !on(modo)) return false;
        if (modo === 'nap' && window.Nap && window.Nap.modoVisible && !window.Nap.modoVisible(s)) return false;
        if (filtrando(modo)) {
            const ls = listaLineas(s.lines);
            return ls.length ? ls.some(l => lineaOn(modo, l)) : false;
        }
        return true;
    }
    function aplicaParadas() {
        const capa = window.markersLayer || (typeof markersLayer !== 'undefined' ? markersLayer : null);
        const marcas = window.stopMarkers || (typeof stopMarkers !== 'undefined' ? stopMarkers : null);
        if (!capa || !marcas) return;
        Object.entries(marcas).forEach(([clave, marca]) => {
            const quiero = paradaVisible(marca, clave);
            const esta = capa.hasLayer(marca);
            if (quiero && !esta) capa.addLayer(marca);
            else if (!quiero && esta) capa.removeLayer(marca);
        });
    }

    function avisa() {
        guarda();
        // Por aquí pasa todo cambio de capas o de líneas, venga del icono, del
        // panel o de otro módulo: el único sitio donde los botones se enteran
        // siempre de en qué estado han quedado.
        refrescaBotones();
        aplicaParadas();
        window.dispatchEvent(new CustomEvent('capaschange', { detail: { ...estado, vista } }));
    }

    // v193: UN solo interruptor deslizante de 3 posiciones (Josep: no
    // tres iconos separados). Orden del raíl: arriba transportes, en
    // medio todo, abajo paradas. El pulgar se desliza al detente.
    const ORDEN_VISTA = ['transportes', 'ambos', 'paradas'];
    function refrescaVista() {
        marcaVistaEnBody();
        if (!document.querySelector) return;
        const sw = document.querySelector('.vista-switch');
        if (!sw) return;
        const i = Math.max(0, ORDEN_VISTA.indexOf(vista));
        sw.dataset.vista = vista;
        sw.style.setProperty('--pos', String(i));
        sw.setAttribute('aria-valuenow', String(i));
        const T = (t, v) => (typeof window.t === 'function' ? window.t(t, v) : t);
        const ui = VISTA_UI.find(v => v.id === vista);
        if (ui) {
            sw.setAttribute('aria-valuetext', T(ui.largo));
            sw.title = T(ui.largo);
            const txt = sw.querySelector('.vista-switch-txt');
            if (txt) { txt.textContent = T(ui.corto); txt.dataset.i18n = ui.corto; }
            const pulgar = sw.querySelector('.vista-thumb');
            if (pulgar) pulgar.innerHTML = svgVista(ui.ico);
        }
    }
    function svgVista(ico) {
        return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ico + '</svg>';
    }
    function setVista(nueva) {
        if (!VISTAS.includes(nueva) || nueva === vista) { refrescaVista(); return vista; }
        vista = nueva;
        try { localStorage.setItem(LLAVE_VISTA, vista); } catch { /* modo privado */ }
        refrescaVista();
        const m = elMapa();
        if (m && m.closePopup) m.closePopup();
        avisa();
        return vista;
    }

    // --- el desplegable de líneas, a la derecha del botón --------------------
    let abierto = null;   // id del modo con el panel abierto

    // v223: TRES estados, no dos. Un operador encendido pero con la mitad de
    // sus líneas ocultas se veía exactamente igual que uno entero, así que no
    // había forma de saber que estabas viendo media red.
    //   apagado · gris          no hay nada suyo en el mapa
    //   parte   · color lavado  encendido, con líneas apagadas
    //   todo    · color entero  entero
    function comoEsta(id) {
        if (!on(id)) return 'apagado';
        return (ocultas[id] && ocultas[id].size) ? 'parte' : 'todo';
    }
    /* --- Qué capa está trayendo datos ahora mismo -------------------------
     * El radar del botón sale de aquí, no de un temporizador de adorno: dura
     * exactamente lo que dure la petición. Si el dato ya estaba en la caché
     * no se ve nada, que es lo correcto; y si una fuente se queda colgada
     * hay un tope, porque un radar girando para siempre dice justo lo
     * contrario de lo que debe decir. */
    const trayendo = new Map();        // modo -> nº de tareas en curso
    const sueltas = {};                // pilas de sueltas para ocupado(modo, true/false)
    const TOPE_RADAR = 20000;

    function pintaRadar(modo) {
        const b = document.querySelector(`.capa-btn[data-modo="${modo}"]`);
        if (!b) return;
        const hay = (trayendo.get(modo) || 0) > 0;
        b.classList.toggle('cargando', hay);
        // Para quien no ve la animación: el lector de pantalla lo dice.
        if (hay) b.setAttribute('aria-busy', 'true');
        else b.removeAttribute('aria-busy');
    }

    function ocupa(modo) {
        if (!(modo in estado)) return () => {};
        trayendo.set(modo, (trayendo.get(modo) || 0) + 1);
        pintaRadar(modo);
        let suelto = false;
        const libera = () => {
            if (suelto) return;
            suelto = true;
            const n = (trayendo.get(modo) || 1) - 1;
            if (n > 0) trayendo.set(modo, n); else trayendo.delete(modo);
            pintaRadar(modo);
        };
        setTimeout(libera, TOPE_RADAR);
        return libera;
    }

    function refrescaBotones() {
        MODOS.forEach(m => {
            const b = document.querySelector(`.capa-btn[data-modo="${m.id}"]`);
            if (!b) return;
            const e = comoEsta(m.id);
            b.dataset.estado = e;
            b.classList.toggle('on', e !== 'apagado');
            b.classList.toggle('abierto', abierto === m.id);
            b.classList.toggle('cargando', (trayendo.get(m.id) || 0) > 0);
            b.setAttribute('aria-pressed', String(e !== 'apagado'));
            const T2 = x => (typeof window.t === 'function' ? window.t(x) : x);
            const cola = e === 'apagado' ? T2('apagado')
                : (e === 'parte' ? T2('algunas líneas') : T2('todas las líneas'));
            b.title = T2(m.nombre) + ' · ' + cola + ' · '
                + T2('toca para activar o desactivar, mantén para las líneas');
        });
        pintaCobertura();
    }

    function cierra() {
        const p = document.querySelector('.capas-lineas');
        if (p) p.remove();
        abierto = null;
        refrescaBotones();
    }

    let botonAbierto = null;
    function pideGeometria(modo) {
        if (!window.Red) return null;
        const fn = modo === 'bus' ? window.Red.cargaBus : modo === 'metro' ? window.Red.cargaMetro
            : modo === 'altres' ? window.Red.cargaCat : null;
        if (!fn) return null;
        const r = fn();
        if (r && r.then) {
            // Mientras llega la geometría, el botón gira.
            const libera = ocupa(modo);
            r.then(libera, libera);
            r.catch(() => {});
        }
        return r || null;
    }
    // v173: redlista NO reabre un panel que ya enseña líneas. Antes cada
    // redlista recreaba el panel y volvía a pedir geometría; si la geometría
    // fallaba, bus-error -> abre -> pide -> falla: parpadeo en bucle y no se
    // podía tocar ni un chip. Solo se rellena una vez si estaba vacío.
    window.addEventListener('redlista', e => {
        if (!abierto || !botonAbierto || !document.body.contains(botonAbierto)) return;
        // v180: el panel NAP no es una lista de líneas. Recrearlo cuando
        // llega geometría cerraba al instante el <select> nativo de región:
        // se abría y desaparecía sin dejar elegir. Quieto mientras se usa.
        if (abierto === 'nap') return;
        if (e && e.detail === 'bus-error') return;
        // v220: la geometría que llega tarde completa la lista EN EL
        // SITIO (mismo panel, mismo scroll), sin parpadeo ni perder toque.
        actualizaPanel();
    });
    function actualizaPanel() {
        if (!abierto || abierto === 'nap' || !botonAbierto) return;
        const p = document.querySelector('.capas-lineas');
        if (!p || !document.body.contains(botonAbierto)) return;
        const rejilla = p.querySelector('.cl-rejilla');
        if (!rejilla) return;
        const scroll = rejilla.scrollTop;
        pintaChips(abierto, botonAbierto, rejilla);
        rejilla.scrollTop = scroll;
        const btnTodas = p.querySelector('.cl-todas');
        if (btnTodas) {
            const lista = lineasDe(abierto);
            const fuera = !on(abierto) || (lista.length > 0 && lista.every(l => !lineaOn(abierto, l.nombre)));
            const T = t => (typeof window.t === 'function' ? window.t(t) : t);
            btnTodas.textContent = T(fuera ? 'Todos' : 'Ninguno');
        }
        refrescaBotones();
    }
    function pintaChips(modo, boton, rejilla) {
        const T = t => (typeof window.t === 'function' ? window.t(t) : t);
        rejilla.innerHTML = '';
        const lista = lineasDe(modo);
        if (!lista.length) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'cl-vacio cl-reintenta';
            b.textContent = T('Cargando líneas… toca para reintentar');
            b.addEventListener('click', () => { pideGeometria(modo); actualizaPanel(); });
            rejilla.appendChild(b);
            return;
        }
        lista.forEach(l => {
            const c = document.createElement('button');
            c.type = 'button';
            const viva = on(modo) && lineaOn(modo, l.nombre);
            c.className = 'cl-chip' + (viva ? ' on' : '');
            c.style.setProperty('--c', l.color);
            c.textContent = l.nombre;
            c.title = l.nombre; c.dataset.linea = l.nombre;
            c.setAttribute('aria-pressed', String(viva));
            c.addEventListener('click', () => {
                const todas = lineasDe(modo).map(x => x.nombre);
                if (!on(modo)) {
                    estado[modo] = true;
                    ocultas[modo] = new Set(todas.filter(n => n !== l.nombre));
                } else if (!ocultas[modo].size && todas.length > 1) {
                    ocultas[modo] = new Set(todas.filter(n => n !== l.nombre));
                } else if (ocultas[modo].size === todas.length - 1 && !ocultas[modo].has(l.nombre)) {
                    ocultas[modo].clear();
                } else if (ocultas[modo].has(l.nombre)) ocultas[modo].delete(l.nombre);
                else ocultas[modo].add(l.nombre);
                avisa(); actualizaPanel();
            });
            rejilla.appendChild(c);
        });
    }
    function abre(modo, boton, sinPedir) {
        botonAbierto = boton;
        cierra();
        abierto = modo;
        if (modo === 'nap' && window.Nap && window.Nap.pintaPanel) {
            const p = document.createElement('div');
            p.className = 'capas-lineas';
            L.DomEvent.disableClickPropagation(p);
            L.DomEvent.disableScrollPropagation(p);
            // v180: tocar el select/botones del panel no puede llegar al
            // mapa (su click/movestart cierra el panel y el desplegable).
            ['pointerdown','touchstart','mousedown','click','dblclick','wheel'].forEach(ev =>
                p.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
            const ctl = boton.closest('.capas-ctl');
            ctl.parentNode.appendChild(p);
            const r = boton.getBoundingClientRect(), rc = ctl.parentNode.getBoundingClientRect();
            p.style.top = Math.max(0, r.top - rc.top) + 'px';
            p.style.left = (r.right - rc.left + 8) + 'px';
            refrescaBotones();
            window.Nap.pintaPanel(p, () => abre(modo, boton), cierra); // v176: el ✕ cierra de verdad
            return;
        }
        const lista = lineasDe(modo);
        const p = document.createElement('div');
        p.className = 'capas-lineas';
        L.DomEvent.disableClickPropagation(p);
        L.DomEvent.disableScrollPropagation(p);

        const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : (v ? s.replace(/\{(\w+)\}/g, (m,k)=>v[k]!=null?v[k]:m) : s));
        const todasFuera = !on(modo) || (lista.length > 0 && lista.every(l => !lineaOn(modo, l.nombre)));
        const cab = document.createElement('div');
        cab.className = 'cl-cab';
        const btnTodas = document.createElement('button');
        btnTodas.type = 'button';
        btnTodas.className = 'cl-todas';
        btnTodas.textContent = T(todasFuera ? 'Todos' : 'Ninguno');
        cab.appendChild(btnTodas);
        const btnCerrar = document.createElement('button');
        btnCerrar.type = 'button';
        btnCerrar.className = 'cl-cerrar';
        btnCerrar.textContent = '✕';
        btnCerrar.title = T('Cerrar');
        btnCerrar.setAttribute('aria-label', T('Cerrar'));
        btnCerrar.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); cierra(); });
        cab.appendChild(btnCerrar);
        // v173: tocar chips actualiza en el sitio, sin recrear el panel
        // (recrear = parpadeo, perder el scroll y perder el toque en móvil).
        const repintaChips = () => actualizaPanel();
        btnTodas.addEventListener('click', () => {
            const fuera = !on(modo) || (lista.length > 0 && lista.every(l => !lineaOn(modo, l.nombre)));
            if (fuera) { estado[modo] = true; ocultas[modo].clear(); }
            else { estado[modo] = false; }
            avisa(); repintaChips();
        });
        p.appendChild(cab);

        const rejilla = document.createElement('div');
        rejilla.className = 'cl-rejilla';
        pintaChips(modo, boton, rejilla);
        p.appendChild(rejilla);

        // Las 116 líneas de TMB no están cargadas hasta que alguien las pide:
        // sin esto el desplegable salía vacío (o con las de AMB, que sí están)
        // y líneas como el 47 no aparecían por ningún lado.
        if (!sinPedir) pideGeometria(modo);
        if (modo === 'bus' && !catalogoBus) {
            cargaCatalogoBus().then(() => { if (abierto === 'bus') actualizaPanel(); });
        }

        ['pointerdown','touchstart','mousedown','click','dblclick'].forEach(ev =>
            p.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
        const ctl = boton.closest('.capas-ctl');
        ctl.parentNode.appendChild(p);
        const r = boton.getBoundingClientRect(), rc = ctl.parentNode.getBoundingClientRect();
        const altoVentana = (typeof window.innerHeight === 'number' && window.innerHeight) || 0;
        const maxTop = altoVentana ? Math.max(0, altoVentana - (p.offsetHeight || 0) - 8) : Infinity;
        p.style.top = Math.min(Math.max(0, r.top - rc.top), maxTop) + 'px';
        p.style.left = (r.right - rc.left + 8) + 'px';
        refrescaBotones();
    }

    function pintaMenu(caja) {
        const T = (t, v) => (typeof window.t === 'function' ? window.t(t, v) : t);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'menu-izq-toggle';
        b.setAttribute('aria-controls', 'menuIzquierdo');
        // v223: el mismo botón que pliega el raíl de la derecha, con su misma
        // flecha y su mismo gris. Dos columnas que se pliegan igual no pueden
        // tener dos botones distintos; y el rótulo «Menú» sobraba, porque la
        // flecha ya dice lo único que hace.
        b.innerHTML = '<span class="menu-izq-flecha" aria-hidden="true">'
            + '<svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor"'
            + ' stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'
            + '<path d="M6.5 14.5 12 9l5.5 5.5"/></svg></span>';
        b.setAttribute('aria-label', T('Desplegar o recoger el panel'));
        b.addEventListener('click', e => {
            e.preventDefault(); e.stopPropagation();
            setMenuPlegado(!menuPlegado);
        });
        caja.appendChild(b);
        refrescaMenu();
    }

    function pinta(caja) {
        caja.innerHTML = '';
        pintaMenu(caja);
        MODOS.forEach(m => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'capa-btn' + (on(m.id) ? ' on' : '');
            b.dataset.modo = m.id;
            if (m.color) b.style.setProperty('--modo', m.color);
            const T = t => (typeof window.t === 'function' ? window.t(t) : t);
            const marca = window.Logos && window.Logos.insignia(m.marca, null, T(m.nombre));
            if (marca) b.innerHTML = marca; else b.textContent = m.icono;
            // v220: altres (verde, Catalunya) y NAP (azul, España)
            // compartían el mismo bus genérico: la sigla CAT/ES los
            // distingue de un vistazo sin cargar el raíl.
            if (m.sigla) {
                const sig = document.createElement('span');
                sig.className = 'capa-sigla';
                sig.textContent = m.sigla;
                sig.setAttribute('aria-hidden', 'true');
                b.appendChild(sig);
            }
            b.title = T(m.nombre) + ' · ' + T('toca para activar o desactivar, mantén para las líneas');
            b.dataset.i18nLabel = m.nombre;
            b.setAttribute('aria-label', T(m.nombre));
            b.setAttribute('aria-pressed', String(on(m.id)));
            // v220: TODOS los iconos igual de intuitivos. Toque corto =
            // activar/desactivar ese modo. Pulsación larga (o botón
            // derecho, o flecha derecha con teclado) = panel de líneas
            // para aislar una, Tots/Cap o la región NAP. Antes unos
            // alternaban y otros solo abrían el panel: parecía roto.
            let largo = null, fueLargo = false;
            const suelta = () => { clearTimeout(largo); largo = null; };
            // Bicing y taxi no tienen líneas: abrirles un panel vacío al
            // mantener pulsado sería enseñar una puerta que no lleva a
            // ningún sitio. En ellos, mantener pulsado es un toque más.
            if (!m.sinLineas) {
                b.addEventListener('pointerdown', () => {
                    fueLargo = false;
                    suelta();
                    largo = setTimeout(() => { fueLargo = true; abre(m.id, b); }, 550);
                });
                ['pointerup','pointerleave','pointercancel'].forEach(ev => b.addEventListener(ev, suelta));
                b.addEventListener('contextmenu', e => { e.preventDefault(); suelta(); abre(m.id, b); });
                b.addEventListener('keydown', e => {
                    if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); abre(m.id, b); }
                });
            }
            b.addEventListener('click', e => {
                e.preventDefault(); e.stopPropagation();
                suelta();
                if (fueLargo) { fueLargo = false; return; }
                if (abierto === m.id) cierra();
                estado[m.id] = !on(m.id);
                // Al encender se ven TODAS sus líneas: un filtro anterior
                // no puede hacer parecer que el botón está roto.
                if (estado[m.id]) {
                    ocultas[m.id].clear();
                    pideGeometria(m.id);
                    if (m.id === 'bus' && window.Red && window.Red.cargaBus) window.Red.cargaBus();
                }
                avisa();
                refrescaBotones();
            });
            caja.appendChild(b);
        });
        pintaVista(caja);
    }

    const VISTA_UI = [
        { id: 'transportes', corto: 'Transp.', largo: 'Ver solo transportes',
          ico: '<rect x="4" y="3.5" width="16" height="13" rx="3"/><path d="M4 10h16M8 20l1.5-3.5M16 20l-1.5-3.5"/><circle cx="8" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="13.5" r="1" fill="currentColor" stroke="none"/>' },
        { id: 'paradas', corto: 'Paradas', largo: 'Ver solo paradas',
          ico: '<path d="M12 21s6.5-5.6 6.5-11A6.5 6.5 0 1 0 5.5 10C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.4" fill="currentColor" stroke="none"/>' },
        { id: 'ambos', corto: 'Todo', largo: 'Ver transportes y paradas',
          ico: '<rect x="2.5" y="7" width="12" height="9.5" rx="2.4"/><path d="M2.5 11.5h12M5.5 19.5 6.7 16.5M11.5 19.5l-1.2-3"/><path d="M18.8 21s3.7-3.2 3.7-6.2a3.7 3.7 0 1 0-7.4 0c0 3 3.7 6.2 3.7 6.2z"/><circle cx="18.8" cy="14.8" r="1.3" fill="currentColor" stroke="none"/>' }
    ];
    function pintaVista(caja) {
        const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : (v ? s.replace(/\{(\w+)\}/g, (m,k)=>v[k]!=null?v[k]:m) : s));
        // Un único interruptor: carril con tres detentes y un pulgar que
        // se desliza. Tocar un tercio del carril o arrastrar el pulgar
        // mueve la posición; flechas/Home/End también (role=slider).
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'vista-switch';
        sw.setAttribute('role', 'slider');
        sw.setAttribute('aria-label', T('Qué ver en el mapa'));
        sw.dataset.i18nLabel = 'Qué ver en el mapa';
        sw.setAttribute('aria-orientation', 'vertical');
        sw.setAttribute('aria-valuemin', '0');
        sw.setAttribute('aria-valuemax', '2');
        const marcas = ORDEN_VISTA.map(id => {
            const ui = VISTA_UI.find(v => v.id === id);
            return '<span class="vista-marca" aria-hidden="true">' + svgVista(ui.ico) + '</span>';
        }).join('');
        sw.innerHTML = '<span class="vista-rail" aria-hidden="true">' + marcas
            + '<span class="vista-thumb"></span></span>'
            + '<span class="vista-switch-txt"></span>';
        const desdeY = clientY => {
            const rail = sw.querySelector('.vista-rail');
            const r = rail.getBoundingClientRect();
            const f = r.height ? (clientY - r.top) / r.height : 0.5;
            return Math.max(0, Math.min(2, Math.floor(f * 3)));
        };
        let arrastrando = false;
        sw.addEventListener('pointerdown', e => {
            e.preventDefault(); e.stopPropagation();
            arrastrando = true;
            if (sw.setPointerCapture) { try { sw.setPointerCapture(e.pointerId); } catch { /* sin captura */ } }
            cierra(); setVista(ORDEN_VISTA[desdeY(e.clientY)]);
        });
        sw.addEventListener('pointermove', e => {
            if (!arrastrando) return;
            e.preventDefault(); e.stopPropagation();
            setVista(ORDEN_VISTA[desdeY(e.clientY)]);
        });
        const suelta = e => { arrastrando = false; if (e) e.stopPropagation(); };
        sw.addEventListener('pointerup', suelta);
        sw.addEventListener('pointercancel', suelta);
        sw.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
        sw.addEventListener('keydown', e => {
            const i = ORDEN_VISTA.indexOf(vista);
            let j = null;
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = Math.min(2, i + 1);
            else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = Math.max(0, i - 1);
            else if (e.key === 'Home') j = 0;
            else if (e.key === 'End') j = 2;
            if (j == null) return;
            e.preventDefault(); e.stopPropagation();
            cierra(); setVista(ORDEN_VISTA[j]);
        });
        caja.appendChild(sw);
        refrescaVista();
    }

    function monta() {
        const m = elMapa();
        if (!m || document.querySelector('.capas-ctl')) return true;
        const Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd() {
                const d = L.DomUtil.create('div', 'leaflet-bar capas-ctl');
                d.id = 'menuIzquierdo';
                L.DomEvent.disableClickPropagation(d);
                L.DomEvent.disableScrollPropagation(d);
                pinta(d);
                return d;
            }
        });
        m.addControl(new Ctl());
        m.on('click movestart', cierra);
        /* El raíl se repasa al soltar el mapa, no mientras se arrastra: a
         * media pasada la vista está a medio camino y los botones se pondrían
         * a parpadear. Y con un respiro, que un doble zoom son dos eventos. */
        let repaso = null;
        const repasa = () => {
            clearTimeout(repaso);
            repaso = setTimeout(() => { try { recalculaCobertura(); } catch (e) { console.warn('[capas] cobertura:', e); } }, 250);
        };
        m.on('moveend zoomend', repasa);
        cargaCobertura();
        avisa();
        return true;
    }

    window.Capas = {
        on,
        // ¿Este operador llega a lo que se está mirando? Mientras no haya
        // cobertura cargada, la respuesta es que sí: no se esconde nada.
        cubre: id => !fuera[id],
        lineaOn,
        filtrando,
        verTransportes,
        verParadas,
        get vista() { return vista; },
        setVista,
        get menuPlegado() { return menuPlegado; },
        setMenuPlegado,
        lineasDe,
        aplicaParadas,
        get estado() { return { ...estado }; },
        setLinea(modo, nombre, v) {
            if (!ocultas[modo]) return;
            if (v) { ocultas[modo].delete(clave(nombre)); estado[modo] = true; }
            else ocultas[modo].add(clave(nombre));
            avisa(); refrescaBotones();
        },
        // v221: encender por código (panel NAP) vale lo mismo que tocar
        // el icono: todas sus líneas y su geometría pedida. Apagar cierra
        // su panel: ningún desplegable huérfano de un modo apagado.
        /* Cualquier módulo puede decir «estoy trayendo datos de esta capa»:
         *   Capas.cargando('altres', promesaDeLasCeldasNAP)
         * o, sin promesa, Capas.ocupado('bus', true) ... false. */
        cargando(modo, tarea) {
            const libera = ocupa(modo);
            if (tarea && typeof tarea.then === 'function') tarea.then(libera, libera);
            else libera();
            return tarea;
        },
        ocupado(modo, si) {
            // Una PILA, no un hueco: refresca() se llama al mover y al hacer
            // zoom, así que se solapan varias cargas de la misma capa. Con un
            // solo hueco, la segunda pisaba la soltura de la primera y el
            // contador no bajaba nunca: el radar del taxi se quedó girando
            // para siempre en la primera prueba.
            if (!sueltas[modo]) sueltas[modo] = [];
            if (si) { sueltas[modo].push(ocupa(modo)); return; }
            const soltar = sueltas[modo].shift();
            if (soltar) soltar();
        },
        set(id, v) {
            if (!(id in estado)) return;
            estado[id] = !!v;
            if (estado[id]) { if (ocultas[id]) ocultas[id].clear(); pideGeometria(id); }
            else if (abierto === id) cierra();
            avisa(); refrescaBotones();
        }
    };

    /* Espera al mapa con tope y sin poder quedarse en bucle de errores.
     * Antes, si monta() reventaba, el clearInterval no llegaba a ejecutarse
     * y esto reintentaba cada 400 ms indefinidamente, lanzando el mismo
     * error una y otra vez. */
    let intentos = 0;
    const espera = setInterval(() => {
        if (++intentos > 150) {            // 60 s: o está, o no va a estar
            clearInterval(espera);
            console.warn('Capas: el mapa no ha aparecido; menú de capas sin montar');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            if (monta()) clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('Capas: no se ha podido montar el menú', e);
        }
    }, 400);
})();
