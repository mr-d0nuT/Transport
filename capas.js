/* ============================================================================
   TREN · BUS · METRO · TRAM — cuatro botones, cuatro capas
   ----------------------------------------------------------------------------
   Debajo del + y el − del zoom. Cada uno enciende o apaga, de ese modo a la vez:
   su trazado, sus vehículos en vivo y sus paradas en el mapa. Así se puede
   dejar el mapa con lo único que importa en ese momento.

   Lo que hay detrás de cada botón:
     🚆 tren   trazado de Rodalies y FGC (compilado) · trenes en vivo de los dos
     Ⓜ metro  trazado de la API de TMB · sin posiciones (TMB no las publica)
     🚋 tram   trazado por sus paradas · sin posiciones (la API v2 de AMB
               lleva congelada desde junio)
     🚌 bus    trazado de las 116 líneas de TMB, que se piden solo al encender
               la capa porque son 620 KB · sin posiciones

   El estado se guarda: el mapa vuelve como lo dejaste.
   ========================================================================== */
(function () {
    'use strict';

    const MODOS = [
        { id: 'tren', icono: '🚆', nombre: 'Tren', paradas: ['train', 'fgc'] },
        { id: 'metro', icono: 'Ⓜ', nombre: 'Metro', paradas: ['metro'] },
        { id: 'bus', icono: '🚌', nombre: 'Bus', paradas: ['bus', 'hbus'] },
        { id: 'tram', icono: '🚋', nombre: 'Tram', paradas: ['tram'] }
    ];
    const LLAVE = 'somhi_capas_v1';
    const LLAVE_L = 'somhi_lineas_v1';

    // El bus arranca apagado: son 116 líneas de TMB y a pie de calle tapan
    // el resto de la red. Quien las quiera, un toque y están (y se recuerda).
    const estado = {};
    MODOS.forEach(m => { estado[m.id] = m.id !== 'bus'; });
    try {
        const g = JSON.parse(localStorage.getItem(LLAVE) || '{}');
        Object.keys(estado).forEach(k => { if (typeof g[k] === 'boolean') estado[k] = g[k]; });
    } catch { /* primera vez */ }

    // --- líneas sueltas ------------------------------------------------------
    // Dentro de cada modo se puede apagar línea a línea. Se guarda lo APAGADO,
    // no lo encendido: así una línea nueva (un bus que AMB estrene mañana)
    // aparece sola en vez de quedarse invisible para siempre.
    const ocultas = {};
    MODOS.forEach(m => { ocultas[m.id] = new Set(); });
    try {
        const g = JSON.parse(localStorage.getItem(LLAVE_L) || '{}');
        Object.keys(ocultas).forEach(k => { if (Array.isArray(g[k])) ocultas[k] = new Set(g[k]); });
    } catch { /* primera vez */ }

    const clave = n => String(n || '').trim().toUpperCase();

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const on = id => estado[id] !== false;
    const lineaOn = (modo, nombre) => {
        const o = ocultas[modo];
        return !o || !o.has(clave(nombre));
    };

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
            const tipo = clave.split(':')[0];
            const quiero = visible[tipo] !== false;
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
            b.textContent = m.icono;
            b.title = m.nombre;
            b.setAttribute('aria-label', m.nombre);
            b.setAttribute('aria-pressed', String(on(m.id)));
            b.addEventListener('click', e => {
                e.preventDefault(); e.stopPropagation();
                if (abierto === m.id) cierra(); else abre(m.id, b);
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
