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

    // El bus arranca apagado: son 116 líneas de TMB y a pie de calle tapan
    // el resto de la red. Quien las quiera, un toque y están (y se recuerda).
    const estado = {};
    MODOS.forEach(m => { estado[m.id] = m.id !== 'bus'; });
    try {
        const g = JSON.parse(localStorage.getItem(LLAVE) || '{}');
        Object.keys(estado).forEach(k => { if (typeof g[k] === 'boolean') estado[k] = g[k]; });
    } catch { /* primera vez */ }

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const on = id => estado[id] !== false;

    function guarda() {
        try { localStorage.setItem(LLAVE, JSON.stringify(estado)); } catch { /* modo privado */ }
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
                estado[m.id] = !on(m.id);
                b.classList.toggle('on', on(m.id));
                b.setAttribute('aria-pressed', String(on(m.id)));
                avisa();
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
        avisa();
        return true;
    }

    window.Capas = {
        on,
        aplicaParadas,
        get estado() { return { ...estado }; },
        set(id, v) { estado[id] = !!v; const b = document.querySelector(`.capa-btn[data-modo="${id}"]`); if (b) { b.classList.toggle('on', !!v); b.setAttribute('aria-pressed', String(!!v)); } avisa(); }
    };

    const espera = setInterval(() => { if (elMapa() && window.L && monta()) clearInterval(espera); }, 400);
})();
