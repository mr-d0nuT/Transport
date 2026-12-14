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
        tram:  '#008e78',   // verde TRAM (anagrama de 2024)
        bus:   '#d42e12',   // rojo de los buses de TMB
        hbus:  '#0a7b3e',
        cbus:  '#0a7b3e',
        bicing:'#E30613',   // rojo del círculo y la bici del anagrama
        taxi:  '#FFB300'    // ámbar del taxi metropolitano (AMB)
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
    // redondeadas, que es lo que parecía antes.
    //
    // La M NO va dibujada aquí: va como texto encima (clase .pd-g / <b>). Una
    // M en path, a 15 px de pantalla, sale emborronada —el navegador no la
    // ajusta a la rejilla de píxeles—, mientras que la misma letra en texto
    // sale limpia, igual que las letras de las cápsulas de los vehículos.
    const ROMBO = 'M250 0 500 193 250 386 0 193Z';

    function metro(color, clase) {
        return '<svg viewBox="-13 -13 526 412" class="' + (clase || 'mk-svg') + '"'
             + ' preserveAspectRatio="xMidYMid meet">'
             + '<path d="' + ROMBO + '" fill="' + (color || COLOR.metro) + '"'
             + ' stroke="#fff" stroke-width="24" stroke-linejoin="round"'
             + ' paint-order="stroke"/></svg>';
    }

    // --- TRAM: el anagrama de 2024 -------------------------------------------
    // Tres cuñas blancas sobre el cuadro verde. Geometría del fichero oficial
    // (la versión en negativo), trasladada al origen: el dibujo llega hasta el
    // borde del cuadro, así que aquí no se deja margen.
    const TRAM = '<path d="M0.3 0.2 L0 165.3 L102.9 62.6 L41.2 0 Z"/>'
               + '<path d="M154.5 113.6 L50.1 217.7 L221.2 217.6 L221.2 179.3 Z"/>'
               + '<path d="M125.4 0 L221.2 96.1 L221.3 0 Z"/>';

    // --- TMB: la mancha roja con las tres letras -----------------------------
    // Esta sí lleva sus dos colores dentro, porque la marca ES roja y blanca:
    // no es un dibujo en blanco al que luego se le pone un fondo detrás.
    const TMB_MANCHA = 'M.58 48.95s-5.86-20.36 19.65-37.92C35.99.18 60.77-3.25 76.19 3.37'
                     + ' 90.3 9.44 97.09 20.96 92.4 36.38 87.72 51.8 63.85 70.99 39.64 70.99'
                     + 'S7.66 57.97 7.66 46.43c0-21.93 26.27-33.8 26.27-33.8C.24 22.8.58 48.95.58 48.95';
    const TMB_LETRAS = 'M23.41 30.87h4.62l-3.84 13.71h5.74l3.84-13.71h4.61l1.26-4.51H24.68zm13.04 13.71h5.46'
                     + 'l3.13-11.18c.29-1.03.35-1.31.58-2.45-.1 1.9-.08 1.93-.1 3.4l-.05 10.23h4.27l6.04-10.79'
                     + 'c.73-1.32.85-1.58 1.55-2.94-.54 1.54-.65 1.88-1.06 3.22l-2.94 10.51h5.47l5.09-18.19h-8.22'
                     + 'l-4.24 7.8c-.9 1.76-1.14 2.22-2.1 4.46.2-1.65.24-2.06.34-3.86l.11-8.4h-8.22l-5.09 18.19Z'
                     + 'm25.27 0h11.13c1.43-.05 3.33-.11 5.08-1.5 1.19-.93 2-2.34 2.37-3.71.25-.9.41-2.09-.34-3.09'
                     + '-.52-.72-1.14-.9-1.83-1.11.67-.28 1.19-.49 1.82-.98.92-.72 1.8-1.85 2.18-3.19.33-1.16.25-2.37'
                     + '-.36-3.14-.99-1.34-3.08-1.42-4.2-1.47H66.8l-5.09 18.19Zm13.06-14.35c.51.02 1.73.08 1.32 1.58'
                     + '-.43 1.52-1.77 1.52-2.31 1.52h-3.2l.87-3.09h3.32Zm-1.77 6.91c.53.02 2.06.1 1.58 1.8-.13.46'
                     + '-.43.9-.8 1.18-.57.49-1.12.51-1.65.55h-3.61l.99-3.53H73Z';

    // --- AMB: el ángulo y el rombo -------------------------------------------
    // También con su color dentro: la marca de AMB es roja sobre blanco, no
    // un dibujo en blanco dentro de una caja de color.
    const AMB_ANGULO = 'M18.88.33c-.45-.44-1.16-.44-1.61 0L.33 17.28c-.44.45-.44 1.16 0 1.61l4.58 4.58'
                     + 'c.44.44 1.17.44 1.61 0L17.28 12.7c.45-.44 1.16-.44 1.61 0l10.77 10.76'
                     + 'c.44.44 1.16.44 1.6 0l4.58-4.58c.43-.45.43-1.16 0-1.61L18.88.33';
    const AMB_ROMBO = 'M24.06 28.92c.49.49.49 1.29 0 1.78l-5.09 5.09c-.49.49-1.29.49-1.79 0l-5.09-5.09'
                    + 'a1.25 1.25 0 0 1-.01-1.77l5.1-5.1c.49-.49 1.29-.5 1.78 0l5.09 5.09';

    function amb(clase) {
        return '<svg viewBox="0 0 36.2 36.2" class="' + (clase || 'mk-svg') + '"'
             + ' preserveAspectRatio="xMidYMid meet">'
             + '<path style="fill:#da322a" d="' + AMB_ANGULO + '"/>'
             + '<path style="fill:#da322a" d="' + AMB_ROMBO + '"/></svg>';
    }

    function tmb(clase) {
        return '<svg viewBox="0 0 94 71" class="' + (clase || 'mk-svg') + '"'
             + ' preserveAspectRatio="xMidYMid meet">'
             + '<path style="fill:#e30613" d="' + TMB_MANCHA + '"/>'
             + '<path style="fill:#fff" d="' + TMB_LETRAS + '"/></svg>';
    }

    // --- Bicing: el círculo con la bici dentro -----------------------------
    // El anagrama es un trazo, no una mancha, así que se dibuja con stroke y
    // toma el color de `color` (ver marca(), que lo pone junto al fill).
    const BICING = '<g fill="none" stroke="currentColor" stroke-width="1.9"'
                 + ' stroke-linecap="round" stroke-linejoin="round">'
                 + '<circle cx="5.9" cy="16.3" r="4.4"/>'
                 + '<circle cx="18.1" cy="16.3" r="4.4"/>'
                 + '<path d="M5.9 16.3h4.8l4.1-7.6"/>'
                 + '<path d="M10.7 16.3 9.1 9.3"/>'
                 + '<path d="M14.8 8.7l3.3 7.6"/>'
                 + '<path d="M7.7 8.6h2.8"/>'
                 + '<path d="M13.5 7.9h2.6"/>'
                 + '</g>';

    // --- Taxi: el coche de frente, como en el icono de AMB Taxi ------------
    // Va en negro sobre ámbar, que es como se ve en la calle y en su app; por
    // eso lleva los colores escritos y no toma el blanco de las demás marcas.
    const TAXI = '<g fill="#101010">'
               // el cartel del techo, separado del coche para que se lea
               + '<rect x="9.2" y="1.6" width="5.6" height="2.8" rx=".9"/>'
               + '<path d="M5.9 11.4 7.8 6.2C8.1 5.4 8.9 4.9 9.8 4.9h4.4c.9 0 1.7.5 2 1.3l1.9 5.2Z"/>'
               + '<rect x="2.7" y="10.6" width="18.6" height="7.4" rx="2.4"/>'
               + '<rect x="4.5" y="17.2" width="3.6" height="4.2" rx="1.4"/>'
               + '<rect x="15.9" y="17.2" width="3.6" height="4.2" rx="1.4"/>'
               + '</g>'
               // parabrisas y faros del color del fondo: sin esto el coche es
               // una mancha negra. El pasajero que lleva el icono de AMB se
               // queda fuera a propósito: a 28px no se distingue y solo
               // ensucia el parabrisas.
               + '<path fill="#FFB300" d="M8.3 10.2 9.5 6.9C9.6 6.6 9.9 6.4 10.2 6.4h3.6c.3 0 .6.2.7.5l1.2 3.3Z"/>'
               + '<circle fill="#FFB300" cx="5.8" cy="14.3" r="1.45"/>'
               + '<circle fill="#FFB300" cx="18.2" cy="14.3" r="1.45"/>';

    // Cada marca con su lienzo propio: así no se deforma ninguna.
    const CAJA = {
        fgc:   { vb: '9.2 21.8 38.1 25.3', d: FGC },
        train: { vb: '0 0 50.75 50.75',    d: RENFE },
        bus:   { vb: '0 0 22 13',          d: BUS },
        hbus:  { vb: '0 0 22 13',          d: BUS },
        cbus:  { vb: '0 0 22 13',          d: BUS },
        tram:  { vb: '0 0 221.3 217.8',    d: TRAM },
        bicing:{ vb: '0 0 24 24',          d: BICING },
        taxi:  { vb: '0 0 24 24',          d: TAXI }
    };

    // El dibujo suelto, para meter dentro de un panel que ya tiene su fondo.
    function marca(tipo, tinta, clase) {
        const c = CAJA[tipo];
        if (!c) return '';
        // El color va en style, no en el atributo fill: una regla CSS de
        // .pd-svg ganaría al atributo y dejaría todas las marcas blancas.
        // `color` además de `fill`: un anagrama de trazo (Bicing) usa
        // stroke="currentColor" y sin esto saldría negro.
        const t = tinta || '#fff';
        return '<svg viewBox="' + c.vb + '" class="' + (clase || 'mk-svg') + '"'
             + ' style="fill:' + t + ';color:' + t + '">' + c.d + '</svg>';
    }

    // La insignia completa: el cuadradito de color con la marca en blanco.
    // El metro va aparte porque su símbolo ES el rombo, no un dibujo dentro.
    function insignia(tipo, color, titulo) {
        const tit = titulo ? ' title="' + String(titulo).replace(/"/g, '&quot;') + '"' : '';
        if (tipo === 'metro') {
            return '<span class="mk mk-metro"' + tit + '>' + metro(color, 'mk-svg')
                 + '<b>M</b></span>';
        }
        if (tipo === 'tmb') {
            return '<span class="mk mk-tmb"' + tit + '>' + tmb('mk-svg') + '</span>';
        }
        if (tipo === 'amb') {
            return '<span class="mk mk-amb"' + tit + '>' + amb('mk-svg') + '</span>';
        }
        if (tipo === 'taxi') {
            return '<span class="mk mk-taxi" style="--mk:' + COLOR.taxi + '"' + tit + '>'
                 + marca('taxi', '#101010', 'mk-svg') + '</span>';
        }
        const fondo = tipo === 'bus' || tipo === 'hbus' || tipo === 'cbus'
            ? (color || COLOR[tipo] || COLOR.bus) : COLOR[tipo];
        if (!CAJA[tipo]) return '';
        return '<span class="mk mk-' + tipo + '" style="--mk:' + fondo + '"' + tit + '>'
             + marca(tipo, '#fff', 'mk-svg') + '</span>';
    }

    window.Logos = { marca, insignia, metro, tmb, amb, COLOR };
})();
