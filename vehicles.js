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
    const DIBUJO = {
        tren: '<path d="M5 2h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z"/>'
            + '<rect x="4.2" y="4.2" width="11.6" height="4.6" rx="1.2" fill="#fff" opacity=".9"/>'
            + '<circle cx="6.3" cy="12" r="1.25" fill="#fff"/><circle cx="13.7" cy="12" r="1.25" fill="#fff"/>'
            + '<path d="M4 15.4l-1.6 2.6h3.1l1-2.6zM16 15.4l1.6 2.6h-3.1l-1-2.6z"/>',
        bus: '<path d="M4 2h12a2.5 2.5 0 0 1 2.5 2.5V13a2 2 0 0 1-2 2H3.5a2 2 0 0 1-2-2V4.5A2.5 2.5 0 0 1 4 2z"/>'
            + '<rect x="3.4" y="4.2" width="13.2" height="4.4" rx="1.1" fill="#fff" opacity=".9"/>'
            + '<circle cx="5.6" cy="16" r="1.9"/><circle cx="14.4" cy="16" r="1.9"/>'
            + '<circle cx="5.6" cy="16" r=".7" fill="#fff"/><circle cx="14.4" cy="16" r=".7" fill="#fff"/>',
        tram: '<path d="M5.5 2.5h9a2.6 2.6 0 0 1 2.6 2.6v8.3a2.3 2.3 0 0 1-2.3 2.3H5.2a2.3 2.3 0 0 1-2.3-2.3V5.1A2.6 2.6 0 0 1 5.5 2.5z"/>'
            + '<rect x="4.6" y="4.6" width="10.8" height="4.2" rx="1.1" fill="#fff" opacity=".9"/>'
            + '<circle cx="6.6" cy="12.4" r="1.2" fill="#fff"/><circle cx="13.4" cy="12.4" r="1.2" fill="#fff"/>'
            + '<path d="M9.3 0h1.4v2.6H9.3zM4.6 16.2h10.8v1.3H4.6z"/>',
        // El metro: el tren saliendo del túnel, con la vía por debajo.
        metro: '<path d="M2.6 16V8.6a7.4 7.4 0 0 1 14.8 0V16h-2.9V8.6a4.5 4.5 0 0 0-9 0V16Z"/>'
            + '<path fill-rule="evenodd" d="M8 6.2h4a1.75 1.75 0 0 1 1.75 1.75v6.3A1.75 1.75 0 0 1 12 16H8a1.75 1.75 0 0 1-1.75-1.75v-6.3A1.75 1.75 0 0 1 8 6.2Z'
            + 'M9.1 7.25h1.8a.45.45 0 0 1 0 .9H9.1a.45.45 0 0 1 0-.9Z'
            + 'M7.75 9.05h4.5v3.05h-4.5Z'
            + 'M8.6 12.95a.95.95 0 1 1 0 1.9.95.95 0 0 1 0-1.9Z'
            + 'M11.4 12.95a.95.95 0 1 1 0 1.9.95.95 0 0 1 0-1.9Z"/>'
            + '<path d="M9.4 16.2h1.2l1.7 3.5h-1.25l-1.05-2.25-1.05 2.25H7.7Z"/>'
            + '<path d="M9 17.45h2v.6H9ZM8.45 18.6h3.1v.6h-3.1Z"/>'
    };
    // Qué dibujo le toca a cada origen. Hoy solo hay trenes en vivo; el día que
    // AMB o TMB publiquen posiciones, el bus y el tram ya tienen el suyo.
    const TIPO_RED = { fgc: 'tren', renfe: 'tren', amb: 'bus', tmb: 'bus', tram: 'tram', metro: 'metro' };

    // El destino largo no cabe: "Barcelona - Estació de França" ocupa media
    // pantalla. Se corta por donde no duele.
    function denominacion(v) {
        let d = String(v.destino || '').trim();
        if (!d) return '';
        d = d.replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '');
        return d.length > 22 ? d.slice(0, 21).trimEnd() + '…' : d;
    }

    function icono(v) {
        const c = colorDe(v.linea, v.red);
        const tipo = TIPO_RED[v.red] || 'tren';
        const dest = denominacion(v);
        // Abajo, a dónde va y el retraso. Si está parado en la estación, las
        // barritas de pausa en vez del retraso.
        const cola = v.parado
            ? '<i class="veh-stop" title="parado en la estación"></i>'
            : (v.retraso > 0 ? `<span class="veh-t veh-mal">+${v.retraso}</span>` : '');
        const abajo = (dest || cola)
            ? `<span class="veh-r2">${dest ? `<span class="veh-d">${esc(dest)}</span>` : ''}${cola}</span>`
            : '';
        return L.divIcon({
            className: 'veh-icon',
            html: `<div class="veh${v.parado ? ' veh-parado' : ''}" style="--c:${c};--ct:${tinta(c)}">
                     <span class="veh-r1">
                       <svg class="veh-ico" viewBox="0 0 20 20" aria-hidden="true">${DIBUJO[tipo]}</svg>
                       <b class="veh-l">${esc(v.linea)}</b>
                     </span>
                     ${abajo}
                     <i class="veh-pulse"></i>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }


    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : s);

    function ficha(v) {
        const c = colorDe(v.linea, v.red);
        const limpia = n => String(n || '').replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '').trim();
        let h = `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span></div>`;

        const pares = [];
        if (v.destino) pares.push([T('Destino'), esc(limpia(v.destino))]);
        if (pares.length) h += `<dl class="vp-dl">${pares.map(
            ([k, val]) => `<dt>${esc(k)}</dt><dd>${val}</dd>`).join('')}</dl>`;

        if (v.parado || v.siguiente) {
            h += `<div class="vp-tit">${esc(T('Próximas paradas'))}</div>`;
            const hora = () => {
                const t2 = v.eta ? new Date(v.eta) : null;
                return t2 && !isNaN(t2) ? t2.toTimeString().slice(0, 5) : '';
            };
            h += '<dl class="vp-dl vp-prox">'
                + (v.parado
                    ? `<dt class="vp-stop">🛑</dt><dd><span class="vp-n">${esc(limpia(v.parado))}</span>`
                      + `<b class="vp-t">${esc(T('parado'))}</b></dd>`
                    : `<dt>1</dt><dd><span class="vp-n">${esc(limpia(v.siguiente))}</span>`
                      + `<b class="vp-t">${hora()}</b></dd>`)
                + '</dl>';
        }

        const pie = [];
        if (v.red === 'renfe') pie.push(v.retraso > 0
            ? `<b class="vp-mal">+${v.retraso} min</b>` : T('en hora'));
        else pie.push(v.enHora ? T('en hora') : T('con retraso'));
        if (v.via) pie.push(T('vía') + ' ' + esc(v.via));
        if (v.ocupacion != null) pie.push(`👥 ${v.ocupacion}%`);
        if (v.accesible) pie.push('♿');
        const id = String(v.id || '').replace(/^[a-z]+:/, '');
        pie.push((v.red === 'fgc' ? 'FGC' : 'Renfe') + (id.length <= 8 ? ' ' + esc(id) : ''));
        h += `<div class="vp-pie">${pie.join(' · ')}</div>`;
        return `<div class="veh-pop" style="--c:${c};--ct:${tinta(c)}">${h}</div>`;
    }

    // --- lectura de los dos orígenes ---------------------------------------
    async function deFgc() {
        const u = `${fgcApi()}/posicionament-dels-trens/records?limit=100`;
        const r = await fetch(u, { cache: 'no-store' });
        if (!r.ok) throw new Error('FGC ' + r.status);
        const d = await r.json();
        return (d.results || []).map(x => {
            const g = x.geo_point_2d || {};
            if (typeof g.lat !== 'number' || typeof g.lon !== 'number') return null;
            let prox = '';
            try {
                const m = String(x.properes_parades || '').match(/"parada":\s*"([^"]+)"/);
                if (m) prox = nombreFgc(m[1]) || m[1];
            } catch { /* el campo viene como texto con JSON dentro */ }
            const ocs = ['ocupacio_mi_percent', 'ocupacio_ri_percent', 'ocupacio_m1_percent', 'ocupacio_m2_percent']
                .map(k => parseFloat(x[k])).filter(n => !isNaN(n));
            return {
                id: 'fgc:' + (x.id || x.ut || Math.random()),
                red: 'fgc', linea: x.lin || '?', lat: g.lat, lon: g.lon,
                destino: nombreFgc(x.desti) || x.desti || '',
                siguiente: prox,
                parado: x.estacionat_a ? (nombreFgc(x.estacionat_a) || x.estacionat_a) : '',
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
        const r = await fetch(`${R}/renfe/flota${q}`, { cache: 'no-store' });
        if (!r.ok) throw new Error('relé ' + r.status);
        const d = await r.json();
        return (d.trenes || []).map(t => ({
            id: 'renfe:' + t.id,
            red: 'renfe', linea: t.l || '?', lat: t.lat, lon: t.lon,
            destino: nombreRenfe(t.dst) || '',
            siguiente: nombreRenfe(t.sig) || '',
            eta: t.eta || '', via: t.via || '', accesible: !!t.acc,
            retraso: t.r || 0, enHora: (t.r || 0) < 3, ocupacion: null,
            // `act` lo manda el relé cuando el visor dice en qué estación está;
            // si el relé aún es el viejo, se deduce de la posición
            parado: (t.act && nombreRenfe(t.act)) || enEstacion(t.lat, t.lon)
        }));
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
            const d = a * a + b * b;
            if (d < mejorD) { mejorD = d; mejor = e[1]; }
        }
        return mejor;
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
            if (vivo.a[0] === v.lat && vivo.a[1] === v.lon) {
                // quieto en el sitio: pero si acaba de entrar o de salir de una
                // estación, el icono tiene que decirlo
                if (!!vivo.datos.parado !== !!v.parado) vivo.marker.setIcon(icono(v));
                if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v));
                vivo.datos = v;
                return;
            }
            // De donde está ahora mismo (no de donde dijo el origen la vez
            // pasada) hacia la nueva: si no, un refresco perdido da un salto.
            const p = vivo.marker.getLatLng();
            vivo.de = [p.lat, p.lng];
            vivo.a = [v.lat, v.lon];
            // Un tren parado en la estación no se desliza: salta a su sitio y
            // se queda, que si no la ficha dice «parado» y el icono anda.
            vivo.t0 = v.parado ? ahora - DESLIZA : ahora;
            if (v.parado) vivo.marker.setLatLng(vivo.a);
            const cambiaIcono = vivo.datos.linea !== v.linea
                || (vivo.datos.retraso >= 5) !== (v.retraso >= 5)
                || !!vivo.datos.parado !== !!v.parado;
            vivo.datos = v;
            if (cambiaIcono) vivo.marker.setIcon(icono(v));
            if (vivo.marker.isPopupOpen()) vivo.marker.setPopupContent(ficha(v));
            return;
        }
        const marker = L.marker([v.lat, v.lon], { icon: icono(v), zIndexOffset: 400, interactive: true })
            .bindPopup(ficha(v), { className: 'veh-popup', closeButton: false, autoPan: false, maxWidth: 250, offset: [0, -4] });
        marker.addTo(capa);
        vivos.set(v.id, { marker, de: [v.lat, v.lon], a: [v.lat, v.lon], t0: ahora, visto: Date.now(), datos: v });
    }

    function desliza() {
        const ahora = performance.now();
        vivos.forEach(v => {
            const k = Math.min(1, (ahora - v.t0) / DESLIZA);
            // Suavizado en la salida: arranca a su ritmo y se posa, que es como
            // se mueve un tren y no como se mueve una animación lineal.
            const e = 1 - Math.pow(1 - k, 2);
            const lat = v.de[0] + (v.a[0] - v.de[0]) * e;
            const lon = v.de[1] + (v.a[1] - v.de[1]) * e;
            v.marker.setLatLng([lat, lon]);
        });
        cuadro = requestAnimationFrame(desliza);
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
    const MODO_RED = { fgc: 'tren', renfe: 'tren' };

    function aplicaCapas() {
        if (!window.Capas) return;
        vivos.forEach(v => {
            const ver = window.Capas.on(MODO_RED[v.datos.red] || 'tren');
            const el = v.marker.getElement();
            if (el) el.style.display = ver ? '' : 'none';
        });
    }

    // Si hay una parada abierta, sus líneas mandan: el resto de trenes se
    // apaga para que se vea el que te interesa sin perder el contexto.
    function destaca() {
        const sel = (typeof currentStop !== 'undefined' && currentStop) ? currentStop : null;
        const suyas = new Set();
        if (sel) {
            String(sel.lines || '').split(/[^A-Za-z0-9]+/).filter(Boolean).forEach(x => suyas.add(x.toUpperCase()));
            ((sel.dirs) || []).forEach(d => d && d[0] && suyas.add(String(d[0]).toUpperCase()));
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
        if (pidiendo || !m || document.hidden) return;
        if (m.getZoom() < ZOOM_MIN) { capa.clearLayers(); vivos.clear(); return; }
        pidiendo = true;
        try {
            const b = m.getBounds().pad(0.35);
            const bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(n => n.toFixed(4));
            const [fgc, renfe] = await Promise.all([
                deFgc().catch(e => { console.warn('[en marcha] FGC', e.message); return []; }),
                deRenfe(bbox).catch(e => { console.warn('[en marcha] Renfe', e.message); return []; })
            ]);
            const dentro = b;
            [...fgc, ...renfe]
                .filter(v => dentro.contains([v.lat, v.lon]))
                .forEach(coloca);
            barreLosIdos();
            destaca();
            aplicaCapas();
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
        cuadro = requestAnimationFrame(desliza);
        // Al arrastrar el mapa se pide lo nuevo, pero una sola vez al parar.
        let espera2 = null;
        m.on('moveend zoomend', () => {
            if (window.Encuadre && window.Encuadre.siguiendo) { marcaZoom(); return; }
            clearTimeout(espera2);
            espera2 = setTimeout(() => { marcaZoom(); tira(); }, 350);
        });
        marcaZoom();
        // Con la pestaña de fondo no se pide nada: ni batería ni cuota.
        document.addEventListener('visibilitychange', () => { if (!document.hidden) tira(); });
        window.addEventListener('capaschange', aplicaCapas);
    }

    // Las siluetas las usa también estimados.js, que pinta los buses y metros
    // calculados a partir de los tiempos de paso.
    window.VehiculoDibujo = DIBUJO;
    window.Vehiculos = {
        enciende,
        aplicaCapas,
        refresca: tira,
        destaca,
        get cuantos() { return vivos.size; },
        apaga() {
            encendido = false;
            clearInterval(reloj); cancelAnimationFrame(cuadro);
            if (capa) capa.clearLayers();
            vivos.clear();
        }
    };

    // El mapa lo crea app.js al arrancar; se espera a que exista.
    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 400);
})();
