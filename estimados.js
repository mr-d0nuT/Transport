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
    const ZOOM_MIN = 13;      // más lejos no se distingue una parada de otra
    const SONDAS_METRO = 5;
    const SONDAS_BUS = 5;
    const SONDAS_AMB = 5;
    const CADUCA = 65000;     // 1 vuelta de margen si una petición falla, sin acumular fantasmas
    const SALTO = 260;

    const elMapa = () => window.map || (typeof map !== 'undefined' ? map : null);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const normTxt = s => String(s || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

    let capa = null, reloj = null, cuadro = null, pidiendo = false, encendido = false;
    let ultimoReparto = 0;
    const vivos = new Map();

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
        return { rec, lista, par: new Map(par.map(x => [x[0], [x[1], x[2], x[3]]])) };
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

    // Empareja línea + destino ignorando mayúsculas/acentos ("CANYELLES" vs
    // "Canyelles", "Passeig Marítim" vs "Pg. Marítim") para no elegir jamás el
    // recorrido en sentido contrario.
    function recorrido(red, linea, destino, codigo) {
        const T = TABLA[red];
        if (!T || !T.rec) return null;
        const exacto = T.rec.get(linea + '|' + destino);
        if (exacto && exacto.stops.indexOf(codigo) > 0) return exacto;

        const linUp = String(linea || '').toUpperCase();
        const dNorm = normTxt(destino);
        const cands = (T.lista || []).filter(r => r.lineaUp === linUp && r.stops.indexOf(codigo) > 0);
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
                if (palabras.some(w => r.destNorm.includes(w) || ultNorm.includes(w))) return r;
            }
        }
        return cands[0];
    }

    // Posición u (en paradas, fracción = fracción de TIEMPO del tramo)
    // retrocediendo `faltan` minutos desde la parada sonda k. v192:
    // - faltan negativo (la API dice que ya pasó la sonda, seg<0): se
    //   avanza más allá de k por los tramos siguientes; antes se quedaba
    //   pegado a la sonda como «parado» hasta el siguiente refresco.
    // - si aún no ha salido del origen (faltan > tiempo origen->sonda)
    //   devuelve -1: no se pinta un vehículo que no ha salido.
    function avance(r, k, faltan) {
        if (faltan < 0) {
            let sobra = -faltan, j = k;
            while (j < r.stops.length - 1) {
                const tramo = Math.max(0.4, r.times[j] || 1);
                if (sobra <= tramo) return j + sobra / tramo;
                sobra -= tramo; j++;
            }
            return r.stops.length - 1;
        }
        let j = k;
        while (j > 0) {
            const tramo = Math.max(0.4, r.times[j - 1] || 1);
            if (faltan <= tramo) return (j - 1) + Math.max(0, Math.min(1, 1 - faltan / tramo));
            faltan -= tramo;
            j--;
        }
        return faltan > 0.01 ? -1 : 0;
    }

    // v192: avanzar u con el reloj a ritmo de horario, cruzando paradas.
    // La parada en estación ya vive dentro del tiempo del tramo
    // (fraccionArco deja el arco a 0 al principio), así que u puede
    // cruzar el entero: el icono llega, espera y sale sin saltos. Antes
    // se frenaba 25 s antes de la siguiente parada y nunca llegaba: la
    // ficha decía «parado» con el icono aún antes de la parada.
    function conElReloj(r, u0, ms) {
        if (!(ms > 0) || u0 < 0) return u0;
        let quedan = ms / 60000, u = u0;
        while (quedan > 0 && u < r.stops.length - 1) {
            const j = Math.min(r.stops.length - 2, Math.floor(u));
            const tramo = Math.max(0.4, r.times[j] || 1);
            const coste = (j + 1 - u) * tramo;
            if (quedan < coste) return u + quedan / tramo;
            quedan -= coste;
            u = j + 1;
        }
        return Math.min(u, r.stops.length - 1);
    }

    // --- coherencia del estimado (v179) -------------------------------------
    // El tiempo entre paradas no es todo rodadura: hay parada en la estación
    // de salida, aceleración y frenada. La fracción de TIEMPO del tramo (f,
    // que sale de retroceder los segundos que faltan) se convierte a fracción
    // de ARCO (g) con ~18 s de parada al principio y perfil suave: velocidad
    // cero al salir y al llegar, máxima ~1,8x la media en mitad del tramo.
    // Monótona y continua en las paradas: ni saltos ni flotar.
    function fraccionArco(f, tramoMin, modo) {
        f = Math.max(0, Math.min(1, f));
        const tramo = Math.max(0.4, tramoMin || 1);
        // v192: parada según modo (metro ~24 s de puertas, bus ~15 s);
        // sin modo, 18 s. Tope 30% del tramo para tramos muy cortos.
        const paradaSeg = modo === 'metro' ? 24 : (modo ? 15 : 18);
        const parada = Math.min(0.3, (paradaSeg / 60) / tramo);
        if (f <= parada) return 0;
        const x = (f - parada) / (1 - parada);
        return x * x * (3 - 2 * x);
    }

    // Minutos de horario entre dos posiciones u del recorrido.
    function minutosEntre(r, u0, u1) {
        if (!(u1 > u0)) return 0;
        let min = 0, u = u0;
        while (u < u1) {
            const j = Math.min(r.stops.length - 2, Math.floor(u));
            const tramo = Math.max(0.4, r.times[j] || 1);
            const hasta = Math.min(u1, j + 1);
            min += (hasta - u) * tramo;
            u = hasta;
            if (j >= r.stops.length - 2 && u < u1) { min += (u1 - u) * tramo; break; }
        }
        return min;
    }

    // Posición u al cabo de la fracción k del deslizamiento, avanzando a
    // ritmo de horario constante: en un tramo largo va más despacio (en
    // paradas/s) que en uno corto, como el vehículo real. Antes u avanzaba
    // lineal y la velocidad saltaba al cambiar de tramo.
    function uEnInstante(r, u0, u1, k) {
        if (!(u1 > u0) || !(k > 0)) return u0;
        if (k >= 1) return u1;
        let quedan = minutosEntre(r, u0, u1) * k;
        let u = u0;
        while (u < u1 && quedan > 0) {
            const j = Math.min(r.stops.length - 2, Math.floor(u));
            const tramo = Math.max(0.4, r.times[j] || 1);
            const hasta = Math.min(u1, j + 1);
            const coste = (hasta - u) * tramo;
            if (quedan < coste) return u + quedan / tramo;
            quedan -= coste;
            u = hasta;
            if (j >= r.stops.length - 2 && u < u1) return u + quedan / tramo;
        }
        return u;
    }

    // --- reconstrucción continua del trazado de cada línea ------------------
    const TRAZO = new Map();
    const CAMINO_PAR = new Map();
    let trazoSello = -1;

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
        return { pts, acum, largo: acum[acum.length - 1] };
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
        const red = window.Red && window.Red.capa;
        if (!red || !red.getLayers) return null;
        const n = red.getLayers().length;
        if (n !== trazoSello) { TRAZO.clear(); CAMINO_PAR.clear(); trazoSello = n; }
        const nom = String(linea || '').toUpperCase();
        const llave = (modo || '') + ':' + nom;
        if (TRAZO.has(llave)) return TRAZO.get(llave);
        const crudos = [];
        red.eachLayer(l => {
            if (l._nombre !== nom || !l.getLatLngs) return;
            if (modo && l._modo && l._modo !== modo) return;
            const pts = l.getLatLngs();
            if (!Array.isArray(pts) || pts.length < 2 || typeof pts[0].lat !== 'number') return;
            if (crudos.some(t => t.length === pts.length
                && t[0].lat === pts[0].lat && t[0].lng === pts[0].lng)) return;
            crudos.push(pts);
        });
        const trozos = crudos.length ? coseTrozos(crudos) : null;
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
        return enMetro(cam, cam.largo * Math.max(0, Math.min(1, f)));
    }

    function puntoDe(PARADA, r, u, linea, modo) {
        const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
        const f = Math.max(0, Math.min(1, u - j));
        const a = PARADA.get(r.stops[j]), b = PARADA.get(r.stops[j + 1]);
        if (!a) return null;
        if (!b) return [a[1], a[2]];
        // fracción de arco con parada/aceleración/frenada, no fracción cruda
        const g = fraccionArco(f, r.times[j], modo);
        const via = porLaVia(linea, modo, a, b, g);
        if (via) return via;
        const recto = [a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g];
        const trozos = trazosDe(linea, modo);
        if (trozos) {
            let mejor = null;
            for (const tr of trozos) {
                const pr = proyecta(tr, recto[0], recto[1]);
                if (!mejor || pr.d < mejor.d) mejor = { tr, s: pr.s, d: pr.d };
            }
            if (mejor && mejor.d <= 450) return enMetro(mejor.tr, mejor.s);
            // Si el punto recto cae en mitad de un parque lejos de la línea,
            // preferimos la parada anterior/siguiente antes que cruzar el campo.
            const cerca = f < 0.5 ? a : b;
            return pegaAlTrazado([cerca[1], cerca[2]], linea, modo);
        }
        return recto;
    }

    function pegaAlTrazado(p, linea, modo) {
        const red = window.Red && window.Red.capa;
        if (!red) return p;
        const nom = String(linea || '').toUpperCase();
        let mejor = null, mejorD = Infinity;
        const cos = Math.cos(p[0] * Math.PI / 180);
        red.eachLayer(l => {
            if (l._nombre !== nom || !l.getLatLngs) return;
            if (modo && l._modo && l._modo !== modo) return;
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
                     <b class="veh-l">${esc(v.linea)}</b>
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

    // La ficha (v184): mismo diseño que trenes GPS (fichas.js). La salida
    // de la parada anterior y la llegada a la siguiente salen del modelo
    // de tiempos entre paradas: cuenta atrás viva en minutos y segundos.
    function ficha(v) {
        const c = colorDe(v);
        const ahora = Date.now();
        const prox = (v.proximas || []).slice();
        const siguiente = v.parado && prox.length ? (prox[1] ? prox[1].nom : '') : (v.siguiente || (prox[0] && prox[0].nom) || '');
        const llegaEn = Number.isFinite(v.llegaEn) ? v.llegaEn
            : (Number.isFinite(v.faltanSig) ? ahora + v.faltanSig * 60000 : null);
        const resto = prox.slice(v.parado ? 2 : 1).map(p => ({
            nombre: p.nom,
            en: Number.isFinite(p.en) ? p.en : ahora + p.min * 60000
        }));
        const datos = {
            linea: v.linea, destino: v.destino, origen: v.origen,
            color: c, tinta: tinta(c),
            sobre: window.VehiculoSobreBlanco ? window.VehiculoSobreBlanco(c) : c,
            estadoTipo: 'estimado',
            paradoEn: v.parado ? (v.enParada || (prox[0] && prox[0].nom) || '') : '',
            paradoDesde: null,
            salioDe: !v.parado ? (v.anterior || '') : '',
            salioEn: !v.parado && Number.isFinite(v.salioEn) ? v.salioEn : null,
            salioAprox: true,
            siguiente,
            llegaEn: v.parado && prox[1] ? (Number.isFinite(prox[1].en) ? prox[1].en : ahora + prox[1].min * 60000) : llegaEn,
            proximas: resto,
            chips: [{ texto: T('posición calculada') }]
        };
        if (window.Fichas && window.Fichas.vehiculoHTML) return window.Fichas.vehiculoHTML(datos);
        return `<div class="veh-pop" style="--c:${c};--ct:${tinta(c)};--cg:${datos.sobre}">`
            + `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span></div></div>`;
    }

    // --- pintar y deslizar por la vía a velocidad uniforme ------------------
    function coloca(v, r) {
        const m = elMapa();
        if (!m || !v.pos) return;
        if (!capa) capa = L.layerGroup().addTo(m);
        const ya = vivos.get(v.clave);
        if (!ya) {
            const mk = L.marker(v.pos, { icon: icono(v), zIndexOffset: 400, riseOnHover: true })
                .bindPopup(ficha(v), { className: 'veh-popup', closeButton: false, autoPan: true, keepInView: true, autoPanPaddingTopLeft: [58, 76], autoPanPaddingBottomRight: [58, 64], maxWidth: 308, offset: [0, -4] });
            enganchaTapa(mk);
            mk.addTo(capa);
            // v192: también el recién aparecido desliza desde el primer
            // instante hacia dónde estará en 29,5 s; antes se quedaba
            // quieto una vuelta entera y luego arrancaba de golpe.
            vivos.set(v.clave, {
                marker: mk, de: v.pos, a: v.pos, uDe: v.u,
                uA: conElReloj(r, v.u, DESLIZA), uActual: v.u, r, red: v.red,
                t0: Date.now(), llegado: false, datos: v, u: v.u, uSello: Date.now()
            });
            arrancaDesliza();
            return;
        }
        const antes = ya.marker.getLatLng();
        const uAntes = ya.uActual != null ? ya.uActual : (ya.u != null ? ya.u : v.u);
        const quieto = Math.abs(antes.lat - v.pos[0]) < 1e-6 && Math.abs(antes.lng - v.pos[1]) < 1e-6;
        const eraParado = !!(ya.datos && ya.datos.parado);
        const cambiaRuta = ya.r !== r;
        const saltoBrusco = cambiaRuta
            || distCoords([antes.lat, antes.lng], v.pos) > 1600
            || Math.abs(v.u - uAntes) > 2.8;

        ya.datos = v;
        ya.r = r;
        ya.red = v.red;
        ya.u = v.u;
        ya.uSello = Date.now();
        ya.marker.setPopupContent(ficha(v));
        if (eraParado !== !!v.parado) { ya.marker.setIcon(icono(v)); tapa(ya.marker); }
        if (quieto) return;

        if (saltoBrusco) {   // v185: parado también llega deslizando, sin salto
            ya.marker.setLatLng(v.pos);
            ya.de = v.pos; ya.a = v.pos;
            ya.uDe = v.u; ya.uA = v.u; ya.uActual = v.u;
            ya.t0 = 0; ya.llegado = true;
            return;
        }
        ya.de = [antes.lat, antes.lng];
        ya.a = v.pos;
        ya.uDe = uAntes;
        // v192: el destino del deslizamiento es dónde estará al acabar
        // la ventana (29,5 s), no dónde está ahora. Antes el icono
        // perseguía siempre la posición de hace ~30 s: retraso perpetuo
        // y ficha (cuenta atrás en vivo) por delante del icono.
        ya.uA = Math.max(uAntes, conElReloj(r, v.u, DESLIZA));
        ya.t0 = Date.now();
        ya.llegado = false;
        arrancaDesliza();
    }

    function arrancaDesliza() {
        if (!encendido || cuadro || document.hidden || !vivos.size) return;
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) return;
        cuadro = requestAnimationFrame(desliza);
    }

    function desliza() {
        cuadro = null;
        if (!encendido || document.hidden) return;
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) return;
        const ahora = Date.now();
        let moviendo = false;
        vivos.forEach(x => {
            if (x.llegado) return;
            if (window.Capas && !window.Capas.on(x.datos.modo)) return;
            const k = Math.min(1, (ahora - x.t0) / DESLIZA);
            let pos = null;
            const tabla = TABLA[x.red];
            if (tabla && tabla.par && x.r && x.uDe != null && x.uA != null && x.uA >= x.uDe) {
                const uAct = uEnInstante(x.r, x.uDe, x.uA, k);
                x.uActual = uAct;
                const p = puntoDe(tabla.par, x.r, uAct, x.datos.linea, x.datos.modo);
                if (p) pos = pegaAlTrazado(p, x.datos.linea, x.datos.modo);
            }
            if (!pos) {
                pos = [
                    x.de[0] + (x.a[0] - x.de[0]) * k,
                    x.de[1] + (x.a[1] - x.de[1]) * k
                ];
            }
            x.marker.setLatLng(pos);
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
            if (vistos.has(clave)) { x.visto = ahora; return; }
            if (!x.visto) x.visto = ahora;
            if (x.marker.isPopupOpen && x.marker.isPopupOpen()) { x.visto = ahora; return; }
            // v185: nunca borrar al instante por «sustituido». Al cambiar
            // las sondas con el zoom, un fresco cercano de la misma línea
            // podía ser OTRO de los tres vehículos juntos y este desaparecía
            // en pantalla. Solo caduca por edad sin noticias.
            if (ahora - x.visto > CADUCA) {
                if (capa) capa.removeLayer(x.marker);
                vivos.delete(clave);
            }
        });
    }

    // v185: sondas estables entre zooms. Antes se repartían por los
    // bordes del encuadre (farthest-point): al hacer zoom cambiaban las
    // paradas preguntadas, cambiaban las estimaciones y un vehículo de
    // tres juntos desaparecía o se movía muchos metros. Ahora se eligen
    // desde el centro hacia fuera, separadas, con desempate determinista:
    // al acercar sobre el mismo centro las primeras sondas son las mismas.
    function reparte(lista, cuantas, b) {
        if (lista.length <= cuantas) return lista.slice();
        const centro = b.getCenter();
        const orden = lista.slice().sort((p, q) => {
            const dp = Math.hypot(p.lat - centro.lat, (p.lon - centro.lng) * 0.75);
            const dq = Math.hypot(q.lat - centro.lat, (q.lon - centro.lng) * 0.75);
            if (Math.abs(dp - dq) > 1e-9) return dp - dq;
            if ((q.peso || 0) !== (p.peso || 0)) return (q.peso || 0) - (p.peso || 0);
            return String(p.id).localeCompare(String(q.id));
        });
        const elegidas = [];
        for (const c of orden) {
            if (elegidas.length >= cuantas) break;
            const separada = elegidas.every(e =>
                Math.hypot(c.lat - e.lat, (c.lon - e.lon) * 0.75) * 111320 >= 1100);
            if (separada) elegidas.push(c);
        }
        for (const c of orden) {
            if (elegidas.length >= cuantas) break;
            if (!elegidas.includes(c)) elegidas.push(c);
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
        if (typeof TMB_AUTH === 'undefined') return;
        if (window.Red && typeof window.Red.cargaBus === 'function') {
            await window.Red.cargaBus().catch(() => 0);
        }
        const todas = TABLA.tmb.par && typeof ensureTmbStops === 'function'
            ? await ensureTmbStops().catch(() => []) : [];
        const dentro = [];
        for (const x of todas) {
            if (String(x[0]).startsWith('m')) continue;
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

    // v185: mismo vehículo visto desde varias sondas = misma salida
    // estimada (salida0) y posición casi igual. Antes bastaban 3,2
    // paradas o 1.150 m para fusionar: tres vehículos juntos de la misma
    // línea se convertían en uno o dos al cambiar de sondas con el zoom.
    function esDuplicado(x, c) {
        if (x.v.matricula || c.v.matricula) return false;
        if (x.v.red !== c.v.red || x.v.linea !== c.v.linea || x.r !== c.r) return false;
        const dSalida = Math.abs(x.salida0 - c.salida0);
        const dU = Math.abs(x.u - c.u);
        const dGeo = (x.posPrelim && c.posPrelim) ? distCoords(x.posPrelim, c.posPrelim) : Infinity;
        return dSalida <= 1.2 && dU <= 1.1
            || dU <= 0.45 && dGeo <= 320 && dSalida <= 2.2;
    }
    // Identidad determinista sin matrícula: red+línea+destino+salida
    // estimada redondeada. La misma estimación desde otra sonda da la
    // misma clave; ya no depende de un contador de sesión (seqAuto).
    function claveEstable(c, rango) {
        return `${c.v.red}:${c.v.linea}:${normTxt(c.v.destino)}:${Math.round(c.salida0)}${rango ? '#' + rango : ''}`;
    }
    // Corrección máxima por refresco: una estimación nueva desde otra
    // sonda no teletransporta el icono muchos metros; converge suave.
    function limitaCorreccion(u, uReloj) {
        const MAX = 0.45;   // paradas por vuelta
        if (u > uReloj + MAX) return uReloj + MAX;
        if (u < uReloj - MAX) return uReloj - MAX;
        return u;
    }

    function resuelveIdentidades(crudos) {
        const candidatos = [];
        for (const v of crudos) {
            const tabla = TABLA[v.red];
            if (!tabla || !tabla.rec) continue;
            const r = recorrido(v.red, v.linea, v.destino, v.cod);
            if (!r) continue;
            const k = r.stops.indexOf(v.cod);
            const u = avance(r, k, v.seg / 60);
            if (u < 0) continue;   // v192: aún no ha salido del origen
            const salida0 = (v.at / 60000) - ((r.acum && r.acum[k]) || 0);
            candidatos.push({ v, r, tabla, u, salida0, k });
        }

        candidatos.sort((a, b) => a.v.seg - b.v.seg);

        // 1. Deduplicar dentro de la misma vuelta: sin matrícula (como en AMB
        // L80), cinco paradas seguidas ven el MISMO autobús con ligeras
        // diferencias entre el horario GTFS y el tráfico real del día.
        const unicos = [];
        for (const c of candidatos) {
            if (c.v.matricula && c.v.clave) {
                if (unicos.some(x => x.v.clave === c.v.clave)) continue;
                unicos.push(c);
                continue;
            }
            const pC = puntoDe(c.tabla.par, c.r, c.u, c.v.linea, c.v.modo);
            c.posPrelim = pC;
            const dup = unicos.find(x => esDuplicado(x, c));
            if (!dup) unicos.push(c);
        }

        // 2. Emparejar con vehículos vivos por continuidad física, con
        // asignación global (menor diferencia primero): un vivo no se lo
        // queda el primer candidato que pase si otro está más cerca.
        const usados = new Set();
        const ahora = Date.now();
        const pares = [];
        unicos.forEach((c, ci) => {
            if (c.v.matricula && c.v.clave) { usados.add(c.v.clave); return; }
            vivos.forEach((ya, clave) => {
                if (!ya.datos || ya.datos.red !== c.v.red || ya.datos.linea !== c.v.linea) return;
                if (ya.r !== c.r || ya.u == null) return;
                const uEsp = conElReloj(c.r, ya.u, ahora - (ya.uSello || ahora));
                const diff = c.u - uEsp;
                if (diff < -1.2 || diff > 2.2) return;
                pares.push({ ci, clave, coste: Math.abs(diff) });
            });
        });
        pares.sort((a, b) => a.coste - b.coste);
        const asignado = new Set();
        for (const par of pares) {
            if (asignado.has(par.ci) || usados.has(par.clave)) continue;
            asignado.add(par.ci);
            usados.add(par.clave);
            unicos[par.ci].v.clave = par.clave;
        }
        const rangos = new Map();
        unicos.forEach((c, ci) => {
            if (c.v.clave) return;
            let clave = claveEstable(c, 0);
            if (usados.has(clave)) {
                const n = (rangos.get(clave) || 1) + 1;
                rangos.set(clave, n);
                clave = claveEstable(c, n);
            }
            c.v.clave = clave;
            usados.add(clave);
        });
        return unicos;
    }

    async function refresca() {
        const m = elMapa();
        if (!m || pidiendo) return;
        // v191 «solo paradas»: ni sondas ni borrado; ocultos y al volver
        // capaschange refresca con la misma identidad.
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) { aplicaCapas(); return; }
        if (m.getZoom() < ZOOM_MIN) { limpia(); return; }
        if (!(await cargaHorario())) return;
        pidiendo = true;
        try {
            const b = m.getBounds().pad(0.25);
            const crudos = [];
            await Promise.all([deMetro(b, crudos), deBus(b, crudos), deAmb(b, crudos)]);

            const unicos = resuelveIdentidades(crudos);
            const vistos = new Set();

            unicos.forEach(({ v, r, tabla, u: uCrudo, k }) => {
                let u = uCrudo;
                const ya = vivos.get(v.clave);
                const mismaRuta = ya && ya.r === r && ya.u != null;
                if (mismaRuta) {
                    const uReloj = conElReloj(r, ya.u, Date.now() - (ya.uSello || Date.now()));
                    u = limitaCorreccion(u, uReloj);
                    // v192: si la estimación nueva va por detrás (retraso
                    // creciente), el icono se queda quieto esperando a que
                    // la estimación le alcance: ni marcha atrás ni seguir
                    // avanzando de mentira por delante de la ficha.
                    const uVista = ya.uActual != null ? ya.uActual : uReloj;
                    if (u < uVista) u = uVista;
                }
                v.u = u;

                const pos = puntoDe(tabla.par, r, u, v.linea, v.modo);
                if (!pos) return;
                v.pos = pegaAlTrazado(pos, v.linea, v.modo);
                v.faltan = v.seg / 60;

                const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
                v.siguiente = (tabla.par.get(r.stops[j + 1]) || ['?'])[0];
                v.origen = (tabla.par.get(r.stops[0]) || [''])[0];
                // v192: instantes de la ficha anclados a la hora de la
                // API en la sonda (v.at), no a la u corregida/limitada:
                // llegada a la siguiente = at menos el horario entre
                // ella y la sonda; salida de la anterior, un tramo antes.
                // Cuenta atrás, icono y tiempos a/desde paradas cuentan
                // la misma historia.
                const ahoraMs = Date.now();
                const tramoJ = Math.max(0.4, r.times[j] || 1);
                v.llegaEn = Number.isFinite(v.at)
                    ? v.at - minutosEntre(r, j + 1, k) * 60000
                    : ahoraMs + (1 - Math.max(0, Math.min(1, u - j))) * tramoJ * 60000;
                v.faltanSig = Math.max(0, (v.llegaEn - ahoraMs) / 60000);
                v.anterior = (tabla.par.get(r.stops[j]) || [''])[0];
                v.salioEn = v.llegaEn - tramoJ * 60000;
                const proximas = [];
                let acumMin = v.faltanSig;
                for (let m = j + 1; m < r.stops.length && proximas.length < 4; m++) {
                    const par = tabla.par.get(r.stops[m]);
                    if (par) proximas.push({ nom: par[0], min: acumMin, en: ahoraMs + acumMin * 60000 });
                    acumMin += Math.max(0.4, r.times[m] || 1);
                }
                v.proximas = proximas;
                // v188: aturat solo al llegar. v192: y u queda exactamente
                // en la parada, para que icono, deslizamiento y ficha
                // digan lo mismo (antes u<parada con pos pegada a ella).
                v.parado = v.faltanSig * 60 <= 3 && u >= j + 0.85;
                if (v.parado) {
                    v.u = j + 1;
                    const par = tabla.par.get(r.stops[Math.min(r.stops.length - 1, j + 1)]);
                    v.enParada = (par || [v.siguiente])[0];
                    if (par) v.pos = pegaAlTrazado([par[1], par[2]], v.linea, v.modo);
                }
                vistos.add(v.clave);
                coloca(v, r);
            });
            barre(vistos, unicos);
            destaca();
            aplicaCapas();
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
        } finally {
            pidiendo = false;
            // v173: contador simple, sin tocar el pintado original.
            try {
                let el = document.getElementById('envivo-estado');
                if (!el) { el = document.createElement('div'); el.id = 'envivo-estado'; el.setAttribute('role','status'); el.innerHTML = '<span class="ev-punto"></span><span class="ev-txt"></span>'; document.body.appendChild(el); }
                const trenes = (window.Vehiculos && window.Vehiculos.cuantos) || 0;
                const n = vivos.size + trenes;
                el.className = 'on' + (n ? ' ok' : ' mal');
                el.querySelector('.ev-txt').textContent = n ? n + ' vehicles en directe' : 'Cercant vehicles en directe…';
            } catch (e) { /* el contador nunca rompe el pintado */ }
        }
    }

    function limpia() {
        if (!capa) return;
        vivos.forEach(x => capa.removeLayer(x.marker));
        vivos.clear();
    }

    function destaca() {
        // v182: abrir una parada ya no atenúa los vehículos de otras
        // líneas. Todos opacos y legibles; solo se limpia la clase
        // heredada veh-off si un icono viejo la trajera puesta.
        vivos.forEach(x => {
            const el = x.marker.getElement && x.marker.getElement();
            if (el) el.classList.remove('veh-off');
        });
    }
    function aplicaCapas() {
        vivos.forEach(x => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el || !window.Capas) return;
            const ver = (!window.Capas.verTransportes || window.Capas.verTransportes())
                && window.Capas.on(x.datos.modo)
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
        refresca();
        reloj = setInterval(refresca, REFRESCO);
        let espera = null, ultimaZona = null;
        m.on('moveend zoomend', () => {
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            // v185: zoom-in sobre lo mismo NO re-pregunta con otras
            // sondas: los vehículos que se ven son los mismos, en el
            // mismo sitio. Solo se refresca si el encuadre sale de la
            // zona ya preguntada (zoom-out o desplazamiento grande).
            const b = m.getBounds().pad(0.25);
            if (ultimaZona && ultimaZona.contains(b.getNorthEast()) && ultimaZona.contains(b.getSouthWest())) return;
            ultimaZona = b;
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

    window.Estimados = {
        refresca, apaga, aplicaCapas, destaca, marcadoresVisibles,
        get cuantos() { return vivos.size; },
        // para tests de invariantes (distancia a la línea, velocidad)
        _test: { avance, conElReloj, fraccionArco, minutosEntre, uEnInstante, puntoDe, indexa, reparte, esDuplicado, claveEstable, limitaCorreccion, esParadoEstimado: faltanSeg => faltanSeg <= 3 }
    };

    const espera = setInterval(() => {
        if (elMapa() && window.L) { clearInterval(espera); enciende(); }
    }, 500);
})();
