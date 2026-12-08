/* ============================================================================
   DÓNDE ESTÁ EL BUS Y EL METRO AHORA MISMO (calculado, no medido)
   ----------------------------------------------------------------------------
   Ni TMB ni AMB publican la posición de sus vehículos: lo único que dan es
   cuántos segundos faltan para que lleguen a una parada (iBus, iTransit,
   iMetro). Pero con eso basta para saber dónde están.

   Si a la parada 23 de la L1 le quedan 5 minutos para que llegue el tren y la
   app sabe que de la 21 a la 22 se tarda 2 minutos y de la 22 a la 23 otros 2,
   ese tren está entre la 21 y la 22, a mitad de camino. Se retrocede el tiempo
   que falta por el horario compilado (tmb-sched/lines.json, que trae los
   minutos entre parada y parada de cada recorrido), se interpola entre las dos
   paradas y el punto se pega al trazado real de la línea, que ya está dibujado
   en el mapa. No corta por dentro de las manzanas.

   El metro además regala la matrícula del tren (`codi_servei`), así que el
   mismo tren visto desde cuatro estaciones es UN icono, no cuatro: se queda la
   estación a la que llega antes, que es la que mejor lo sitúa.

   Esto es una ESTIMACIÓN y se dice: el icono va con el borde punteado y un «≈»,
   y la ficha lo deja claro. Los trenes de FGC y Renfe, que sí mandan su GPS,
   los pinta vehicles.js y van con el borde entero.
   ========================================================================== */
