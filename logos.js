/* ===========================================================================
   logos.js — las marcas de cada operador, dibujadas una sola vez
   ---------------------------------------------------------------------------
   La geometría es la oficial de cada anagrama (FGC 2019, isotipo de Renfe
   Operadora, rombo de TMB), no un dibujo aproximado: así la señal del mapa y
   la ficha de la parada enseñan la misma marca que ves en la calle.

   Se usa en tres sitios:
     · paradas.js  — el panel de la señal clavada en el mapa
     · app.js      — la línea de debajo del nombre de la parada
     · vehicles.js / estimados.js — si algún día hace falta en las cápsulas

   Todas las funciones devuelven HTML listo para meter: nada de DOM.
   =========================================================================== */
(function () {
    'use strict';

    // Colores de marca (de los propios ficheros oficiales)
    const COLOR = {
        fgc:   '#93d500',   // verde FGC
        train: '#5b064b',   // morado Renfe Operadora
        metro: '#CE1126',   // rojo TMB
        tram:  '#007a33',   // verde TRAM
        bus:   '#d42e12',   // rojo de los buses de TMB
        hbus:  '#0a7b3e',
        cbus:  '#0a7b3e'
    };

    // --- FGC: las dos baules encadenadas -----------------------------------
    // El original las deja en el cuarto inferior derecho de un cuadro verde;
    // aquí el viewBox recorta justo el anagrama para poder centrarlo.
    const FGC = '<path d="M36.35,46.79H30.91a.39.39,0,0,1-.27-.68l10.59-9.83a3.64,3.64,0,0,0,1.15-2.65v-4.8a2.14,2.14,0,0,0-2.14-2.14H35.1a3,3,0,0,0-2,.77L21.35,38.07a.36.36,0,0,1-.26.11H18.45a.4.4,0,0,1-.4-.4V35.2a.41.41,0,0,1,.13-.29L30.57,23.59a5.89,5.89,0,0,1,4-1.53h5.88a6.5,6.5,0,0,1,6.51,6.51v4.8a8.74,8.74,0,0,1-2.83,6.45l-7.47,6.87a.43.43,0,0,1-.27.1"/>'
              + '<path d="M19.84,22.16,12.37,29a8.74,8.74,0,0,0-2.83,6.45v4.8a6.5,6.5,0,0,0,6.51,6.51h5.88a5.86,5.86,0,0,0,4-1.54L38.28,33.93a.39.39,0,0,0,.13-.29V31.07a.4.4,0,0,0-.39-.4H35.37a.42.42,0,0,0-.26.1L23.36,41.39a3,3,0,0,1-2,.77H16.22A2.14,2.14,0,0,1,14.08,40v-4.8a3.64,3.64,0,0,1,1.15-2.65l10.59-9.83a.39.39,0,0,0-.27-.68H20.11a.39.39,0,0,0-.27.1"/>';

    // --- Renfe: el círculo partido por las dos flechas ----------------------
    const RENFE = '<path d="M25.36 0q-.7 0-1.4.03L44.75 21H.38a25.37 25.37 0 0 0 24.98 29.75q.89.02 1.77-.07L6.29 29.75h44.08A25.4 25.4 0 0 0 25.36 0"/>'
                + '<path d="M13.9 2.75a25.7 25.7 0 0 0-10.25 9.49h18.03c.62 0 .93-.77.48-1.22zm23.4 45.01a25.5 25.5 0 0 0 9.77-9.25h-17.3c-.63 0-.94.77-.49 1.22l8.06 8.03z"/>';

    // --- Bus de perfil (el mismo de la señal de la calle) -------------------
    const BUS = '<path d="M1.8 1.1h13.4c1.7 0 3 .9 3.8 2.3l1.1 2c.2.4.3.8.3 1.3v1.8c0 .7-.5 1.2-1.2 1.2H1.8c-.7 0-1.2-.5-1.2-1.2V2.3c0-.7.5-1.2 1.2-1.2Z"/>'
              + '<rect x="2" y="2.5" width="4" height="3.1" rx=".5" fill="#fff"/>'
              + '<rect x="6.8" y="2.5" width="4" height="3.1" rx=".5" fill="#fff"/>'
              + '<rect x="11.6" y="2.5" width="4" height="3.1" rx=".5" fill="#fff"/>'
              + '<path d="M16.4 2.5h.9c.9 0 1.6.5 2 1.3l.8 1.8h-3.7Z" fill="#fff"/>'
              + '<circle cx="5.6" cy="10.3" r="2.3"/><circle cx="15.6" cy="10.3" r="2.3"/>'
              + '<circle cx="5.6" cy="10.3" r=".9" fill="#fff"/><circle cx="15.6" cy="10.3" r=".9" fill="#fff"/>';

    // --- Metro: el rombo de TMB ----------------------------------------------
    // Rombo de verdad: más ancho que alto y con las puntas vivas, como el de
    // las bocas de la calle. No vale un cuadrado girado con las esquinas
    // redondeadas, que es lo que parecía antes. La M va dibujada, no escrita:
    // a 15 px una letra de sistema se emborrona y aquí queda limpia.
    const EME = 'M152 272V100h54l44 146 44-146h54v172h-48v-97l-32 97h-36l-32-97v97z';
    const ROMBO = 'M250 0 500 193 250 386 0 193Z';

    function metro(color, clase) {
        return '<svg viewBox="-13 -13 526 412" class="' + (clase || 'mk-svg') + '"'
             + ' preserveAspectRatio="xMidYMax meet">'
             + '<path d="' + ROMBO + '" fill="' + (color || COLOR.metro) + '"'
             + ' stroke="#fff" stroke-width="24" stroke-linejoin="miter"'
             + ' stroke-miterlimit="4" paint-order="stroke"/>'
             + '<path d="' + EME + '" fill="#fff"/></svg>';
    }

    // Solo la M, para cuando el fondo ya es del color de la línea (la boca)
    function eme(tinta, clase) {
        return '<svg viewBox="146 94 208 184" class="' + (clase || 'mk-svg') + '">'
             + '<path d="' + EME + '" fill="' + (tinta || '#fff') + '"/></svg>';
    }

    // --- Tranvía de frente ---------------------------------------------------
    const TRAM = '<rect x="3" y="2" width="10" height="10" rx="2"/>'
               + '<rect x="5" y="4" width="6" height="3" rx="1" fill="#fff" opacity=".85"/>'
               + '<circle cx="5.5" cy="13" r="1.4"/><circle cx="10.5" cy="13" r="1.4"/>';

    // Cada marca con su lienzo propio: así no se deforma ninguna.
    const CAJA = {
        fgc:   { vb: '9.2 21.8 38.1 25.3', d: FGC },
        train: { vb: '0 0 50.75 50.75',    d: RENFE },
        bus:   { vb: '0 0 22 13',          d: BUS },
        hbus:  { vb: '0 0 22 13',          d: BUS },
        cbus:  { vb: '0 0 22 13',          d: BUS },
        tram:  { vb: '0 0 16 16',          d: TRAM }
    };

    // El dibujo suelto, para meter dentro de un panel que ya tiene su fondo.
    function marca(tipo, tinta, clase) {
        const c = CAJA[tipo];
        if (!c) return '';
        // El color va en style, no en el atributo fill: una regla CSS de
        // .pd-svg ganaría al atributo y dejaría todas las marcas blancas.
        return '<svg viewBox="' + c.vb + '" class="' + (clase || 'mk-svg') + '"'
             + ' style="fill:' + (tinta || '#fff') + '">' + c.d + '</svg>';
    }

    // La insignia completa: el cuadradito de color con la marca en blanco.
    // El metro va aparte porque su símbolo ES el rombo, no un dibujo dentro.
    function insignia(tipo, color, titulo) {
        const tit = titulo ? ' title="' + String(titulo).replace(/"/g, '&quot;') + '"' : '';
        if (tipo === 'metro') {
            return '<span class="mk mk-metro"' + tit + '>' + metro(color, 'mk-svg') + '</span>';
        }
        const fondo = tipo === 'bus' || tipo === 'hbus' || tipo === 'cbus'
            ? (color || COLOR[tipo] || COLOR.bus) : COLOR[tipo];
        if (!CAJA[tipo]) return '';
        return '<span class="mk mk-' + tipo + '" style="--mk:' + fondo + '"' + tit + '>'
             + marca(tipo, '#fff', 'mk-svg') + '</span>';
    }

    window.Logos = { marca, insignia, metro, eme, COLOR };
})();
