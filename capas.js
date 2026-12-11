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
        { id: 'altres', marca: 'cbus',  icono: '🚌', nombre: 'Altres busos', color: '#12b76a', paradas: ['hbus', 'cbus'] },
        { id: 'tram',   marca: 'tram',  icono: '🚋', nombre: 'Tram',         color: '#00a896', paradas: ['tram'] },
        // España entera desde el NAP, por celdas del viewport (nap.js).
        // Arranca encendida: fuera de Catalunya es la única red que hay, y
        // dentro manda la fuente propia (paradas.js descarta la duplicada).
        { id: 'nap',    marca: 'cbus',  icono: '🚌', nombre: 'España · NAP', color: '#3b82f6', paradas: ['nap'] }
    ];
    // v2: antes 'tren' era un único botón para Renfe y FGC.
    const LLAVE = 'somhi_capas_v2';
    const LLAVE_L = 'somhi_lineas_v2';

    // v169: los vehículos en vivo se ven al abrir, sin tocar nada. Bus y
    // AMB arrancaban apagados y en el móvil no se veía ni un transporte en
    // movimiento: esa era la app «vacía». Solo «altres» (sin posiciones en
    // vivo) arranca apagado.
    const APAGADOS = { altres: 1 };
    // Modos con vehículos en vivo: apagarlos vale para ESTA sesión. Lo
    // persistido no puede dejar la app sin vehículos al reabrirla (un
    // estado guardado corrupto o de una sesión de pruebas apagaba bus,
    // metro y trenes para siempre y parecía que no había transporte).
    const VIVOS = { renfe: 1, fgc: 1, metro: 1, bus: 1, amb: 1, tram: 1 }; // v175: tram y sus líneas, al abrir
    // Quién funciona como interruptor de un toque (sin desplegable) y quién
    // abre su lista de líneas.
    const INTERRUPTOR = { tram: 1, altres: 1 };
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

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const on = id => estado[id] !== false;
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
        if (!vistas.size && CATALOGO[modo]) CATALOGO[modo].forEach(([n,c]) => apunta(n,c));
        if (modo === 'bus' && catalogoBus) catalogoBus.forEach(([n,c]) => { if (!/^L\d+N?S?$/.test(n) && n !== 'FM') apunta(n,c); });
        return [...vistas.entries()]
            .map(([nombre, color]) => ({ nombre, color }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'ca', { numeric: true }));
    }

    // Las paradas las repinta app.js cada vez que buscas: por eso esto se
    // vuelve a aplicar desde allí, y no solo al pulsar un botón.
    function aplicaParadas() {
        const capa = window.markersLayer || (typeof markersLayer !== 'undefined' ? markersLayer : null);
        const marcas = window.stopMarkers || (typeof stopMarkers !== 'undefined' ? stopMarkers : null);
        if (!capa || !marcas) return;
        const visible = {};
        MODOS.forEach(m => m.paradas.forEach(t => { visible[t] = on(m.id); }));
        Object.entries(marcas).forEach(([clave, marca]) => {
            const modo = marca._modoCapa || null;
            let quiero = modo
                ? on(modo)
                : visible[clave.split(':')[0]] !== false;
            if (quiero && modo && filtrando(modo) && marca._stop) {
                const raw = marca._stop.lines;
                const ls = Array.isArray(raw) ? raw : String(raw || '').split(/[^A-Za-z0-9.]+/).filter(Boolean);
                quiero = ls.length ? ls.some(l => lineaOn(modo, l)) : false;
            }
            const esta = capa.hasLayer(marca);
            if (quiero && !esta) capa.addLayer(marca);
            else if (!quiero && esta) capa.removeLayer(marca);
        });
    }

    function avisa() {
        guarda();
        aplicaParadas();
        window.dispatchEvent(new CustomEvent('capaschange', { detail: { ...estado } }));
    }

    // --- el desplegable de líneas, a la derecha del botón --------------------
    let abierto = null;   // id del modo con el panel abierto

    function refrescaBotones() {
        MODOS.forEach(m => {
            const b = document.querySelector(`.capa-btn[data-modo="${m.id}"]`);
            if (!b) return;
            b.classList.toggle('on', on(m.id));
            b.classList.toggle('abierto', abierto === m.id);
            b.setAttribute('aria-pressed', String(on(m.id)));
        });
    }

    function cierra() {
        const p = document.querySelector('.capas-lineas');
        if (p) p.remove();
        abierto = null;
        refrescaBotones();
    }

    let botonAbierto = null;
    function pideGeometria(modo) {
        if (!window.Red) return;
        const fn = modo === 'bus' ? window.Red.cargaBus : modo === 'metro' ? window.Red.cargaMetro : null;
        if (fn) { const r = fn(); if (r && r.catch) r.catch(() => {}); }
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
        const p = document.querySelector('.capas-lineas');
        if (p && p.querySelector('.cl-chip')) return;   // ya hay líneas: quieto
        abre(abierto, botonAbierto, true);
    });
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
        const repintaChips = () => {
            p.querySelectorAll('.cl-chip').forEach(ch => {
                ch.classList.toggle('on', on(modo) && lineaOn(modo, ch.dataset.linea));
            });
            const fuera = !on(modo) || (lista.length > 0 && lista.every(l => !lineaOn(modo, l.nombre)));
            btnTodas.textContent = T(fuera ? 'Todos' : 'Ninguno');
            refrescaBotones();
        };
        btnTodas.addEventListener('click', () => {
            const fuera = !on(modo) || (lista.length > 0 && lista.every(l => !lineaOn(modo, l.nombre)));
            if (fuera) { estado[modo] = true; ocultas[modo].clear(); }
            else { estado[modo] = false; }
            avisa(); repintaChips();
        });
        p.appendChild(cab);

        const rejilla = document.createElement('div');
        rejilla.className = 'cl-rejilla';
        if (!lista.length) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'cl-vacio cl-reintenta';
            b.textContent = T('Cargando líneas… toca para reintentar');
            b.addEventListener('click', () => { pideGeometria(modo); abre(modo, boton); });
            rejilla.appendChild(b);
        }
        lista.forEach(l => {
            const c = document.createElement('button');
            c.type = 'button';
            const viva = on(modo) && lineaOn(modo, l.nombre);
            c.className = 'cl-chip' + (viva ? ' on' : '');
            c.style.setProperty('--c', l.color);
            c.textContent = l.nombre;
            c.title = l.nombre; c.dataset.linea = l.nombre;
            c.addEventListener('click', () => {
                // «Seleccionar L1» tiene que enseñar la L1, no apagarla:
                // con todas encendidas, tocar una la aísla; tocándola
                // aislada vuelven todas; en cualquier otro estado, alterna.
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
                avisa(); repintaChips();
            });
            rejilla.appendChild(c);
        });
        p.appendChild(rejilla);

        // Las 116 líneas de TMB no están cargadas hasta que alguien las pide:
        // sin esto el desplegable salía vacío (o con las de AMB, que sí están)
        // y líneas como el 47 no aparecían por ningún lado.
        if (!sinPedir) pideGeometria(modo);
        if (modo === 'bus' && !catalogoBus) {
            cargaCatalogoBus().then(() => {
                const p2 = document.querySelector('.capas-lineas');
                if (abierto === 'bus' && document.body.contains(boton) && !(p2 && p2.querySelector('.cl-chip'))) abre('bus', boton, true);
            });
        }

        ['pointerdown','touchstart','mousedown','click','dblclick'].forEach(ev =>
            p.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
        const ctl = boton.closest('.capas-ctl');
        ctl.parentNode.appendChild(p);
        const r = boton.getBoundingClientRect(), rc = ctl.parentNode.getBoundingClientRect();
        p.style.top = Math.max(0, r.top - rc.top) + 'px';
        p.style.left = (r.right - rc.left + 8) + 'px';
        refrescaBotones();
    }

    function pinta(caja) {
        caja.innerHTML = '';
        MODOS.forEach(m => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'capa-btn' + (on(m.id) ? ' on' : '');
            b.dataset.modo = m.id;
            if (m.color) b.style.setProperty('--modo', m.color);
            const marca = window.Logos && window.Logos.insignia(m.marca, null, m.nombre);
            if (marca) b.innerHTML = marca; else b.textContent = m.icono;
            b.title = m.nombre;
            b.setAttribute('aria-label', m.nombre);
            b.setAttribute('aria-pressed', String(on(m.id)));
            // Dos clases de botón:
            //   · El tram y los «altres busos» son interruptores: un toque
            //     los enciende, otro los apaga. Su desplegable no servía de
            //     gran cosa y estorbaba.
            //   · Rodalies, FGC, metro y los buses de TMB y AMB abren su
            //     lista para encender y apagar línea a línea, todas o ninguna.
            // En los interruptores el desplegable sigue a mano manteniendo el
            // dedo (o con el botón derecho), por si alguien quiere afinar.
            let largo = null, fueLargo = false;
            const suelta = () => { clearTimeout(largo); largo = null; };
            if (INTERRUPTOR[m.id]) {
                b.addEventListener('pointerdown', () => {
                    fueLargo = false;
                    suelta();
                    if (!lineasDe(m.id).length) return;
                    largo = setTimeout(() => { fueLargo = true; abre(m.id, b); }, 550);
                });
                ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, suelta));
                b.addEventListener('contextmenu', e => { e.preventDefault(); abre(m.id, b); });
            }
            b.addEventListener('click', e => {
                e.preventDefault(); e.stopPropagation();
                suelta();
                if (fueLargo) { fueLargo = false; return; }
                if (abierto === m.id) { cierra(); return; }
                if (!INTERRUPTOR[m.id]) {
                    if (!on(m.id)) { estado[m.id] = true; ocultas[m.id].clear(); avisa(); pideGeometria(m.id); }
                    abre(m.id, b); return;
                }
                cierra();
                estado[m.id] = !on(m.id);
                // Al encender se ven TODAS: si quedara un filtro de líneas de
                // la otra vez, encender la capa no enseñaría nada y parecería
                // que el botón está roto.
                if (estado[m.id]) ocultas[m.id].clear();
                avisa();
                refrescaBotones();
                // Las líneas de TMB son 620 KB y no se piden hasta que hacen
                // falta: encender la capa es justo cuando hacen falta.
                if (estado[m.id] && m.id === 'bus' && window.Red && window.Red.cargaBus) window.Red.cargaBus();
            });
            caja.appendChild(b);
        });
    }

    function monta() {
        const m = elMapa();
        if (!m || document.querySelector('.capas-ctl')) return true;
        const Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd() {
                const d = L.DomUtil.create('div', 'leaflet-bar capas-ctl');
                L.DomEvent.disableClickPropagation(d);
                L.DomEvent.disableScrollPropagation(d);
                pinta(d);
                return d;
            }
        });
        m.addControl(new Ctl());
        m.on('click movestart', cierra);
        avisa();
        return true;
    }

    window.Capas = {
        on,
        lineaOn,
        filtrando,
        lineasDe,
        aplicaParadas,
        get estado() { return { ...estado }; },
        setLinea(modo, nombre, v) {
            if (!ocultas[modo]) return;
            if (v) ocultas[modo].delete(clave(nombre)); else ocultas[modo].add(clave(nombre));
            avisa();
        },
        set(id, v) { estado[id] = !!v; const b = document.querySelector(`.capa-btn[data-modo="${id}"]`); if (b) { b.classList.toggle('on', !!v); b.setAttribute('aria-pressed', String(!!v)); } avisa(); }
    };

    const espera = setInterval(() => { if (elMapa() && window.L && monta()) clearInterval(espera); }, 400);
})();
