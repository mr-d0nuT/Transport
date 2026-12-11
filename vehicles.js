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
    const ZOOM_MIN = 9;          // por debajo de esto la pantalla es media Catalunya
    const CADUCA = 150000;       // sin noticias de un tren en 2,5 min, fuera

    // Colores de FGC (los oficiales de cada servicio). Los de Renfe ya los tiene
    // la app en RENFE_COLORS.
    const FGC_COLORS = {
        S1: '#0077C8', S2: '#73B043', S3: '#F8B133', S4: '#E40613', S5: '#6E2585',
        S6: '#00A19A', S7: '#A6093D', S8: '#E6007E', S9: '#95C11F',
        L6: '#8F4199', L7: '#B5651D', L8: '#E94E9C', L12: '#B0D2E8',
        R5: '#003B7E', R6: '#9B4F96', R50: '#003B7E', R60: '#9B4F96',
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
    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);

    const vivos = new Map();     // id → { marker, de, a, t0, datos }
    let capa = null, reloj = null, cuadro = null, pidiendo = false;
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
        return d.length > 22 ? d.slice(0, 21).trimEnd() + '…' : d;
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
    function tapa(mk, seleccionado) {
        const el = mk.getElement();
        if (el) el.classList.toggle('veh-seleccionado',
            seleccionado === undefined ? mk.isPopupOpen() : !!seleccionado);
    }
    function enganchaTapa(mk) {
        mk.on('popupopen', () => { tapa(mk, true); reparteVehiculos(); });
        mk.on('popupclose', () => { tapa(mk, false); reparteVehiculos(); });
    }

    function icono(v) {
        const c = colorDe(v.linea, v.red);
        const tipo = tipoDe(v.red, v.linea);
        const dest = denominacion(v);
        // Abajo, a dónde va y el retraso. Si está parado en la estación, las
        // barritas de pausa en vez del retraso.
        const cola = v.parado
            ? `<i class="veh-stop" title="${esc(T('parado en la estación'))}"></i>`
            : (v.retraso > 0 ? `<span class="veh-t veh-mal">+${v.retraso}</span>` : '');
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
            html: `<div class="veh${v.parado ? ' veh-parado' : ''}" style="--c:${c};--ct:${tinta(c)};--cg:${sobreBlanco(c)}">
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
        if (t < Date.now() - 30 * 60000) t += 24 * 3600000;   // pasada la medianoche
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
                vivo.paradoEn = v.parado;
                vivo.paradoDesde = ahora;
            }
            return;
        }
        if (vivo.paradoEn) {
            vivo.salida = { de: vivo.paradoEn, en: ahora, aprox: false };
            vivo.paradoEn = '';
            vivo.paradoDesde = null;
            return;
        }
        const de = v.saliendoDe || '';
        if (!de) return;
        if (vivo.salida && vivo.salida.de === de) return;
        const eta = etaMs(v);
        const eDe = estacionDe(v, v.deCodigo, de);
        const eSig = estacionDe(v, v.sigCodigo, v.siguiente);
        if (!eta || eta <= ahora || eta - ahora > 90 * 60000 || !eDe || !eSig) {
            vivo.salida = { de, en: null, aprox: true };
            return;
        }
        const dDe = distM(v.lat, v.lon, eDe.lat, eDe.lon);
        const dSig = distM(v.lat, v.lon, eSig.lat, eSig.lon);
        const frac = Math.max(0.02, Math.min(0.98, dDe / Math.max(1, dDe + dSig)));
        vivo.salida = { de, en: Math.round(ahora - (frac / (1 - frac)) * (eta - ahora)), aprox: true };
    }

    // La ficha (v184): destino en grande, salida de la parada indicada con
    // su hora (segundos) y siguiente parada con cuenta atrás viva en
    // minutos y segundos. El diseño vive en fichas.js, compartido con
    // bus/metro estimados.
    function ficha(v, vivo) {
        const c = colorDe(v.linea, v.red);
        const chips = [];
        if (v.red === 'renfe') chips.push(v.retraso > 0
            ? { texto: `+${v.retraso} min`, clase: 'vp-chip-mal' }
            : { texto: T('en hora'), clase: 'vp-chip-ok' });
        else chips.push(v.enHora
            ? { texto: T('en hora'), clase: 'vp-chip-ok' }
            : { texto: T('con retraso'), clase: 'vp-chip-mal' });
        if (v.via) chips.push({ texto: T('vía') + ' ' + v.via });
        if (v.ocupacion != null) chips.push({ texto: `👥 ${v.ocupacion}%` });
        if (v.accesible) chips.push({ texto: '♿' });
        const id = String(v.id || '').replace(/^[a-z]+:/, '');
        chips.push({ texto: (v.red === 'fgc' ? 'FGC' : 'Renfe') + (id.length <= 8 ? ' ' + id : '') });
        const salida = vivo && vivo.salida;
        const datos = {
            linea: v.linea, destino: v.destino, color: c, tinta: tinta(c), sobre: sobreBlanco(c),
            estadoTipo: 'gps', estadoDesde: vivo ? vivo.visto : null, estadoUmbral: 50000,
            paradoEn: v.parado || '',
            paradoDesde: v.parado && vivo ? vivo.paradoDesde : null,
            salioDe: !v.parado ? ((salida && salida.de) || v.saliendoDe || '') : '',
            salioEn: !v.parado && salida ? salida.en : null,
            salioAprox: !!(salida && salida.aprox),
            siguiente: v.siguiente && !mismoNombre(v.siguiente, v.parado) ? v.siguiente : '',
            llegaEn: etaMs(v),
            chips
        };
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
        if (/^R6[123R]$/.test(n)) return 'R6';
        if (/^R5[3R]$/.test(n)) return 'R5';
        return n;
    };
    async function deFgc() {
        const base = `${fgcApi()}/posicionament-dels-trens/records?limit=100`;
        const campos = 'id,lin,geo_point_2d,desti,properes_parades,estacionat_a,en_hora,ut,'
            + 'ocupacio_mi_percent,ocupacio_ri_percent,ocupacio_m1_percent,ocupacio_m2_percent';
        let d = null, ultimoError = null;
        // v174: ODS a veces tarda >8 s en navegador con todo lo demás
        // cargando; el plazo corto de v173 abortaba FGC en cada ciclo y
        // Renfe sí salía. 15 s + un reintento sin select.
        for (const u of [`${base}&select=${campos}`, base]) {
            try {
                const r = await conPlazo(u, 15000);
                if (!r.ok) throw new Error('FGC ' + r.status);
                d = await r.json();
                if (d && Array.isArray(d.results)) break;
                throw new Error('FGC sin resultados');
            } catch (e) { ultimoError = e; d = null; }
        }
        if (!d) throw ultimoError || new Error('FGC');
        const vistos = new Set();
        return (d.results || []).map(x => {
            const g = x.geo_point_2d || {};
            const lat = Number(g.lat), lon = Number(g.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;
            const id = 'fgc:' + (x.id || x.ut || `${x.lin}|${lat}|${lon}`);
            if (vistos.has(id)) return null;
            vistos.add(id);
            let prox = '', proxCodigo = '', proxHora = '';
            try {
                const txt = String(x.properes_parades || '');
                const m = txt.match(/"parada":\s*"([^"]+)"/);
                if (m) { proxCodigo = m[1]; prox = nombreFgc(m[1]) || m[1]; }
                const mh = txt.match(/"(?:hora|temps|arribada)":\s*"([^"]+)"/);
                if (mh) proxHora = mh[1];
            } catch { /* el campo viene como texto con JSON dentro */ }
            const ocs = ['ocupacio_mi_percent', 'ocupacio_ri_percent', 'ocupacio_m1_percent', 'ocupacio_m2_percent']
                .map(k => parseFloat(x[k])).filter(n => !isNaN(n));
            // v188: «estacionat a» no basta: si el GPS aún está lejos de
            // esa estación, viene de camino y no está aturat todavía.
            let paradoFgc = x.estacionat_a ? (nombreFgc(x.estacionat_a) || x.estacionat_a) : '';
            if (paradoFgc) {
                const e = estacionDe({ red: 'fgc' }, x.estacionat_a, paradoFgc);
                if (e && distM(lat, lon, e.lat, e.lon) > 160) paradoFgc = '';
                else if (prox && mismoNombre(prox, paradoFgc) && e && distM(lat, lon, e.lat, e.lon) > 45) paradoFgc = '';
            }
            return {
                id,
                red: 'fgc', linea: String(x.lin || '?').trim().toUpperCase(),
                lineaFiltro: lineaFiltroFgc(x.lin), lat, lon,
                destino: nombreFgc(x.desti) || x.desti || '',
                siguiente: prox, sigCodigo: proxCodigo, eta: proxHora,
                deCodigo: x.estacionat_a || '',
                parado: paradoFgc,
                enHora: String(x.en_hora) !== 'False',
                retraso: 0,
                ocupacion: ocs.length ? Math.round(ocs.reduce((a, b) => a + b, 0) / ocs.length) : null
            };
        }).filter(Boolean);
    }

    async function deRenfe(bbox) {
        const R = rele();
        if (!R) return [];                       // sin relé, Renfe no se puede leer
        const q = bbox ? '?bbox=' + bbox.join(',') : '';
        const r = await conPlazo(`${R}/renfe/flota${q}`, 8000);
        if (!r.ok) throw new Error('relé ' + r.status);
        const d = await r.json();
        return (d.trenes || []).map(t => ({
            id: 'renfe:' + t.id,
            red: 'renfe', linea: t.l || '?', lat: t.lat, lon: t.lon,
            destino: nombreRenfe(t.dst) || '',
            siguiente: nombreRenfe(t.sig) || '',
            deCodigo: t.act || '', sigCodigo: t.sig || '',
            eta: t.eta || '', via: t.via || '', accesible: !!t.acc,
            retraso: t.r || 0, enHora: (t.r || 0) < 3, ocupacion: null,
            ...situacion(t, previoDe(t.id))
        }));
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
    function estaParado({ dist, esSiguiente, diceAqui, velocidad, etaEnSeg }) {
        if (!(dist <= 130)) return false;
        if (velocidad != null && velocidad > 4 && dist > 25) return false; // rodando
        if (esSiguiente && etaEnSeg != null && etaEnSeg > 8 && dist > 25) return false; // aún no ha llegado
        if (esSiguiente && dist > 45) return false;                          // llegando
        if (dist <= 70) return true;                                         // en el andén
        if (velocidad != null && velocidad <= 1.5) return true;             // GPS quieto
        return !!diceAqui && !esSiguiente;
    }
    function previoDe(id) {
        const vivo = vivos.get('renfe:' + id);
        if (!vivo || !vivo.datos) return null;
        return { lat: vivo.datos.lat, lon: vivo.datos.lon, cuando: vivo.visto };
    }
    function velocidadEntre(previo, lat, lon) {
        if (!previo || !previo.cuando) return null;
        const dt = (Date.now() - previo.cuando) / 1000;
        if (!(dt >= 4 && dt <= 60)) return null;
        return distM(previo.lat, previo.lon, lat, lon) / dt;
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
    function caminoGPS(v, desde, hasta) {
        const reg = window.SobreLinea;
        if (!reg || !reg.camino || !desde || !hasta) return null;
        const modo = v.red === 'fgc' ? 'fgc' : 'renfe';
        try {
            const cam = reg.camino(modo, v.lineaFiltro || v.linea, desde, hasta);
            // Un camino absurdamente largo es otra vuelta de la línea: no.
            if (cam && cam.largo <= 6000) return cam;
        } catch (e) { /* recta entre proyectados */ }
        return null;
    }

    // --- pintado y deslizamiento -------------------------------------------
    function coloca(v) {
        const vivo = vivos.get(v.id);
        const ahora = performance.now();
        if (vivo) {
            vivo.visto = Date.now();
            // Mover el mapa vuelve a llamar aquí con los mismos datos: si la
            // posición no ha cambiado no se reinicia el deslizamiento, que si
            // no el icono se queda a medio camino para siempre.
            if (vivo.crudo && vivo.crudo[0] === v.lat && vivo.crudo[1] === v.lon) {
                // quieto en el sitio: pero si acaba de entrar o de salir de una
                // estación, el icono tiene que decirlo
                if (!!vivo.datos.parado !== !!v.parado) vivo.marker.setIcon(icono(v));
                registraSalida(vivo, v);
                if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v, vivo));
                vivo.datos = v;
                return;
            }
            // De donde está ahora mismo (no de donde dijo el origen la vez
            // pasada) hacia la nueva: si no, un refresco perdido da un salto.
            const p = vivo.marker.getLatLng();
            const cos = Math.cos(v.lat * Math.PI / 180);
            const salto = Math.hypot(v.lat - p.lat, (v.lon - p.lng) * cos) * 111320 > 1800;
            vivo.de = [p.lat, p.lng];
            vivo.crudo = [v.lat, v.lon];
            const proyA = proyectaGPS(v, v.lat, v.lon);
            vivo.a = proyA ? [proyA.lat, proyA.lon] : [v.lat, v.lon];
            vivo.camino = (!salto && proyA)
                ? caminoGPS(v, proyectaGPS(v, p.lat, p.lng), proyA) : null;
            // Un tren parado en la estación (o tras un salto grande) no se desliza.
            const directo = salto;   // v185: llegar a la estación deslizando, sin teletransporte
            // v188: si la ficha ya dice aturat, el icono no puede seguir
            // llegando 19 s más: termina de entrar en 2,5 s.
            vivo.dur = v.parado ? DESLIZA_PARADO : DESLIZA;
            vivo.t0 = directo ? ahora - vivo.dur : ahora;
            vivo.llegado = directo;
            if (directo) vivo.marker.setLatLng(vivo.a);
            else arrancaDesliza();
            const cambiaIcono = vivo.datos.linea !== v.linea
                || (vivo.datos.retraso >= 5) !== (v.retraso >= 5)
                || !!vivo.datos.parado !== !!v.parado;
            vivo.datos = v;
            if (cambiaIcono) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
            registraSalida(vivo, v);
            if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v, vivo));
            return;
        }
        const proy0 = proyectaGPS(v, v.lat, v.lon);
        const pos0 = proy0 ? [proy0.lat, proy0.lon] : [v.lat, v.lon];
        const marker = L.marker(pos0, { icon: icono(v), zIndexOffset: v.red === 'fgc' ? 950 : 900, interactive: true });
        enganchaTapa(marker);
        marker.addTo(capa);
        const vivo0 = { marker, de: pos0, a: pos0, crudo: [v.lat, v.lon], camino: null, t0: ahora - DESLIZA, llegado: true, visto: Date.now(), datos: v, paradoEn: '', paradoDesde: null, salida: null };
        registraSalida(vivo0, v);
        marker.bindPopup(ficha(v, vivo0), { className: 'veh-popup', closeButton: false, autoPan: true, keepInView: true, autoPanPaddingTopLeft: [58, 76], autoPanPaddingBottomRight: [58, 64], maxWidth: 308, offset: [0, -4] });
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
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) return;
        const ahora = performance.now();
        let moviendo = false;
        vivos.forEach(v => {
            if (v.llegado) return;
            const modo = MODO_RED[v.datos.red] || 'renfe';
            if (window.Capas && (!window.Capas.on(modo)
                || (window.Capas.lineaOn && !window.Capas.lineaOn(modo, v.datos.lineaFiltro || v.datos.linea)))) return;
            const k = Math.min(1, (ahora - v.t0) / (v.dur || DESLIZA));
            if (v.camino && window.SobreLinea && window.SobreLinea.enArco) {
                const q = window.SobreLinea.enArco(v.camino, v.camino.largo * k);
                v.marker.setLatLng([q.lat, q.lon]);
            } else {
                const lat = v.de[0] + (v.a[0] - v.de[0]) * k;
                const lon = v.de[1] + (v.a[1] - v.de[1]) * k;
                v.marker.setLatLng([lat, lon]);
            }
            if (k >= 1) v.llegado = true;
            else moviendo = true;
        });
        if (ahora - ultimoRepartoVeh > 320) {
            ultimoRepartoVeh = ahora;
            reparteVehiculos();
        }
        if (moviendo) cuadro = requestAnimationFrame(desliza);
    }

    function barreLosIdos() {
        const limite = Date.now() - CADUCA;
        vivos.forEach((v, id) => {
            if (v.marker.isPopupOpen && v.marker.isPopupOpen()) { v.visto = Date.now(); return; }
            if (v.visto < limite) { capa.removeLayer(v.marker); vivos.delete(id); }
        });
    }

    // Los cuatro botones de modo: hoy solo hay posiciones de tren (FGC y
    // Renfe), así que el botón del tren es el que apaga y enciende estos
    // iconos. Si algún día TMB o AMB publican las suyas, aquí no habrá que
    // tocar nada más que el modo que se les ponga.
    const MODO_RED = { fgc: 'fgc', renfe: 'renfe', amb: 'amb',
                       tmb: 'bus', metro: 'metro', tram: 'tram' };

    function aplicaCapas() {
        if (!window.Capas) return;
        vivos.forEach(v => {
            const modo = MODO_RED[v.datos.red] || 'renfe';
            const ver = (!window.Capas.verTransportes || window.Capas.verTransportes())
                && window.Capas.on(modo)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(modo, v.datos.lineaFiltro || v.datos.linea));
            const el = v.marker.getElement();
            if (el) el.style.display = ver ? '' : 'none';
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
    async function tira() {
        const m = elMapa();
        if (pidiendo || !m || document.hidden) return;
        // v191 «solo paradas»: no se pide ni se borra; los trenes quedan
        // ocultos y al volver se refrescan sin perder identidad.
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) { aplicaCapas(); return; }
        if (m.getZoom() < ZOOM_MIN || !hayCapaTrenActiva()) { capa.clearLayers(); vivos.clear(); return; }
        pidiendo = true;
        try {
            const b = m.getBounds().pad(0.35);
            const bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(n => n.toFixed(4));
            const pedirFgc = !window.Capas || window.Capas.on('fgc');
            const pedirRenfe = !window.Capas || window.Capas.on('renfe');
            // Cada fuente pinta en cuanto llega: con Promise.all, la lenta
            // (FGC/ODS) retenía también a la rápida y, si abortaba, el
            // ciclo entero parecía sin trenes de esa red.
            const pinta = lista => {
                lista.filter(v => b.contains([v.lat, v.lon])).forEach(coloca);
                barreLosIdos();
                destaca();
                aplicaCapas();
                reparteVehiculos();
            };
            await Promise.all([
                pedirFgc ? deFgc().then(pinta).catch(e => console.warn('[en marcha] FGC', e.message)) : Promise.resolve(),
                pedirRenfe ? deRenfe(bbox).then(pinta).catch(e => console.warn('[en marcha] Renfe', e.message)) : Promise.resolve()
            ]);
        } finally { pidiendo = false; }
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
        let espera2 = null, ultimaZona = null;
        m.on('moveend zoomend', () => {
            reparteVehiculos();
            marcaZoom();
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            // v185: zoom-in no re-pide ni re-filtra por bbox: los trenes
            // que se ven quedan donde están. Solo si el encuadre sale de
            // la zona ya preguntada se pide lo nuevo.
            const b = m.getBounds().pad(0.35);
            if (ultimaZona && ultimaZona.contains(b.getNorthEast()) && ultimaZona.contains(b.getSouthWest())) return;
            ultimaZona = b;
            clearTimeout(espera2);
            espera2 = setTimeout(tira, 350);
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
    function reparteVehiculos() {
        const m = elMapa();
        if (!m || !m.latLngToContainerPoint) return;
        const todos = [
            ...marcadoresVisibles(),
            ...((window.Estimados && window.Estimados.marcadoresVisibles) ? window.Estimados.marcadoresVisibles() : [])
        ];
        if (!todos.length) return;
        const estaciones = (window.Paradas && window.Paradas.puntosPantalla)
            ? window.Paradas.puntosPantalla() : [];
        const pts = todos.map(item => {
            const p = m.latLngToContainerPoint(item.marker.getLatLng());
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
    window.Vehiculos = {
        enciende,
        aplicaCapas,
        refresca: tira,
        destaca,
        marcadoresVisibles,
        get cuantos() { return vivos.size; },
        _test: { estaParado, situacion },
        apaga() {
            encendido = false;
            clearInterval(reloj); reloj = null;
            if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
            if (capa) capa.clearLayers();
            vivos.clear();
        }
    };

    // El mapa lo crea app.js al arrancar; se espera a que exista.
    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 400);
})();
