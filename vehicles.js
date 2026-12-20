/* ============================================================================
   EN MARCHA — dónde está ahora cada tren, y cómo se mueve
   ----------------------------------------------------------------------------
   Dos fuentes, las dos oficiales y las dos reales. Aquí no se inventa ninguna
   posición: si un operador no la publica, su vehículo no sale en el mapa.

     FGC   dadesobertes.fgc.cat, «posicionament-dels-trens». GPS, línea, destino,
           próximas paradas y ocupación coche a coche. CORS abierto y sin clave:
           la app lo lee directamente, funcione o no el relé.

     RENFE visor oficial de Renfe/Adif (tiempo-real.renfe.com). GPS, retraso en
           minutos, próxima estación con hora de llegada, vía y accesibilidad,
           para Rodalies, Cercanías y Media/Larga Distancia. No manda CORS, así
           que pasa por el relé; sin relé, el mapa enseña solo los de FGC.

   El origen se refresca cada 20 s. Entre una lectura y la siguiente el icono
   no salta: se interpola de la posición vieja a la nueva, así que se ve avanzar.
   ========================================================================== */
(function () {
    'use strict';

    const REFRESCO = 20000;      // cada cuánto se pregunta (lo que tarda el origen)
    const DESLIZA = 19000;       // cuánto dura el viaje del icono entre dos lecturas
    const DESLIZA_PARADO = 2500; // v188: si ya consta parado, el icono llega ya
    const ZOOM_MIN = 8;          // v219: a zoom regional los trenes siguen visibles (compactos)
    const CADUCA = 150000;       // sin noticias de un tren en 2,5 min, fuera
    // Edad máxima del DATO, no de la recepción: un payload viejo repetido
    // cada 20 s (relé sirviendo la última flota, ODS congelado, visor que
    // no mueve un tren en marcha) se declara obsoleto y se aguanta hasta
    // aquí —nunca cero trenes plausibles por una fuente lenta—, pero a la
    // media hora esa posición ya no es un tren, es un fantasma, y sale
    // aunque siga viniendo en cada respuesta.
    const EDAD_MAX_DATO = 1800000;

    // Colores de FGC (los oficiales de cada servicio). Los de Renfe ya los tiene
    // la app en RENFE_COLORS.
    const FGC_COLORS = {
        S1: '#0077C8', S2: '#73B043', S3: '#F8B133', S4: '#E40613', S5: '#6E2585',
        S6: '#00A19A', S7: '#A6093D', S8: '#E6007E', S9: '#95C11F',
        L6: '#8F4199', L7: '#B5651D', L8: '#E94E9C', L12: '#B0D2E8',
        R5: '#003B7E', R6: '#9B4F96', R50: '#003B7E', R60: '#9B4F96',
        M1: '#202830', M2: '#202830', MM: '#202830', FV: '#0A57A3',
        R53: '#003B7E', R63: '#9B4F96', S81: '#E6007E',
        RL1: '#F39200', RL2: '#009640', RT1: '#39D4CC', RT2: '#F965DE'
    };

    const colorDe = (linea, red) => {
        const l = String(linea || '').toUpperCase();
        if (red === 'fgc') return FGC_COLORS[l] || '#F07D00';
        if (typeof RENFE_COLORS !== 'undefined' && RENFE_COLORS[l]) return '#' + RENFE_COLORS[l];
        return '#EC0000';
    };

    const rele = () => (typeof RELAY !== 'undefined' ? RELAY : null);
    const fgcApi = () => (typeof FGC_API !== 'undefined' ? FGC_API : 'https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets');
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

    const vivos = new Map();     // id → { marker, de, a, t0, datos }
    let capa = null, reloj = null, cuadro = null, pidiendo = false;
    let ultimaZona = null;       // zona ya preguntada (v185): zoom-in no re-pide
    let tiraGen = 0;             // v216: plazo total; lo tardío no pinta
    let vueloGen = 0;            // generación dueña de `pidiendo` (la vista puede relevarla)
    let tiraPendiente = false;   // pidieron otro ciclo en vuelo: no se pierde, va al acabar
    // Datos ya caducados por edad (id+firma): si la fuente sigue repitiendo
    // exactamente el mismo dato, no resucita como tren nuevo en el ciclo
    // siguiente. En cuanto el dato cambia, la firma es otra y entra.
    const datosCaducados = new Map();
    const ultimaFlotaOk = { renfe: 0, fgc: 0 }; // v219: última respuesta buena por red

    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    // --- perfil de deslizamiento con velocidad continua ---------------------
    // Antes el icono iba en recta temporal (k lineal) entre lecturas: al
    // arrancar salía de la estación ya a velocidad de crucero, al frenar se
    // paraba de golpe, y en cada refresco la velocidad cambiaba de escalón.
    // Hermite cúbico con derivadas m0/m1 relativas a la velocidad media del
    // tramo: m0=0 arranque suave desde el andén, m1=0 frenada hasta parar,
    // m0=m1=1 crucero lineal. Con m en [0,2] el avance es monótono: nunca
    // retrocede ni se pasa del destino.
    function perfilDesliza(k, m0, m1) {
        k = clamp(k, 0, 1);
        m0 = clamp(m0 == null ? 1 : m0, 0, 2);
        m1 = clamp(m1 == null ? 1 : m1, 0, 2);
        const k2 = k * k, k3 = k2 * k;
        return clamp((k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) + (k3 - k2) * m1, 0, 1);
    }
    function perfilDerivada(k, m0, m1) {
        k = clamp(k, 0, 1);
        m0 = clamp(m0 == null ? 1 : m0, 0, 2);
        m1 = clamp(m1 == null ? 1 : m1, 0, 2);
        const k2 = k * k;
        return Math.max(0, (3 * k2 - 4 * k + 1) * m0 + (-6 * k2 + 6 * k) + (3 * k2 - 2 * k) * m1);
    }
    // Cuánto dura el deslizamiento hasta la lectura nueva. Manda la cadencia
    // real de los datos (dtDatos: desde que se vio la coordenada anterior),
    // no el reloj de sondeo: si el relé/ODS repite la misma posición un
    // ciclo (caché de 20 s), la siguiente trae 40 s de viaje y deslizarla en
    // 19 s era ir al doble y luego congelarse 20 s. Parado: entrar ya
    // (v188, <=2,5 s). Llegando con la ETA encima: icono y cuenta atrás
    // llegan juntos. Y nunca a velocidad absurda para un regional.
    function durDesliza(o) {
        if (o.parado) return Math.round(clamp(o.dist / 12 * 1000, 900, DESLIZA_PARADO));
        const dt = o.dtDatosMs || REFRESCO;
        let dur = clamp(dt * 0.98, 3000, DESLIZA);
        if (!o.eraParado && dt > 26000 && o.dist > 300
            && (o.velPrev == null || o.velPrev > 3) && o.dist / (dt / 1000) > 3)
            dur = Math.min(dt * 0.98, 38000);
        if (o.distSig != null && o.distSig <= 80 && o.etaEnSeg != null
            && o.etaEnSeg >= 0 && o.etaEnSeg <= 25)
            dur = clamp(o.etaEnSeg * 1000, DESLIZA_PARADO, dur);
        if (o.dist > 0) dur = Math.max(dur, Math.min(DESLIZA, o.dist / 45 * 1000));
        if (o.dist < 80) dur = Math.min(dur, 8000);
        return Math.round(dur);
    }
    // Un salto que ni un AVE hace en ese tiempo es un pico GPS o un id
    // reutilizado, no un tren: se retiene una lectura a la espera de que la
    // siguiente lo confirme (ver coloca). 95 m/s = 342 km/h de margen.
    const esImplausible = (dist, dtSeg) => dist > 95 * Math.max(1, dtSeg || 0) + 250;
    // ETA oficial utilizable en la ficha: vencida hace rato con el icono aún
    // lejos de la siguiente no es «Llegando», es un dato viejo; y una ETA a
    // más de 3 h para la siguiente parada es un error de parseo/horario.
    function etaUtil(eta, ahora, distSig) {
        if (!eta) return null;
        if (eta - ahora > 180 * 60000) return null;
        if (ahora - eta > 120000 && distSig != null && distSig > 400) return null;
        return eta;
    }
    // El icono enseña línea, destino, retraso exacto y pausa: si cambia
    // cualquiera hay que repintarlo (antes el +2 se quedaba +2 con la ficha
    // ya en +4, porque solo se repintaba al cruzar el umbral de 5).
    const iconoCambia = (a, b) => !a || a.linea !== b.linea || a.destino !== b.destino
        || (a.retraso || 0) !== (b.retraso || 0) || !!a.parado !== !!b.parado
        || !!a.degradado !== !!b.degradado || !!a.obsoleto !== !!b.obsoleto;
    // Identidad del dato de un vehículo: posición y lo que la sitúa en su
    // viaje. La hora de recepción y la del payload NO entran a propósito:
    // repetir la misma firma con una hora nueva sigue siendo el mismo dato
    // viejo, y su edad corre desde que se vio por primera vez.
    const firmaDato = v => [v.red, v.linea, v.lat, v.lon, v.destino || '',
        v.siguiente || '', v.eta || '', v.parado || '', v.siguientes?.map(p => p.codigo).join(',') || '',
        v.deCodigo || '', v.sigCodigo || ''].join('|');
    let encendido = false;

    // --- icono -------------------------------------------------------------
    // Una cápsula del color de la línea con tres cosas: el dibujo del vehículo
    // que es, el número de la línea y a dónde va. De lejos se queda solo con el
    // dibujo y el número, que si no el mapa es una pared de texto. El puntito
    // que late dice que ese dato acaba de llegar, no es un adorno.
    // ------------------------------------------------------------------
    // LOS VEHÍCULOS, DE FRENTE
    // Cada transporte visto de cara, como en las señales de la calle: el bus
    // con su parabrisas y sus faros, el tranvía con el pantógrafo y los
    // raíles, el metro saliendo del túnel, el tren moderno con el morro
    // redondo y el de siempre con su caja en el techo, el funicular subiendo
    // la pendiente y el teleférico colgado del cable.
    // De perfil y a 13 px no se distinguía un tren de un autobús; de frente,
    // sí. Los huecos son huecos de verdad (fill-rule evenodd), así que el
    // dibujo funciona sobre cualquier fondo.
    // ------------------------------------------------------------------
    const DIBUJO = {
        bus: '<path fill-rule="evenodd" d="M5.1 1.9h9.8a2.7 2.7 0 0 1 2.7 2.7v9.6a1.7 1.7 0 0 1-1.7 1.7H4.1a1.7 1.7 0 0 1-1.7-1.7V4.6a2.7 2.7 0 0 1 2.7-2.7Z'
            + 'M4.7 4.2h10.6v4.6H4.7Z'
            + 'M5.9 11.1a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z'
            + 'M14.1 11.1a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z'
            + 'M8.6 10.9h2.8v2.6H8.6Z"/>'
            + '<path d="M4.4 16.1h2.9v1.9H4.4ZM12.7 16.1h2.9v1.9h-2.9Z"/>'
            + '<path d="M1.3 5.4h1.1v2.6H1.3ZM17.6 5.4h1.1v2.6h-1.1Z"/>',
        tram: '<path d="M9.4 0.2h1.2v1.9H9.4Z"/><path d="M6.1 1h7.8v.9H6.1Z"/>'
            + '<path fill-rule="evenodd" d="M5.6 2.9h8.8a2.5 2.5 0 0 1 2.5 2.5v8.6a1.6 1.6 0 0 1-1.6 1.6H4.7a1.6 1.6 0 0 1-1.6-1.6V5.4a2.5 2.5 0 0 1 2.5-2.5Z'
            + 'M5 5.1h10v4.3H5Z'
            + 'M6.4 11.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z'
            + 'M13.6 11.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z"/>'
            + '<path d="M3.4 16.6h13.2v1.2H3.4Z"/><path d="M7 15.6h1.2v1H7ZM11.8 15.6h1.2v1h-1.2Z"/>',
        metro: '<path fill-rule="evenodd" d="M10 1.1a8.6 8.6 0 0 1 8.6 8.6v.9h-2.5v-.9A6.1 6.1 0 0 0 10 3.6 6.1 6.1 0 0 0 3.9 9.7v.9H1.4v-.9A8.6 8.6 0 0 1 10 1.1Z"/>'
            + '<path fill-rule="evenodd" d="M7.3 5.6h5.4a2 2 0 0 1 2 2v6.6a1.5 1.5 0 0 1-1.5 1.5H6.8a1.5 1.5 0 0 1-1.5-1.5V7.6a2 2 0 0 1 2-2Z'
            + 'M6.6 7.6h6.8v3.4H6.6Z'
            + 'M7.6 12.2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z'
            + 'M12.4 12.2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/>'
            + '<path d="M4.6 16.6h10.8v1.1H4.6Z"/>',
        tren: '<path fill-rule="evenodd" d="M10 1.4c3.5 0 6 2.5 6 6v6.6a1.9 1.9 0 0 1-1.9 1.9H5.9A1.9 1.9 0 0 1 4 14V7.4c0-3.5 2.5-6 6-6Z'
            + 'M10 3.2c-2.5 0-4.1 1.8-4.2 4.5-.02.45.3.8.75.8h6.9c.45 0 .77-.35.75-.8C14.1 5 12.5 3.2 10 3.2Z'
            + 'M5.9 10.2h8.2v1.9H5.9Z"/>'
            + '<path d="M4.6 17h10.8v1.1H4.6Z"/><path d="M6.6 15.6h1.5v1.4H6.6ZM11.9 15.6h1.5v1.4h-1.5Z"/>',
        trenc: '<path d="M7.6.6h4.8v1.7H7.6Z"/>'
            + '<path fill-rule="evenodd" d="M5.6 2.3h8.8a2.2 2.2 0 0 1 2.2 2.2v9.9a1.6 1.6 0 0 1-1.6 1.6H5a1.6 1.6 0 0 1-1.6-1.6V4.5a2.2 2.2 0 0 1 2.2-2.2Z'
            + 'M4.9 4.4h4.4v4.2H4.9Z'
            + 'M10.7 4.4h4.4v4.2h-4.4Z'
            + 'M8.9 10.2h2.2v2.4H8.9Z'
            + 'M6.1 10.4a1.05 1.05 0 1 1 0 2.1 1.05 1.05 0 0 1 0-2.1Z'
            + 'M13.9 10.4a1.05 1.05 0 1 1 0 2.1 1.05 1.05 0 0 1 0-2.1Z"/>'
            + '<path d="M4.4 16.4h11.2v1.1H4.4Z"/>',
        funi: '<path d="M16.9 2.4 17.9 3.4 3.4 17.9 2.4 16.9Z"/>'
            + '<path d="M14.9 1.2 16.1 2.4 14.6 3.9 13.4 2.7ZM4.4 11.7 5.6 12.9 4.1 14.4 2.9 13.2Z"/>'
            + '<g transform="rotate(-45 10 10)"><g transform="translate(0 -4.2)">'
            + '<path fill-rule="evenodd" d="M5.4 7.4h9.2a1.7 1.7 0 0 1 1.7 1.7v2.1a1.7 1.7 0 0 1-1.7 1.7H5.4a1.7 1.7 0 0 1-1.7-1.7V9.1a1.7 1.7 0 0 1 1.7-1.7Z'
            + 'M4.7 9h3v2.3h-3Z M8.5 9h3v2.3h-3Z M12.3 9h3v2.3h-3Z"/>'
            + '<path d="M6.2 13.4h1.8v1.4H6.2ZM12 13.4h1.8v1.4H12Z"/>'
            + '</g></g>',
        cable: '<path d="M1.4 3.4 18.6 1.2l.2 1.6L1.6 5Z"/><path d="M9.4 3.8h1.2v2.8H9.4Z"/>'
            + '<path fill-rule="evenodd" d="M6.4 6.3h7.2a2 2 0 0 1 2 2v5.5a2.2 2.2 0 0 1-2.2 2.2H6.6a2.2 2.2 0 0 1-2.2-2.2V8.3a2 2 0 0 1 2-2Z'
            + 'M5.8 8.5h8.4v4.3H5.8Z"/>'
    };

    // Qué dibujo le toca a cada origen. FGC lleva el tren clásico y Renfe el
    // morro moderno: son dos redes y se distinguen de un vistazo.
    const TIPO_RED = { fgc: 'trenc', renfe: 'tren', amb: 'bus', tmb: 'bus',
                       bus: 'bus', tram: 'tram', metro: 'metro' };
    // …salvo que la propia línea diga otra cosa: FGC lleva funiculares y
    // cremalleras, y el nombre de la línea es quien lo sabe.
    function tipoDe(red, linea) {
        const n = String(linea || '');
        if (red === 'fgc' && n === 'FV') return 'funi';
        if (/funicular|funi\b/i.test(n)) return 'funi';
        if (/(aeri|telef)/i.test(n)) return 'cable';
        if (/cremallera/i.test(n)) return 'trenc';
        return TIPO_RED[red] || 'tren';
    }

    // El destino largo no cabe: "Barcelona - Estació de França" ocupa media
    // pantalla. Se corta por donde no duele.
    function denominacion(v) {
        let d = String(v.destino || '').trim();
        if (!d) return '';
        d = d.replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '');
        return d.length > 27 ? d.slice(0, 26).trimEnd() + '…' : d;
    }

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : s);


    // Al abrir la ficha, la cápsula del vehículo quedaba justo debajo y se veían
    // las dos cosas encima. Mientras la ficha está abierta la cápsula se esconde;
    // al cerrarla (tocando fuera, o el mismo vehículo otra vez) vuelve.
    // Dentro del propio 'popupclose', Leaflet todavía contesta que la ficha
    // está abierta (la quita del mapa después de avisar), así que el evento
    // dice lo que pasa y isPopupOpen() solo se consulta fuera de él.
    function fichaAbierta(mk) {
        return !!((window.Fichas && window.Fichas.vehiculoAbierto && window.Fichas.vehiculoAbierto(mk))
            || (mk.isPopupOpen && mk.isPopupOpen()));
    }
    function actualizaFicha(mk, html) {
        if (window.Fichas && window.Fichas.actualizaVehiculo
            && window.Fichas.actualizaVehiculo(mk, html)) return;
        if (mk.setPopupContent) mk.setPopupContent(html);
    }
    function tapa(mk, seleccionado) {
        const el = mk.getElement();
        if (el) el.classList.toggle('veh-seleccionado',
            seleccionado === undefined ? fichaAbierta(mk) : !!seleccionado);
    }
    // v212: móvil bottom sheet fija (fichas.js), escritorio popup normal.
    function enganchaTapa(mk, getHTML, clave) {
        const abre = () => {
            tapa(mk, true);
            const x = vivos.get(clave.slice(2));
            if (x && window.Red && window.Red.pulsaVehiculo) {
                const v = x.datos;
                const destino = v.destino && estacionDe(v, '', v.destino);
                window.Red.pulsaVehiculo(mk, v.red, v.lineaFiltro || v.linea, destino, colorDe(v.linea, v.red));
            }
            reparteVehiculos(true);
        };
        const cierra = () => {
            if (window.Red && window.Red.quitaPulso) window.Red.quitaPulso(mk);
            tapa(mk, false); reparteVehiculos(true);
            if (window.registraCogible) window.registraCogible(null, clave);
        };
        if (window.Fichas && window.Fichas.enganchaVehiculo)
            window.Fichas.enganchaVehiculo(mk, getHTML, abre, cierra, clave);
        // Popup perezoso: getHTML registra el cogible, y eso solo debe
        // pasar al abrir ESTA ficha, no al crear cada marcador.
        else if (mk.bindPopup) mk.bindPopup(getHTML, { className: 'veh-popup', closeButton: false });
    }

    function icono(v) {
        const c = colorDe(v.linea, v.red);
        const tipo = tipoDe(v.red, v.linea);
        const dest = denominacion(v);
        // Abajo, a dónde va y el retraso. Si está parado en la estación, las
        // barritas de pausa en vez del retraso.
        // v216: degradado/obsoleto no presume de directo: sin retraso en la
        // cápsula y sin pulse (veh-obsoleto), como ya declara su ficha.
        const noFiable = !!(v.degradado || v.obsoleto);
        const cola = v.parado
            ? `<i class="veh-stop" title="${esc(T('parado en la estación'))}"></i>`
            : (!noFiable && v.retraso > 0 ? `<span class="veh-t veh-mal">+${v.retraso}</span>` : '');
        const abajo = (dest || cola)
            ? `<span class="veh-r2">${dest ? `<span class="veh-d">${esc(dest)}</span>` : ''}${cola}</span>`
            : '';
        // El vehículo NO es una parada: la parada es un cartel rectangular
        // clavado en el suelo con un poste, y el vehículo es una chapa
        // redonda que flota, con su línea en una pestaña del color de la
        // línea encima. Forma distinta y colores al revés, para no
        // confundirlos ni de lejos.
        return L.divIcon({
            className: 'veh-icon veh-' + v.red,
            html: `<div class="veh${v.parado ? ' veh-parado' : ''}${noFiable ? ' veh-obsoleto' : ''}" style="--c:${c};--ct:${tinta(c)};--cg:${sobreBlanco(c)}">
                     ${abajo}
                     <b class="veh-l">${esc(v.linea)}</b>
                     <span class="veh-chapa">
                       <svg class="veh-ico" viewBox="0 0 20 20" aria-hidden="true">${DIBUJO[tipo]}</svg>
                       <i class="veh-pulse"></i>
                     </span>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }

    const nombreRenfe = c => {
        if (typeof renfeStation !== 'function') return '';
        const s = renfeStation(c);
        return s ? s.name : '';
    };
    const nombreFgc = c => {
        if (typeof fgcStation !== 'function') return '';
        const s = fgcStation(c);
        return s ? s.name : '';
    };

    // El dibujo va sobre la chapa BLANCA, y hay líneas amarillas o verde
    // pistacho que sobre blanco no se ven. Si el color es muy claro se
    // oscurece lo justo para que el dibujo se lea, sin dejar de ser su color.
    function sobreBlanco(c) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
        if (!m) return c || '#333';
        let r = parseInt(m[1].slice(0, 2), 16),
            g = parseInt(m[1].slice(2, 4), 16),
            b = parseInt(m[1].slice(4, 6), 16);
        const luz = () => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        for (let i = 0; i < 24 && luz() > 0.52; i++) {
            r = Math.round(r * 0.92); g = Math.round(g * 0.92); b = Math.round(b * 0.92);
        }
        return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
    }

    // Texto legible encima del color de la línea (hay líneas amarillas)
    function tinta(c) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
        if (!m) return '#fff';
        const n = parseInt(m[1], 16);
        const l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
        return l > 0.62 ? '#12161c' : '#fff';
    }

    // Hora de llegada a la siguiente parada, en ms: Renfe manda ISO u
    // «HH:MM»; FGC puede traerla en properes_parades. Sin hora válida, null:
    // la ficha no inventa una cuenta atrás.
    function etaMs(v) {
        const e = v && v.eta;
        if (!e) return null;
        if (typeof e === 'number') return e;
        const d = new Date(e);
        if (!isNaN(d)) return d.getTime();
        const m = String(e).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        if (!m) return null;
        const hoy = new Date();
        hoy.setHours(+m[1], +m[2], +(m[3] || 0), 0);
        let t = hoy.getTime();
        // La hora sin fecha se resuelve al día más cercano: 00:05 a las
        // 23:58 es dentro de 7 min, y 23:59 a las 00:01 era hace 2 min
        // (antes salía una ETA a casi 24 h vista y la cuenta atrás mentía).
        const ahora = Date.now();
        if (t < ahora - 12 * 3600000) t += 24 * 3600000;
        else if (t > ahora + 12 * 3600000) t -= 24 * 3600000;
        return t;
    }

    const distM = (aLat, aLon, bLat, bLon) => Math.hypot(
        (aLat - bLat) * 111320,
        (aLon - bLon) * 111320 * Math.cos(aLat * Math.PI / 180));

    function estacionDe(v, codigo, nombre) {
        const busca = typeof renfeStation === 'function' && v.red === 'renfe' ? renfeStation
            : typeof fgcStation === 'function' && v.red === 'fgc' ? fgcStation : null;
        if (busca && codigo) { const e = busca(codigo); if (e) return e; }
        const lista = v.red === 'renfe'
            ? (typeof RENFE_STATIONS !== 'undefined' ? RENFE_STATIONS : [])
            : (typeof FGC_STATIONS !== 'undefined' ? FGC_STATIONS : []);
        const e = lista.find(x => mismoNombre(x[1], nombre));
        return e ? { name: e[1], lat: e[2], lon: e[3] } : null;
    }

    // ¿A qué hora salió de la parada indicada? Si la app lo vio arrancar
    // (parado -> en marcha), esa hora es observada. Si ya venía en marcha
    // al abrir, se estima por el avance entre las dos estaciones y la ETA
    // oficial, y la ficha la marca «aprox.»: honesto, sin inventar precisión.
    function registraSalida(vivo, v) {
        const ahora = Date.now();
        if (v.parado) {
            if (vivo.paradoEn !== v.parado) {
                // Llegó en algún momento desde la última lectura en marcha:
                // la mitad del intervalo acota el error mejor que «ahora»
                // (que siempre llegaba hasta 20 s tarde).
                let desde = ahora;
                const previo = vivo.datos;
                if (previo && previo !== v && !previo.parado && vivo.vistoAntes) {
                    const dt = ahora - vivo.vistoAntes;
                    if (dt > 4000 && dt <= 60000) desde = ahora - Math.min(15000, dt / 2);
                }
                vivo.paradoEn = v.parado;
                vivo.paradoDesde = desde;
            }
            vivo.ultimoParadoVisto = ahora;
            return;
        }
        if (vivo.paradoEn) {
            const de = vivo.paradoEn;
            const e = estacionDe(v, '', de);
            const d = e ? distM(v.lat, v.lon, e.lat, e.lon) : null;
            // La bandera de parado parpadea un ciclo con el tren aún en el
            // andén: eso no es haber salido. Se espera a verlo fuera.
            if (d != null && d <= 60) return;
            // Salida retrodatada por la distancia ya recorrida desde el
            // andén con aceleración de tren (~0,55 m/s²), acotada por la
            // última lectura parado: la hora con segundos se acerca a la
            // real en vez de ser siempre la del refresco que lo vio fuera.
            let atras = d != null ? Math.sqrt(2 * Math.max(0, d - 30) / 0.55) * 1000 : 0;
            if (vivo.ultimoParadoVisto)
                atras = Math.min(atras, (ahora - vivo.ultimoParadoVisto) + 10000);
            atras = Math.min(atras, 60000);
            vivo.salida = { de, en: Math.round(ahora - atras), aprox: atras > 6000 };
            vivo.paradoEn = '';
            vivo.paradoDesde = null;
            return;
        }
        const de = v.saliendoDe || '';
        if (!de) return;
        if (vivo.salida && vivo.salida.de === de && vivo.salida.en) return;
        const eta = etaMs(v);
        const eDe = estacionDe(v, '', de);
        const eSig = estacionDe(v, v.sigCodigo, v.siguiente);
        if (!eDe) { vivo.salida = { de, en: null, aprox: true }; return; }
        const dDe = distM(v.lat, v.lon, eDe.lat, eDe.lon);
        // Con velocidad entre lecturas, la salida es distancia/velocidad
        // (con un 15 % por el arranque, más lento que el crucero). La
        // fórmula por fracción del tramo con la ETA explotaba cuando el
        // tren iba pegado a la siguiente con ETA lejana (salidas de hace
        // horas); queda de reserva y acotada.
        let vel = null;
        const previo = vivo.datos;
        if (previo && previo !== v && vivo.crudo && vivo.crudoDesde) {
            const dt = (ahora - vivo.crudoDesde) / 1000;
            if (dt >= 4 && dt <= 90)
                vel = distM(vivo.crudo[0], vivo.crudo[1], v.lat, v.lon) / dt;
        }
        let en = null;
        if (vel && vel > 3) {
            en = ahora - Math.min(90 * 60000, dDe / Math.max(vel, 4) * 1150);
        } else if (eta && eta > ahora && eta - ahora <= 90 * 60000 && eSig) {
            const dSig = distM(v.lat, v.lon, eSig.lat, eSig.lon);
            const frac = Math.max(0.02, Math.min(0.98, dDe / Math.max(1, dDe + dSig)));
            const edad = (frac / (1 - frac)) * (eta - ahora);
            en = ahora - Math.min(edad, 4 * (eta - ahora) + 10 * 60000, 90 * 60000);
        }
        vivo.salida = { de, en: en ? Math.round(Math.min(en, ahora)) : null, aprox: true };
    }

    // La ficha (v184): destino en grande, salida de la parada indicada con
    // su hora (segundos) y siguiente parada con cuenta atrás viva en
    // minutos y segundos. El diseño vive en fichas.js, compartido con
    // bus/metro estimados.
    // La línea puede tener ramales y trenes semidirectos. Solo usamos
    // secuencias comerciales compatibles con la unidad y el día de servicio.
    function recorridoRenfe(d, v) {
        const numero = String(v.id || '').match(/^renfe:0*(\d+)$/)?.[1];
        const codigo = x => String(x || '').split(':').pop();
        const nombre = x => pelado(x).replace(/^BARCELONA|^BCN/, '');
        const dias = [0, -1].map(delta => {
            const dia = new Date(v.datoHora || Date.now());
            dia.setDate(dia.getDate() + delta);
            dia.setHours(0,0,0,0);
            const clave = dia.getFullYear() + String(dia.getMonth()+1).padStart(2,'0') +
                String(dia.getDate()).padStart(2,'0');
            return { inicio:dia.getTime(), activos:new Set(d.dates[clave] || []) };
        });
        if (!v.destino || !(v.siguiente || v.parado || v.sigCodigo)) return null;
        const opciones = new Map();
        for (const [pi, p] of d.pats.entries()) {
            const linea = d.lines[p[0]][0];
            if (pelado(linea) !== pelado(v.linea) && !(numero && /^reg/i.test(linea))) continue;
            const indices = p[2], terminal = d.stops[indices.at(-1)];
            if (v.destCodigo ? codigo(terminal[0]) !== codigo(v.destCodigo)
                : nombre(terminal[1]) !== nombre(v.destino)) continue;
            for (let i=0; i<indices.length; i++) {
                const s = d.stops[indices[i]];
                if (v.sigCodigo ? codigo(s[0]) !== codigo(v.sigCodigo)
                    : nombre(s[1]) !== nombre(v.siguiente || v.parado)) continue;
                let desde = i;
                if (v.parado && nombre(v.parado) !== nombre(s[1])) {
                    if (!i || nombre(d.stops[indices[i-1]][1]) !== nombre(v.parado)) continue;
                    desde--;
                }
                const clave = indices.slice(desde).map(x => codigo(d.stops[x][0])).join('/');
                const horas = p[4], cum = d._cum[pi];
                for (let j=0; j<horas.length; j+=2) {
                    if (numero && String(d.trenes?.[pi]?.[j/2] || '').replace(/^0+/, '') !== numero) continue;
                    for (const dia of dias) {
                        if (!dia.activos.has(horas[j])) continue;
                        const salida = dia.inicio + horas[j+1]*60000;
                        if (dia === dias[1] && salida + cum.at(-1)*60000 < dias[0].inicio) continue;
                        const previa = opciones.get(clave);
                        if (!previa) opciones.set(clave, {pi, desde, salida});
                        else if (previa.salida !== salida || previa.pi !== pi) previa.salida = null;
                    }
                }
            }
        }
        // Sin número solo mostramos las paradas si todas las variantes
        // coinciden. No asignamos una hora de otra expedición.
        if (opciones.size !== 1) return null;
        const {pi, desde, salida} = opciones.values().next().value;
        return d.pats[pi][2].slice(desde).map((idx,k) => {
            const [code,name,lat,lon] = d.stops[idx];
            return {code:codigo(code),name,lat,lon,
                horario: numero && salida ? salida + d._cum[pi][desde+k]*60000 : null};
        });
    }

    let horarioRenfe = null, peticionHorario = null;
    function completaFichaRenfe(vivo) {
        if (!vivo || horarioRenfe || typeof ensureRenfeMD !== 'function') return;
        peticionHorario ||= ensureRenfeMD().finally(() => { peticionHorario = null; });
        peticionHorario.then(d => {
            horarioRenfe = d;
            // Durante la descarga puede haberse cerrado la ficha o avanzado
            // el tren. Repinta exclusivamente al dueño con su último dato.
            if (vivos.get(vivo.datos.id) === vivo && fichaAbierta(vivo.marker))
                actualizaFicha(vivo.marker, ficha(vivo.datos, vivo));
        }).catch(() => { /* la próxima parada en directo sigue disponible */ });
    }

    function ficha(v, vivo, registra) {
        const c = colorDe(v.linea, v.red);
        const chips = [];
        // v217: si es TU vehículo, la ficha lee verdadViaje (misma
        // siguiente, hora y retraso que HUD e interior).
        const verdadFicha = typeof window.verdadViajeFicha === 'function'
            ? window.verdadViajeFicha({ linea: v.linea, destino: v.destino,
                siguiente: v.parado || v.siguiente, lat: v.lat, lon: v.lon }) : null;
        const retrasoFicha = verdadFicha ? verdadFicha.retrasoMin : v.retraso;
        const estadoDesde = vivo ? Math.min(vivo.datoDesde || vivo.visto || Infinity,
            v.datoHora || Infinity) : (v.datoHora || null);
        const estadoUmbral = 50000;
        const sinPosicionActual = v.red === 'fgc' && (v.obsoleto ||
            (estadoDesde && Date.now() - estadoDesde > estadoUmbral));
        // Sin dato de retraso no se afirma «en hora»: chip fuera.
        if (v.red === 'renfe') {
            if (retrasoFicha != null) chips.push(retrasoFicha > 0
                ? { texto: `+${retrasoFicha} min`, clase: 'vp-chip-mal' }
                : { texto: T('en hora'), clase: 'vp-chip-ok' });
        } else if (!sinPosicionActual && v.enHora != null) chips.push(v.enHora
            ? { texto: T('en hora'), clase: 'vp-chip-ok' }
            : { texto: T('con retraso'), clase: 'vp-chip-mal' });
        if (v.degradado) chips.push({ texto: T('Directo no fiable hoy'), clase: 'vp-chip-mal' });
        if (v.via) chips.push({ texto: T('vía') + ' ' + v.via });
        if (v.ocupacion != null) chips.push({ texto: `👥 ${v.ocupacion}%` });
        if (v.accesible) chips.push({ texto: '♿' });
        const id = String(v.id || '').replace(/^[a-z]+:/, '');
        chips.push({ texto: (v.red === 'fgc' ? 'FGC' : 'Renfe') + (id.length <= 8 ? ' ' + id : '') });
        const salida = vivo && vivo.salida;
        const eSig = v.siguiente ? estacionDe(v, v.sigCodigo, v.siguiente) : null;
        const datos = {
            linea: v.linea, destino: v.destino, color: c, tinta: tinta(c), sobre: sobreBlanco(c),
            // La edad del dato es desde que la coordenada cambió (o se
            // confirmó parado), no desde el último sondeo: una posición
            // repetida por caché/túnel envejece en la ficha aunque el
            // sondeo siga respondiendo.
            // v215: fuente degradada no se vende como GPS en vivo.
            estadoTipo: v.degradado ? 'estimado' : 'gps',
            estadoDesde, estadoUmbral, estadoObsoleto: !!v.obsoleto, esFgc: v.red === 'fgc',
            paradoEn: v.parado || '',
            paradoDesde: v.parado && vivo ? vivo.paradoDesde : null,
            salioDe: !v.parado ? ((salida && salida.de) || v.saliendoDe || '') : '',
            salioEn: !v.parado && salida ? salida.en : null,
            salioAprox: !!(salida && salida.aprox),
            siguiente: verdadFicha && verdadFicha.siguiente ? verdadFicha.siguiente
                : (v.siguiente && !mismoNombre(v.siguiente, v.parado) ? v.siguiente : ''),
            llegaEn: sinPosicionActual ? null : verdadFicha && verdadFicha.llegaEn != null ? verdadFicha.llegaEn
                : etaUtil(etaMs(v), Date.now(),
                    eSig ? distM(v.lat, v.lon, eSig.lat, eSig.lon) : null),
            pasoLinea: !sinPosicionActual && !verdadFicha ? v.pasoLinea : null,
            fuenteHora: !sinPosicionActual ? v.fuenteHora : null,
            anteriorFgc: !sinPosicionActual && !verdadFicha ? v.siguientes?.[0]?.anterior : null,
            proximas: v.red === 'fgc' && v.siguientes?.length
                ? v.siguientes.slice(1).map(p =>
                    verdadFicha?.proximas?.find(q => pelado(p.nombre) === pelado(q.nombre)) || { nombre: p.nombre, en: sinPosicionActual ? null : p.en,
                        anterior: sinPosicionActual ? null : p.anterior })
                : verdadFicha ? verdadFicha.proximas : [],
            // v214: «Voy a cogerlo» también en trenes GPS; app.js encadena
            // las estaciones reales de la línea hacia su destino.
            coger: !!((v.parado || v.siguiente) && v.destino && window.registraCogible),
            cogerClave: 'v:' + v.id,
            chips
        };
        let nodes;
        if (v.red === 'renfe') {
            if (registra) completaFichaRenfe(vivo);
            nodes = horarioRenfe && recorridoRenfe(horarioRenfe, v);
            if (nodes?.length) {
                const pos = v.parado ? 1 : 0;
                const sig = nodes[pos];
                if (sig && !datos.siguiente) {
                    datos.siguiente = sig.name;
                    datos.llegaEn = null;
                }
                if (sig && mismoNombre(datos.siguiente, sig.name)) {
                    if (Number.isFinite(datos.llegaEn)) sig.en = datos.llegaEn;
                    datos.proximas = nodes.slice(pos+1).map(n =>
                        verdadFicha?.proximas?.find(p => pelado(p.nombre) === pelado(n.name)) ||
                        {nombre:n.name, horario:n.horario});
                }
            }
        }
        // v216: solo la ficha abierta (o la que se está abriendo) registra
        // su cogible; un refresco de otro tren jamás pisa el tuyo.
        if (datos.coger && (registra || (vivo && fichaAbierta(vivo.marker))))
            window.registraCogible({
                clave: datos.cogerClave, nodes,
                linea: v.linea, destino: v.destino, color: c, modo: 'RAIL', red: v.red,
                siguiente: v.parado || v.siguiente, sigCodigo: v.parado ? '' : (v.sigCodigo || ''),
                paradasFgc: v.red === 'fgc' && v.siguientes?.length
                    ? [v.codigoParado, ...v.siguientes.map(p => p.codigo)].filter(Boolean) : null,
                horasFgc: v.red === 'fgc' && !sinPosicionActual && v.siguientes?.length
                    ? [...(v.codigoParado ? [null] : []), ...v.siguientes.map(p => p.en ?? null)] : null,
                eta: v.parado && v.red === 'fgc' ? null : datos.llegaEn, paradaEta: datos.siguiente,
                numeroTren: v.red === 'renfe' && /^\d{1,8}$/.test(id) ? id : null });
        if (window.Fichas && window.Fichas.vehiculoHTML) return window.Fichas.vehiculoHTML(datos);
        return `<div class="veh-pop" style="--c:${c};--ct:${tinta(c)};--cg:${sobreBlanco(c)}">`
            + `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span></div></div>`;
    }

    // --- lectura de los dos orígenes ---------------------------------------
    const conPlazo = (u, ms) => fetch(u, { cache: 'no-store',
        signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined });
    // La API publica variantes (R61/R62/R5R…) que no están en el panel de
    // líneas: sin normalizar, aislar R6/R5 las escondía y parecía que FGC
    // no pintaba. La etiqueta conserva la línea real; el filtro usa la base.
    const lineaFiltroFgc = l => {
        const n = String(l || '?').trim().toUpperCase();
        if (/^M[12]$/.test(n)) return 'MM';
        if (n === 'S81') return 'S8';
        if (/^R6[123R]$/.test(n)) return 'R6';
        if (/^R5[3R]$/.test(n)) return 'R5';
        return n;
    };
    // Identidad para lecturas sin id (FGC sin id/ut, Renfe sin codTren):
    // antes el id llevaba las coordenadas (cada refresco nacía un marcador
    // nuevo y el viejo quedaba fantasma 2,5 min) o colapsaban todos en
    // «renfe:undefined» teletransportándose unos sobre otros. Ahora se
    // empareja con el vivo más cercano de su línea/destino a distancia
    // recorrible desde su última lectura; si no hay, id sintético por
    // línea/destino/celda, estable mientras no aparezca otro igual.
    function idEstableSinId(red, lineaFiltro, destino, lat, lon, reclamados) {
        let mejor = null, mejorD = Infinity;
        vivos.forEach((vivo, id) => {
            if (reclamados.has(id) || !vivo.datos || !vivo.crudo || vivo.datos.red !== red) return;
            if ((vivo.datos.lineaFiltro || vivo.datos.linea) !== lineaFiltro) return;
            if (destino && vivo.datos.destino && !mismoNombre(destino, vivo.datos.destino)) return;
            const dt = Math.max(1, (Date.now() - (vivo.crudoDesde || vivo.visto)) / 1000);
            const d = distM(vivo.crudo[0], vivo.crudo[1], lat, lon);
            if (d <= Math.min(4000, 95 * dt + 400) && d < mejorD) { mejor = id; mejorD = d; }
        });
        if (mejor) return mejor;
        const base = red + ':sinid:' + lineaFiltro + '|' + (destino || '')
            + '|' + lat.toFixed(2) + ',' + lon.toFixed(2);
        let id = base, n = 2;
        while (reclamados.has(id)) id = base + '#' + (n++);
        return id;
    }
    function previoDeId(id) {
        const vivo = vivos.get(id);
        if (!vivo || !vivo.datos || !vivo.crudo) return null;
        // La velocidad se mide desde que esa coordenada se vio por primera
        // vez: si la caché la repitió un ciclo, el viaje es de 40 s, no 20.
        return { lat: vivo.crudo[0], lon: vivo.crudo[1], cuando: vivo.crudoDesde || vivo.visto };
    }

    // v216: huella de la flota FGC. Si ODS/caché repite el payload entero
    // (posiciones, siguientes y horas) más de 100 s, es dato congelado:
    // se marca obsoleto con su hora real en vez de fingir GPS fresco.
    let huellaFgc = '', huellaFgcDesde = 0;
    // FGC publica objetos JSON separados por punto y coma. Algunas
    // respuestas los envuelven en una lista. Respetar el orden del operador.
    function paradasFgc(valor) {
        let filas = valor;
        if (!Array.isArray(filas)) {
            const txt = String(valor || '').trim();
            try { filas = JSON.parse(txt); }
            catch {
                filas = txt.split(';').map(parte => {
                    try { return JSON.parse(parte); } catch { return null; }
                });
            }
        }
        const resultado = [];
        for (const f of Array.isArray(filas) ? filas : [filas]) {
            const codigo = String(f?.parada || '').trim();
            if (!codigo || resultado.at(-1)?.codigo === codigo) continue;
            resultado.push({ codigo, nombre: nombreFgc(codigo) || codigo,
                hora: f.hora || f.temps || f.arribada || '' });
        }
        return resultado;
    }

    // El GPS de FGC incluye códigos de parada, pero las previsiones se
    // publican por separado. Identificar la expedición, no solo su línea.
    function horasFgc(v, viaje, horario, ahora) {
        const ruta = v.siguientes;
        if (!ruta.length) return;
        let horas, fuente;
        if (viaje?.paradas?.length) {
            let k = 0;
            horas = ruta.map(p => {
                const idx = viaje.paradas.findIndex((q,i) => i >= k && q.estacion === p.codigo);
                if (idx < 0) return null;
                k = idx + 1;
                const paso = viaje.paradas[idx];
                return paso.llega ?? paso.sale;
            });
            fuente = 'Previsión FGC';
        }
        const valida = h => Number.isFinite(h) && h >= ahora && h <= ahora + 3 * 3600000;
        // Si el GPS y el horario van desfasados, se conserva la hora
        // publicada sin presentarla como una llegada inminente.
        ruta.forEach((p,i) => {
            const h = horas?.[i];
            if (Number.isFinite(h) && h < ahora && h >= ahora - 10 * 60000) p.anterior = h;
        });
        if (!viaje && horario && typeof scheduleDepartures === 'function') {
            // Si falta el directo, solo usar un horario compatible único.
            // La siguiente estación debe ser inminente y el resto idéntico.
            const idx = horario.stops.findIndex(x => x[0] === 'FGC:' + ruta[0].codigo);
            if (idx < 0) return;
            let pasos;
            if (ruta.length === 1) {
                // La terminal no tiene salidas en ese sentido. Recuperar la
                // hora de llegada desde el último tramo de la expedición.
                pasos = [];
                const anteriores = new Set(horario.pats.filter(p => p[2].length >= 2 &&
                    p[2].at(-1) === idx).map(p => p[2].at(-2)));
                for (const ant of anteriores) {
                    const salidas = scheduleDepartures(horario, ant, {
                        mode:'fgcsched', horizon:120, recientesMin:60, individuales:true
                    });
                    for (const d of salidas) {
                        const {pi,k} = d.itin, cum = horario._cum[pi];
                        if (horario.pats[pi][2][k+1] !== idx) continue;
                        pasos.push({...d, itin:{...d.itin,k:k+1},
                            arriveAt:d.arriveAt+(cum[k+1]-cum[k])*60000});
                    }
                }
            } else pasos = scheduleDepartures(horario, idx, {
                mode:'fgcsched', horizon:120, individuales:true
            });
            const compatibles = pasos.filter(d => {
                const {pi, k} = d.itin, seq = horario.pats[pi][2];
                const equivalente = {M1:'MM', M2:'MM', S81:'S8'}[v.linea];
                if ((d.line !== v.linea && d.line !== equivalente) || seq.length - k !== ruta.length) return false;
                if (!k || d.arriveAt < ahora) return false;
                if (equivalente === 'MM' && v.origenFgc && horario.stops[seq[0]][0] !== 'FGC:' + v.origenFgc) return false;
                const anterior = horario.stops[seq[k-1]][0];
                if (v.codigoParado && anterior !== 'FGC:' + v.codigoParado) return false;
                return ruta.every((p,i) => horario.stops[seq[k+i]][0] === 'FGC:' + p.codigo);
            }).sort((a,b) => a.arriveAt-b.arriveAt);
            const candidatas = compatibles.filter(d => {
                const {pi,k} = d.itin, cum = horario._cum[pi];
                return d.arriveAt - ahora <= (cum[k] - cum[k-1] + (v.codigoParado ? 5 : 1)) * 60000;
            });
            if (candidatas.length !== 1) {
                // Un paso de la línea no es la ETA de este vehículo.
                // Mostrarlo por separado sin enviarlo a la guía de viaje.
                if (compatibles.length && !v.eta) v.pasoLinea = compatibles[0].arriveAt;
                return;
            }
            const d = candidatas[0], {pi,k} = d.itin, cum = horario._cum[pi];
            horas = ruta.map((p,i) => d.arriveAt + (cum[k+i] - cum[k]) * 60000);
            fuente = 'Horario FGC';
        }
        let anterior = 0;
        ruta.forEach((p, i) => {
            const h = horas?.[i];
            if (valida(h) && h >= anterior) {
                p.en = anterior = h;
                v.fuenteHora = fuente;
            }
        });
        if (ruta[0].en) v.eta = ruta[0].en;
    }

    async function datosPasoFgc() {
        const acota = async fn => {
            if (!fn) return null;
            let timer;
            try {
                return await Promise.race([fn(), new Promise(ok => { timer = setTimeout(() => ok(null), 3000); })]);
            } catch { return null; }
            finally { clearTimeout(timer); }
        };
        const [rt, horario] = await Promise.all([
            acota(typeof fgcRt === 'function' && fgcRt),
            acota(typeof ensureFgcSched === 'function' && ensureFgcSched)
        ]);
        return { viajes: new Map((rt || []).map(t => [t.id, t])), horario };
    }

    async function deFgc() {
        const pasos = datosPasoFgc();
        const base = `${fgcApi()}/posicionament-dels-trens/records?limit=100`;
        const campos = 'id,lin,geo_point_2d,origen,desti,properes_parades,estacionat_a,en_hora,ut,'
            + 'ocupacio_mi_percent,ocupacio_ri_percent,ocupacio_m1_percent,ocupacio_m2_percent';
        // v174: ODS a veces tarda >8 s en navegador con todo lo demás
        // cargando; el plazo corto de v173 abortaba FGC en cada ciclo y
        // Renfe sí salía. 15 s + un reintento sin select.
        const pagina = async offset => {
            let d = null, ultimoError = null;
            for (const u of [`${base}&select=${campos}&offset=${offset}`, `${base}&offset=${offset}`]) {
                try {
                    const r = await conPlazo(u, 15000);
                    if (!r.ok) throw new Error('FGC ' + r.status);
                    d = await r.json();
                    if (d && Array.isArray(d.results)) break;
                    throw new Error('FGC sin resultados');
                } catch (e) { ultimoError = e; d = null; }
            }
            if (!d) throw ultimoError || new Error('FGC');
            return d;
        };
        const d = await pagina(0);
        let resultados = d.results || [];
        // ODS corta en 100 por página: con más de 100 trenes en servicio
        // los de la segunda página desaparecían (o parpadeaban según el
        // orden que devolviera ODS). Se piden las siguientes; si una
        // falla, se pinta lo que ya hay, no se pierde todo.
        const total = Number(d.total_count);
        if (resultados.length >= 100 && (!Number.isFinite(total) || total > 100)) {
            for (let offset = 100; offset < 400; offset += 100) {
                try {
                    const d2 = await pagina(offset);
                    const r2 = d2.results || [];
                    resultados = resultados.concat(r2);
                    if (r2.length < 100) break;
                } catch (e) { console.warn('[en marcha] FGC página ' + offset, e.message); break; }
            }
        }
        const crudos = resultados.map(x => {
            const g = x.geo_point_2d || {};
            if (g.lat == null || g.lon == null || g.lat === '' || g.lon === '') return null;
            const lat = Number(g.lat), lon = Number(g.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;
            if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
            const siguientes = paradasFgc(x.properes_parades);
            const primera = siguientes[0];
            const ocs = ['ocupacio_mi_percent', 'ocupacio_ri_percent', 'ocupacio_m1_percent', 'ocupacio_m2_percent']
                .map(k => parseFloat(x[k])).filter(n => !isNaN(n));
            return {
                _idCrudo: (x.id || x.ut) ? 'fgc:' + (x.id || x.ut) : '',
                _estacionat: x.estacionat_a || '',
                red: 'fgc', linea: String(x.lin || '?').trim().toUpperCase(),
                lineaFiltro: lineaFiltroFgc(x.lin), lat, lon,
                origenFgc: x.origen || '',
                destino: nombreFgc(x.desti) || x.desti || '',
                siguiente: primera?.nombre || '', sigCodigo: primera?.codigo || '', eta: primera?.hora || '',
                siguientes,
                deCodigo: x.estacionat_a || '',
                parado: '',
                enHora: x.en_hora == null ? null : String(x.en_hora) !== 'False',
                retraso: 0,
                ocupacion: ocs.length ? Math.round(ocs.reduce((a, b) => a + b, 0) / ocs.length) : null
            };
        }).filter(Boolean);
        // Primero los que traen id (reclaman su identidad), luego los sin
        // id se emparejan con lo que quede libre: sin duplicados en el
        // mismo payload y sin robarle el marcador a otro tren.
        const reclamados = new Set();
        const lista = [];
        for (const v of crudos) {
            if (!v._idCrudo) continue;
            if (reclamados.has(v._idCrudo)) continue;
            reclamados.add(v._idCrudo);
            v.id = v._idCrudo;
            lista.push(v);
        }
        for (const v of crudos) {
            if (v._idCrudo) continue;
            v.id = idEstableSinId('fgc', v.lineaFiltro, v.destino, v.lat, v.lon, reclamados);
            reclamados.add(v.id);
            lista.push(v);
        }
        for (const v of lista) {
            // v188+: «estacionat a» no basta, tampoco en FGC. Antes solo se
            // miraba la distancia (<=160 m): entrando a la estación a
            // velocidad, la ficha decía aturat con el icono aún rodando y
            // 100 m corto. Ahora la misma evidencia que Renfe: andén,
            // velocidad casi nula o visor y posición de acuerdo.
            let paradoFgc = v._estacionat ? (nombreFgc(v._estacionat) || v._estacionat) : '';
            if (paradoFgc) {
                const e = estacionDe({ red: 'fgc' }, v._estacionat, paradoFgc);
                if (e) {
                    const distEst = distM(v.lat, v.lon, e.lat, e.lon);
                    if (distEst > 160) paradoFgc = '';
                    else {
                        const esSig = !!v.siguiente && mismoNombre(v.siguiente, paradoFgc);
                        const eta = esSig ? etaMs(v) : null;
                        if (!estaParado({
                            dist: distEst, maxDist: 160, esSiguiente: esSig, diceAqui: true,
                            velocidad: velocidadEntre(previoDeId(v.id), v.lat, v.lon),
                            etaEnSeg: eta ? (eta - Date.now()) / 1000 : null
                        })) paradoFgc = '';
                    }
                }
            }
            v.parado = paradoFgc;
            v.codigoParado = paradoFgc ? v._estacionat : '';
            if (v.codigoParado && v.siguientes[0]?.codigo === v.codigoParado) {
                v.siguientes.shift();
                v.sigCodigo = v.siguientes[0]?.codigo || '';
                v.siguiente = v.siguientes[0]?.nombre || '';
                v.eta = v.siguientes[0]?.hora || '';
            }
            delete v._idCrudo;
            delete v._estacionat;
        }
        const {viajes, horario} = await pasos;
        for (const v of lista) {
            horasFgc(v, viajes.get(v.id.slice(4)), horario, Date.now());
            if (!v.destino && v.siguientes.length) v.destino = nombreFgc(v.siguientes.at(-1).codigo);
        }
        // Una predicción actualizada no rejuvenece una coordenada repetida.
        const huella = lista.map(v => [v.id, v.lat, v.lon, v.siguiente, v.parado].join(',')).join(';');
        const ahoraHuella = Date.now();
        if (huella !== huellaFgc) { huellaFgc = huella; huellaFgcDesde = ahoraHuella; }
        if (lista.length && ahoraHuella - huellaFgcDesde > 100000) {
            for (const v of lista) { v.obsoleto = true; v.datoHora = huellaFgcDesde; }
        }
        ultimaFlotaOk.fgc = Date.now();
        return lista;
    }


    // v215: Renfe y Adif beben de la misma fuente; si esa fuente enferma
    // (13-12-2026: R16 «en Tarragona» a las 09:03 cuando el horario
    // compilado lo ponía en Cambrils a las 09:05, ETA 09:12 a Vila-seca
    // con retraso +4, saltos de 8,6 km en 21 s pegados a estaciones y
    // ETAs vencidas hacía 18 min), no hay segunda fuente en directo que
    // la contradiga. La única cordura es plausibilidad física/temporal,
    // edad del payload y el horario. Lo imposible no se pinta; lo
    // incoherente se degrada y la ficha lo declara, no finge GPS.
    function horaFlotaMs(d) {
        const h = d && d.hora;
        if (!h) return null;
        const t = new Date(h).getTime();
        return Number.isFinite(t) ? t : null;
    }
    // Cordura de un tren del visor. Devuelve null si es imposible
    // (fantasma: no se pinta) o {eta, sospechoso} con la ETA saneada.
    function sanidadRenfe(t, horaMs) {
        let sospechoso = false;
        let eta = t.eta || '';
        const etaT = eta ? new Date(eta).getTime() : NaN;
        if (eta && !Number.isFinite(etaT)) { eta = ''; sospechoso = true; }
        if (horaMs && Number.isFinite(etaT)) {
            // ETA vencida hace >10 min: el tren ya no está donde dice
            // (captura real: R3 con ETA de hacía 18 min). Fantasma fuera.
            if (etaT < horaMs - 600000) return null;
            if (etaT < horaMs - 180000) { eta = ''; sospechoso = true; }
            if (etaT > horaMs + 3600000) { eta = ''; sospechoso = true; }
        }
        const eAct = t.act && typeof renfeStation === 'function' ? renfeStation(t.act) : null;
        const eSig = t.sig && typeof renfeStation === 'function' ? renfeStation(t.sig) : null;
        const lat = Number(t.lat), lon = Number(t.lon);
        if (eAct && eSig) {
            const tramo = distM(eAct.lat, eAct.lon, eSig.lat, eSig.lon);
            const dAct = distM(lat, lon, eAct.lat, eAct.lon);
            const dSig = distM(lat, lon, eSig.lat, eSig.lon);
            // Ni cerca de la actual ni de la siguiente ni entre ambas:
            // posición imposible para ese tramo, no se pinta.
            if (Math.min(dAct, dSig) > tramo + 3000) return null;
            // ETA que exige >60 m/s (216 km/h) hasta la siguiente: la
            // ETA miente, se retira y el tren queda degradado.
            if (eta && horaMs && Number.isFinite(etaT) && etaT > horaMs
                && dSig / ((etaT - horaMs) / 1000) > 60) { eta = ''; sospechoso = true; }
        }
        return { eta, sospechoso };
    }

    async function deRenfe(bbox) {
        const R = rele();
        if (!R) return [];                       // sin relé, Renfe no se puede leer
        const pide = async (q, plazo) => {
            const r = await conPlazo(`${R}/renfe/flota${q}`, plazo);
            if (!r.ok) throw new Error('relé ' + r.status);
            // Cabeceras de frescura del relé, además de d.obsoleto: el
            // mismo contrato que el resto de consumidores (db.js).
            const frescura = window.FrescuraRele ? window.FrescuraRele(r) : null;
            const d = await r.json();
            if (frescura && frescura.obsoleto) d.obsoleto = true;
            return d;
        };
        let d;
        if (!bbox) {
            d = await pide('', 8000);
        } else {
            // Cuando el relé confirma el total de la flota, un recorte
            // sano y vacío significa que no hay trenes en este encuadre.
            // Conserva el reintento para relés antiguos o datos dudosos.
            let recorte;
            try { recorte = await pide('?bbox=' + bbox.join(','), 8000); }
            catch { /* el intento sin recorte dispone de más tiempo */ }
            const hora = recorte && horaFlotaMs(recorte);
            const edad = hora ? Date.now() - hora : Infinity;
            const vacioConfirmado = recorte && Array.isArray(recorte.trenes)
                && recorte.trenes.length === 0 && !recorte.obsoleto
                && edad >= -120000 && edad <= 60000
                && Number.isInteger(recorte.totalFlota) && recorte.totalFlota >= 0;
            d = recorte?.trenes?.length || vacioConfirmado ? recorte : await pide('', 15000);
        }
        ultimaFlotaOk.renfe = Date.now();
        // El relé marca obsoleto cuando sirve la última flota válida con
        // el origen caído: antes el cliente lo ignoraba y esos trenes
        // congelados se pintaban como GPS en vivo para siempre. Ahora la
        // marca viaja con cada tren y coloca() no rejuvenece el dato.
        // Edad real del payload: antes d.hora se ignoraba y una flota
        // congelada en origen se pintaba como GPS fresco para siempre.
        const horaMs = horaFlotaMs(d);
        const edadSeg = horaMs ? (Date.now() - horaMs) / 1000 : null;
        const obsoleto = !!d.obsoleto || horaMs == null
            || edadSeg > 120 || edadSeg < -120;
        const crudos = (d.trenes || []).filter(t => {
            if (t.lat == null || t.lon == null || t.lat === '' || t.lon === '') return false;
            const lat = Number(t.lat), lon = Number(t.lon);
            return Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)
                && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
        });
        const reclamados = new Set();
        const conId = [];
        for (const t of crudos) {
            const idCrudo = t.id == null ? '' : String(t.id).trim();
            if (!idCrudo) continue;
            const id = 'renfe:' + idCrudo;
            if (reclamados.has(id)) continue;   // duplicado en el payload
            reclamados.add(id);
            conId.push([t, id]);
        }
        for (const t of crudos) {
            if (t.id != null && String(t.id).trim()) continue;
            const destino = nombreRenfe(t.dst) || '';
            const id = idEstableSinId('renfe', String(t.l || '?').toUpperCase(),
                destino, Number(t.lat), Number(t.lon), reclamados);
            reclamados.add(id);
            conId.push([t, id]);
        }
        const saneados = [], rechazados = [];
        let incoherentes = 0;
        for (const [t, id] of conId) {
            const san = sanidadRenfe(t, horaMs);
            if (!san) { incoherentes++; rechazados.push([t, id]); continue; }
            if (san.sospechoso) incoherentes++;
            saneados.push([t, id, san]);
        }
        // v219: el filtro de cordura quita la minoría imposible, jamás
        // la flota entera. Si rechaza a la mayoría, la que está mal es
        // nuestra suposición (códigos/ETA de la fuente cambiaron), no
        // todos los trenes: se pintan degradados y declarados, sin ETA,
        // en vez de dejar a Josep con cero trenes de Renfe.
        if (rechazados.length && saneados.length < rechazados.length) {
            for (const [t, id] of rechazados)
                saneados.push([t, id, { eta: '', sospechoso: true }]);
        }
        // Salud de la fuente: si una parte seria de la flota es
        // incoherente, o el payload ya nace viejo, el directo de hoy no
        // es fiable: todo se degrada y la ficha lo declara (posición
        // calculada + aviso), en vez de vender GPS en vivo.
        // Captura real: 5 incoherentes de 54 (1 fantasma + 4 con la
        // misma coordenada lejos de su tramo). Tres ya es fuente enferma.
        const enferma = incoherentes >= 3
            || (incoherentes >= 2 && incoherentes / Math.max(1, conId.length) >= 0.2)
            || (edadSeg != null && edadSeg > 60);
        return saneados.map(([t, id, san]) => {
            let retraso = (t.r == null || t.r === '' || !Number.isFinite(Number(t.r)))
                ? null : Number(t.r);
            if (retraso != null && (retraso < -30 || retraso > 240)) retraso = null;
            return {
                id,
                red: 'renfe', linea: t.l || '?', lat: Number(t.lat), lon: Number(t.lon),
                destino: nombreRenfe(t.dst) || '', destCodigo: t.dst || '',
                siguiente: nombreRenfe(t.sig) || '',
                deCodigo: t.act || '', sigCodigo: t.sig || '',
                eta: san.eta, via: t.via || '', accesible: !!t.acc,
                retraso, enHora: retraso == null ? null : retraso < 3, ocupacion: null,
                obsoleto, degradado: enferma || san.sospechoso,
                datoHora: horaMs,
                ...situacionSegura(t, previoDeId(id))
            };
        });
    }

    // DÓNDE ESTÁ ES DONDE SE LE VE, no lo que diga el visor.
    // Renfe manda `codEstAct`, su «estación actual», pero no la borra al
    // arrancar: el tren sale de Altafulla, recorre un kilómetro y el visor
    // sigue diciendo que está en Altafulla. La ficha decía «parado en
    // Altafulla-Tamarit» con el icono a mil metros de la estación, que es la
    // forma más rápida de que nadie se vuelva a fiar del mapa.
    // Así que manda la posición: si el tren no está encima de una estación no
    // está parado en ninguna; viene de la que el visor nombra.
    //
    // v188 (foto v185 de Josep): tampoco basta estar CERCA. Entrar en el
    // radio de 130 m de Torredembarra a velocidad de llegada son 5-10 s
    // antes de parar, y la ficha ya decía «aturat a Torredembarra» con el
    // tren aún rodando. v186 arregló el «va sortir» anticipado, no este.
    // Ahora «aturat» exige evidencia de parada: GPS en el andén (<=45 m si
    // es la siguiente estación), o velocidad entre lecturas casi nula, o
    // visor y posición de acuerdo sin ser la siguiente. Llegando o pasando
    // de largo, no está aturat.
    // Noche GPS: estar a <=70 m del centro ya no basta por sí solo. Un tren
    // pasando de largo por una estación sin parar, en su primera lectura
    // (sin velocidad conocida), salía «aturat» y al ciclo siguiente «va
    // sortir» de una estación en la que nunca paró. Aturat exige una de:
    // GPS quieto en el andén, ETA oficial ya vencida pegado a la siguiente,
    // o visor y posición de acuerdo sin rodar. Ante la duda, siguiente
    // parada: declarar aturat un ciclo tarde es coherente, declararlo
    // antes de llegar es lo que Josep prohibió.
    function estaParado({ dist, maxDist, esSiguiente, diceAqui, velocidad, etaEnSeg }) {
        if (!(dist <= (maxDist || 130))) return false;
        if (velocidad != null && velocidad > 4 && dist > 25) return false;   // rodando
        if (velocidad != null && velocidad > 2.5 && dist > 45) return false; // entrando/pasando
        if (esSiguiente && etaEnSeg != null && etaEnSeg > 8 && dist > 25) return false; // aún no ha llegado
        if (esSiguiente && dist > 45) return false;                          // llegando
        if (velocidad != null && velocidad <= 1.5 && dist <= 70) return true; // quieto en el andén
        if (esSiguiente && etaEnSeg != null && etaEnSeg <= 8 && dist <= 45
            && (velocidad == null || velocidad <= 4)) return true;           // ETA vencida, en el andén
        if (diceAqui && dist <= 70 && (velocidad == null || velocidad <= 2.5)) return true;
        if (diceAqui && !esSiguiente && (velocidad == null || velocidad <= 1.5)) return true;
        return false;
    }
    function velocidadEntre(previo, lat, lon) {
        if (!previo || !previo.cuando) return null;
        const dt = (Date.now() - previo.cuando) / 1000;
        if (!(dt >= 4 && dt <= 90)) return null;
        return distM(previo.lat, previo.lon, lat, lon) / dt;
    }
    // v219: un tren raro no tumba la flota: si su situación explota,
    // ese tren sale sin parado/saliendo y el resto se pinta igual.
    function situacionSegura(t, previo) {
        try { return situacion(t, previo); }
        catch (e) { return { parado: '', saliendoDe: '' }; }
    }
    function situacion(t, previo) {
        const aqui = estacionCercana(t.lat, t.lon);
        const dice = (t.act && nombreRenfe(t.act)) || '';
        const sig = (t.sig && nombreRenfe(t.sig)) || '';
        if (aqui) {
            const eta = etaMs({ eta: t.eta });
            const parado = estaParado({
                dist: aqui.dist,
                esSiguiente: !!sig && mismoNombre(aqui.nombre, sig),
                diceAqui: !!dice && mismoNombre(aqui.nombre, dice),
                velocidad: velocidadEntre(previo, t.lat, t.lon),
                etaEnSeg: eta ? (eta - Date.now()) / 1000 : null
            });
            if (parado) return { parado: mismoNombre(aqui.nombre, dice) ? dice : aqui.nombre, saliendoDe: '' };
            // Cerca pero aún llegando/pasando: no aturat, y tampoco ha
            // salido de la estación a la que se acerca.
            if (dice && !mismoNombre(dice, aqui.nombre) && !mismoNombre(dice, sig))
                return { parado: '', saliendoDe: dice };
            return { parado: '', saliendoDe: '' };
        }
        // Parado en una estación larga cuyo centro queda a >130 m del GPS:
        // sin esto la ficha decía «va sortir» de la estación en la que el
        // tren seguía parado. Visor + GPS quieto + cerca de esa estación
        // (y no es la siguiente) es evidencia suficiente.
        const velocidad = velocidadEntre(previo, t.lat, t.lon);
        if (dice && sig && !mismoNombre(dice, sig)
            && velocidad != null && velocidad <= 1.5) {
            const e = estacionDe({ red: 'renfe' }, t.act, dice);
            if (e && distM(t.lat, t.lon, e.lat, e.lon) <= 250)
                return { parado: dice, saliendoDe: '' };
        }
        // Coherencia ficha/posición (foto R14 de Josep, v186): codEstAct a
        // veces nombra la estación a la que el tren AÚN no ha llegado. Si es
        // la siguiente, o el tren está de camino hacia ella, no ha salido
        // de ahí: sin salida conocida, la ficha solo dice la siguiente.
        if (dice && sig && mismoNombre(dice, sig)) return { parado: '', saliendoDe: '' };
        if (dice && sig && typeof RENFE_STATIONS !== 'undefined') {
            const eDe = RENFE_STATIONS.find(e => mismoNombre(e[1], dice));
            const eSig = RENFE_STATIONS.find(e => mismoNombre(e[1], sig));
            if (eDe && eSig) {
                const dTrenDe = distM(t.lat, t.lon, eDe[2], eDe[3]);
                const dTrenSig = distM(t.lat, t.lon, eSig[2], eSig[3]);
                const dDeSig = distM(eDe[2], eDe[3], eSig[2], eSig[3]);
                if (dTrenSig > dDeSig + 300 && dTrenDe < dDeSig) return { parado: '', saliendoDe: '' };
            }
        }
        return { parado: '', saliendoDe: dice };
    }

    const pelado = s => String(s || '').toUpperCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');
    function mismoNombre(a, b) {
        const x = pelado(a), y = pelado(b);
        return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
    }

    // Estación más cercana dentro del andén (130 m) y a qué distancia está
    // el GPS de su centro: la distancia decide si ya ha parado (v188).
    function estacionCercana(lat, lon) {
        if (typeof RENFE_STATIONS === 'undefined') return null;
        let mejor = null;
        for (const e of RENFE_STATIONS) {
            const d = distM(lat, lon, e[2], e[3]);
            if (d <= 130 && (!mejor || d < mejor.dist)) mejor = { nombre: e[1], dist: d };
        }
        return mejor;
    }
    function enEstacion(lat, lon) {
        const e = estacionCercana(lat, lon);
        return e ? e.nombre : '';
    }

    // --- sobre su línea (v179) ----------------------------------------------
    // El GPS crudo flota sobre las casas y la recta entre lecturas corta las
    // curvas. Si la geometría pintada de su línea está registrada, la lectura
    // se proyecta sobre ella (<=250 m) y el deslizamiento avanza por arco.
    // Sin geometría o lectura lejana se pinta el GPS tal cual: nunca se
    // oculta un tren por esto (lección de v166-v171).
    function proyectaGPS(v, lat, lon) {
        const reg = window.SobreLinea;
        if (!reg || !reg.proyecta) return null;
        const modo = v.red === 'fgc' ? 'fgc' : 'renfe';
        try {
            return reg.proyecta(modo, v.lineaFiltro || v.linea, lat, lon, 250)
                || (v.lineaFiltro && v.lineaFiltro !== v.linea
                    ? reg.proyecta(modo, v.linea, lat, lon, 250) : null);
        } catch (e) { return null; }
    }
    function caminoGPS(v, desde, hasta, dtSeg, distDirecta) {
        const reg = window.SobreLinea;
        if (!reg || !reg.camino || !desde || !hasta) return null;
        const modo = v.red === 'fgc' ? 'fgc' : 'renfe';
        try {
            // Solo la geometría de la que salieron las proyecciones: mezclar
            // trozos de otra registrada con otro nombre daría un camino falso.
            const cam = reg.camino(modo, v.lineaFiltro || v.linea, desde, hasta);
            if (!cam) return null;
            // Un camino que ni a 342 km/h se recorre en el tiempo entre
            // lecturas es otra vuelta de la línea o la rama paralela
            // equivocada en una bifurcación: no se recorre. Quien llama
            // encaja el icono en la posición proyectada (sobre su línea)
            // en vez de dar la vuelta entera o cortar en recta.
            if (cam.largo > 95 * Math.max(5, dtSeg || 20) + 800) return null;
            if (distDirecta != null && cam.largo > 900 && cam.largo > distDirecta + 1200)
                return null;
            return cam;
        } catch (e) { /* sin camino: encajar en la vía, no recta larga */ }
        return null;
    }

    // Leaflet redondea el ancla al píxel entero. A zoom de ciudad eso
    // deja quieto el dibujo varios fotogramas y luego lo mueve de golpe.
    // Reponer solo el residuo de la proyección en pantalla (±0,5 px).
    // translate no pisa el transform del zoom ni la posición de la guía.
    function ajustaPixel(m, el, ll) {
        if (!m || !m.project || !el || !el.style) return;
        const p = m.project(ll);
        el.style.translate = (p.x - Math.round(p.x)) + 'px ' + (p.y - Math.round(p.y)) + 'px';
    }

    function mueveMarcador(marker, pos) {
        marker.setLatLng(pos);
        ajustaPixel(elMapa(), marker.getElement && marker.getElement(), marker.getLatLng());
    }

    // La coordenada sobre la vía tiene sentido incluso en curvas. Conservar
    // el sentido solo dentro del mismo trozo, línea y destino. Un retroceso
    // corto y aislado suele ser ruido, pero dos lecturas independientes
    // permiten un cambio de sentido real. En andén manda la parada.
    function filtraRetroceso(vivo, v, proy, salto) {
        const ultima = vivo.proyeccion;
        const comparable = !salto && !v.parado && !vivo.datos.parado
            && ultima && proy && proy.trozo && ultima.trozo === proy.trozo
            && vivo.datos.linea === v.linea && vivo.datos.destino === v.destino;
        const ds = comparable ? proy.s - ultima.s : 0;
        if (comparable && ds * vivo.sentido < 0 && Math.abs(ds) <= 80 && !vivo.retroceso) {
            vivo.retroceso = true;
            return true;
        }
        vivo.retroceso = false;
        if (!comparable) vivo.sentido = 0;
        else if (Math.abs(ds) >= 15) vivo.sentido = Math.sign(ds);
        vivo.proyeccion = proy;
        return false;
    }

    // --- pintado y deslizamiento -------------------------------------------
    function coloca(v) {
        const vivo = vivos.get(v.id);
        const ahora = performance.now();
        const ahoraMs = Date.now();
        const firma = firmaDato(v);
        // Hora del lote original, separada de la edad del dato repetido.
        // Un reintento de la misma captura no confirma un pico GPS.
        const horaFuente = !v.obsoleto && Number.isFinite(v.datoHora) && v.datoHora > 0
            && v.datoHora <= ahoraMs ? v.datoHora : null;
        if (datosCaducados.has(v.id + '\n' + firma)) return;   // ese dato ya caducó: no resucita
        if (vivo) {
            if (horaFuente && vivo.ultimaFuente && horaFuente <= vivo.ultimaFuente) {
                if (horaFuente === vivo.ultimaFuente) vivo.visto = ahoraMs;
                return;
            }
            if (horaFuente) vivo.ultimaFuente = horaFuente;
            // Mismo dato otra vez: ni la hora del payload lo rejuvenece.
            // Se conserva el sello más viejo y datoDesde no se toca salvo
            // parado confirmado por una fuente fresca (más abajo).
            const repetido = vivo.firmaDato === firma;
            if (repetido && vivo.datos && vivo.datos.datoHora && (v.obsoleto || !v.parado))
                v.datoHora = Math.min(vivo.datos.datoHora, v.datoHora || vivo.datos.datoHora);
            // Flota obsoleta del relé: no mover, no rejuvenecer. El icono
            // se queda donde estaba, la ficha envejece («Dato obsoleto»)
            // y barreLosIdos lo retira si nunca vuelve el dato fresco.
            if (v.obsoleto) {
                // visto = sigue en el payload (presencia); datoDesde y
                // datoHora mandan en la edad, y barreLosIdos retira el
                // dato a EDAD_MAX_DATO aunque la presencia se repita.
                vivo.visto = ahoraMs;
                if (iconoCambia(vivo.datos, v)) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
                vivo.datos = { ...vivo.datos, obsoleto: true, degradado: v.degradado || vivo.datos.degradado,
                    datoHora: v.datoHora || vivo.datos.datoHora };
                if (fichaAbierta(vivo.marker))
                    actualizaFicha(vivo.marker, ficha(vivo.datos, vivo));
                return;
            }
            vivo.vistoAntes = vivo.visto;
            const mismoCrudo = vivo.crudo && vivo.crudo[0] === v.lat && vivo.crudo[1] === v.lon;
            const dtDatosMs = horaFuente && vivo.horaCrudo && horaFuente > vivo.horaCrudo
                ? horaFuente - vivo.horaCrudo : ahoraMs - (vivo.crudoDesde || vivo.visto);
            const distCrudo = vivo.crudo
                ? distM(vivo.crudo[0], vivo.crudo[1], v.lat, v.lon) : 0;
            // Pico GPS: salto físicamente imposible desde la última
            // coordenada. Se retiene la posición buena una lectura; si la
            // siguiente confirma la zona nueva (reaparición tras túnel,
            // id reutilizado), se acepta encajando en la vía. Antes el
            // tren se teletransportaba al pico y volvía al ciclo siguiente.
            let saltoConfirmado = false;
            // v215: el visor no da GPS continuo, da presencia en
            // estación: la coordenada salta de andén a andén (8,6 km en
            // 21 s en la captura del 13-12). Si el salto aterriza en la
            // siguiente estación que el propio visor anunciaba, no es un
            // pico: es el tren llegando, y se desliza por la vía a
            // velocidad de tren en vez de retenerse y teletransportarse.
            let saltoEstacion = false;
            if (!mismoCrudo && esImplausible(distCrudo, dtDatosMs / 1000)
                && vivo.datos.sigCodigo && v.deCodigo === vivo.datos.sigCodigo
                && typeof renfeStation === 'function') {
                const e = renfeStation(v.deCodigo);
                if (e && distM(v.lat, v.lon, e.lat, e.lon) <= 300) saltoEstacion = true;
            }
            if (!mismoCrudo && !saltoEstacion && esImplausible(distCrudo, dtDatosMs / 1000)) {
                const sos = vivo.sospechosa;
                const confirma = sos && distM(sos.lat, sos.lon, v.lat, v.lon)
                    <= 95 * Math.max(1, (ahoraMs - sos.cuando) / 1000) + 400;
                if (!confirma) {
                    vivo.sospechosa = { lat: v.lat, lon: v.lon, cuando: ahoraMs };
                    vivo.visto = ahoraMs;
                    if (fichaAbierta(vivo.marker))
                        actualizaFicha(vivo.marker, ficha(vivo.datos, vivo));
                    return;
                }
                saltoConfirmado = true;
            }
            vivo.sospechosa = null;
            vivo.visto = ahoraMs;
            // Mover el mapa vuelve a llamar aquí con los mismos datos: si la
            // posición no ha cambiado no se reinicia el deslizamiento, que si
            // no el icono se queda a medio camino para siempre. La edad del
            // dato solo se rejuvenece si consta parado (la coordenada
            // repetida confirma la parada); en marcha, repetir coordenada
            // es caché o túnel y la ficha debe envejecer.
            // Al confirmarse la parada durante el arco, rehacer solo
            // lo que queda desde la pantalla. Cambiar m1 a mitad de
            // curva desplazaría el icono sin haber transcurrido tiempo.
            const frena = v.parado && !vivo.datos.parado && !vivo.llegado;
            if (mismoCrudo && !frena) {
                vivo.firmaDato = firma;
                vivo.retroceso = false;
                if (v.parado) {
                    vivo.datoDesde = ahoraMs;
                    vivo.sentido = 0;
                }
                if (iconoCambia(vivo.datos, v)) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
                registraSalida(vivo, v);
                vivo.datos = v;
                if (fichaAbierta(vivo.marker)) actualizaFicha(vivo.marker, ficha(v, vivo));
                return;
            }
            // Mismo id, otra línea y lejos: servicio nuevo reutilizando el
            // id. La salida/parada del servicio anterior no se hereda.
            if (vivo.datos.linea !== v.linea && distCrudo > 1800) {
                vivo.salida = null;
                vivo.paradoEn = '';
                vivo.paradoDesde = null;
                vivo.velFin = null;
                vivo.velLectura = null;
            }
            // De donde está ahora mismo (no de donde dijo el origen la vez
            // pasada) hacia la nueva: si no, un refresco perdido da un salto.
            const p = vivo.marker.getLatLng();
            const proyA = proyectaGPS(v, v.lat, v.lon);
            if (filtraRetroceso(vivo, v, proyA, saltoConfirmado || saltoEstacion)) return;
            vivo.horaCrudo = horaFuente;
            vivo.firmaDato = firma;
            const a = proyA ? [proyA.lat, proyA.lon] : [v.lat, v.lon];
            const distIcono = distM(p.lat, p.lng, a[0], a[1]);
            // Ruido GPS en parada o a paso de hombre: deslizar 10 m hacia
            // atrás y adelante cada ciclo es el icono temblando en el
            // andén. Banda muerta; el avance real se acumula y sale.
            if (distIcono < 15 && vivo.llegado && !saltoConfirmado) {
                if (iconoCambia(vivo.datos, v)) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
                registraSalida(vivo, v);
                vivo.datos = v;
                vivo.crudo = [v.lat, v.lon];
                vivo.crudoDesde = ahoraMs;
                vivo.datoDesde = ahoraMs;
                if (fichaAbierta(vivo.marker)) actualizaFicha(vivo.marker, ficha(v, vivo));
                return;
            }
            const camino = ((!saltoConfirmado || saltoEstacion) && proyA)
                ? caminoGPS(v, proyectaGPS(v, p.lat, p.lng), proyA,
                    // salto entre estaciones: el camino es el tramo entero,
                    // se le da el tiempo que un tren tarda en recorrerlo
                    saltoEstacion ? Math.max(dtDatosMs / 1000, distIcono / 28)
                        : dtDatosMs / 1000, distIcono) : null;
            let de = [p.lat, p.lng];
            if (camino && camino.pts && camino.pts.length) {
                // El deslizamiento por arco empieza en la proyección del
                // icono, no en su posición cruda: si venía fuera de la vía
                // (geometría recién registrada), se encaja ya en vez de
                // viajar fuera y saltar en el primer frame.
                de = [camino.pts[0][0], camino.pts[0][1]];
                if (distM(p.lat, p.lng, de[0], de[1]) > 25) mueveMarcador(vivo.marker, de);
            }
            const largo = camino ? camino.largo : distIcono;
            // Directo (encajar sin deslizar) solo cuando deslizar mentiría:
            // salto confirmado, o hay vía pero no camino razonable y la
            // recta cortaría la curva fuera de la línea. Un AVE a 1,6 km
            // por lectura se desliza: es su velocidad real, no un salto.
            // Sin camino por la vía no se viaja en recta: antes, sin
            // proyección, se interpolaba lat/lon hasta 6 km campo a través.
            // Ahora el icono encaja en la lectura (proyectada si hay línea
            // fiable; el GPS real si no la hay: nunca se esconde un tren
            // por falta de geometría, lección v172). Solo el ruido corto
            // (<=120 m) se suaviza, que es error de GPS, no un recorrido.
            const directo = (saltoConfirmado && !saltoEstacion)
                || (distIcono > 6000 && !saltoEstacion)
                || (!camino && distIcono > 120);
            const eta = etaMs(v);
            const eSig = v.siguiente ? estacionDe(v, v.sigCodigo, v.siguiente) : null;
            vivo.dur = directo ? DESLIZA : saltoEstacion
                ? Math.round(clamp(largo / 28 * 1000, 8000, 38000))
                : durDesliza({
                parado: !!v.parado, eraParado: !!vivo.datos.parado,
                dtDatosMs, dist: largo, velPrev: vivo.velLectura,
                etaEnSeg: eta ? (eta - ahoraMs) / 1000 : null,
                distSig: eSig ? distM(a[0], a[1], eSig.lat, eSig.lon) : null
            });
            // Perfil con velocidad continua: entra con la velocidad que
            // traía el icono (0 si estaba parado) y sale con la que sugiere
            // la tendencia entre lecturas (acelerando >1, frenando <1,
            // parado 0). Sin escalones de velocidad en cada refresco.
            const velMedia = largo / (vivo.dur / 1000);
            let velEntrada;
            if (vivo.datos.parado) velEntrada = 0;
            else if (!vivo.llegado && vivo.largo) {
                const kAct = clamp((ahora - vivo.t0) / (vivo.durAnterior || DESLIZA), 0, 1);
                velEntrada = perfilDerivada(kAct, vivo.m0, vivo.m1)
                    * (vivo.largo / ((vivo.durAnterior || DESLIZA) / 1000));
            } else velEntrada = vivo.velFin != null ? vivo.velFin : velMedia;
            vivo.m0 = velMedia > 0.1 ? clamp(velEntrada / velMedia, 0, 2)
                : (vivo.datos.parado ? 0 : 1);
            const velLectura = distCrudo / Math.max(1, dtDatosMs / 1000);
            if (v.parado) vivo.m1 = 0;
            else {
                const ratio = vivo.velLectura > 1 ? velLectura / vivo.velLectura : 1;
                vivo.m1 = clamp(0.55 + 0.45 * ratio, 0.35, 1.7);
                const distSig = eSig ? distM(a[0], a[1], eSig.lat, eSig.lon) : null;
                if (distSig != null && distSig <= 80 && eta
                    && eta - ahoraMs < 30000 && velLectura < 10)
                    vivo.m1 = Math.min(vivo.m1, 0.25);
            }
            vivo.velFin = vivo.m1 * velMedia;
            vivo.velLectura = velLectura;
            vivo.de = de;
            vivo.a = a;
            vivo.camino = camino;
            vivo.largo = largo;
            vivo.durAnterior = vivo.dur;
            vivo.t0 = directo ? ahora - vivo.dur : ahora;
            vivo.llegado = directo;
            if (directo) mueveMarcador(vivo.marker, a);
            else arrancaDesliza();
            if (iconoCambia(vivo.datos, v)) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
            registraSalida(vivo, v);
            vivo.datos = v;
            vivo.crudo = [v.lat, v.lon];
            vivo.crudoDesde = ahoraMs;
            vivo.datoDesde = ahoraMs;
            if (fichaAbierta(vivo.marker)) actualizaFicha(vivo.marker, ficha(v, vivo));
            return;
        }
        const proy0 = proyectaGPS(v, v.lat, v.lon);
        const pos0 = proy0 ? [proy0.lat, proy0.lon] : [v.lat, v.lon];
        const marker = L.marker(pos0, { icon: icono(v), zIndexOffset: v.red === 'fgc' ? 950 : 900, interactive: true, keyboard: false });
        enganchaTapa(marker, () => {
            const vivo = vivos.get(v.id);
            return ficha(vivo && vivo.datos ? vivo.datos : v, vivo, true);
        }, 'v:' + v.id);
        marker.addTo(capa);
        // Primera aparición desde flota obsoleta: se pinta (ante la duda,
        // pintar), pero con la edad REAL de su dato (la hora del payload
        // si la trae), no con un «hace 51 s» inventado que a cada
        // reaparición le regalaba otra media hora. visto es presencia
        // (ahora); datoDesde es el dato, y es el que caduca.
        const nacimiento = v.datoHora && v.datoHora < ahoraMs ? v.datoHora
            : v.obsoleto ? ahoraMs - 51000 : ahoraMs;
        const vivo0 = { marker, de: pos0, a: pos0, crudo: [v.lat, v.lon], camino: null,
            t0: ahora - DESLIZA, dur: DESLIZA, durAnterior: DESLIZA, m0: 1, m1: 1,
            largo: 0, velFin: null, velLectura: null, sospechosa: null,
            llegado: true, visto: ahoraMs, vistoAntes: null, firmaDato: firma,
            crudoDesde: nacimiento, datoDesde: nacimiento,
            ultimaFuente: horaFuente, horaCrudo: horaFuente,
            proyeccion: proy0, sentido: 0, retroceso: false,
            datos: v, paradoEn: '', paradoDesde: null, ultimoParadoVisto: null, salida: null };
        registraSalida(vivo0, v);
        vivos.set(v.id, vivo0);
    }

    function hayCapaTrenActiva() {
        return !window.Capas || window.Capas.on('renfe') || window.Capas.on('fgc');
    }

    function arrancaDesliza() {
        if (!encendido || cuadro || document.hidden || !vivos.size) return;
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) return;
        if (!hayCapaTrenActiva()) return;
        cuadro = requestAnimationFrame(desliza);
    }

    function desliza() {
        cuadro = null;
        if (!encendido || document.hidden || !hayCapaTrenActiva()) return;
        const mz = elMapa();
        if (mz && mz.getZoom() < ZOOM_MIN) return;   // ocultos por zoom: no animar
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) return;
        const ahora = performance.now();
        let moviendo = false;
        vivos.forEach(v => {
            if (v.llegado) return;
            const modo = MODO_RED[v.datos.red] || 'renfe';
            if (window.Capas && (!window.Capas.on(modo)
                || (window.Capas.lineaOn && !window.Capas.lineaOn(modo, v.datos.lineaFiltro || v.datos.linea)))) return;
            const kBruta = Math.min(1, (ahora - v.t0) / (v.dur || DESLIZA));
            const k = perfilDesliza(kBruta, v.m0, v.m1);
            if (v.camino && window.SobreLinea && window.SobreLinea.enArco) {
                const q = window.SobreLinea.enArco(v.camino, v.camino.largo * k);
                mueveMarcador(v.marker, [q.lat, q.lon]);
            } else {
                const lat = v.de[0] + (v.a[0] - v.de[0]) * k;
                const lon = v.de[1] + (v.a[1] - v.de[1]) * k;
                mueveMarcador(v.marker, [lat, lon]);
            }
            if (kBruta >= 1) v.llegado = true;
            else moviendo = true;
        });
        if (ahora - ultimoRepartoVeh > 320) {
            ultimoRepartoVeh = ahora;
            reparteVehiculos();
        }
        if (moviendo) cuadro = requestAnimationFrame(desliza);
    }

    function barreLosIdos() {
        const ahoraB = Date.now();
        // Las lápidas de datos caducados se podan a las 6 h: bastan para
        // que un payload congelado no resucite en la sesión y no crecen
        // sin fin en una pestaña abierta todo el día.
        datosCaducados.forEach((cuando, k) => {
            if (ahoraB - cuando > 21600000) datosCaducados.delete(k);
        });
        vivos.forEach((v, id) => {
            // Dos relojes distintos: visto = última presencia en una
            // respuesta; el sello del dato = desde cuándo es verdad lo
            // que se pinta (hora del payload o primera vez que se vio
            // esa firma, el más viejo). Antes solo mandaba visto, así
            // que repetir el payload viejo cada 20 s hacía inmortal a
            // cualquier tren congelado.
            const selloDato = Math.min(v.datoDesde || v.visto || ahoraB,
                v.datos.datoHora || Infinity);
            const edadDato = ahoraB - selloDato;
            const retira = () => {
                // Vehículo escapado con la sheet abierta: se cierra, no se
                // queda una ficha huérfana de un tren que ya no está.
                if (window.Fichas && window.Fichas.cierraVehiculo)
                    window.Fichas.cierraVehiculo(v.marker);
                if (capa) capa.removeLayer(v.marker);
                vivos.delete(id);
            };
            if (edadDato >= EDAD_MAX_DATO) {
                // Edad máxima: fuera aunque siga viniendo en cada
                // payload, y esa firma exacta no resucita. Un dato
                // nuevo del mismo tren (otra firma) entra al momento.
                datosCaducados.set(id + '\n' + (v.firmaDato || firmaDato(v.datos)), ahoraB);
                retira();
                return;
            }
            if (v.visto < ahoraB - CADUCA) {
                // v219: si la fuente dejó de responder, el último tren
                // conocido se queda declarado obsoleto hasta la edad
                // máxima, en vez de evaporarse a los 2,5 min y dejar
                // cero trenes. Si la fuente responde y el tren ya no
                // viene, fuera: desapareció de verdad.
                const fuenteCaida = ultimaFlotaOk[v.datos.red]
                    && ahoraB - ultimaFlotaOk[v.datos.red] > CADUCA;
                if (fuenteCaida) {
                    if (!v.datos.obsoleto) {
                        v.datos = { ...v.datos, obsoleto: true, degradado: true };
                        v.marker.setIcon(icono(v.datos)); tapa(v.marker);
                    }
                    return;
                }
                retira();
                return;
            }
            // Presente pero con el dato quieto (túnel, caché, visor
            // congelado en ese tren): se declara obsoleto en la cápsula
            // también, no solo en la ficha, y se aguanta hasta la edad
            // máxima en vez de vaciar el mapa por una fuente lenta.
            if (edadDato > CADUCA && !v.datos.obsoleto) {
                v.datos = { ...v.datos, obsoleto: true };
                v.marker.setIcon(icono(v.datos)); tapa(v.marker);
            }
        });
    }

    // Los cuatro botones de modo: hoy solo hay posiciones de tren (FGC y
    // Renfe), así que el botón del tren es el que apaga y enciende estos
    // iconos. Si algún día TMB o AMB publican las suyas, aquí no habrá que
    // tocar nada más que el modo que se les ponga.
    const MODO_RED = { fgc: 'fgc', renfe: 'renfe', amb: 'amb',
                       tmb: 'bus', metro: 'metro', tram: 'tram' };

    // v227: el vehículo que VAS MONTANDO no se pinta dos veces. Confirmado el
    // embarque, el viaje ya dibuja tu marca -la que late con sus colores- y el
    // icono del operador sobraba: encima llega con retraso, así que se veía
    // «el 47» unos metros por detrás de ti yendo tú dentro de ese mismo 47.
    // Dos iconos del mismo autobús, uno de ellos mintiendo.
    let claveMia = null;
    function marcaMio(clave) {
        const nueva = clave || null;
        if (nueva === claveMia) return;
        claveMia = nueva;
        aplicaCapas();
    }

    function aplicaCapas() {
        const sel = window.salidaMapa;
        const elegido = sel && sel.prefijo === 'v:' ? sel.actualiza(vivos) : null;
        const m = elMapa();
        const zoomOk = !m || m.getZoom() >= ZOOM_MIN;
        vivos.forEach((v, id) => {
            const modo = MODO_RED[v.datos.red] || 'renfe';
            const ver = elegido === id || claveMia !== 'v:' + v.datos.id && zoomOk
                && (!window.Capas || !window.Capas.verTransportes || window.Capas.verTransportes())
                && (!window.Capas || window.Capas.on(modo))
                && (!window.Capas || !window.Capas.lineaOn || window.Capas.lineaOn(modo, v.datos.lineaFiltro || v.datos.linea));
            const el = v.marker.getElement();
            if (el && el.classList) el.classList.toggle('veh-itinerario', elegido === id);
            if (el) el.style.display = ver ? '' : 'none';
            if (!ver && window.Fichas && window.Fichas.cierraVehiculo)
                window.Fichas.cierraVehiculo(v.marker);
        });
        reparteVehiculos();
    }

    // Si hay una parada abierta, sus líneas mandan: el resto de trenes se
    // apaga para que se vea el que te interesa sin perder el contexto.
    function destaca() {
        // v182: abrir una parada ya no atenúa los trenes de otras líneas.
        // Todos opacos y legibles; solo se limpia la clase heredada
        // veh-off si un icono viejo la trajera puesta.
        vivos.forEach(v => {
            const el = v.marker.getElement && v.marker.getElement();
            if (el) el.classList.remove('veh-off');
        });
    }
    async function tira(opc) {
        const m = elMapa();
        if (!m || document.hidden) return;
        // En vuelo y sin cambio de vista (intervalo, capas, online): el
        // ciclo pedido no se pierde en silencio, va en cuanto acabe este.
        // Con vista nueva (pan/zoom fuera de la zona preguntada o vuelta
        // de zoom bajo) manda lo que se está mirando: este ciclo releva
        // al anterior por generación y su respuesta tardía ya no pinta.
        if (pidiendo && !(opc && opc.vista)) { tiraPendiente = true; return; }
        // v191 «solo paradas»: no se pide ni se borra; los trenes quedan
        // ocultos y al volver se refrescan sin perder identidad.
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) { aplicaCapas(); return; }
        // Zoom fuera o capas de tren apagadas: se oculta, no se destruye.
        // Antes clearLayers+vivos.clear() hacía que al volver el zoom cada
        // tren renaciera sin identidad ni salida registrada; ahora caducan
        // por CADUCA si la ausencia dura, y si es breve siguen siendo los
        // mismos. (v191 ya hacía esto para «solo paradas».)
        if (m.getZoom() < ZOOM_MIN || !hayCapaTrenActiva()) {
            // La zona preguntada deja de valer: al volver a zoom útil se
            // pide la vista de entonces, no se da por cubierta por el
            // encuadre enorme de lejos. Y lo que viniera en vuelo para
            // la vista anterior ya no pinta encima.
            ultimaZona = null;
            tiraGen++;
            barreLosIdos();
            aplicaCapas();
            return;
        }
        pidiendo = true;
        const gen = ++tiraGen;
        vueloGen = gen;
        tiraPendiente = false;
        try {
            const b = m.getBounds().pad(0.35);
            ultimaZona = b;
            const bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(n => n.toFixed(4));
            const seleccionado = window.salidaMapa;
            const tren = seleccionado && seleccionado.tren;
            const pedirFgc = !window.Capas || window.Capas.on('fgc');
            const pedirRenfe = !window.Capas || window.Capas.on('renfe');
            // Cada fuente pinta en cuanto llega: con Promise.all, la lenta
            // (FGC/ODS) retenía también a la rápida y, si abortaba, el
            // ciclo entero parecía sin trenes de esa red.
            const pinta = lista => {
                if (gen !== tiraGen) return;   // llegó tras el plazo: fuera
                // v219: un vehículo que explota al pintarse no se lleva
                // por delante al resto de la flota.
                lista.filter(v => b.contains([v.lat, v.lon]) ||
                    (tren && v.red === 'renfe' && v.id.replace(/^renfe:0*/, '') === tren)).forEach(v => {
                    try { coloca(v); } catch (e) { console.warn('[en marcha] coloca', v.id, e.message); }
                });
                barreLosIdos();
                destaca();
                aplicaCapas();
                reparteVehiculos();
            };
            // Plazo total: FGC paginado puede encadenar reintentos de 15 s;
            // sin tope, `pidiendo` quedaba secuestrado minutos y no entraba
            // ningún refresco nuevo. A los 25 s se libera y lo tardío se
            // descarta por generación.
            // Cada fuente aislada: la que lanza o se cuelga no se lleva
            // a la otra, que ya pintó en cuanto llegó. Plazo ajustable
            // (window.VEHICULOS_PLAZO_MS) como en estimados, para poder
            // comprobar el tope sin esperarlo de verdad; en producción
            // siguen siendo 25 s.
            const plazo = Number(window.VEHICULOS_PLAZO_MS) > 0
                ? Number(window.VEHICULOS_PLAZO_MS) : 25000;
            const fuente = (nombre, pide) => Promise.resolve().then(pide).then(pinta)
                .catch(e => {
                    console.warn('[en marcha] ' + nombre, e && e.message);
                    if (gen === tiraGen) { barreLosIdos(); aplicaCapas(); }
                });
            let temporizador = null;
            const llego = await Promise.race([
                Promise.all([
                    pedirFgc ? fuente('FGC', () => deFgc()) : Promise.resolve(),
                    pedirRenfe ? fuente('Renfe', () => deRenfe(tren ? null : bbox)) : Promise.resolve()
                ]).then(() => true),
                new Promise(r => { temporizador = setTimeout(() => r(false), plazo); })
            ]);
            clearTimeout(temporizador);
            if (!llego && gen === tiraGen) {
                // Plazo vencido: lo ya pintado se queda, lo tardío de
                // esta generación fuera, y el ciclo siguiente entra.
                console.warn('[en marcha] plazo de ' + plazo + ' ms vencido; parciales conservados');
                tiraGen++;
            }
        } catch (e) {
            console.warn('[en marcha] ciclo', e && e.message);
        } finally {
            // Solo el dueño del vuelo libera: un ciclo relevado por la
            // vista nueva no abre la puerta ni pisa al que manda.
            if (vueloGen === gen) {
                vueloGen = 0;
                pidiendo = false;
                if (tiraPendiente) { tiraPendiente = false; setTimeout(() => tira(), 0); }
            }
        }
    }

    // Alejado se ven demasiadas chapas: a partir de aquí solo el número de la
    // línea, sin el retraso, y más pequeñas.
    function marcaZoom() {
        const m = elMapa();
        if (!m) return;
        // Por debajo del zoom de calle el destino sobra: con medio centenar de
        // vehículos en pantalla las cápsulas se tapan unas a otras y no se lee
        // ninguna. Queda el dibujo y el número, que es lo que se busca de lejos.
        document.body.classList.toggle('veh-lejos', m.getZoom() < 15);
    }

    function enciende() {
        if (encendido) return;
        const m = elMapa();
        if (!m) return;
        encendido = true;
        capa = L.layerGroup().addTo(m);
        tira();
        reloj = setInterval(tira, REFRESCO);
        // Al arrastrar el mapa se pide lo nuevo, pero una sola vez al parar.
        let espera2 = null, estabaLejos = m.getZoom() < ZOOM_MIN;
        m.on('moveend zoomend', () => {
            marcaZoom();
            // Visibilidad al momento, antes de decidir si se pide: al
            // volver de zoom bajo los trenes ocultos se ven ya, no al
            // siguiente intervalo (antes el zoom-in «cubierto» por la
            // zona de lejos salía por aquí sin reaplicar capas).
            aplicaCapas();
            reparteVehiculos();
            arrancaDesliza();   // un zoom pudo pausar el deslizamiento a medias
            if (m.getZoom() < ZOOM_MIN) { estabaLejos = true; ultimaZona = null; tiraGen++; return; }
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            if (estabaLejos) {
                estabaLejos = false;
                clearTimeout(espera2);
                tira({ vista: true });   // vuelta a zoom útil: ya, sin esperar al intervalo
                return;
            }
            // v185: zoom-in no re-pide ni re-filtra por bbox: los trenes
            // que se ven quedan donde están. Solo si el encuadre sale de
            // la zona ya preguntada se pide lo nuevo. ultimaZona la pone
            // tira() al preguntar de verdad: ponerla aquí daba por
            // pedida una zona cuyo ciclo moría en `pidiendo`.
            const b = m.getBounds().pad(0.35);
            if (ultimaZona && ultimaZona.contains(b.getNorthEast()) && ultimaZona.contains(b.getSouthWest())) return;
            clearTimeout(espera2);
            espera2 = setTimeout(() => tira({ vista: true }), 350);
        });
        marcaZoom();
        // Con la pestaña de fondo no se pide ni se anima nada: ni batería ni cuota.
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                clearInterval(reloj); reloj = null;
                if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
            } else {
                tira();
                if (!reloj) reloj = setInterval(tira, REFRESCO);
                arrancaDesliza();
            }
        });
        window.addEventListener('capaschange', () => { aplicaCapas(); arrancaDesliza(); tira(); });
    }

    let ultimoRepartoVeh = 0;
    function marcadoresVisibles() {
        const out = [];
        vivos.forEach((v, id) => {
            const el = v.marker.getElement && v.marker.getElement();
            if (!el || el.style.display === 'none') return;
            out.push({ clave: 'v:' + id, marker: v.marker, el });
        });
        return out;
    }

    // --- Antisolape SIN salir de la línea (v181) ---------------------------
    // Antes la cápsula se apartaba hasta 42 px en abanico (--vdx/--vdy) y
    // la guía que debía unirla con su ancla nunca se dibujaba (--vlen/--vang
    // no se asignaban): el vehículo parecía flotar fuera de su línea y, al
    // tocarlo, popupopen quitaba el desplazamiento y saltaba a su sitio.
    // Orden de Josep: siempre sobre su línea, sin tocarlo. Ahora el
    // antisolape NUNCA desplaza la cápsula: solo la compacta (sin destino,
    // chapa menor) cuando hay vecinos o pisa una estación. El ancla —punta
    // y punto— queda sobre la línea antes y después de abrir la ficha.
    let repartoTimer = null, ultimoRepartoGlobal = 0;
    function reparteVehiculos(forzado) {
        // v216: throttle global con trailing: desliza/moveend/refrescos lo
        // pedían a la vez y cada pasada recorre todos los marcadores.
        const ahoraRep = Date.now();
        if (!forzado && ahoraRep - ultimoRepartoGlobal < 140) {
            if (!repartoTimer) repartoTimer = setTimeout(() => {
                repartoTimer = null; reparteVehiculos(true);
            }, 150);
            return;
        }
        ultimoRepartoGlobal = ahoraRep;
        const m = elMapa();
        if (!m || !m.latLngToContainerPoint) return;
        const todos = [
            ...marcadoresVisibles(),
            ...(window.RedNap?.marcadoresVisibles() || []),
            ...((window.Estimados && window.Estimados.marcadoresVisibles) ? window.Estimados.marcadoresVisibles() : [])
        ];
        if (!todos.length) return;
        const estaciones = (window.Paradas && window.Paradas.puntosPantalla)
            ? window.Paradas.puntosPantalla() : [];
        const pts = todos.map(item => {
            const ll = item.marker.getLatLng();
            // También se reparten al cambiar el zoom y al recrear iconos.
            ajustaPixel(m, item.el, ll);
            const p = m.latLngToContainerPoint(ll);
            return { ...item, x: p.x, y: p.y };
        });
        const RADIO = 42;
        const usado = new Uint8Array(pts.length);
        for (let i = 0; i < pts.length; i++) {
            if (usado[i]) continue;
            const grupo = [pts[i]];
            usado[i] = 1;
            for (let g = 0; g < grupo.length; g++) {
                const base = grupo[g];
                for (let j = i + 1; j < pts.length; j++) {
                    if (usado[j]) continue;
                    if (Math.hypot(pts[j].x - base.x, pts[j].y - base.y) <= RADIO) {
                        usado[j] = 1;
                        grupo.push(pts[j]);
                    }
                }
            }
            const cx = grupo.reduce((s2, p) => s2 + p.x, 0) / grupo.length;
            const cy = grupo.reduce((s2, p) => s2 + p.y, 0) / grupo.length;
            const pisaEstacion = estaciones.some(e => Math.hypot(e.x - cx, e.y - cy) <= 30);
            const apinado = grupo.length > 1 || pisaEstacion;
            grupo.forEach(item => {
                const veh = item.el.querySelector('.veh');
                if (!veh) return;
                veh.classList.toggle('veh-apinado', apinado);
                // Limpia cualquier desplazamiento heredado: cero píxeles fuera.
                veh.style.removeProperty('--vdx');
                veh.style.removeProperty('--vdy');
                veh.style.removeProperty('--vlen');
                veh.style.removeProperty('--vang');
            });
        }
    }

    // Las siluetas las usa también estimados.js, que pinta los buses y metros
    // calculados a partir de los tiempos de paso.
    window.VehiculoDibujo = DIBUJO;
    window.VehiculoTipo = tipoDe;
    window.VehiculoSobreBlanco = sobreBlanco;
    window.reparteVehiculos = reparteVehiculos;
    // v223: cuánto le falta a UN vehículo concreto para su próxima parada.
    // La guía de espera lo necesita: cuando fijas un tren y te quedas en el
    // andén, la pantalla te decía «espera el R16» y nada más, y lo único que
    // querías saber era si te daba tiempo a bajar de la pasarela.
    function etaDe(clave) {
        if (!/^v:/.test(String(clave || ''))) return null;   // los estimados no son nuestros
        const vivo = vivos.get(String(clave).slice(2));
        const v = vivo && vivo.datos;
        if (!v) return null;
        const ahora = Date.now();
        const desde = Math.min(vivo.datoDesde || vivo.visto || Infinity, v.datoHora || Infinity);
        const obsoleto = !!v.obsoleto || (Number.isFinite(desde) && ahora - desde > CADUCA);
        // Una posición antigua aún puede orientar en el mapa, pero no
        // debe arrancar una cuenta atrás ni identificar qué tren coger.
        const eSig = v.siguiente ? estacionDe(v, v.sigCodigo, v.siguiente) : null;
        const llegaEn = obsoleto || v.degradado ? null
            : etaUtil(etaMs(v), ahora, eSig ? distM(v.lat, v.lon, eSig.lat, eSig.lon) : null);
        return {
            siguiente: (v.siguiente && !mismoNombre(v.siguiente, v.parado)) ? v.siguiente : '',
            desde, estimado: !!v.degradado,
            llegaEn, obsoleto, paradoEn: v.parado || '', linea: v.linea || '',
            // v226: dónde está AHORA. La pantalla del trayecto lo necesita
            // para poder dibujarlo sobre la línea mientras esperas.
            lat: v.lat, lon: v.lon
        };
    }

    // v232: abrir la ficha de UN vehículo concreto desde fuera. Se dispara su
    // propio 'click' en vez de montar otra ficha aparte: así la ventana que
    // sale es exactamente la misma que al tocarlo con el dedo -sheet en móvil,
    // popup en escritorio- sin duplicar nada.
    function abreFicha(clave) {
        if (!/^v:/.test(String(clave || ''))) return false;
        const vivo = vivos.get(String(clave).slice(2));
        const mk = vivo && vivo.marker;
        if (!mk || typeof mk.fire !== 'function') return false;
        try { mk.fire('click'); return true; } catch { return false; }
    }

    // v232: ¿CUÁL de los de esta línea es el que viene a MI parada?
    // Tocar una salida de la lista de una parada no decía a qué vehículo
    // correspondía (la salida viene del feed de la parada, no de la flota),
    // así que la app no podía ni enfocarlo ni contar su llegada en vivo.
    // Aquí se busca: mismo nombre de línea y su PRÓXIMA parada es la tuya.
    // De varios, el que llegue antes. Si no hay ninguno, null y a seguir con
    // el horario, que es lo honesto: no se adivina.
    // De un vehículo en vivo solo se sabe a qué hora llega a su SIGUIENTE
    // parada: no hay recorrido estimado detrás. Si la tuya no es esa, se
    // devuelve null, que es la verdad, en vez de un número inventado.
    function etaEnParada(clave, parada) {
        const vivo = vivos.get(String(clave || '').replace(/^v:/, ''));
        const v = vivo && vivo.datos;
        if (!v) return null;
        const P = String(parada || '').toLowerCase().trim();
        const sig = String(v.siguiente || '').toLowerCase().trim();
        if (!P || !sig || !(sig === P || sig.includes(P) || P.includes(sig))) return null;
        const e = etaDe(String(clave));
        return e && Number.isFinite(e.llegaEn) ? e.llegaEn : null;
    }

    function claveParaParada(linea, parada, cuando) {
        const L = String(linea || '').toUpperCase().trim();
        const P = String(parada || '').toLowerCase().trim();
        if (!L || !P) return null;
        // Si sabemos a qué hora decía la parada que llega ESA salida, se elige
        // el vehículo cuya llegada se le parece. Sin esto se cogía el primero
        // de la línea, que puede ser otro bus a catorce minutos: enfocar el
        // autobús equivocado es peor que no enfocar ninguno.
        const quiero = Number.isFinite(cuando) ? cuando : null;
        // La parada y el modelo de posiciones miden la misma llegada con dos
        // reglas distintas y se separan minutos: pedir que coincidan al cuarto
        // de minuto era pedir que no coincidieran nunca. Seis minutos de
        // margen; y si de esa línea solo viene UNO hacia tu parada, es ese,
        // porque no hay otro que pueda ser (hasta 20 min, por no agarrar el
        // de dentro de media hora).
        const TOLERANCIA = 360000, TOLERANCIA_UNICO = 1200000;
        let candidatos = 0;   // 4 min: la diferencia normal entre dos fuentes
        let mejor = null;
        vivos.forEach((vivo, id) => {
            const v = vivo && vivo.datos;
            if (!v || String(v.linea || '').toUpperCase().trim() !== L) return;
            const sig = String(v.siguiente || '').toLowerCase().trim();
            if (!sig) return;
            // Los nombres vienen de dos fuentes: basta con que uno contenga al otro.
            if (!(sig === P || sig.includes(P) || P.includes(sig))) return;
            const e = etaDe('v:' + id);
            if (!e || e.obsoleto || e.estimado) return;
            const t = Number.isFinite(e.llegaEn) ? e.llegaEn : Infinity;
            const error = quiero != null ? Math.abs(t - quiero) : t;
            if (quiero != null && error > TOLERANCIA_UNICO) return;
            candidatos++;
            if (!mejor || error < mejor.error) mejor = { clave: 'v:' + id, error };
        });
        if (!mejor) return null;
        if (quiero != null && mejor.error > TOLERANCIA && candidatos > 1) return null;
        return mejor.clave;
    }

    window.Vehiculos = {
        enciende, mueveMarcador,
        claveParaParada, etaEnParada,
        aplicaCapas,
        refresca: tira,
        destaca,
        etaDe,
        marcaMio,
        abreFicha,
        marcadoresVisibles,
        get cuantos() { return vivos.size; },
        _test: { estaParado, situacion, perfilDesliza, perfilDerivada, durDesliza,
            etaMs, etaUtil, esImplausible, iconoCambia, idEstableSinId,
            coloca, barreLosIdos, deFgc, deRenfe, recorridoRenfe, ficha, icono, registraSalida, vivos,
            sanidadRenfe, horaFlotaMs, ultimaFlotaOk, ZOOM_MIN, EDAD_MAX_DATO, firmaDato },
        apaga() {
            encendido = false;
            clearInterval(reloj); reloj = null;
            if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
            if (capa) capa.clearLayers();
            vivos.clear();
        }
    };

    // El mapa lo crea app.js al arrancar; se espera a que exista.
    /* El clearInterval, DESPUÉS de encender. Antes se limpiaba primero, así
     * que si enciende() reventaba -y reventaba, porque window.map podía ser
     * el <div id="map">- la capa se quedaba muerta en silencio para todo el
     * rato: ni vehículos, ni reintento, ni aviso. */
    let intentos = 0;
    const espera = setInterval(() => {
        if (++intentos > 150) {            // 60 s esperando al mapa, y se deja
            clearInterval(espera);
            console.warn('vehicles.js: el mapa no ha aparecido; capa sin encender');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            enciende();
            clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('vehicles.js: no se ha podido encender la capa', e);
        }
    }, 400);
})();
