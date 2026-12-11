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

   El estado se guarda: el mapa vuelve como lo dejaste.
   ========================================================================== */
(function () {
    'use strict';

    // `marca` es la clave con la que logos.js dibuja el anagrama; `icono` es
    // el apaño de emergencia por si logos.js no llegara a cargar.
    const MODOS = [
        { id: 'renfe',  marca: 'train', icono: '🚆', nombre: 'Rodalies',     paradas: ['train'] },
        { id: 'fgc',    marca: 'fgc',   icono: '🚆', nombre: 'FGC',          paradas: ['fgc'] },
        { id: 'metro',  marca: 'metro', icono: 'Ⓜ', nombre: 'Metro',        paradas: ['metro'] },
        { id: 'bus',    marca: 'tmb',   icono: '🚌', nombre: 'Bus TMB',      paradas: ['bus'] },
        { id: 'amb',    marca: 'amb',   icono: '🚌', nombre: 'Bus AMB',      paradas: [] },
        { id: 'altres', marca: 'cbus',  icono: '🚌', nombre: 'Altres busos', paradas: ['hbus', 'cbus'] },
        { id: 'tram',   marca: 'tram',  icono: '🚋', nombre: 'Tram',         paradas: ['tram'] },
        // España entera desde el NAP, por celdas del viewport (nap.js).
        // Arranca encendida: fuera de Catalunya es la única red que hay, y
        // dentro manda la fuente propia (paradas.js descarta la duplicada).
        { id: 'nap',    marca: 'cbus',  icono: '🚌', nombre: 'España · NAP', paradas: ['nap'] }
    ];
    // v2: antes 'tren' era un único botón para Renfe y FGC.
    const LLAVE = 'somhi_capas_v2';
    const LLAVE_L = 'somhi_lineas_v2';

    // El bus arranca apagado: son 116 líneas de TMB y a pie de calle tapan
    // el resto de la red. Quien las quiera, un toque y están (y se recuerda).
    const APAGADOS = { bus: 1, amb: 1, altres: 1 };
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
        Object.keys(estado).forEach(k => { if (typeof g[k] === 'boolean') estado[k] = g[k]; });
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

    function abre(modo, boton) {
        cierra();
        abierto = modo;
        if (modo === 'nap' && window.Nap && window.Nap.pintaPanel) {
            const p = document.createElement('div');
            p.className = 'capas-lineas';
            L.DomEvent.disableClickPropagation(p);
            L.DomEvent.disableScrollPropagation(p);
            const ctl = boton.closest('.capas-ctl');
            ctl.parentNode.appendChild(p);
            const r = boton.getBoundingClientRect(), rc = ctl.parentNode.getBoundingClientRect();
            p.style.top = Math.max(0, r.top - rc.top) + 'px';
            p.style.left = (r.right - rc.left + 8) + 'px';
            refrescaBotones();
            window.Nap.pintaPanel(p, () => abre(modo, boton));
            return;
        }
        const lista = lineasDe(modo);
        const p = document.createElement('div');
        p.className = 'capas-lineas';
        L.DomEvent.disableClickPropagation(p);
        L.DomEvent.disableScrollPropagation(p);

        const T = s => (typeof window.t === 'function' ? window.t(s) : s);
        const todasFuera = !on(modo) || (lista.length > 0 && lista.every(l => !lineaOn(modo, l.nombre)));
        const cab = document.createElement('div');
        cab.className = 'cl-cab';
        const btnTodas = document.createElement('button');
        btnTodas.type = 'button';
        btnTodas.className = 'cl-todas';
        btnTodas.textContent = T(todasFuera ? 'Todos' : 'Ninguno');
        cab.appendChild(btnTodas);
        btnTodas.addEventListener('click', () => {
            if (todasFuera) { estado[modo] = true; ocultas[modo].clear(); }
            else { estado[modo] = false; }
            avisa(); abre(modo, boton);
        });
        p.appendChild(cab);

        const rejilla = document.createElement('div');
        rejilla.className = 'cl-rejilla';
        if (!lista.length) {
            rejilla.innerHTML = '<span class="cl-vacio">—</span>';
        }
        lista.forEach(l => {
            const c = document.createElement('button');
            c.type = 'button';
            const viva = on(modo) && lineaOn(modo, l.nombre);
            c.className = 'cl-chip' + (viva ? ' on' : '');
            c.style.setProperty('--c', l.color);
            c.textContent = l.nombre;
            c.title = l.nombre;
            c.addEventListener('click', () => {
                // Encender una línea con la capa apagada enciende la capa:
                // si no, parecería que el botón no hace nada.
                if (!on(modo)) { estado[modo] = true; lineasDe(modo).forEach(x => ocultas[modo].add(x.nombre)); }
                if (ocultas[modo].has(l.nombre)) ocultas[modo].delete(l.nombre);
                else ocultas[modo].add(l.nombre);
                avisa(); abre(modo, boton);
            });
            rejilla.appendChild(c);
        });
        p.appendChild(rejilla);

        // Las 116 líneas de TMB no están cargadas hasta que alguien las pide:
        // sin esto el desplegable salía vacío (o con las de AMB, que sí están)
        // y líneas como el 47 no aparecían por ningún lado.
        if (modo === 'bus' && window.Red && window.Red.cargaBus) {
            const t = window.Red.cargaBus();
            if (t && t.then) t.then(n => {
                if (n && abierto === modo && document.body.contains(boton)) abre(modo, boton);
            });
        }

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
                if (!INTERRUPTOR[m.id]) { abre(m.id, b); return; }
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
