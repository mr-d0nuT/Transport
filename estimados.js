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

    let capa = null, reloj = null, pidiendo = false, encendido = false;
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
    function puntoDe(PARADA, r, u) {
        const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
        const f = Math.max(0, Math.min(1, u - j));
        const a = PARADA.get(r.stops[j]), b = PARADA.get(r.stops[j + 1]);
        if (!a) return null;
        if (!b) return [a[1], a[2]];
        return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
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

    function icono(v) {
        const c = colorDe(v);
        const dibujo = (DIBUJO()[v.modo] || '');
        return L.divIcon({
            className: 'veh-icon',
            html: `<div class="veh veh-est${v.parado ? ' veh-parado' : ''}" style="--c:${c}">
                     <svg class="veh-ico" viewBox="0 0 20 20" aria-hidden="true">${dibujo}</svg>
                     <span class="veh-l">${esc(v.linea)}</span>
                     ${v.destino ? `<span class="veh-d">${esc(corta(v.destino))}</span>` : ''}
                     ${v.parado ? '<i class="veh-stop" title="parado en la parada"></i>' : ''}
                     <i class="veh-aprox" title="posición calculada">≈</i>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }

    function ficha(v) {
        const l = [];
        l.push(`<b style="color:${colorDe(v)}">${esc(v.linea)}</b>`
            + (v.destino ? ' → ' + esc(v.destino) : ''));
        // Por debajo del minuto, segundos: decir "entrando" cuando el icono
        // está a media parada de distancia queda raro.
        const reloj = min => min < 1 ? Math.max(0, Math.round(min * 60)) + ' s' : Math.round(min) + ' min';
        if (v.parado) l.push(`🛑 <b>Parado en ${esc(v.enParada || v.siguiente)}</b>`);
        else l.push(`➡️ <b>${esc(v.siguiente)}</b> · ${reloj(v.faltanSig)}`);
        if (v.hastaHacia != null) l.push(`<span style="opacity:.75">· ${esc(v.hacia)} · ${reloj(v.hastaHacia)}</span>`);
        l.push('<span style="opacity:.6;font-size:.8em">Posición calculada con los tiempos de paso '
            + (v.modo === 'metro' ? 'de iMetro' : 'de iBus') + ': no es un GPS</span>');
        return `<div class="veh-pop">${l.join('<br>')}</div>`;
    }

    // --- pintar y deslizar ---------------------------------------------------
    function coloca(v) {
        const m = elMapa();
        if (!m || !v.pos) return;
        if (!capa) capa = L.layerGroup().addTo(m);
        const ya = vivos.get(v.clave);
        if (!ya) {
            const mk = L.marker(v.pos, { icon: icono(v), zIndexOffset: 400, riseOnHover: true })
                .bindPopup(ficha(v));
            mk.addTo(capa);
            vivos.set(v.clave, { marker: mk, de: v.pos, a: v.pos, t0: Date.now(), datos: v, u: v.u });
            return;
        }
        const antes = ya.marker.getLatLng();
        const quieto = Math.abs(antes.lat - v.pos[0]) < 1e-6 && Math.abs(antes.lng - v.pos[1]) < 1e-6;
        ya.datos = v;
        ya.u = v.u;
        ya.marker.setPopupContent(ficha(v));
        ya.marker.setIcon(icono(v));
        if (quieto) return;
        ya.de = [antes.lat, antes.lng];
        ya.a = v.pos;
        ya.t0 = Date.now();
    }

    function desliza() {
        const ahora = Date.now();
        vivos.forEach(x => {
            const k = Math.min(1, (ahora - x.t0) / DESLIZA);
            if (k >= 1) return;
            const e = 1 - Math.pow(1 - k, 3);     // frena al llegar
            x.marker.setLatLng([
                x.de[0] + (x.a[0] - x.de[0]) * e,
                x.de[1] + (x.a[1] - x.de[1]) * e
            ]);
        });
        if (encendido) requestAnimationFrame(desliza);
    }

    function barre(vistos) {
        const ahora = Date.now();
        vivos.forEach((x, clave) => {
            if (vistos.has(clave)) { x.visto = ahora; return; }
            if (!x.visto) x.visto = ahora;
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
        if (!window.Capas || !window.Capas.on('bus')) return;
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
                    clave, red: 'amb', modo: 'bus', linea: x.line || '',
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
                if (mismaRuta && ya.u != null && u < ya.u) u = ya.u;
                v.u = u;

                const pos = puntoDe(tabla.par, r, u);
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
                // Y la parada por la que se preguntó, si no es la siguiente, se
                // enseña aparte: también interesa saber cuándo llega allí.
                v.hacia = (tabla.par.get(v.cod) || ['?'])[0];
                v.hastaHacia = r.stops[j + 1] === v.cod ? null : v.faltan;
                // Parado en la parada: el dato dice que entra ya, o el avance
                // está justo encima de una parada del recorrido.
                const pegadoAParada = Math.abs(u - Math.round(u)) < 0.06;
                v.parado = v.seg <= 25 || (v.seg <= 45 && pegadoAParada);
                if (v.parado) {
                    const iPar = Math.min(r.stops.length - 1, Math.round(u) + (v.seg <= 25 ? 1 : 0));
                    v.enParada = (tabla.par.get(r.stops[iPar]) || [v.hacia])[0];
                }
                vistos.add(v.clave);
                coloca(v);
            });
            barre(vistos);
        } finally {
            pidiendo = false;
        }
    }

    function limpia() {
        if (!capa) return;
        vivos.forEach(x => capa.removeLayer(x.marker));
        vivos.clear();
    }

    function aplicaCapas() {
        vivos.forEach(x => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el || !window.Capas) return;
            el.style.display = window.Capas.on(x.datos.modo) ? '' : 'none';
        });
    }

    function enciende() {
        if (encendido) return;
        const m = elMapa();
        if (!m) return;
        encendido = true;
        refresca();
        reloj = setInterval(refresca, REFRESCO);
        requestAnimationFrame(desliza);
        let espera = null;
        m.on('moveend zoomend', () => { clearTimeout(espera); espera = setTimeout(refresca, 700); });
        window.addEventListener('capaschange', () => { aplicaCapas(); refresca(); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { clearInterval(reloj); reloj = null; }
            else if (!reloj) { refresca(); reloj = setInterval(refresca, REFRESCO); }
        });
    }

    function apaga() { encendido = false; clearInterval(reloj); reloj = null; limpia(); }

    window.Estimados = { refresca, apaga, aplicaCapas, get cuantos() { return vivos.size; } };

    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 500);
})();
