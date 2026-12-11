/* ============================================================================
   DÓNDE ESTÁ EL BUS Y EL METRO AHORA MISMO (calculado, no medido)
   ----------------------------------------------------------------------------
   Ni TMB ni AMB publican la posición GPS de sus vehículos: lo único que dan es
   cuántos segundos faltan para que lleguen a una parada (iBus, iTransit,
   iMetro). Pero con eso basta para situarlos sobre su recorrido real.

   Se retrocede el tiempo que falta por el horario compilado (tmb-sched/ y
   amb-bus/), se reconstruye el camino continuo sobre la geometría real de la
   línea dibujada en el mapa (cosiendo tramos de MultiLineString en cualquier
   sentido) y el vehículo avanza por su vía a velocidad uniforme: nunca ataja
   en línea recta campo a través ni salta entre dos buses distintos.
   ========================================================================== */
(function () {
    'use strict';

    const REFRESCO = 30000;   // cada 30 s: peticiones a la API de TMB / AMB
    const DESLIZA = 29500;    // avance continuo y lineal sobre el trazado
    const ZOOM_MIN = 11;      // a 11 ya se lee la ciudad; más lejos, maraña
    // Sondas por modo: 5 de cerca, 7-9 de lejos (ver cuantasSondas).
    const CADUCA = 65000;     // 1 vuelta de margen si una petición falla, sin acumular fantasmas
    const SALTO = 260;
    const ESPERA = 5000;      // relé: en producción contesta en 1-3 s (curl verificado)
    const ESPERA_DIRECTO = 4000; // respaldo directo, sin sumar 8+8 por sonda
    const ESPERA_CARGA = 7000;  // horarios/paradas locales
    const ESPERA_GEO = 1200;    // geometría: si tarda más, sigue detrás y redlista repinta sobre la línea
    // Plazo duro de la búsqueda entera. Antes los plazos se sumaban en serie
    // (horarios 20+20, estaciones 20, sondas 8+8, geometría 20 = >55 s en
    // navegador, donde SW/IndexedDB/red compiten; en Node todo era local y
    // salían 49-52 vehículos). Ahora la búsqueda siempre cierra en segundos:
    // vehículos pintados o error honesto, nunca indicador colgado.
    const PLAZO_TOTAL = (typeof window !== 'undefined' && window.ESTIMADOS_PLAZO_MS) || 14000;
    const OBSOLETO = 45000;   // sin dato nuevo en 45 s, el icono lo dice

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const normTxt = s => String(s || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

    let capa = null, reloj = null, cuadro = null, pidiendo = false, pendiente = false, encendido = false;
    let ultimoReparto = 0;
    const vivos = new Map();

    // Ninguna espera es infinita: si una API acepta y no contesta, se aborta
    // y el siguiente ciclo reintenta. Sin esto, un solo sondeo colgado dejaba
    // `pidiendo` a true para siempre y el mapa en vivo moría en silencio.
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
    // Llegadas TMB por el relé primero (clave del worker, caché corta y
    // sin depender de que api.tmb.cat conteste desde el móvil); si el relé
    // falla, directo como antes. Cada fallo total se cuenta para el
    // indicador: honesto, sin inventar vehículos ni porcentajes.
    const estadoVivo = { fallos: 0, inicio: 0, el: null, oculta: null, reloj: null, fase: '',
        finEn: 0, vigilante: null, motivos: new Set(), horario: 0 };
    const motivo = m => { estadoVivo.motivos.add(m); };
    async function pideTmb(ruta) {
        const rele = typeof RELAY !== 'undefined' ? RELAY : null;
        if (rele) {
            try {
                const r = await fetchConTimeout(`${rele}/tmb/${ruta}`);
                if (r.ok) return await r.json();
            } catch { /* a directo */ }
        }
        if (typeof TMB_AUTH !== 'undefined') {
            try {
                const r = await fetchConTimeout(`https://api.tmb.cat/${ruta}?${TMB_AUTH}`, ESPERA_DIRECTO);
                if (r.ok) return await r.json();
            } catch { /* fallo contado abajo */ }
        }
        // v169: una sonda que falla (un andén sin iMetro, un 404) no
        // condena la fuente entera: el fallo se cuenta en deMetro/deBus
        // solo si fallan TODAS las sondas. Antes cualquier sonda caída
        // dejaba «Una font en directe no respon» fijo aunque el resto
        // contestara y hubiera vehículos.
        return null;
    }
    // Indicador visible de carga en vivo: pasos reales (geometría →
    // llegadas → pintado), segundos transcurridos y contador final.
    function muestraEstado(fase) {
        if (typeof document === 'undefined' || !document.body) return;
        if (!estadoVivo.el) {
            const d = document.createElement('div');
            d.id = 'envivo-estado'; d.setAttribute('role', 'status');
            d.innerHTML = '<span class="ev-punto"></span><span class="ev-txt"></span>';
            document.body.appendChild(d);
            estadoVivo.el = d;
        }
        clearTimeout(estadoVivo.oculta);
        estadoVivo.fase = fase;
        const pinta = () => {
            const seg = Math.max(0, Math.round((Date.now() - estadoVivo.inicio) / 1000));
            const txt = estadoVivo.el && estadoVivo.el.querySelector('.ev-txt');
            if (txt) txt.textContent = T('Buscando vehículos en directo…') + ' ' + T(estadoVivo.fase)
                + ' · ' + seg + ' s';
        };
        pinta();
        // Segundos en vivo desde el 0: el usuario ve que avanza y cuánto
        // lleva, no un texto congelado que parece colgado aunque trabaje.
        if (!estadoVivo.reloj) estadoVivo.reloj = setInterval(pinta, 500);
        estadoVivo.el.className = 'on';
    }
    // n = vehículos VISIBLES pintados (estimados + GPS), nunca paradas:
    // el contador que se enseña es el que se puede contar en el mapa.
    function finEstado(n) {
        clearInterval(estadoVivo.reloj); estadoVivo.reloj = null;
        estadoVivo.finEn = Date.now();
        if (!estadoVivo.el) return;
        const txt = estadoVivo.el.querySelector('.ev-txt');
        const total = n;
        const diag = estadoVivo.motivos.size
            ? ' (' + [...estadoVivo.motivos].join(', ') + ')' : '';
        if (txt) txt.textContent = total > 0
            ? (estadoVivo.horario > 0 && estadoVivo.horario >= total
                ? total + ' ≈ ' + T('Según horario')
                : T('{n} vehículos en directo', { n: total }))
                + (estadoVivo.fallos > 0 ? ' · ' + T('Una fuente en directo no responde') + diag : '')
            : (estadoVivo.fallos > 0 ? T('Una fuente en directo no responde') + diag
                                      : T('Sin vehículos en esta zona ahora') + diag);
        estadoVivo.el.className = 'on ' + (total > 0 ? 'ok' : 'mal');
        clearTimeout(estadoVivo.oculta);
        estadoVivo.oculta = setTimeout(() => {
            if (estadoVivo.el) estadoVivo.el.className = '';
        }, total > 0 ? 2600 : 5200);
    }

    // Para promesas ajenas (app.js) que no aceptan señal de aborto.
    function conTimeout(promesa, ms) {
        let id = null;
        const limite = new Promise((_, rechaza) => {
            id = setTimeout(() => rechaza(new Error('timeout')), ms || ESPERA);
        });
        return Promise.race([promesa, limite]).finally(() => clearTimeout(id));
    }

    const TABLA = {
        tmb: { rec: null, lista: null, par: null },
        amb: { rec: null, lista: null, par: null }
    };

    function indexa(lin, par) {
        const rec = new Map();
        const lista = [];
        (lin.r || []).forEach(([linea, destino, stops, times]) => {
            if (!stops || stops.length < 2) return;
            const acum = [0];
            for (let i = 0; i < stops.length - 1; i++) {
                acum.push(acum[i] + Math.max(0.4, (times && times[i]) || 1));
            }
            const item = {
                id: linea + '|' + destino,
                lineaUp: String(linea || '').toUpperCase(),
                destNorm: normTxt(destino),
                stops,
                times: times || [],
                acum
            };
            rec.set(item.id, item);
            lista.push(item);
        });
        return { rec, lista, par: new Map(par.map(x => [String(x[0]), [x[1], x[2], x[3], x[4], x[5] || []]])) };
    }

    async function cargaHorario() {
        // TMB y AMB en paralelo: en serie sumaban 20+20 s de plazo en el
        // peor caso y el indicador nacía ya condenado a colgar.
        const carga = async (red, fnLin, fnPar) => {
            if (TABLA[red].rec) return;
            if (typeof fnLin !== 'function') fnLin = async () => null;
            if (typeof fnPar !== 'function') fnPar = async () => null;
            let [lin, par] = await Promise.all([
                conTimeout(fnLin(), ESPERA_CARGA).catch(() => null),
                conTimeout(fnPar(), ESPERA_CARGA).catch(() => null)]);
            if (!(lin && lin.r && par && par.length) && (red === 'tmb' || lin || (par && par.length))) {
                // v170: ensure* puede devolver []/null por caché local o SW
                // y dejaba la app sin sondas aunque los compilados existan.
                // Descarga directa de los mismos ficheros, sin intermediarios.
                const dir = red === 'tmb' ? './tmb-sched/' : './amb-bus/';
                const baja = async f => {
                    try {
                        const r = await fetchConTimeout(dir + f, ESPERA_CARGA);
                        return r.ok ? await r.json() : null;
                    } catch { return null; }
                };
                const [l2, p2] = await Promise.all([baja('lines.json'), baja('stops.json')]);
                if (l2 && l2.r) lin = l2;
                if (p2 && p2.s && p2.s.length) par = p2.s;
                if (red === 'tmb' && !(lin && lin.r && par && par.length)) motivo('horarios tmb');
            }
            if (lin && lin.r && par && par.length) TABLA[red] = indexa(lin, par);
        };
        await Promise.all([
            carga('tmb', typeof ensureTmbLines !== 'undefined' ? ensureTmbLines : null,
                         typeof ensureTmbStops !== 'undefined' ? ensureTmbStops : null),
            carga('amb', typeof ensureAmbLines !== 'undefined' ? ensureAmbLines : null,
                         typeof ensureAmbStops !== 'undefined' ? ensureAmbStops : null)]);
        return !!(TABLA.tmb.rec || TABLA.amb.rec);
    }

    // Empareja línea + destino ignorando mayúsculas/acentos ("CANYELLES" vs
    // "Canyelles", "Passeig Marítim" vs "Pg. Marítim") para no elegir jamás el
    // recorrido en sentido contrario.
    function recorrido(red, linea, destino, codigo) {
        const T = TABLA[red];
        if (!T || !T.rec) return null;
        const exacto = T.rec.get(linea + '|' + destino);
        if (exacto && exacto.stops.indexOf(codigo) >= 0) return exacto;

        const linUp = String(linea || '').toUpperCase();
        const dNorm = normTxt(destino);
        const cands = (T.lista || []).filter(r => r.lineaUp === linUp && r.stops.indexOf(codigo) >= 0);
        if (!cands.length) return null;
        if (cands.length === 1 || !dNorm) return cands[0];

        const hit = cands.find(r => r.destNorm === dNorm)
            || cands.find(r => r.destNorm.includes(dNorm) || dNorm.includes(r.destNorm));
        if (hit) return hit;

        // Última pista: comparar palabras del destino con la última parada
        const palabras = dNorm.split(' ').filter(w => w.length >= 3);
        if (palabras.length && T.par) {
            for (const r of cands) {
                const ult = T.par.get(r.stops[r.stops.length - 1]);
                const ultNorm = ult ? normTxt(ult[0]) : '';
                const aciertos = palabras.filter(w => r.destNorm.includes(w) || ultNorm.includes(w)).length;
                if (aciertos >= Math.ceil(palabras.length / 2)) return r;
            }
        }
        // Sin emparejar destino entre varios sentidos, no se inventa uno:
        // pintar el sentido contrario es peor que no pintar el vehículo.
        return null;
    }

    function avance(r, k, faltan) {
        // Ya pasó la parada sonda (llegada negativa): sigue un poco más allá
        // en vez de clavarse en ella.
        if (faltan < 0) {
            const tramo = Math.max(0.4, r.times[k] || 1);
            return Math.min(r.stops.length - 1, k + Math.min(0.9, -faltan / tramo));
        }
        // Falta más que todo el recorrido hasta la sonda: aún no ha salido
        // de cabecera. No se pinta en la primera parada como si ya circulara.
        const total = (r.acum && r.acum[k]) || 0;
        if (faltan > total + 2) return null;
        let j = k;
        while (j > 0) {
            const tramo = Math.max(0.4, r.times[j - 1] || 1);
            if (faltan <= tramo) return (j - 1) + Math.max(0, Math.min(1, 1 - faltan / tramo));
            faltan -= tramo;
            j--;
        }
        return 0;
    }

    function conElReloj(r, u0, ms) {
        if (!(ms > 0)) return u0;
        const j = Math.floor(u0);
        if (j >= r.stops.length - 1) return u0;
        const tramo = Math.max(0.4, r.times[j] || 1);
        const tope = Math.max(u0, (j + 1) - Math.min(0.5, (25 / 60) / tramo));
        return Math.min(tope, u0 + (ms / 60000) / tramo);
    }

    // --- reconstrucción continua del trazado de cada línea ------------------
    const TRAZO = new Map();
    const CAMINO_PAR = new Map();
    let trazoSello = '', generacionRed = 0;

    const mts = (a, b) => {
        const cos = Math.cos(a.lat * Math.PI / 180);
        return Math.hypot((b.lat - a.lat), (b.lng - a.lng) * cos) * 111320;
    };

    const distCoords = (a, b) => {
        const cos = Math.cos(a[0] * Math.PI / 180);
        return Math.hypot(b[0] - a[0], (b[1] - a[1]) * cos) * 111320;
    };

    function mideTrozo(pts) {
        const acum = [0];
        for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + mts(pts[i - 1], pts[i]));
        return { pts, acum, largo: acum[acum.length - 1], carril: pts.carril || 0 };
    }

    // Cose segmentos adyacentes aunque en el GeoJSON vengan invertidos
    function coseTrozos(crudos) {
        const lista = crudos.map(pts => pts.slice());
        let cosido = true;
        while (cosido && lista.length > 1) {
            cosido = false;
            outer: for (let i = 0; i < lista.length; i++) {
                for (let j = i + 1; j < lista.length; j++) {
                    const A = lista[i], B = lista[j];
                    const a0 = A[0], a1 = A[A.length - 1];
                    const b0 = B[0], b1 = B[B.length - 1];
                    if (mts(a1, b0) <= 35) {
                        lista[i] = A.concat(B.slice(1));
                    } else if (mts(b1, a0) <= 35) {
                        lista[i] = B.concat(A.slice(1));
                    } else if (mts(a1, b1) <= 35) {
                        lista[i] = A.concat(B.slice().reverse().slice(1));
                    } else if (mts(a0, b0) <= 35) {
                        lista[i] = A.slice().reverse().concat(B.slice(1));
                    } else {
                        continue;
                    }
                    lista.splice(j, 1);
                    cosido = true;
                    break outer;
                }
            }
        }
        return lista.map(mideTrozo);
    }

    function trazosDe(linea, modo) {
        // La geometría que manda es la pintada, registrada por network.js en
        // Linea con su carril. Antes se pescaba de las capas del mapa y, si
        // la red aún no había cargado, el estimado caía a la recta entre
        // paradas: volando fuera de su línea.
        if (!window.Linea) return null;
        const gen = window.Linea.registro.generacion;
        const sello = gen + ':' + generacionRed;
        if (sello !== trazoSello) { TRAZO.clear(); CAMINO_PAR.clear(); trazoSello = sello; }
        const nom = String(linea || '').toUpperCase();
        const llave = (modo || '') + ':' + nom;
        if (TRAZO.has(llave)) return TRAZO.get(llave);
        const crudos = window.Linea.trozosDe(modo, nom);
        const trozos = crudos && crudos.length
            ? crudos.map(tr => ({
                pts: tr.pts.map(q => ({ lat: q[0], lng: q[1] })),
                acum: tr.acum, largo: tr.largo, carril: tr.carril || 0
            }))
            : null;
        TRAZO.set(llave, trozos);
        return trozos;
    }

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

    function recortaTrozo(tr, s1, s2) {
        const rev = s2 < s1;
        const desde = Math.max(0, Math.min(s1, s2));
        const hasta = Math.min(tr.largo, Math.max(s1, s2));
        const pIni = enMetro(tr, desde), pFin = enMetro(tr, hasta);
        const pts = [{ lat: pIni[0], lng: pIni[1] }];
        for (let i = 1; i < tr.pts.length - 1; i++) {
            if (tr.acum[i] > desde + 0.5 && tr.acum[i] < hasta - 0.5) pts.push(tr.pts[i]);
        }
        pts.push({ lat: pFin[0], lng: pFin[1] });
        if (rev) pts.reverse();
        pts.carril = tr.carril || 0;
        return pts;
    }

    // Camino mínimo sobre los segmentos reales de la línea entre dos paradas
    // consecutivas `a` y `b` (resuelve curvas largas como V27 bordeando el
    // Guinardó o líneas partidas en N tramos de MultiLineString).
    function tramoVia(linea, modo, a, b) {
        const llave = `${modo || ''}:${String(linea || '').toUpperCase()}:${a[1].toFixed(5)},${a[2].toFixed(5)}>${b[1].toFixed(5)},${b[2].toFixed(5)}`;
        if (CAMINO_PAR.has(llave)) return CAMINO_PAR.get(llave);
        const trozos = trazosDe(linea, modo);
        if (!trozos) return null;

        const recto = mts({ lat: a[1], lng: a[2] }, { lat: b[1], lng: b[2] });
        const tope = recto * 3.6 + 450;

        // 1. Camino directo dentro de un mismo trozo cosido
        let mejorDir = null;
        const proyA = [], proyB = [];
        for (let i = 0; i < trozos.length; i++) {
            const tr = trozos[i];
            const pa = proyecta(tr, a[1], a[2]);
            const pb = proyecta(tr, b[1], b[2]);
            if (pa.d <= 220) proyA.push({ idx: i, tr, p: pa });
            if (pb.d <= 220) proyB.push({ idx: i, tr, p: pb });
            if (pa.d <= 200 && pb.d <= 200) {
                const tramo = Math.abs(pb.s - pa.s);
                if (tramo >= recto * 0.5 && tramo <= tope) {
                    const nota = tramo + (pa.d + pb.d) * 2.5;
                    if (!mejorDir || nota < mejorDir.nota) mejorDir = { tr, pa, pb, nota };
                }
            }
        }
        if (mejorDir) {
            const medido = mideTrozo(recortaTrozo(mejorDir.tr, mejorDir.pa.s, mejorDir.pb.s));
            CAMINO_PAR.set(llave, medido);
            return medido;
        }

        // 2. Dijkstra sobre extremos de todos los trozos de la línea (2*M + 2 nodos)
        if (proyA.length && proyB.length && trozos.length <= 80) {
            const M = trozos.length;
            const SRC = 2 * M, DST = 2 * M + 1, N = 2 * M + 2;
            const adj = Array.from({ length: N }, () => []);
            const endPt = u => {
                const tr = trozos[u >> 1];
                return (u & 1) ? tr.pts[tr.pts.length - 1] : tr.pts[0];
            };
            const endS = u => ((u & 1) ? trozos[u >> 1].largo : 0);

            for (let i = 0; i < M; i++) {
                const w = trozos[i].largo;
                adj[2 * i].push({ to: 2 * i + 1, w, seg: i, s1: 0, s2: w });
                adj[2 * i + 1].push({ to: 2 * i, w, seg: i, s1: w, s2: 0 });
            }
            for (let u = 0; u < 2 * M; u++) {
                const pu = endPt(u);
                for (let v = u + 1; v < 2 * M; v++) {
                    if ((u >> 1) === (v >> 1)) continue;
                    const d = mts(pu, endPt(v));
                    if (d <= 200) {
                        adj[u].push({ to: v, w: d * 1.4 });
                        adj[v].push({ to: u, w: d * 1.4 });
                    }
                }
            }
            for (const ca of proyA) {
                const u0 = 2 * ca.idx, u1 = u0 + 1;
                adj[SRC].push({ to: u0, w: ca.p.s + ca.p.d * 2, seg: ca.idx, s1: ca.p.s, s2: 0 });
                adj[SRC].push({ to: u1, w: (ca.tr.largo - ca.p.s) + ca.p.d * 2, seg: ca.idx, s1: ca.p.s, s2: ca.tr.largo });
            }
            for (const cb of proyB) {
                const v0 = 2 * cb.idx, v1 = v0 + 1;
                adj[v0].push({ to: DST, w: cb.p.s + cb.p.d * 2, seg: cb.idx, s1: 0, s2: cb.p.s });
                adj[v1].push({ to: DST, w: (cb.tr.largo - cb.p.s) + cb.p.d * 2, seg: cb.idx, s1: cb.tr.largo, s2: cb.p.s });
            }

            const dist = new Float64Array(N).fill(Infinity);
            const vis = new Uint8Array(N);
            const prev = new Array(N).fill(null);
            dist[SRC] = 0;
            for (let step = 0; step < N; step++) {
                let u = -1, best = Infinity;
                for (let i = 0; i < N; i++) if (!vis[i] && dist[i] < best) { best = dist[i]; u = i; }
                if (u < 0 || u === DST || best > tope + 500) break;
                vis[u] = 1;
                for (const e of adj[u]) {
                    const nd = best + e.w;
                    if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { from: u, e }; }
                }
            }
            if (dist[DST] < tope + 400) {
                const pasos = [];
                for (let cur = DST; cur !== SRC && prev[cur]; cur = prev[cur].from) {
                    if (prev[cur].e.seg !== undefined) pasos.push(prev[cur].e);
                }
                pasos.reverse();
                // Compactar aristas consecutivas del mismo segmento (p. ej. SRC->end->DST)
                const limpios = [];
                for (const p of pasos) {
                    const ult = limpios[limpios.length - 1];
                    if (ult && ult.seg === p.seg && Math.abs(ult.s2 - p.s1) < 1) ult.s2 = p.s2;
                    else if (Math.abs(p.s2 - p.s1) > 0.5) limpios.push({ ...p });
                }
                const pts = [];
                for (const p of limpios) {
                    const sub = recortaTrozo(trozos[p.seg], p.s1, p.s2);
                    pts.push(...(pts.length ? sub.slice(1) : sub));
                }
                if (pts.length >= 2) {
                    const medido = mideTrozo(pts);
                    if (medido.largo >= recto * 0.5 && medido.largo <= tope) {
                        CAMINO_PAR.set(llave, medido);
                        return medido;
                    }
                }
            }
        }

        CAMINO_PAR.set(llave, null);
        return null;
    }

    function porLaVia(linea, modo, a, b, f) {
        const cam = tramoVia(linea, modo, a, b);
        if (!cam || !(cam.largo > 0)) return null;
        const p = window.Linea
            ? window.Linea.enArco({ pts: cam.pts.map(q => [q.lat, q.lng]), acum: cam.acum, largo: cam.largo },
                                  cam.largo * Math.max(0, Math.min(1, f)))
            : null;
        if (!p) return enMetro(cam, cam.largo * Math.max(0, Math.min(1, f)));
        const px = window.Red && window.Red.desvioPx ? window.Red.desvioPx(cam.carril || 0) : 0;
        const q = window.Linea.aplicaCarril(elMapa(),
            { lat: p.lat, lon: p.lon, dir: p.dir, carril: cam.carril || 0 }, px);
        return [q.lat, q.lon];
    }

    function puntoDe(PARADA, r, u, linea, modo) {
        const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
        const f = Math.max(0, Math.min(1, u - j));
        const a = PARADA.get(r.stops[j]), b = PARADA.get(r.stops[j + 1]);
        if (!a) return null;
        if (!b) return [a[1], a[2]];
        const via = porLaVia(linea, modo, a, b, f);
        if (via) return via;
        const recto = [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
        const pegado = pegaAlTrazado(recto, linea, modo);
        if (pegado) return pegado;
        // REGRESIÓN v166: c8d15c6 («sobre la línea, siempre») quitó el
        // respaldo que pintaba antes y dejó cada vehículo rehén de que
        // network.js hubiera registrado ya la geometría pintada en Linea.
        // En navegador real ese registro llega tarde o no llega (620 KB de
        // bus, fuentes en serie, SW): resultado, 0 vehículos en Barcelona
        // aunque llegadas y horarios contestaran. Si de esta línea aún no
        // hay geometría pintada registrada, se usa la geometría del
        // recorrido compilado (parada a parada, la de antes) y al llegar
        // la pintada, 'redlista' recoloca todo sobre ella. Si la geometría
        // pintada SÍ existe pero el punto queda lejos, no se pinta: nunca
        // fuera de su línea.
        // v171 EMERGENCIA: restaurar el camino que pintaba antes de
        // c8d15c6/PR#4. Si la proyección a la geometría pintada queda
        // lejos, antes se caía a la parada cercana / recorrido compilado;
        // devolver null dejaba Barcelona a cero en navegador real aunque
        // hubiera llegadas. La posición sigue sobre el recorrido
        // compilado parada a parada y redlista la pega al trazado al llegar.
        const cerca = f < 0.5 ? a : b;
        return pegaAlTrazado([cerca[1], cerca[2]], linea, modo) || recto;
    }

    function pegaAlTrazado(p, linea, modo) {
        if (!window.Linea || !p) return null;
        const proy = window.Linea.proyecta(modo, linea, p[0], p[1], window.Linea.MAX_DESVIO_EST);
        if (!proy) return null;
        const px = window.Red && window.Red.desvioPx ? window.Red.desvioPx(proy.carril) : 0;
        const q = window.Linea.aplicaCarril(elMapa(), proy, px);
        return [q.lat, q.lon];
    }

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
        if (v.red === 'amb') return /^N/i.test(v.linea) ? '#1D3C78' : '#FFAA00';
        if (v.modo === 'bus' && typeof busColor === 'function') return busColor(v.linea);
        return v.modo === 'metro' ? '#CE1126' : '#DA291C';
    }

    function corta(d) {
        d = String(d || '').trim();
        return d.length > 20 ? d.slice(0, 19).trimEnd() + '…' : d;
    }

    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : s);

    function tapa(mk, seleccionado) {
        const el = mk.getElement();
        if (el) el.classList.toggle('veh-seleccionado',
            seleccionado === undefined ? mk.isPopupOpen() : !!seleccionado);
    }
    function enganchaTapa(mk) {
        mk.on('popupopen', () => {
            tapa(mk, true);
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
        });
        mk.on('popupclose', () => {
            tapa(mk, false);
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
        });
    }

    function icono(v) {
        const c = colorDe(v);
        const tipo = typeof window.VehiculoTipo === 'function'
            ? window.VehiculoTipo(v.modo === 'amb' ? 'bus' : v.modo, v.linea)
            : (v.modo === 'amb' ? 'bus' : v.modo);
        const dibujo = (DIBUJO()[tipo] || '');
        const reloj = min => min < 1 ? Math.max(0, Math.round(min * 60)) + ' s' : Math.round(min) + ' min';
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
                     <b class="veh-l">${v.horario ? '≈' : ''}${esc(v.linea || String(v.modo || 'bus').toUpperCase())}</b>
                     <span class="veh-chapa">
                       <svg class="veh-ico" viewBox="0 0 20 20" aria-hidden="true">${dibujo}</svg>
                     </span>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });
    }

    function tinta(c) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
        if (!m) return '#fff';
        const n = parseInt(m[1], 16);
        const l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
        return l > 0.62 ? '#12161c' : '#fff';
    }

    function ficha(v) {
        const limpia = n => String(n || '').replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '').trim();
        const c = colorDe(v);
        const F = window.Fichas;
        const destino = limpia(v.destino);
        const ahora = Date.now();
        // Cabecera: línea + destino + pastilla honesta: esto es una posición
        // calculada desde las llegadas, no un GPS, y se dice con su edad.
        let h = `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span>`
            + (destino ? `<span class="vp-dest">${esc(destino)}</span>` : '')
            + '</div>';
        if (F) h += `<div class="vp-estado">${F.estadoPill('estimado', v._visto, OBSOLETO)}</div>`;
        else h += `<div class="vp-estado"><span class="vp-aprox"><em>${esc(T('posición calculada'))}</em></span></div>`;

        const prox = (v.proximas || []).slice();
        const primera = prox[0];
        if (primera && v.parado) {
            h += `<div class="vp-ahora vp-ahora-parado">🛑 ${esc(T('Parado en'))} <b>${esc(limpia(primera.nom))}</b></div>`;
        } else if (primera) {
            const hasta = ahora + primera.min * 60000;
            h += `<div class="vp-ahora">${esc(T('Siguiente parada'))} <b>${esc(limpia(primera.nom))}</b>`
                + (F ? ` · ${F.cuentaHTML(hasta)} <span class="vp-hora">(${esc(F.horaTexto(hasta))})</span>` : '')
                + '</div>';
        }

        if (prox.length) {
            h += `<div class="vp-tit">${esc(T('Próximas paradas'))}</div>`;
            h += '<ol class="ficha-recorrido">' + prox.map((p, i) => {
                const parada = i === 0 && v.parado;
                const hasta = ahora + p.min * 60000;
                return `<li class="${parada ? 'aqui' : i === 0 ? 'siguiente' : ''}"><i aria-hidden="true"></i>`
                    + `<span>${esc(limpia(p.nom))}</span>`
                    + `<b>${parada ? esc(T('parado')) : (F ? F.cuentaHTML(hasta) : Math.round(p.min) + ' min')}</b></li>`;
            }).join('') + '</ol>';
        }
        if (v.origen && limpia(v.origen) !== destino)
            h += `<div class="vp-de">${esc(T('Origen'))}: ${esc(limpia(v.origen))}</div>`;
        return `<div class="veh-pop" role="dialog" aria-label="${esc(v.linea)} ${esc(destino)}" style="--c:${c};--ct:${tinta(c)};--cg:${window.VehiculoSobreBlanco ? window.VehiculoSobreBlanco(c) : c}">${h}</div>`;
    }

    // --- pintar y deslizar por la vía a velocidad uniforme ------------------
    // Lo que la cápsula enseña, en el cubo en que se enseña: si cambia el
    // texto visible, el icono se rehace. Antes solo cambiaba al parar y la
    // cuenta atrás y el destino quedaban congelados toda la vida del marcador.
    const cuboReloj = v => v.parado ? 'parado'
        : (v.faltanSig < 1 ? Math.max(0, Math.round(v.faltanSig * 60)) + 's'
            : Math.round(v.faltanSig) + 'min');
    const iconoCambia = (a, b) => !a || a.linea !== b.linea || a.destino !== b.destino
        || !!a.parado !== !!b.parado || cuboReloj(a) !== cuboReloj(b);

    function marcaObsoleto(x, obsoleto) {
        const el = x.marker.getElement && x.marker.getElement();
        const veh = el && el.querySelector('.veh');
        if (veh) veh.classList.toggle('veh-obsoleto', !!obsoleto);
    }

    function coloca(v, r) {
        v._visto = Date.now();
        const m = elMapa();
        if (!m || !v.pos) return;
        if (!capa) capa = L.layerGroup().addTo(m);
        const ya = vivos.get(v.clave);
        if (!ya) {
            const mk = L.marker(v.pos, { icon: icono(v), zIndexOffset: 400, riseOnHover: true })
                .bindPopup(ficha(v), { className: 'veh-popup', closeButton: true, autoPan: false, maxWidth: 300, offset: [0, -4] });
            enganchaTapa(mk);
            mk.addTo(capa);
            vivos.set(v.clave, {
                marker: mk, de: v.pos, a: v.pos, uDe: v.u, uA: v.u, uActual: v.u, r, red: v.red,
                t0: 0, llegado: true, datos: v, u: v.u, uSello: Date.now(), visto: Date.now()
            });
            return;
        }
        const antes = ya.marker.getLatLng();
        const uAntes = ya.uActual != null ? ya.uActual : (ya.u != null ? ya.u : v.u);
        const quieto = Math.abs(antes.lat - v.pos[0]) < 1e-6 && Math.abs(antes.lng - v.pos[1]) < 1e-6;
        const cambiaIcono = iconoCambia(ya.datos, v);
        const cambiaRuta = ya.r !== r;
        const saltoBrusco = cambiaRuta
            || distCoords([antes.lat, antes.lng], v.pos) > 650
            || Math.abs(v.u - uAntes) > 2.8;

        ya.datos = v;
        ya.r = r;
        ya.red = v.red;
        ya.u = v.u;
        ya.uSello = Date.now();
        ya.visto = Date.now();
        ya.marker.setPopupContent(ficha(v));
        if (cambiaIcono) { ya.marker.setIcon(icono(v)); tapa(ya.marker); }
        marcaObsoleto(ya, false);
        if (quieto) return;

        if (v.parado || saltoBrusco) {
            ya.marker.setLatLng(v.pos);
            ya.de = v.pos; ya.a = v.pos;
            ya.uDe = v.u; ya.uA = v.u; ya.uActual = v.u;
            ya.t0 = 0; ya.llegado = true;
            return;
        }
        ya.de = [antes.lat, antes.lng];
        ya.a = v.pos;
        ya.uDe = uAntes;
        ya.uA = Math.max(uAntes, v.u);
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
            let pos = null;
            const tabla = TABLA[x.red];
            if (tabla && tabla.par && x.r && x.uDe != null && x.uA != null && x.uA >= x.uDe) {
                const uAct = x.uDe + (x.uA - x.uDe) * k;
                x.uActual = uAct;
                // puntoDe ya sigue el trazado cacheado; volver a proyectar
                // contra toda la línea en cada frame era O(vehículos×segmentos).
                const p = puntoDe(tabla.par, x.r, uAct, x.datos.linea, x.datos.modo);
                if (p) pos = p;
            }
            // Sin punto sobre la vía en este frame, el icono se queda donde
            // estaba —sobre su línea— en vez de atajar en recta.
            if (pos) x.marker.setLatLng(pos);
            else if (k >= 1) x.marker.setLatLng(x.a);
            if (k >= 1) { x.llegado = true; x.uActual = x.uA; }
            else moviendo = true;
        });
        if (ahora - ultimoReparto > 320 && typeof window.reparteVehiculos === 'function') {
            ultimoReparto = ahora;
            window.reparteVehiculos();
        }
        if (moviendo) cuadro = requestAnimationFrame(desliza);
    }

    function barre(vistos, frescos) {
        const ahora = Date.now();
        vivos.forEach((x, clave) => {
            if (vistos.has(clave)) { x.visto = ahora; marcaObsoleto(x, false); return; }
            if (!x.visto) x.visto = ahora;
            // Con la ficha abierta no se retira de golpe, pero tampoco se
            // rejuvenece: se marca obsoleto y al cerrarla se va.
            if (x.marker.isPopupOpen && x.marker.isPopupOpen()) {
                marcaObsoleto(x, ahora - x.visto > OBSOLETO); return;
            }
            // Si en esta misma vuelta ya hemos situado un vehículo fresco de la
            // misma línea y recorrido a menos de 700 m (y no tiene matrícula
            // distinta), este marcador viejo era una estimación anterior del
            // mismo autobús: se retira al instante para no dejar 4 clones detrás.
            const sustituido = !x.datos.matricula && Array.isArray(frescos) && frescos.some(f =>
                f.v.red === x.datos.red
                && f.v.linea === x.datos.linea
                && f.r === x.r
                && f.v.pos && x.a
                && distCoords(f.v.pos, x.a) <= 700
            );
            if (sustituido || ahora - x.visto > CADUCA) {
                if (capa) capa.removeLayer(x.marker);
                vivos.delete(clave);
                return;
            }
            marcaObsoleto(x, ahora - x.visto > OBSOLETO);
        });
    }

    // Sondas según el tamaño de la zona visible: de cerca bastan 5 por modo;
    // de lejos, con 5 la muestra dejaba barrios enteros sin vehículos.
    function cuantasSondas(b) {
        const lat = Math.abs(b.getNorth() - b.getSouth());
        const lon = Math.abs(b.getEast() - b.getWest()) * 0.75;
        const span = Math.max(lat, lon);
        return span > 0.16 ? 9 : span > 0.09 ? 7 : 5;
    }

    // Recorte de candidatas sin sesgo de orden de fichero: rejilla espacial
    // y en cada celda se queda la parada con más líneas.
    function recortaCandidatas(dentro, b) {
        if (dentro.length <= 600) return dentro;
        const sur = b.getSouth(), oeste = b.getWest();
        const alto = Math.max(1e-9, b.getNorth() - sur);
        const ancho = Math.max(1e-9, b.getEast() - oeste);
        const celdas = new Map();
        for (const c of dentro) {
            const i = Math.min(29, Math.max(0, Math.floor((c.lat - sur) / alto * 30)));
            const j = Math.min(29, Math.max(0, Math.floor((c.lon - oeste) / ancho * 30)));
            const clave = i * 30 + j;
            const ya = celdas.get(clave);
            if (!ya || (c.peso || 0) > (ya.peso || 0)) celdas.set(clave, c);
        }
        return [...celdas.values()];
    }

    function reparte(lista, cuantas, b) {
        if (lista.length <= cuantas) return lista;
        if (lista.some(x => x.peso)) {
            lista = lista.slice().sort((p, q) => (q.peso || 0) - (p.peso || 0))
                .slice(0, Math.max(cuantas * 8, 24));
        }
        const centro = b.getCenter();
        const elegidas = [];
        const lejos = (c) => elegidas.reduce((min, e) =>
            Math.min(min, Math.abs(e.lat - c.lat) + Math.abs(e.lon - c.lon)), Infinity);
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

    const matriculaValida = raw => {
        const s = String(raw == null ? '' : raw).trim();
        return /^[1-9]\d{1,6}$/.test(s) ? s : '';
    };

    // --- metro ---------------------------------------------------------------
    async function deMetro(b, salida) {
        if (!window.Capas || !window.Capas.on('metro')) return;
        if (typeof getMetroStations !== 'function') return;
        // Geometría y llegadas en paralelo, prioridad a la zona visible:
        // esperar la geometría antes de sondear dejaba el mapa vacío.
        const geo = (window.Red && window.Red.cargaMetro)
            ? conTimeout(window.Red.cargaMetro(), ESPERA_GEO).catch(() => 0) : null;
        let todas = await conTimeout(getMetroStations(), ESPERA_CARGA).catch(() => []);
        if (!todas.length && TABLA.tmb.par) {
            // Estaciones desde el compilado (códigos mNNN): iMetro sigue
            // pudiendo contestar aunque la lista TMB no cargue.
            todas = [...TABLA.tmb.par.entries()]
                .filter(([cod]) => String(cod).startsWith('m'))
                .map(([cod, x]) => ({ id: String(cod).slice(1), _realId: String(cod).slice(1),
                    lat: x[1], lon: x[2], lines: (x[4] || []).join('·') }));
        }
        if (!todas.length) { estadoVivo.fallos++; motivo('estaciones metro'); return; }
        const dentro = [];
        const puestas = new Set();
        todas.forEach(s => {
            const idEst = String(s._realId != null ? s._realId : s.id).split(',')[0];
            if (!b.contains([s.lat, s.lon]) || puestas.has(idEst)) return;
            puestas.add(idEst);
            dentro.push({
                id: idEst,
                lat: s.lat, lon: s.lon,
                peso: String(s.lines || '').split('·').length
            });
        });
        if (!dentro.length) { motivo('sin sondas metro'); return; }

        const sondas = reparte(dentro, cuantasSondas(b), b);
        const res = await Promise.all(sondas.map(s => pideTmb(`v1/imetro/estacions/${s.id}`)));
        if (sondas.length && res.every(d => !d)) { estadoVivo.fallos++; motivo('iMetro'); }
        if (geo) await geo;

        const porTren = new Map();
        res.forEach(d => (d || []).forEach(via => {
            const cod = 'm' + via.codi_estacio;
            (via.propers_trens || []).forEach(tr => {
                const seg = tr.temps_restant;
                if (seg == null || seg < 0 || seg > 1800) return;
                const mat = tr.codi_servei && String(tr.codi_servei).trim() !== '0'
                    ? String(tr.codi_servei).trim() : '';
                const dedup = mat
                    ? 'M' + (tr.nom_linia || '') + ':' + (tr.codi_trajecte || '') + ':' + mat
                    : 'M' + (tr.nom_linia || '') + ':' + cod + ':' + (tr.codi_trajecte || '') + ':' + Math.round(seg / 30);
                const ya = porTren.get(dedup);
                if (ya && ya.seg <= seg) return;
                porTren.set(dedup, {
                    clave: mat ? dedup : '',
                    matricula: !!mat,
                    red: 'tmb', modo: 'metro', linea: tr.nom_linia || '',
                    destino: tr.desti_trajecte || '', cod, seg,
                    at: Date.now() + seg * 1000
                });
            });
        }));
        porTren.forEach(v => salida.push(v));
    }

    // --- bus TMB -------------------------------------------------------------
    async function deBus(b, salida) {
        if (!window.Capas || !window.Capas.on('bus')) return;
        // Geometría en paralelo con las sondas de la zona visible.
        const geo = (window.Red && typeof window.Red.cargaBus === 'function')
            ? conTimeout(window.Red.cargaBus(), ESPERA_GEO).catch(() => 0) : null;
        // v170: sondas desde la tabla compilada ya cargada. Antes dependía
        // de ensureTmbStops() otra vez: si devolvía [] (caché local/SW),
        // no había sondas, no había vehículos y ni siquiera contaba fallo.
        const dentro = [];
        if (TABLA.tmb.par) for (const [cod, x] of TABLA.tmb.par) {
            if (String(cod).startsWith('m')) continue;
            if (b.contains([x[1], x[2]])) dentro.push({ id: String(cod), lat: x[1], lon: x[2], peso: (x[4] || []).length });
        }
        if (!dentro.length) { motivo('sin sondas bus'); return; }

        const sondas = reparte(recortaCandidatas(dentro, b), cuantasSondas(b), b);
        const res = await Promise.all(sondas.map(s => pideTmb(`v1/itransit/bus/parades/${s.id}`)));
        if (sondas.length && res.every(d => !d)) { estadoVivo.fallos++; motivo('iTransit'); }
        if (geo) await geo;

        const ahora = Date.now();
        res.forEach((d, i) => {
            const parada = (((d || {}).parades || [])[0]) || {};
            const cod = String(sondas[i].id);
            (parada.linies_trajectes || []).forEach(l => {
                const sentit = String(l.id_sentit || l.desti_trajecte || '');
                (l.propers_busos || []).slice(0, 3).forEach(bus => {
                    if (!bus.temps_arribada) return;
                    const seg = (bus.temps_arribada - ahora) / 1000;
                    if (seg < -60 || seg > 1800) return;
                    // En iTransit los viajes aún no asignados traen id_bus="0":
                    // jamás usar "0" como matrícula o todos los buses sin asignar
                    // de V27 colisionan en un único icono que cruza la ciudad.
                    const idBus = matriculaValida(bus.id_bus);
                    salida.push({
                        clave: idBus ? (`B${l.nom_linia || ''}:${sentit}:${idBus}`) : '',
                        matricula: !!idBus,
                        red: 'tmb', modo: 'bus', linea: l.nom_linia || '',
                        destino: l.desti_trajecte || '', cod, seg,
                        at: bus.temps_arribada
                    });
                });
            });
        });
    }

    // --- AMB: metropolitanos y NitBus ---------------------------------------
    async function deAmb(b, salida) {
        if (!window.Capas || !window.Capas.on('amb')) return;
        if (typeof ambLiveStop !== 'function') { motivo('AMB no cargado'); return; }
        const dentro = [];
        if (TABLA.amb.par) for (const [cod, x] of TABLA.amb.par) {
            if (b.contains([x[1], x[2]])) dentro.push({ id: String(cod), lat: x[1], lon: x[2], peso: (x[4] || []).length });
        }
        if (!dentro.length) { motivo('sin sondas AMB'); return; }

        const sondas = reparte(recortaCandidatas(dentro, b), cuantasSondas(b), b);
        const res = await Promise.all(sondas.map(x => conTimeout(ambLiveStop(x.id)).catch(() => null)));
        if (sondas.length && res.every(d => !d)) { estadoVivo.fallos++; motivo('AMB'); }
        const ahora = Date.now();
        res.forEach((lista, i) => {
            (lista || []).forEach(x => {
                const seg = (x.at - ahora) / 1000;
                if (!x.at || seg < -60 || seg > 1800) return;
                salida.push({
                    clave: '',
                    matricula: false,
                    red: 'amb', modo: 'amb', linea: x.line || '',
                    destino: x.dest || '', cod: String(sondas[i].id), seg,
                    at: x.at
                });
            });
        });
    }

    // Garantía de presentación v170: si el vivo devuelve cero en
    // Barcelona, vehículos desde el horario compilado (salidas reales de
    // las sondas, posición retrocedida por el recorrido), marcados ≈.
    // Nunca mapa vacío por una fuente caída; nunca disfrazados de directo.
    async function deHorario(b, salida) {
        if (!TABLA.tmb.par) return;
        const dentro = [];
        for (const [cod, x] of TABLA.tmb.par) {
            if (b.contains([x[1], x[2]])) dentro.push({ id: String(cod), lat: x[1], lon: x[2], shard: x[3], peso: (x[4] || []).length });
        }
        if (!dentro.length) { motivo('sin sondas horario'); return; }
        const sondas = reparte(recortaCandidatas(dentro, b), cuantasSondas(b) + 6, b);
        const mete = (s, line, dest, seg) => {
            if (!(seg >= -60 && seg <= 900)) return;
            const metro = /^L\d|^FM/.test(String(line || ''));
            if (!window.Capas || !window.Capas.on(metro ? 'metro' : 'bus')) return;
            salida.push({ clave: '', matricula: false, horario: true,
                red: 'tmb', modo: metro ? 'metro' : 'bus', linea: line || '',
                destino: dest || '', cod: s.id, seg, at: Date.now() + seg * 1000 });
        };
        // Vía app.js si contesta; horizonte corto: con 30 min casi todo
        // caía en avance() como «aún no ha salido» y la garantía no pintaba.
        if (typeof tmbSchedArrivals === 'function') {
            const res = await Promise.all(sondas.map(s =>
                conTimeout(tmbSchedArrivals({ code: s.id.replace(/^m/, ''), type: s.id.startsWith('m') ? 'metro' : 'bus',
                    lat: s.lat, lon: s.lon }, 15), ESPERA_CARGA).catch(() => [])));
            res.forEach((deps, i) => (deps || []).slice(0, 8).forEach(d =>
                mete(sondas[i], d.line, d.dest, d.arriveAt ? (d.arriveAt - Date.now()) / 1000 : (d.mins || 0) * 60)));
        }
        if (salida.length) { motivo('horario compilado'); return; }
        // Directo a los shards compilados del repo, sin localStorage ni
        // ensure*: es la garantía sí-o-sí en Barcelona.
        const shards = [...new Set(sondas.map(s => s.shard).filter(Boolean))];
        const datos = new Map();
        await Promise.all(shards.map(async name => {
            try {
                const r = await fetchConTimeout('./tmb-sched/' + name + '.json', ESPERA_CARGA);
                if (r.ok) datos.set(name, await r.json());
            } catch { /* diagnóstico abajo */ }
        }));
        const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
        const key = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
        const hoy = new Date(now); hoy.setHours(0, 0, 0, 0);
        const ayer = new Date(hoy.getTime() - 864e5);
        for (const s of sondas) {
            const data = datos.get(s.shard);
            const groups = data && data.stops && data.stops[s.id];
            if (!groups) continue;
            const dias = [{ start: hoy, off: 0, active: new Set((data.dates || {})[key(hoy)] || []) },
                          { start: ayer, off: 1440, active: new Set((data.dates || {})[key(ayer)] || []) }];
            for (const [li, hi, svc, mins] of groups) {
                for (const dia of dias) {
                    if (!dia.active.has(svc)) continue;
                    for (const m of (mins || []).filter(m => m - dia.off >= nowMin - 1 && m - dia.off <= nowMin + 15).slice(0, 2)) {
                        const line = (data.lines || [])[li] || [];
                        mete(s, line[0], (data.heads || [])[hi] || '', (dia.start.getTime() + m * 60000 - Date.now()) / 1000);
                    }
                }
            }
        }
        motivo(salida.length ? 'horario compilado' : 'horario compilado vacío');
    }

    let seqAuto = 1;
    let generacionRefresco = 0;
    function vehiculosVisibles() {
        let n = marcadoresVisibles().length;
        if (window.Vehiculos && window.Vehiculos.marcadoresVisibles)
            n += window.Vehiculos.marcadoresVisibles().length;
        return n;
    }
    async function resuelveIdentidades(crudos) {
        const candidatos = [];
        for (const v of crudos) {
            const tabla = TABLA[v.red];
            if (!tabla || !tabla.rec) continue;
            const r = recorrido(v.red, v.linea, v.destino, v.cod);
            if (!r) continue;
            const k = r.stops.indexOf(v.cod);
            const u = avance(r, k, v.seg / 60);
            if (u == null) continue;   // aún no ha salido de cabecera
            const salida0 = (v.at / 60000) - ((r.acum && r.acum[k]) || 0);
            candidatos.push({ v, r, tabla, u, salida0 });
        }

        candidatos.sort((a, b) => a.v.seg - b.v.seg);

        // 1. Deduplicar dentro de la misma vuelta: sin matrícula (como en AMB
        // L80), cinco paradas seguidas ven el MISMO autobús con ligeras
        // diferencias entre el horario GTFS y el tráfico real del día.
        const unicos = [];
        let vistosDedup = 0;
        for (const c of candidatos) {
            // Ceder el hilo: puntoDe proyecta contra la geometría y en
            // navegador real este bucle síncrono ahogaba el reloj del
            // indicador y el plazo duro (parecía colgado sin segundos).
            if (++vistosDedup % 20 === 0) await new Promise(res => setTimeout(res, 0));
            if (c.v.matricula && c.v.clave) {
                if (unicos.some(x => x.v.clave === c.v.clave)) continue;
                unicos.push(c);
                continue;
            }
            const pC = puntoDe(c.tabla.par, c.r, c.u, c.v.linea, c.v.modo);
            c.posPrelim = pC;
            // Mismo vehículo visto desde varias sondas: su posición estimada
            // y su salida reconstruida tienen que coincidir a la vez. Antes
            // bastaba una de las dos con márgenes anchos y, en frecuencias
            // menores de ~4 min, el bus siguiente se fusionaba con el anterior.
            const dup = unicos.find(x => {
                if (x.v.matricula || x.v.red !== c.v.red || x.v.linea !== c.v.linea || x.r !== c.r) return false;
                const dU = Math.abs(x.u - c.u);
                const dSalida = Math.abs(x.salida0 - c.salida0);
                if (dU <= 1.8 && dSalida <= 2.4) return true;
                if (dSalida <= 2.4 && x.posPrelim && pC && distCoords(x.posPrelim, pC) <= 450) return true;
                return false;
            });
            if (!dup) unicos.push(c);
        }

        // 2. Emparejar con vehículos vivos por continuidad física en la ruta.
        // Asignación global por coste, no voraz: se generan todos los pares
        // candidato↔vivo plausibles, se ordenan por coste y se asigna sin
        // repetir. Antes el primer candidato podía robar la identidad de
        // otro y el segundo nacía como vehículo nuevo (clon).
        const usados = new Set();
        const ahora = Date.now();
        const pares = [];
        for (const c of unicos) {
            if (c.v.matricula && c.v.clave) { usados.add(c.v.clave); continue; }
            vivos.forEach((ya, clave) => {
                if (!ya.datos || ya.datos.red !== c.v.red || ya.datos.linea !== c.v.linea) return;
                if (ya.r !== c.r || ya.u == null) return;
                const uEsp = conElReloj(c.r, ya.u, ahora - (ya.uSello || ahora));
                const diff = c.u - uEsp;
                const cercaGeo = c.posPrelim && ya.a && distCoords(c.posPrelim, ya.a) <= 700;
                const enRango = diff >= -1.8 && diff <= 3.5;
                if (!enRango && !cercaGeo) return;
                // La cercanía geográfica sola no basta: penaliza el coste.
                pares.push({ c, clave, coste: Math.abs(diff) + (enRango ? 0 : 2) });
            });
        }
        pares.sort((a, b) => a.coste - b.coste);
        const asignados = new Set();
        for (const par of pares) {
            if (asignados.has(par.c) || usados.has(par.clave)) continue;
            par.c.v.clave = par.clave;
            asignados.add(par.c);
            usados.add(par.clave);
        }
        for (const c of unicos) {
            if (c.v.clave) continue;
            c.v.clave = `${c.v.red}:${c.v.linea}:${Math.round(c.salida0 * 2)}:${seqAuto++}`;
            usados.add(c.v.clave);
        }
        return unicos;
    }

    async function refresca(motivo) {
        const m = elMapa();
        if (!m) return;
        // BUCLE v168: 'redlista' (geometría bus que falla → 'bus-error' →
        // refresca → cargaBus reintenta → falla → 'redlista'…) y cualquier
        // redlista/move durante el ciclo ponían `pendiente` y al acabar se
        // relanzaba otro ciclo al instante: el indicador nunca llegaba a
        // enseñar el contador ni los segundos, siempre «Arribades…».
        // Ahora solo el usuario (mover el mapa, cambiar capas) encola otro
        // ciclo; redlista/reloj durante un ciclo se ignoran, y tras cerrar
        // el contador se deja ver unos segundos antes de buscar otra vez.
        const delUsuario = motivo === 'mapa' || motivo === 'capas';
        if (pidiendo) { if (delUsuario) pendiente = true; return; }
        if (!delUsuario && Date.now() - estadoVivo.finEn < 3000) return;
        // redlista puede llegar en ráfaga (cada fuente de la red avisa):
        // un solo refresco por geometría nueva cada 15 s, no una cadena.
        if (motivo === 'red') {
            if (Date.now() - estadoVivo.finEn < 10000) return;
            if (Date.now() - (estadoVivo.ultimaRed || 0) < 15000) return;
            estadoVivo.ultimaRed = Date.now();
        }
        if (m.getZoom() < ZOOM_MIN) { pendiente = false; limpia(); return; }
        pidiendo = true;
        estadoVivo.fallos = 0; estadoVivo.motivos.clear(); estadoVivo.horario = 0; estadoVivo.inicio = Date.now();
        muestraEstado('Geometría de líneas');
        const gen = ++generacionRefresco;
        // Vigilante independiente del trabajo: pase lo que pase con las
        // promesas de dentro, a los PLAZO_TOTAL el indicador cierra con
        // el contador real de vehículos visibles o error honesto.
        clearTimeout(estadoVivo.vigilante);
        estadoVivo.vigilante = setTimeout(() => {
            if (gen !== generacionRefresco || !pidiendo) return;
            generacionRefresco++;
            estadoVivo.fallos++;
            pidiendo = false;
            finEstado(vehiculosVisibles());
            if (pendiente) { pendiente = false; if (!document.hidden) refresca('mapa'); }
        }, PLAZO_TOTAL);
        const trabajo = (async () => { try {
            if (!(await cargaHorario())) { if (gen === generacionRefresco) { estadoVivo.fallos++; finEstado(vehiculosVisibles()); } return; } // horarios caídos: el contador manda si hay trenes GPS
            if (gen !== generacionRefresco) return; // plazo vencido: no pintar tarde
            muestraEstado('Llegadas en directo');
            const b = m.getBounds().pad(0.25);
            const crudos = [];
            await Promise.all([deMetro(b, crudos), deBus(b, crudos), deAmb(b, crudos)]);
            if (gen !== generacionRefresco) return;

            let unicos = await resuelveIdentidades(crudos);
            if (gen !== generacionRefresco) return;
            if (!unicos.length) {
                const deHor = [];
                await deHorario(b, deHor).catch(() => {});
                if (gen !== generacionRefresco) return;
                unicos = await resuelveIdentidades(deHor);
                estadoVivo.horario = unicos.length;
            }
            const vistos = new Set();

            muestraEstado('Pintando vehículos');
            let pintados = 0;
            for (const { v, r, tabla, u: uCrudo } of unicos) {
                // Ceder el hilo cada pocos vehículos: el cálculo síncrono
                // bloqueaba segundos y ni el reloj del indicador ni el
                // plazo duro podían dispararse (parecía colgado).
                if (++pintados % 12 === 0) {
                    await new Promise(res => setTimeout(res, 0));
                    if (gen !== generacionRefresco) return;
                }
                let u = uCrudo;
                const ya = vivos.get(v.clave);
                const mismaRuta = ya && ya.r === r && ya.u != null;
                if (mismaRuta) {
                    const uReloj = conElReloj(r, ya.u, Date.now() - (ya.uSello || Date.now()));
                    if (u < uReloj && (uReloj - u) <= 1.4) u = uReloj;
                }
                v.u = u;

                const pos = puntoDe(tabla.par, r, u, v.linea, v.modo);
                if (!pos) continue;
                v.pos = pegaAlTrazado(pos, v.linea, v.modo) || pos;
                v.faltan = v.seg / 60;

                const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
                const resto = 1 - Math.max(0, Math.min(1, u - j));
                v.siguiente = (tabla.par.get(r.stops[j + 1]) || ['?'])[0];
                v.faltanSig = resto * Math.max(0.4, r.times[j] || 1);
                v.origen = (tabla.par.get(r.stops[0]) || [''])[0];
                const proximas = [];
                let acum = v.faltanSig;
                for (let k = j + 1; k < r.stops.length && proximas.length < 3; k++) {
                    const par = tabla.par.get(r.stops[k]);
                    if (par) proximas.push({ nom: par[0], min: acum });
                    acum += Math.max(0.4, r.times[k] || 1);
                }
                v.proximas = proximas;
                v.parado = v.faltanSig * 60 <= 20;
                if (v.parado) {
                    const par = tabla.par.get(r.stops[Math.min(r.stops.length - 1, j + 1)]);
                    v.enParada = (par || [v.siguiente])[0];
                    if (par) v.pos = pegaAlTrazado([par[1], par[2]], v.linea, v.modo) || v.pos;
                }
                vistos.add(v.clave);
                coloca(v, r);
            }
            barre(vistos, unicos);
            destaca();
            aplicaCapas();
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
            // Contador real: vehículos visibles tras aplicar capas, no
            // candidatos ni paradas. Si hay pastillas, el número cuadra.
            if (gen === generacionRefresco) finEstado(vehiculosVisibles());
        } catch (e) {
            // Un error pintando no puede dejar el indicador colgado para
            // siempre (antes no había catch: finEstado nunca se llamaba).
            if (gen === generacionRefresco) { estadoVivo.fallos++; finEstado(vehiculosVisibles()); }
        } })();
        try {
            await conTimeout(trabajo, PLAZO_TOTAL);
        } catch {
            // Plazo duro: se invalida el trabajo tardío y se dice la verdad.
            if (gen === generacionRefresco) {
                generacionRefresco++;
                estadoVivo.fallos++;
                finEstado(vehiculosVisibles());
            }
        } finally {
            if (gen === generacionRefresco) clearTimeout(estadoVivo.vigilante);
            pidiendo = false;
            if (pendiente) { pendiente = false; if (!document.hidden) refresca('mapa'); }
        }
    }

    function limpia() {
        if (!capa) return;
        vivos.forEach(x => capa.removeLayer(x.marker));
        vivos.clear();
    }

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
        if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
    }

    function marcadoresVisibles() {
        const out = [];
        vivos.forEach((x, clave) => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el || el.style.display === 'none') return;
            out.push({ clave: 'e:' + clave, marker: x.marker, el });
        });
        return out;
    }

    function enciende() {
        if (encendido) return;
        const m = elMapa();
        if (!m) return;
        encendido = true;
        refresca('mapa');
        reloj = setInterval(() => refresca('reloj'), REFRESCO);
        let espera = null;
        m.on('moveend zoomend', () => {
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            clearTimeout(espera); espera = setTimeout(() => refresca('mapa'), 250); // la zona visible manda
        });
        window.addEventListener('capaschange', () => { aplicaCapas(); arrancaDesliza(); refresca('capas'); });
        // Geometría nueva de la red: fuera cachés de trazado y a recolocar.
        // 'bus-error' NO: reintentar desde aquí era el bucle que dejaba el
        // indicador en «Arribades…» para siempre (v168).
        window.addEventListener('redlista', e => {
            generacionRed++;
            if (e && e.detail === 'bus-error') return;
            refresca('red');
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                clearInterval(reloj); reloj = null;
                if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
            } else {
                if (!reloj) { refresca('mapa'); reloj = setInterval(() => refresca('reloj'), REFRESCO); }
                arrancaDesliza();
            }
        });
    }

    function apaga() {
        encendido = false;
        pendiente = false;
        clearInterval(reloj); reloj = null;
        if (cuadro) { cancelAnimationFrame(cuadro); cuadro = null; }
        limpia();
    }

    window.Estimados = {
        refresca, apaga, aplicaCapas, destaca, marcadoresVisibles,
        get cuantos() { return vivos.size; }
    };

    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 500);
})();