(function () {
    'use strict';

    const REFRESCO = 30000;   // cada 30 s: son peticiones a la API de TMB
    const DESLIZA = 29000;    // y el icono se desliza hasta la siguiente
    const ZOOM_MIN = 13;      // más lejos no se distingue una parada de otra
    const SONDAS_METRO = 5;   // cuántas estaciones se preguntan por vuelta
    const SONDAS_BUS = 5;
    const SONDAS_AMB = 5;    // de noche son los únicos que circulan
    const CADUCA = 120000;    // sin noticias de un vehículo, se borra
    const SALTO = 200;        // m: más lejos que esto del trazado, no se pega

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    let capa = null, reloj = null, cuadro = null, pidiendo = false, encendido = false;
    const vivos = new Map();          // clave → { marker, de, a, t0, datos }

    // --- el horario compilado, que es lo que permite retroceder en el tiempo --
    // Ya lo tiene la app para las llegadas sin cobertura: no se baja nada nuevo.
    // Dos redes con dos numeraciones de parada que no se pueden mezclar: la de
    // TMB (metro y bus de Barcelona) y la de AMB (metropolitanos y, sobre todo,
    // el NitBus, que a las dos de la mañana es lo único que circula).
    const TABLA = {
        tmb: { rec: null, par: null },
        amb: { rec: null, par: null }
    };

    function indexa(lin, par) {
        const rec = new Map();
        (lin.r || []).forEach(([linea, destino, stops, times]) => {
            if (!stops || stops.length < 2) return;
            rec.set(linea + '|' + destino, { stops, times: times || [] });
        });
        return { rec, par: new Map(par.map(x => [x[0], [x[1], x[2], x[3]]])) };
    }

    async function cargaHorario() {
        if (!TABLA.tmb.rec && typeof ensureTmbLines === 'function' && typeof ensureTmbStops === 'function') {
            const [lin, par] = await Promise.all([
                ensureTmbLines().catch(() => null), ensureTmbStops().catch(() => null)]);
            if (lin && lin.r && par) TABLA.tmb = indexa(lin, par);
        }
        if (!TABLA.amb.rec && typeof ensureAmbLines === 'function' && typeof ensureAmbStops === 'function') {
            const [lin, par] = await Promise.all([
                ensureAmbLines().catch(() => null), ensureAmbStops().catch(() => null)]);
            if (lin && lin.r && par) TABLA.amb = indexa(lin, par);
        }
        return !!(TABLA.tmb.rec || TABLA.amb.rec);
    }

    // El recorrido de esa línea hacia ese destino. Los nombres de destino de
    // iMetro e iTransit son los mismos que los del GTFS, pero por si acaso, si
    // no hay coincidencia exacta se coge el recorrido de la línea que contenga
    // la parada y que no termine en ella.
    function recorrido(red, linea, destino, codigo) {
        const REC = TABLA[red] && TABLA[red].rec;
        if (!REC) return null;
        let r = REC.get(linea + '|' + destino);
        if (r && r.stops.indexOf(codigo) > 0) return r;
        for (const [clave, cand] of REC) {
            if (clave.split('|')[0] !== linea) continue;
            if (cand.stops.indexOf(codigo) > 0) { r = cand; break; }
        }
        return r && r.stops.indexOf(codigo) > 0 ? r : null;
    }

    // --- retroceder en el tiempo por el recorrido ---------------------------
    // Devuelve el AVANCE del vehículo por el recorrido: un número `u` donde la
    // parte entera es la parada por la que ya ha pasado y la decimal lo que
    // lleva del tramo siguiente. 7,5 es «a mitad de camino entre la 7 y la 8».
    // Trabajar con un solo número es lo que permite luego comprobar que no
    // retrocede.
    function avance(r, k, faltan) {
        let j = k;
        while (j > 0) {
            const tramo = Math.max(0.4, r.times[j - 1] || 1);   // el GTFS redondea a minutos
            if (faltan <= tramo) return (j - 1) + Math.max(0, Math.min(1, 1 - faltan / tramo));
            faltan -= tramo;
            j--;
        }
        return 0;   // le falta más que todo lo que tiene por delante: en cabecera
    }

    // El punto del recorrido que corresponde a ese avance
    // Entre una lectura y la siguiente el vehículo no se queda clavado. La API
    // puede repetir el mismo tiempo varias veces seguidas (porque el «próximo
    // tren» que contesta ya es otro), y entonces el avance calculado no sube y
    // el icono se queda plantado diez minutos en mitad de la vía. Así que si la
    // lectura nueva no lo adelanta, lo adelanta el reloj, al paso que marca el
    // horario. Eso sí: puede acercarse a la siguiente parada, pero nunca
    // llegar a ella. Que ha llegado solo lo dice la API, no el reloj.
    function conElReloj(r, u0, ms) {
        if (!(ms > 0)) return u0;
        const j = Math.floor(u0);
        if (j >= r.stops.length - 1) return u0;
        const tramo = Math.max(0.4, r.times[j] || 1);
        const tope = Math.max(u0, (j + 1) - Math.min(0.5, (25 / 60) / tramo));
        return Math.min(tope, u0 + (ms / 60000) / tramo);
    }

    // --- ir por la vía, no por el aire -------------------------------------
    // Interpolar en línea recta entre dos paradas mete al metro por dentro de
    // las manzanas: entre Catalunya y Liceu el túnel hace una curva que la
    // recta se salta por cien metros. Lo que hay que hacer es andar por el
    // trazado que está dibujado: se proyectan las dos paradas sobre la
    // polilínea de la línea y se avanza por ella la fracción que toque.
    const TRAZO = new Map();          // línea → trozos de trazado medidos
    let trazoSello = -1;

    const mts = (a, b) => {
        const cos = Math.cos(a.lat * Math.PI / 180);
        return Math.hypot((b.lat - a.lat), (b.lng - a.lng) * cos) * 111320;
    };

    function trazosDe(linea) {
        const red = window.Red && window.Red.capa;
        if (!red || !red.getLayers) return null;
        const n = red.getLayers().length;
        if (n !== trazoSello) { TRAZO.clear(); trazoSello = n; }
        if (TRAZO.has(linea)) return TRAZO.get(linea);
        const trozos = [];
        red.eachLayer(l => {
            if (l._nombre !== linea || !l.getLatLngs) return;
            const pts = l.getLatLngs();
            if (!Array.isArray(pts) || pts.length < 2 || typeof pts[0].lat !== 'number') return;
            // Cada tramo está dibujado dos veces (el filo negro y el color):
            // con una copia basta.
            if (trozos.some(t => t.pts.length === pts.length
                && t.pts[0].lat === pts[0].lat && t.pts[0].lng === pts[0].lng)) return;
            const acum = [0];
            for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + mts(pts[i - 1], pts[i]));
            trozos.push({ pts, acum, largo: acum[acum.length - 1] });
        });
        TRAZO.set(linea, trozos.length ? trozos : null);
        return TRAZO.get(linea);
    }

    // A cuántos metros del principio del trazado cae un punto, y a qué
    // distancia se queda de él.
    function proyecta(tr, lat, lon) {
        const cos = Math.cos(lat * Math.PI / 180);
        let mejorD = Infinity, mejorS = 0;
        for (let i = 1; i < tr.pts.length; i++) {
            const a = tr.pts[i - 1], b = tr.pts[i];
            const ax = a.lng * cos, ay = a.lat, bx = b.lng * cos, by = b.lat;
            const px = lon * cos, py = lat;
            const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
            let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
            t = Math.max(0, Math.min(1, t));
            const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * 111320;
            if (d < mejorD) { mejorD = d; mejorS = tr.acum[i - 1] + t * (tr.acum[i] - tr.acum[i - 1]); }
        }
        return { s: mejorS, d: mejorD };
    }

    function enMetro(tr, s) {
        const A = tr.acum;
        if (!(s > 0)) return [tr.pts[0].lat, tr.pts[0].lng];
        if (s >= tr.largo) { const q = tr.pts[tr.pts.length - 1]; return [q.lat, q.lng]; }
        let i = 1;
        while (i < A.length - 1 && A[i] < s) i++;
        const a = tr.pts[i - 1], b = tr.pts[i];
        const t = (s - A[i - 1]) / Math.max(1e-6, A[i] - A[i - 1]);
        return [a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t];
    }

    function porLaVia(linea, a, b, f) {
        const trozos = trazosDe(linea);
        if (!trozos) return null;
        const recto = mts({ lat: a[1], lng: a[2] }, { lat: b[1], lng: b[2] });
        let mejor = null;
        for (const tr of trozos) {
            const pa = proyecta(tr, a[1], a[2]);
            const pb = proyecta(tr, b[1], b[2]);
            // Las dos paradas tienen que caer encima de este trozo, y el
            // camino entre ellas parecerse a la distancia que hay: si no, es
            // que se ha proyectado sobre la otra punta de la línea.
            if (pa.d > 170 || pb.d > 170) continue;
            const tramo = Math.abs(pb.s - pa.s);
            if (tramo < recto * 0.6 || tramo > recto * 2.4 + 200) continue;
            const nota = pa.d + pb.d;
            if (!mejor || nota < mejor.nota) mejor = { tr, pa, pb, nota };
        }
        if (!mejor) return null;
        return enMetro(mejor.tr, mejor.pa.s + (mejor.pb.s - mejor.pa.s) * f);
    }

    function puntoDe(PARADA, r, u, linea) {
        const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
        const f = Math.max(0, Math.min(1, u - j));
        const a = PARADA.get(r.stops[j]), b = PARADA.get(r.stops[j + 1]);
        if (!a) return null;
        if (!b) return [a[1], a[2]];
        const via = porLaVia(linea, a, b, f);
        if (via) return via;
        const recto = [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
        // Último recurso: si sabemos por dónde va la línea, el vehículo va por
        // ahí aunque las cuentas no cuadren. Un metro nunca va por dentro de
        // una manzana; que esté en el sitio equivocado de su vía ya es otra
        // cosa, pero al menos está en su vía.
        const trozos = trazosDe(linea);
        if (trozos) {
            let mejor = null;
            for (const tr of trozos) {
                const pr = proyecta(tr, recto[0], recto[1]);
                if (!mejor || pr.d < mejor.d) mejor = { tr, s: pr.s };
            }
            if (mejor) return enMetro(mejor.tr, mejor.s);
        }
        return recto;
    }

    // --- pegar el punto al trazado -----------------------------------------
    // El trazado ya está dibujado (network.js). Se busca el punto más cercano
    // de esa línea y, si está a tiro, el vehículo se pone ahí: así va por la
    // calle por la que va de verdad y no en línea recta entre dos paradas.
    function pegaAlTrazado(p, linea) {
        const red = window.Red && window.Red.capa;
        if (!red) return p;
        let mejor = null, mejorD = Infinity;
        const cos = Math.cos(p[0] * Math.PI / 180);
        red.eachLayer(l => {
            if (l._nombre !== linea || !l.getLatLngs) return;
            const pts = l.getLatLngs();
            for (let i = 1; i < pts.length; i++) {
                const q = cercaDelSegmento(p, pts[i - 1], pts[i], cos);
                if (q.d2 < mejorD) { mejorD = q.d2; mejor = q.p; }
            }
        });
        if (!mejor) return p;
        const metros = Math.sqrt(mejorD) * 111320;
        return metros <= SALTO ? mejor : p;
    }

    // Punto del segmento a-b más próximo a p, en grados corregidos por latitud
    function cercaDelSegmento(p, a, b, cos) {
        const ax = a.lng * cos, ay = a.lat, bx = b.lng * cos, by = b.lat;
        const px = p[1] * cos, py = p[0];
        const dx = bx - ax, dy = by - ay;
        const len = dx * dx + dy * dy;
        let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
        t = Math.max(0, Math.min(1, t));
        const qx = ax + dx * t, qy = ay + dy * t;
        return { d2: (px - qx) * (px - qx) + (py - qy) * (py - qy), p: [qy, qx / cos] };
    }

    // --- el icono -----------------------------------------------------------
    const DIBUJO = () => window.VehiculoDibujo || {};

    function colorDe(v) {
        if (v.modo === 'metro' && typeof METRO_COLORS !== 'undefined' && METRO_COLORS[v.linea])
            return METRO_COLORS[v.linea];
        // el NitBus va de azul noche; el resto del metropolitano, ámbar
        if (v.red === 'amb') return /^N/i.test(v.linea) ? '#1D3C78' : '#FFAA00';
        if (v.modo === 'bus' && typeof busColor === 'function') return busColor(v.linea);
        return v.modo === 'metro' ? '#CE1126' : '#DA291C';
    }

    function corta(d) {
        d = String(d || '').trim();
        return d.length > 20 ? d.slice(0, 19).trimEnd() + '…' : d;
    }

    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : s);


    // Al abrir la ficha, la cápsula del vehículo quedaba justo debajo y se veían
    // las dos cosas encima. Mientras la ficha está abierta la cápsula se esconde;
    // al cerrarla (tocando fuera, o el mismo vehículo otra vez) vuelve.
    // Dentro del propio 'popupclose', Leaflet todavía contesta que la ficha
    // está abierta (la quita del mapa después de avisar), así que el evento
    // dice lo que pasa y isPopupOpen() solo se consulta fuera de él.
    function tapa(mk, oculta) {
        const el = mk.getElement();
        if (el) el.classList.toggle('veh-tapado',
            oculta === undefined ? mk.isPopupOpen() : !!oculta);
    }
    function enganchaTapa(mk) {
        mk.on('popupopen', () => tapa(mk, true));
        mk.on('popupclose', () => tapa(mk, false));
    }

    function icono(v) {
        const c = colorDe(v);
        // El dibujo lo decide el mismo criterio que en vehicles.js (y el
        // nombre de la línea manda: un funicular no es un tren).
        const tipo = typeof window.VehiculoTipo === 'function'
            ? window.VehiculoTipo(v.modo === 'amb' ? 'bus' : v.modo, v.linea)
            : (v.modo === 'amb' ? 'bus' : v.modo);
        const dibujo = (DIBUJO()[tipo] || '');
        const reloj = min => min < 1 ? Math.max(0, Math.round(min * 60)) + ' s' : Math.round(min) + ' min';
        // Abajo: a dónde va y cuánto le falta para la siguiente parada. Si
        // está parado en ella, las barritas de pausa en vez del tiempo.
        const cola = v.parado
            ? `<i class="veh-stop" title="${esc(T('parado en la parada'))}"></i>`
            : `<span class="veh-t">${reloj(v.faltanSig)}</span>`;
        const dest = corta(v.destino || '');
        return L.divIcon({
            className: 'veh-icon',
            html: `<div class="veh veh-est${v.parado ? ' veh-parado' : ''}" style="--c:${c};--ct:${tinta(c)};--cg:${window.VehiculoSobreBlanco ? window.VehiculoSobreBlanco(c) : c}">
                     <span class="veh-r2">
                       ${dest ? `<span class="veh-d">${esc(dest)}</span>` : ''}${cola}
                     </span>
                     <b class="veh-l">${esc(v.linea)}<i class="veh-aprox" title="${esc(T('posición calculada'))}">≈</i></b>
                     <span class="veh-chapa">
                       <svg class="veh-ico" viewBox="0 0 20 20" aria-hidden="true">${dibujo}</svg>
                     </span>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }


    // Texto legible encima del color de la línea (hay líneas amarillas)
    function tinta(c) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
        if (!m) return '#fff';
        const n = parseInt(m[1], 16);
        const l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
        return l > 0.62 ? '#12161c' : '#fff';
    }

    // La ficha. Cada dato con su etiqueta delante: sin eso, tres nombres
    // uno debajo de otro no dicen cuál es el destino, cuál la parada que
    // viene y cuál la de después.
    function ficha(v) {
        const reloj = min => min < 1 ? Math.max(0, Math.round(min * 60)) + ' s' : Math.round(min) + ' min';
        const limpia = n => String(n || '').replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '').trim();
        const c = colorDe(v);
        // El ≈ solo no lo entiende nadie, y ocupaba una fila entera para un
        // carácter. Ahora lleva al lado lo que quiere decir, en la misma fila.
        const linea = `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span>`
            + `<span class="vp-aprox">≈ <em>${esc(T('posición calculada'))}</em></span></div>`;

        const pares = [];
        if (v.origen) pares.push([T('Origen'), esc(limpia(v.origen)), '']);
        if (v.destino) pares.push([T('Destino'), esc(limpia(v.destino)), '']);
        let h = linea + `<dl class="vp-dl">${pares.map(
            ([k, val]) => `<dt>${esc(k)}</dt><dd>${val}</dd>`).join('')}</dl>`;

        const prox = (v.proximas || []).slice();
        if (prox.length) {
            h += `<div class="vp-tit">${esc(T('Próximas paradas'))}</div>`;
            h += '<dl class="vp-dl vp-prox">' + prox.map((p, i) => {
                const parada = i === 0 && v.parado;
                return `<dt class="${parada ? 'vp-stop' : ''}">${parada ? '🛑' : (i + 1)}</dt>`
                    + `<dd><span class="vp-n">${esc(limpia(p.nom))}</span>`
                    + `<b class="vp-t">${parada ? esc(T('parado')) : reloj(p.min)}</b></dd>`;
            }).join('') + '</dl>';
        }
        return `<div class="veh-pop" style="--c:${c};--ct:${tinta(c)};--cg:${window.VehiculoSobreBlanco ? window.VehiculoSobreBlanco(c) : c}">${h}</div>`;
    }

    // --- pintar y deslizar ---------------------------------------------------
    function coloca(v) {
        const m = elMapa();
        if (!m || !v.pos) return;
        if (!capa) capa = L.layerGroup().addTo(m);
        const ya = vivos.get(v.clave);
        if (!ya) {
            const mk = L.marker(v.pos, { icon: icono(v), zIndexOffset: 400, riseOnHover: true })
                .bindPopup(ficha(v), { className: 'veh-popup', closeButton: false, autoPan: false, maxWidth: 250, offset: [0, -4] });
            enganchaTapa(mk);
            mk.addTo(capa);
            vivos.set(v.clave, { marker: mk, de: v.pos, a: v.pos, t0: 0, llegado: true, datos: v, u: v.u, uSello: Date.now() });
            return;
        }
        const antes = ya.marker.getLatLng();
        const quieto = Math.abs(antes.lat - v.pos[0]) < 1e-6 && Math.abs(antes.lng - v.pos[1]) < 1e-6;
        const eraParado = !!(ya.datos && ya.datos.parado);
        ya.datos = v;
        ya.u = v.u;
        ya.uSello = Date.now();
        ya.marker.setPopupContent(ficha(v));
        if (eraParado !== !!v.parado) { ya.marker.setIcon(icono(v)); tapa(ya.marker); }
        if (quieto) return;
        // Parado quiere decir parado: se planta en la parada de un salto y se
        // queda ahí. Deslizarlo sería contradecir lo que dice su propia ficha.
        if (v.parado) {
            ya.marker.setLatLng(v.pos);
            ya.de = v.pos; ya.a = v.pos; ya.t0 = 0; ya.llegado = true;
            return;
        }
        ya.de = [antes.lat, antes.lng];
        ya.a = v.pos;
        ya.t0 = Date.now();
        ya.llegado = false;
        arrancaDesliza();
    }

    function arrancaDesliza() {
        if (!encendido || cuadro || document.hidden || !vivos.size) return;
        cuadro = requestAnimationFrame(desliza);
    }

    function desliza() {
        cuadro = null;
        if (!encendido || document.hidden) return;
        const ahora = Date.now();
        let moviendo = false;
        vivos.forEach(x => {
            if (x.llegado) return;
            if (window.Capas && !window.Capas.on(x.datos.modo)) return;
            const k = Math.min(1, (ahora - x.t0) / DESLIZA);
            const e = 1 - Math.pow(1 - k, 3);     // frena al llegar
            x.marker.setLatLng([
                x.de[0] + (x.a[0] - x.de[0]) * e,
                x.de[1] + (x.a[1] - x.de[1]) * e
            ]);
            if (k >= 1) x.llegado = true;
            else moviendo = true;
        });
        if (moviendo) cuadro = requestAnimationFrame(desliza);
    }

    function barre(vistos) {
        const ahora = Date.now();
        vivos.forEach((x, clave) => {
            if (vistos.has(clave)) { x.visto = ahora; return; }
            if (!x.visto) x.visto = ahora;
            // Un vehículo con la ficha abierta no se quita de debajo del dedo.
            if (x.marker.isPopupOpen && x.marker.isPopupOpen()) { x.visto = ahora; return; }
            if (ahora - x.visto > CADUCA) {
                if (capa) capa.removeLayer(x.marker);
                vivos.delete(clave);
            }
        });
    }

    // --- las sondas: a qué paradas se les pregunta --------------------------
    // Repartidas por la pantalla, no las cinco de la misma esquina: una sola
    // parada ya dice lo que pasa en todas las líneas que paran en ella.
    function reparte(lista, cuantas, b) {
        if (lista.length <= cuantas) return lista;
        // Antes de repartir, quedarse con las paradas que más dicen. En Pl.
        // Universitat paran dieciocho líneas y en la esquina de al lado, una:
        // preguntando a la primera salen dieciocho vehículos y a la segunda,
        // ninguno. De madrugada esto es la diferencia entre ver el NitBus y no
        // ver nada, porque las líneas de noche pasan por los nudos.
        if (lista.some(x => x.peso)) {
            lista = lista.slice().sort((p, q) => (q.peso || 0) - (p.peso || 0))
                .slice(0, Math.max(cuantas * 8, 24));
        }
        const centro = b.getCenter();
        const elegidas = [];
        const lejos = (c) => elegidas.reduce((min, e) =>
            Math.min(min, Math.abs(e.lat - c.lat) + Math.abs(e.lon - c.lon)), Infinity);
        // la primera, la del medio; las demás, la más lejana de las ya elegidas
        lista.sort((p, q) => (Math.abs(p.lat - centro.lat) + Math.abs(p.lon - centro.lng))
            - (Math.abs(q.lat - centro.lat) + Math.abs(q.lon - centro.lng)));
        elegidas.push(lista[0]);
        while (elegidas.length < cuantas) {
            let mejor = null, mejorD = -1;
            for (const c of lista) {
                if (elegidas.includes(c)) continue;
                const d = lejos(c);
                if (d > mejorD) { mejorD = d; mejor = c; }
            }
            if (!mejor) break;
            elegidas.push(mejor);
        }
        return elegidas;
    }

    // --- metro ---------------------------------------------------------------
    async function deMetro(b, salida) {
        if (!window.Capas || !window.Capas.on('metro')) return;
        if (typeof getMetroStations !== 'function' || typeof TMB_AUTH === 'undefined') return;
        const todas = await getMetroStations().catch(() => []);
        const dentro = [];
        const puestas = new Set();
        todas.forEach(s => {
            if (!b.contains([s.lat, s.lon]) || puestas.has(s.name)) return;
            puestas.add(s.name);
            dentro.push({
                id: String(s._realId != null ? s._realId : s.id).split(',')[0],
                lat: s.lat, lon: s.lon,
                peso: String(s.lines || '').split('·').length
            });
        });
        if (!dentro.length) return;

        const sondas = reparte(dentro, SONDAS_METRO, b);
        const res = await Promise.all(sondas.map(s =>
            fetch(`https://api.tmb.cat/v1/imetro/estacions/${s.id}?${TMB_AUTH}`, { cache: 'no-store' })
                .then(r => r.ok ? r.json() : null).catch(() => null)));

        // Un tren se ve desde varias estaciones: se queda la que lo tiene más
        // cerca, que es la que mejor lo sitúa.
        const porTren = new Map();
        res.forEach(d => (d || []).forEach(via => {
            const cod = 'm' + via.codi_estacio;
            (via.propers_trens || []).forEach(tr => {
                const seg = tr.temps_restant;
                if (seg == null || seg < 0 || seg > 1800) return;
                const clave = 'M' + (tr.nom_linia || '') + ':' + (tr.codi_servei || (cod + tr.codi_trajecte));
                const ya = porTren.get(clave);
                if (ya && ya.seg <= seg) return;
                porTren.set(clave, {
                    clave, red: 'tmb', modo: 'metro', linea: tr.nom_linia || '',
                    destino: tr.desti_trajecte || '', cod, seg
                });
            });
        }));
        porTren.forEach(v => salida.push(v));
    }

    // --- bus -----------------------------------------------------------------
    async function deBus(b, salida) {
        if (!window.Capas || !window.Capas.on('bus')) return;
        if (typeof TMB_AUTH === 'undefined') return;
        // La lista con las líneas de cada parada es la del horario compilado,
        // que es la que permite elegir las paradas que más dicen.
        const todas = TABLA.tmb.par && typeof ensureTmbStops === 'function'
            ? await ensureTmbStops().catch(() => []) : [];
        const dentro = [];
        for (const x of todas) {
            if (String(x[0]).startsWith('m')) continue;          // eso es metro
            if (b.contains([x[2], x[3]])) dentro.push({ id: String(x[0]), lat: x[2], lon: x[3], peso: (x[5] || []).length });
            if (dentro.length > 600) break;
        }
        if (!dentro.length) return;

        const sondas = reparte(dentro, SONDAS_BUS, b);
        const res = await Promise.all(sondas.map(s =>
            fetch(`https://api.tmb.cat/v1/itransit/bus/parades/${s.id}?${TMB_AUTH}`, { cache: 'no-store' })
                .then(r => r.ok ? r.json() : null).catch(() => null)));

        const ahora = Date.now();
        res.forEach((d, i) => {
            const parada = (((d || {}).parades || [])[0]) || {};
            const cod = String(sondas[i].id);
            (parada.linies_trajectes || []).forEach(l => {
                (l.propers_busos || []).slice(0, 2).forEach(bus => {
                    if (!bus.temps_arribada) return;
                    const seg = (bus.temps_arribada - ahora) / 1000;
                    if (seg < -60 || seg > 1800) return;
                    // sin matrícula, el bus se identifica por línea, destino y
                    // la hora a la que llega: dos sondas de la misma línea dan
                    // la misma hora para el mismo bus
                    const clave = 'B' + (bus.id_bus || `${l.nom_linia}|${l.desti_trajecte}|`
                        + Math.round(bus.temps_arribada / 60000));
                    const ya = vistoAntes(salida, clave);
                    if (ya && ya.seg <= seg) return;
                    const v = {
                        clave, red: 'tmb', modo: 'bus', linea: l.nom_linia || '',
                        destino: l.desti_trajecte || '', cod, seg
                    };
                    if (ya) Object.assign(ya, v); else salida.push(v);
                });
            });
        });
    }

    // --- AMB: los metropolitanos y, de madrugada, el NitBus ------------------
    // A partir de las once y media TMB apaga iBus y en el mapa no quedaba ni un
    // autobús. Pero lo que circula de noche es el NitBus, que es de AMB, y AMB
    // sí da los minutos que faltan por parada. Su horario compilado (amb-bus/)
    // trae las mismas tablas que el de TMB, así que el cálculo es idéntico.
    async function deAmb(b, salida) {
        if (!window.Capas || !window.Capas.on('amb')) return;
        if (typeof ensureAmbStops !== 'function' || typeof ambLiveStop !== 'function') return;
        const todas = await ensureAmbStops().catch(() => []);
        const dentro = [];
        for (const x of todas) {
            if (b.contains([x[2], x[3]])) dentro.push({ id: String(x[0]), lat: x[2], lon: x[3], peso: (x[5] || []).length });
            if (dentro.length > 600) break;
        }
        if (!dentro.length) return;

        const sondas = reparte(dentro, SONDAS_AMB, b);
        const res = await Promise.all(sondas.map(x => ambLiveStop(x.id).catch(() => null)));
        const ahora = Date.now();
        res.forEach((lista, i) => {
            (lista || []).forEach(x => {
                const seg = (x.at - ahora) / 1000;
                if (!x.at || seg < -60 || seg > 1800) return;
                const clave = 'A' + x.line + '|' + (x.dest || '') + '|' + Math.round(x.at / 60000);
                const ya = vistoAntes(salida, clave);
                if (ya && ya.seg <= seg) return;
                const v = {
                    clave, red: 'amb', modo: 'amb', linea: x.line || '',
                    destino: x.dest || '', cod: String(sondas[i].id), seg
                };
                if (ya) Object.assign(ya, v); else salida.push(v);
            });
        });
    }

    const vistoAntes = (lista, clave) => lista.find(x => x.clave === clave);

    // --- la vuelta completa --------------------------------------------------
    async function refresca() {
        const m = elMapa();
        if (!m || pidiendo) return;
        if (m.getZoom() < ZOOM_MIN) { limpia(); return; }
        if (!(await cargaHorario())) return;
        pidiendo = true;
        try {
            const b = m.getBounds().pad(0.25);
            const crudos = [];
            await Promise.all([deMetro(b, crudos), deBus(b, crudos), deAmb(b, crudos)]);

            const vistos = new Set();
            crudos.forEach(v => {
                const tabla = TABLA[v.red];
                if (!tabla || !tabla.rec) return;
                const r = recorrido(v.red, v.linea, v.destino, v.cod);
                if (!r) return;
                const k = r.stops.indexOf(v.cod);
                let u = avance(r, k, v.seg / 60);

                // NADA DE IR HACIA ATRÁS. La referencia cambia de parada entre
                // vuelta y vuelta (el tren «pasa» de la estación A a la B) y los
                // minutos del GTFS están redondeados, así que el cálculo nuevo
                // puede salir unos metros por detrás del anterior y el icono
                // daba un salto para atrás. Un tren solo retrocede de verdad
                // cuando llega a la punta y se da la vuelta, y eso se nota
                // porque cambia el destino: mientras sea el mismo recorrido, el
                // avance no baja.
                const ya = vivos.get(v.clave);
                const mismaRuta = ya && ya.datos && ya.datos.linea === v.linea
                    && ya.datos.destino === v.destino;
                if (mismaRuta && ya.u != null) {
                    u = Math.max(u, conElReloj(r, ya.u, Date.now() - (ya.uSello || Date.now())));
                }
                v.u = u;

                const pos = puntoDe(tabla.par, r, u, v.linea);
                if (!pos) return;
                v.pos = pegaAlTrazado(pos, v.linea);
                v.faltan = v.seg / 60;
                // LA SIGUIENTE PARADA ES LA SIGUIENTE, no la que se preguntó.
                // A la API se le pregunta por una parada cualquiera del tramo
                // que estás mirando, y esa puede estar cuatro estaciones más
                // allá: decir «llega a X en 7 min» cuando antes pasa por otras
                // tres es mentir. La siguiente sale del avance: si el tren va
                // por el 7,4, su próxima parada es la 8, y le falta el 60 % de
                // lo que dura ese tramo.
                const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
                const resto = 1 - Math.max(0, Math.min(1, u - j));
                v.siguiente = (tabla.par.get(r.stops[j + 1]) || ['?'])[0];
                v.faltanSig = resto * Math.max(0.4, r.times[j] || 1);
                // De dónde salió y las que le quedan por delante. Las tres
                // siguientes con su hora acumulada, que es lo que de verdad se
                // mira: no una parada suelta que resulta ser por la que se
                // preguntó y que nadie entiende por qué está ahí.
                v.origen = (tabla.par.get(r.stops[0]) || [''])[0];
                const proximas = [];
                let acum = v.faltanSig;
                for (let k = j + 1; k < r.stops.length && proximas.length < 3; k++) {
                    const par = tabla.par.get(r.stops[k]);
                    if (par) proximas.push({ nom: par[0], min: acum });
                    acum += Math.max(0.4, r.times[k] || 1);
                }
                v.proximas = proximas;
                // Parado en la parada: le quedan segundos para la SIGUIENTE, no
                // para la que se preguntó. Veinte segundos es el tiempo que
                // tarda la gente en subir y bajar: por debajo de eso el
                // vehículo está en la parada, no yendo hacia ella.
                v.parado = v.faltanSig * 60 <= 20;
                if (v.parado) {
                    const par = tabla.par.get(r.stops[Math.min(r.stops.length - 1, j + 1)]);
                    v.enParada = (par || [v.siguiente])[0];
                    // Y se pone EXACTAMENTE encima de ella. Si dice que está
                    // parado en una parada, tiene que estar en la parada: antes
                    // seguía en el punto interpolado y el icono se deslizaba
                    // mientras la ficha decía que estaba quieto.
                    if (par) v.pos = [par[1], par[2]];
                }
                vistos.add(v.clave);
                coloca(v);
            });
            barre(vistos);
            destaca();
            aplicaCapas();
        } finally {
            pidiendo = false;
        }
    }

    function limpia() {
        if (!capa) return;
        vivos.forEach(x => capa.removeLayer(x.marker));
        vivos.clear();
    }

    // Si hay una parada abierta, destacan los buses o metros de SUS líneas y
    // el resto se atenúa con .veh-off, igual que hace vehicles.js con el tren.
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
        vivos.forEach(x => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el) return;
            el.classList.toggle('veh-off', suyas.size > 0 && !suyas.has(String(x.datos.linea).toUpperCase()));
        });
    }

    function aplicaCapas() {
        vivos.forEach(x => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el || !window.Capas) return;
            const ver = window.Capas.on(x.datos.modo)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(x.datos.modo, x.datos.linea));
            el.style.display = ver ? '' : 'none';
        });
    }

    function enciende() {
        if (encendido) return;
        const m = elMapa();
        if (!m) return;
        encendido = true;
        refresca();
        reloj = setInterval(refresca, REFRESCO);
        let espera = null;
        m.on('moveend zoomend', () => {
            // Si el mapa se mueve porque va siguiendo a un vehículo, no es que
            // el usuario esté explorando otra zona: no hay nada que recargar.
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            clearTimeout(espera); espera = setTimeout(refresca, 700);
        });
        window.addEventListener('capaschange', () => { aplicaCapas(); arrancaDesliza(); refresca(); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                clearInterval(reloj); reloj = null;
                if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
            } else {
                if (!reloj) { refresca(); reloj = setInterval(refresca, REFRESCO); }
                arrancaDesliza();
            }
        });
    }

    function apaga() {
        encendido = false;
        clearInterval(reloj); reloj = null;
        if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
        limpia();
    }

    window.Estimados = { refresca, apaga, aplicaCapas, destaca, get cuantos() { return vivos.size; } };

    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 500);
})();
