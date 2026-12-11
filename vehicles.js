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
    const ZOOM_MIN = 9;          // por debajo de esto la pantalla es media Catalunya
    const CADUCA = 150000;       // sin noticias de un tren en 2,5 min, fuera
    const ESPERA = 8000;         // un origen colgado no puede congelar el mapa
    const OBSOLETO = 50000;      // sin dato nuevo en 50 s, el icono lo dice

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
    let capa = null, reloj = null, cuadro = null, pidiendo = false, pendiente = false;
    let encendido = false;

    // Fetch con fecha de caducidad: si el origen acepta la conexión y no
    // contesta, abortamos y el siguiente ciclo puede volver a intentarlo.
    // Sin esto, `pidiendo` quedaba a true para siempre y el directo moría
    // en silencio con los iconos congelados.
    function fetchConTimeout(url, ms) {
        const espera = ms || ESPERA;
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
            return fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(espera) });
        }
        const ctrl = new AbortController();
        const id = setTimeout(() => ctrl.abort(), espera);
        return fetch(url, { cache: 'no-store', signal: ctrl.signal })
            .finally(() => clearTimeout(id));
    }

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
            className: 'veh-icon',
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

    // La ficha, con cada dato etiquetado: sin etiquetas, dos nombres seguidos
    // no dicen cuál es el destino y cuál la estación que viene.
    function ficha(v) {
        const c = colorDe(v.linea, v.red);
        const limpia = n => String(n || '').replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '').trim();
        const F = window.Fichas;
        const destino = limpia(v.destino);
        // Cabecera: línea + destino en grande + estado honesto del dato
        // (GPS en vivo / obsoleto, con su edad avanzando cada segundo).
        let h = `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span>`
            + (destino ? `<span class="vp-dest">${esc(destino)}</span>` : '')
            + '</div>';
        if (F) h += `<div class="vp-estado">${F.estadoPill('gps', v._visto, OBSOLETO)}</div>`;

        // Dónde está, en una frase que se lee de un vistazo.
        const etaMs = v.eta ? Date.parse(v.eta) : NaN;
        if (v.parado) {
            h += `<div class="vp-ahora vp-ahora-parado">🛑 ${esc(T('Parado en'))} <b>${esc(limpia(v.parado))}</b></div>`;
        } else if (v.siguiente) {
            h += `<div class="vp-ahora">${esc(T('Siguiente parada'))} <b>${esc(limpia(v.siguiente))}</b>`
                + (F && Number.isFinite(etaMs)
                    ? ` · ${F.cuentaHTML(etaMs)} <span class="vp-hora">(${esc(F.horaTexto(etaMs))})</span>` : '')
                + '</div>';
        }
        if (v.saliendoDe && !v.parado)
            h += `<div class="vp-de">${esc(T('ha salido de {x}', { x: limpia(v.saliendoDe) }))}</div>`;

        // Tira de recorrido con lo que el origen realmente sabe.
        if (F) h += F.recorridoHTML([
            v.saliendoDe && !v.parado ? { nombre: limpia(v.saliendoDe), clase: 'pasada' } : null,
            v.parado ? { nombre: limpia(v.parado), clase: 'aqui', detalle: esc(T('parado')) } : null,
            !v.parado && v.siguiente ? { nombre: limpia(v.siguiente), clase: 'siguiente',
                detalle: Number.isFinite(etaMs) ? esc(F.horaTexto(etaMs)) : '' } : null,
            destino && destino !== limpia(v.siguiente) && destino !== limpia(v.parado)
                ? { nombre: destino, clase: 'destino' } : null
        ]);

        const chips = [];
        // Sin dato de retraso no se afirma «en hora»: simplemente no se dice.
        if (v.red === 'renfe') {
            if (v.retraso > 0) chips.push(`<span class="vp-chip vp-chip-mal">+${v.retraso} min</span>`);
            else if (v.retraso != null) chips.push(`<span class="vp-chip vp-chip-ok">${esc(T('en hora'))}</span>`);
        } else if (v.enHora != null) {
            chips.push(v.enHora
                ? `<span class="vp-chip vp-chip-ok">${esc(T('en hora'))}</span>`
                : `<span class="vp-chip vp-chip-mal">${esc(T('con retraso'))}</span>`);
        }
        if (v.via) chips.push(`<span class="vp-chip">${esc(T('vía'))} ${esc(v.via)}</span>`);
        if (v.ocupacion != null) chips.push(`<span class="vp-chip">👥 ${v.ocupacion}%</span>`);
        if (v.accesible) chips.push('<span class="vp-chip" title="♿">♿</span>');
        if (chips.length) h += `<div class="vp-chips">${chips.join('')}</div>`;

        const id = String(v.id || '').replace(/^[a-z]+:/, '');
        h += `<div class="vp-pie">${v.red === 'fgc' ? 'FGC' : 'Renfe'}${id.length <= 8 ? ' · ' + esc(id) : ''}</div>`;
        return `<div class="veh-pop" role="dialog" aria-label="${esc(v.linea)} ${esc(destino)}" style="--c:${c};--ct:${tinta(c)};--cg:${sobreBlanco(c)}">${h}</div>`;
    }

    // --- lectura de los dos orígenes ---------------------------------------
    const coordValida = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon)
        && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat === 0 && lon === 0);

    async function deFgc() {
        // La API pagina de 100 en 100: sin offset, el tren 101 no existía
        // en el mapa. Se piden páginas hasta agotar el total (tope 500).
        const crudos = [];
        for (let offset = 0; offset < 500; offset += 100) {
            const u = `${fgcApi()}/posicionament-dels-trens/records?limit=100&offset=${offset}`;
            let d;
            try {
                const r = await fetchConTimeout(u);
                if (!r.ok) throw new Error('FGC ' + r.status);
                d = await r.json();
            } catch (e) {
                if (!offset) throw e;   // sin primera página no hay dato
                break;                  // con páginas ya leídas, mejor eso que nada
            }
            const pagina = Array.isArray(d.results) ? d.results : [];
            crudos.push(...pagina);
            if (pagina.length < 100) break;
            if (Number.isFinite(d.total_count) && crudos.length >= d.total_count) break;
        }
        const vistos = new Set();
        return crudos.map(x => {
            const g = x.geo_point_2d || {};
            if (!coordValida(g.lat, g.lon)) return null;
            // Sin identificador estable no se pinta: antes se inventaba uno
            // aleatorio y cada refresco dejaba un fantasma nuevo en el mapa.
            const idCrudo = String(x.id || x.ut || '').trim();
            if (!idCrudo || vistos.has(idCrudo)) return null;
            vistos.add(idCrudo);
            let prox = '';
            try {
                const m = String(x.properes_parades || '').match(/"parada":\s*"([^"]+)"/);
                if (m) prox = nombreFgc(m[1]) || m[1];
            } catch { /* el campo viene como texto con JSON dentro */ }
            const ocs = ['ocupacio_mi_percent', 'ocupacio_ri_percent', 'ocupacio_m1_percent', 'ocupacio_m2_percent']
                .map(k => parseFloat(x[k])).filter(n => Number.isFinite(n));
            const enHora = (x.en_hora === true || x.en_hora === 1 || /^(true|1)$/i.test(String(x.en_hora)))
                ? true
                : (x.en_hora === false || x.en_hora === 0 || /^(false|0)$/i.test(String(x.en_hora)) ? false : null);
            return {
                id: 'fgc:' + idCrudo,
                red: 'fgc', linea: x.lin || '?', lat: g.lat, lon: g.lon,
                destino: nombreFgc(x.desti) || x.desti || '',
                siguiente: prox,
                parado: x.estacionat_a ? (nombreFgc(x.estacionat_a) || x.estacionat_a) : '',
                enHora,
                retraso: null,
                ocupacion: ocs.length ? Math.round(ocs.reduce((a, b) => a + b, 0) / ocs.length) : null
            };
        }).filter(Boolean);
    }

    async function deRenfe(bbox) {
        const R = rele();
        if (!R) return [];                       // sin relé, Renfe no se puede leer
        const q = bbox ? '?bbox=' + bbox.join(',') : '';
        const r = await fetchConTimeout(`${R}/renfe/flota${q}`);
        if (!r.ok) throw new Error('relé ' + r.status);
        const d = await r.json();
        // Flota marcada obsoleta por el relé, o con hora de actualización
        // vieja: no se repinta como fresca; los iconos envejecen y se marcan.
        if (d.obsoleto) throw new Error('flota de Renfe obsoleta');
        const horaDato = d.hora ? Date.parse(d.hora) : NaN;
        if (Number.isFinite(horaDato) && Date.now() - horaDato > 300000) {
            throw new Error('flota de Renfe sin actualizar');
        }
        const vistos = new Set();
        return (Array.isArray(d.trenes) ? d.trenes : []).map(t => {
            // Coordenadas e id se validan aquí: un null del relé rompía el
            // ciclo entero, y un id vacío hacía que todos los trenes
            // compartieran un único marcador que saltaba entre ellos.
            const idCrudo = String(t.id == null ? '' : t.id).trim();
            if (!idCrudo || vistos.has(idCrudo) || !coordValida(t.lat, t.lon)) return null;
            vistos.add(idCrudo);
            const retraso = Number.isFinite(t.r) ? t.r : null;
            return {
                id: 'renfe:' + idCrudo,
                red: 'renfe', linea: t.l || '?', lat: t.lat, lon: t.lon,
                destino: nombreRenfe(t.dst) || '',
                siguiente: nombreRenfe(t.sig) || '',
                eta: t.eta || '', via: t.via || '', accesible: !!t.acc,
                retraso, enHora: retraso == null ? null : retraso < 3, ocupacion: null,
                ...situacion(t)
            };
        }).filter(Boolean);
    }

    // DÓNDE ESTÁ ES DONDE SE LE VE, no lo que diga el visor.
    // Renfe manda `codEstAct`, su «estación actual», pero no la borra al
    // arrancar: el tren sale de Altafulla, recorre un kilómetro y el visor
    // sigue diciendo que está en Altafulla. La ficha decía «parado en
    // Altafulla-Tamarit» con el icono a mil metros de la estación, que es la
    // forma más rápida de que nadie se vuelva a fiar del mapa.
    // Así que manda la posición: si el tren no está encima de una estación no
    // está parado en ninguna; viene de la que el visor nombra.
    function situacion(t) {
        const aqui = enEstacion(t.lat, t.lon);
        const dice = (t.act && nombreRenfe(t.act)) || '';
        if (aqui) return { parado: mismoNombre(aqui, dice) ? dice : aqui, saliendoDe: '' };
        return { parado: '', saliendoDe: dice };
    }

    const pelado = s => String(s || '').toUpperCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');
    function mismoNombre(a, b) {
        const x = pelado(a), y = pelado(b);
        return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
    }

    // Parado en una estación: el visor de Renfe no manda cuál es la estación
    // actual, solo la siguiente, así que se mira si el tren está encima de una.
    // 130 m es el largo de un andén: si está dentro, está en la estación.
    function enEstacion(lat, lon) {
        if (typeof RENFE_STATIONS === 'undefined') return '';
        const dLat = 130 / 111320, dLon = 130 / (111320 * Math.cos(lat * Math.PI / 180));
        let mejor = '', mejorD = Infinity;
        for (const e of RENFE_STATIONS) {
            const a = Math.abs(e[2] - lat), b = Math.abs(e[3] - lon);
            if (a > dLat || b > dLon) continue;
            const d = a * a + (b * Math.cos(lat * Math.PI / 180)) ** 2;
            if (d < mejorD) { mejorD = d; mejor = e[1]; }
        }
        return mejor;
    }

    // --- pintado y deslizamiento -------------------------------------------
    // Todo lo que la cápsula enseña: si cambia cualquiera, el icono se
    // rehace. Antes solo miraba línea/parado/umbral de retraso y el destino
    // y el «+N» exacto quedaban congelados desde que nacía el marcador.
    const iconoCambia = (a, b) => a.linea !== b.linea || a.destino !== b.destino
        || a.retraso !== b.retraso || !!a.parado !== !!b.parado;

    function marcaObsoleto(vivo, obsoleto) {
        const el = vivo.marker.getElement && vivo.marker.getElement();
        const veh = el && el.querySelector('.veh');
        if (veh) veh.classList.toggle('veh-obsoleto', !!obsoleto);
    }

    function coloca(v) {
        v._visto = Date.now();
        const vivo = vivos.get(v.id);
        const ahora = performance.now();
        if (vivo) {
            vivo.visto = Date.now();
            // Mover el mapa vuelve a llamar aquí con los mismos datos: si la
            // posición no ha cambiado no se reinicia el deslizamiento, que si
            // no el icono se queda a medio camino para siempre.
            if (vivo.a[0] === v.lat && vivo.a[1] === v.lon) {
                // Quieto en el sitio, pero la cápsula tiene que seguir al dato
                if (iconoCambia(vivo.datos, v)) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
                marcaObsoleto(vivo, false);
                if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v));
                vivo.datos = v;
                return;
            }
            // De donde está ahora mismo (no de donde dijo el origen la vez
            // pasada) hacia la nueva: si no, un refresco perdido da un salto.
            const p = vivo.marker.getLatLng();
            const cos = Math.cos(v.lat * Math.PI / 180);
            const salto = Math.hypot(v.lat - p.lat, (v.lon - p.lng) * cos) * 111320 > 1800;
            vivo.de = [p.lat, p.lng];
            vivo.a = [v.lat, v.lon];
            // Un tren parado en la estación (o tras un salto grande) no se desliza.
            const directo = !!v.parado || salto;
            vivo.t0 = directo ? ahora - DESLIZA : ahora;
            vivo.llegado = directo;
            if (directo) vivo.marker.setLatLng(vivo.a);
            else arrancaDesliza();
            const cambiaIcono = iconoCambia(vivo.datos, v);
            vivo.datos = v;
            if (cambiaIcono) { vivo.marker.setIcon(icono(v)); tapa(vivo.marker); }
            marcaObsoleto(vivo, false);
            if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v));
            return;
        }
        const marker = L.marker([v.lat, v.lon], { icon: icono(v), zIndexOffset: 400, interactive: true })
            .bindPopup(ficha(v), { className: 'veh-popup', closeButton: true, autoPan: false, maxWidth: 300, offset: [0, -4] });
        enganchaTapa(marker);
        marker.addTo(capa);
        vivos.set(v.id, { marker, de: [v.lat, v.lon], a: [v.lat, v.lon], t0: ahora - DESLIZA, llegado: true, visto: Date.now(), datos: v });
    }

    function hayCapaTrenActiva() {
        return !window.Capas || window.Capas.on('renfe') || window.Capas.on('fgc');
    }

    function arrancaDesliza() {
        if (!encendido || cuadro || document.hidden || !vivos.size) return;
        if (!hayCapaTrenActiva()) return;
        cuadro = requestAnimationFrame(desliza);
    }

    function desliza() {
        cuadro = null;
        if (!encendido || document.hidden || !hayCapaTrenActiva()) return;
        const ahora = performance.now();
        let moviendo = false;
        vivos.forEach(v => {
            if (v.llegado) return;
            const modo = MODO_RED[v.datos.red] || 'renfe';
            if (window.Capas && (!window.Capas.on(modo)
                || (window.Capas.lineaOn && !window.Capas.lineaOn(modo, v.datos.linea)))) return;
            const k = Math.min(1, (ahora - v.t0) / DESLIZA);
            const lat = v.de[0] + (v.a[0] - v.de[0]) * k;
            const lon = v.de[1] + (v.a[1] - v.de[1]) * k;
            v.marker.setLatLng([lat, lon]);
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
        const ahora = Date.now();
        const limite = ahora - CADUCA;
        vivos.forEach((v, id) => {
            // Con la ficha abierta no se retira de golpe, pero tampoco se
            // rejuvenece: se marca obsoleto y al cerrar la ficha se va.
            if (v.visto < limite && !(v.marker.isPopupOpen && v.marker.isPopupOpen())) {
                capa.removeLayer(v.marker); vivos.delete(id); return;
            }
            marcaObsoleto(v, ahora - v.visto > OBSOLETO);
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
            const ver = window.Capas.on(modo)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(modo, v.datos.linea));
            const el = v.marker.getElement();
            if (el) el.style.display = ver ? '' : 'none';
        });
        reparteVehiculos();
    }

    // Si hay una parada abierta, sus líneas mandan: el resto de trenes se
    // apaga para que se vea el que te interesa sin perder el contexto.
    function destaca() {
        const sel = (typeof currentStop !== 'undefined' && currentStop) ? currentStop : null;
        const suyas = new Set();
        if (sel) {
            String(sel.lines || '').split(/[^A-Za-z0-9]+/).filter(Boolean).forEach(x => suyas.add(x.toUpperCase()));
            ((sel.dirs) || []).forEach(d => d && d[0] && suyas.add(String(d[0]).toUpperCase()));
            if (typeof window._departures !== 'undefined' && Array.isArray(window._departures)) {
                window._departures.forEach(d => d && d.line && suyas.add(String(d.line).toUpperCase()));
            }
        }
        vivos.forEach(v => {
            const el = v.marker.getElement();
            if (!el) return;
            el.classList.toggle('veh-off', suyas.size > 0 && !suyas.has(String(v.datos.linea).toUpperCase()));
        });
    }

    // --- ciclo --------------------------------------------------------------
    async function tira() {
        const m = elMapa();
        if (!m || !capa || document.hidden) return;
        // Si ya hay una petición en vuelo, esta no se pierde: queda encolada
        // y se repite al terminar, con el mapa ya en su sitio nuevo. Antes,
        // mover el mapa durante un fetch dejaba la zona antigua hasta el
        // siguiente intervalo.
        if (pidiendo) { pendiente = true; return; }
        if (m.getZoom() < ZOOM_MIN || !hayCapaTrenActiva()) { pendiente = false; capa.clearLayers(); vivos.clear(); return; }
        pidiendo = true;
        try {
            const b = m.getBounds().pad(0.35);
            const bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(n => n.toFixed(4));
            const pedirFgc = !window.Capas || window.Capas.on('fgc');
            const pedirRenfe = !window.Capas || window.Capas.on('renfe');
            const [fgc, renfe] = await Promise.all([
                pedirFgc ? deFgc().catch(e => { console.warn('[en marcha] FGC', e.message); return []; }) : Promise.resolve([]),
                pedirRenfe ? deRenfe(bbox).catch(e => { console.warn('[en marcha] Renfe', e.message); return []; }) : Promise.resolve([])
            ]);
            const dentro = b;
            [...fgc, ...renfe]
                .filter(v => dentro.contains([v.lat, v.lon]))
                .forEach(coloca);
            barreLosIdos();
            destaca();
            aplicaCapas();
            reparteVehiculos();
        } finally {
            pidiendo = false;
            if (pendiente) { pendiente = false; if (encendido && !document.hidden) tira(); }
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
        let espera2 = null;
        m.on('moveend zoomend', () => {
            reparteVehiculos();
            if (window.Encuadre && window.Encuadre.siguiendo) { marcaZoom(); return; }
            clearTimeout(espera2);
            espera2 = setTimeout(() => { marcaZoom(); tira(); }, 350);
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

    // --- Antisolape en pantalla de todos los vehículos ----------------------
    // En intercambiadores como La Sagrera o Catalunya coinciden varios trenes y
    // metros encima del rombo de la estación. Aquí los proyectamos a píxeles y,
    // cuando caen a menos de 40 px entre sí o a menos de 28 px de una estación,
    // los abrimos en abanico alrededor para que se lean todos sin hacer zoom.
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

        // Índice espacial por rejilla: vecinos solo en celdas contiguas, en
        // vez de comparar cada vehículo con todos en cada reparto.
        const RADIO = 42;
        const rejilla = new Map();
        const claveCelda = (x, y, tam) => Math.floor(x / tam) + ':' + Math.floor(y / tam);
        pts.forEach((p, i) => {
            const k = claveCelda(p.x, p.y, RADIO);
            if (!rejilla.has(k)) rejilla.set(k, []);
            rejilla.get(k).push(i);
        });
        const rejillaEst = new Map();
        estaciones.forEach(e => {
            const k = claveCelda(e.x, e.y, 30);
            if (!rejillaEst.has(k)) rejillaEst.set(k, []);
            rejillaEst.get(k).push(e);
        });
        const vecinos = (x, y, tam, mapa) => {
            const out = [];
            const ci = Math.floor(x / tam), cj = Math.floor(y / tam);
            for (let i = ci - 1; i <= ci + 1; i++)
                for (let j = cj - 1; j <= cj + 1; j++) {
                    const celda = mapa.get(i + ':' + j);
                    if (celda) out.push(...celda);
                }
            return out;
        };

        const usado = new Uint8Array(pts.length);
        for (let i = 0; i < pts.length; i++) {
            if (usado[i]) continue;
            const grupo = [pts[i]];
            usado[i] = 1;
            for (let g = 0; g < grupo.length; g++) {
                const base = grupo[g];
                for (const j of vecinos(base.x, base.y, RADIO, rejilla)) {
                    if (usado[j]) continue;
                    if (Math.hypot(pts[j].x - base.x, pts[j].y - base.y) <= RADIO) {
                        usado[j] = 1;
                        grupo.push(pts[j]);
                    }
                }
            }
            const cx = grupo.reduce((s, p) => s + p.x, 0) / grupo.length;
            const cy = grupo.reduce((s, p) => s + p.y, 0) / grupo.length;
            const pisaEstacion = vecinos(cx, cy, 30, rejillaEst)
                .some(e => Math.hypot(e.x - cx, e.y - cy) <= 30);

            if (grupo.length === 1 && !pisaEstacion) {
                const veh = grupo[0].el.querySelector('.veh');
                if (veh) {
                    veh.classList.remove('veh-apinado');
                    veh.style.removeProperty('--vdx');
                    veh.style.removeProperty('--vdy');
                }
                continue;
            }

            // Orden estable por clave para que los iconos no bailen entre sí
            grupo.sort((a, b) => a.clave.localeCompare(b.clave));
            const n = grupo.length;
            grupo.forEach((item, idx) => {
                const veh = item.el.querySelector('.veh');
                if (!veh) return;
                if (item.marker.isPopupOpen && item.marker.isPopupOpen()) {
                    veh.classList.remove('veh-apinado');
                    veh.style.removeProperty('--vdx');
                    veh.style.removeProperty('--vdy');
                    return;
                }
                let dx = 0, dy = 0;
                if (n === 1 && pisaEstacion) {
                    // Un solo vehículo sobre la estación: lo desplazamos arriba-derecha
                    dx = 26; dy = -16;
                } else if (n === 2 && !pisaEstacion) {
                    dx = idx === 0 ? -21 : 21; dy = 0;
                } else {
                    // Arco superior / corona alrededor de la estación para no taparla
                    const radio = pisaEstacion ? (n <= 3 ? 34 : 42) : (n <= 3 ? 26 : 34);
                    const ang = n <= 4
                        ? (-Math.PI + (Math.PI * (idx + 0.5)) / n) // semicírculo superior
                        : (-Math.PI / 2 + (2 * Math.PI * idx) / n);
                    dx = Math.round(Math.cos(ang) * radio);
                    dy = Math.round(Math.sin(ang) * radio) - (pisaEstacion ? 8 : 0);
                }
                veh.classList.toggle('veh-apinado', n > 1 || pisaEstacion);
                veh.style.setProperty('--vdx', dx + 'px');
                veh.style.setProperty('--vdy', dy + 'px');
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
        apaga() {
            encendido = false;
            pendiente = false;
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
