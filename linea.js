/* ============================================================================
   SOBRE LA LÍNEA — la garantía de que ningún vehículo vuela fuera de su vía
   ----------------------------------------------------------------------------
   Orden de Josep: los transportes en movimiento SIEMPRE sobre su línea
   pintada, nunca saliendo volando fuera de las líneas.

   Antes había tres fugas: el GPS se pintaba crudo (con su error, el tren iba
   por encima de las casas), entre lecturas se interpolaba en recta lat/lon
   (en una curva cerrada el icono cortaba la manzana) y el estimado, si no
   encontraba trazado, caía a la recta entre paradas.

   Aquí vive la única geometría que manda: la que network.js pinta, registrada
   trozo a trozo con su carril. Todo vehículo se proyecta sobre ella, avanza
   por longitud de arco y, si la lectura queda demasiado lejos o no hay
   geometría de su línea, no se pinta fuera: no se pinta.

   Rendimiento: cada línea lleva un índice espacial por rejilla de segmentos;
   proyectar mira solo las celdas vecinas, no toda la red en cada frame. El
   deslizamiento reutiliza el camino ya calculado entre dos proyecciones.
   ========================================================================== */
(function () {
    'use strict';

    const M_POR_GRADO = 111320;
    const CELDA = 0.01;              // ~1,1 km: segmentos cortos, celdas llenas
    // Cuánto puede alejarse una lectura de la vía y seguir siendo ese tren:
    // el error GPS urbano ronda 10-50 m y la geometría compilada puede ir por
    // el eje de una estación ancha; 250 m cubre eso sin aceptar un tren que
    // en realidad va por otra línea o un dato corrupto al otro lado del río.
    const MAX_DESVIO_GPS = 250;
    // La parada compilada puede estar en la acera y el trazado por el eje de
    // la calle: para estimados el margen es mayor, pero finito.
    const MAX_DESVIO_EST = 450;

    const dist = (a, b) => {
        const cos = Math.cos(a[0] * Math.PI / 180);
        return Math.hypot(b[0] - a[0], (b[1] - a[1]) * cos) * M_POR_GRADO;
    };

    function mide(pts) {
        const acum = [0];
        for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + dist(pts[i - 1], pts[i]));
        return { pts, acum, largo: acum[acum.length - 1] };
    }

    // Punto a `s` metros del inicio de un trozo medido, con su dirección
    // (vector unitario en grados corregidos por latitud) para el carril.
    function enArco(tr, s) {
        const A = tr.acum, P = tr.pts;
        if (!(s > 0)) s = 0;
        if (s >= tr.largo) s = tr.largo;
        let lo = 1, hi = A.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (A[mid] < s) lo = mid + 1; else hi = mid; }
        const i = Math.max(1, lo);
        const a = P[i - 1], b = P[i];
        const t = (s - A[i - 1]) / Math.max(1e-9, A[i] - A[i - 1]);
        const cos = Math.cos(a[0] * Math.PI / 180);
        const dx = (b[1] - a[1]) * cos, dy = b[0] - a[0];
        const n = Math.hypot(dx, dy) || 1;
        return {
            lat: a[0] + (b[0] - a[0]) * t,
            lon: a[1] + (b[1] - a[1]) * t,
            dir: [dy / n, dx / n],   // [norte, este] unitario
            seg: i - 1
        };
    }

    // Proyección de un punto sobre un segmento, en metros.
    function proyectaSegmento(lat, lon, a, b) {
        const cos = Math.cos(lat * Math.PI / 180);
        const ax = a[1] * cos, ay = a[0], bx = b[1] * cos, by = b[0];
        const px = lon * cos, py = lat;
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
        t = Math.max(0, Math.min(1, t));
        return {
            t,
            d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * M_POR_GRADO
        };
    }

    function creaRegistro() {
        const lineas = new Map();   // "modo:NOMBRE" → { trozos, rejilla }
        let generacion = 0;

        // Clave con ÁMBITO cuando el dato lo trae (red/operador/núcleo/
        // sentido): «renfe:C1» a secas colisionaba todas las C1 de España
        // (v245) en un solo registro. Sin ámbito, la clave de siempre.
        const llave = (modo, nombre, ambito) => (modo || '') + ':'
            + (ambito ? String(ambito) + ':' : '') + String(nombre || '').toUpperCase();
        // Registros de una línea: el de su ámbito si se sabe, o todos los
        // ámbitos de ese modo+nombre (quien proyecta elige por cercanía;
        // una C1 de otra ciudad queda a cientos de km y no gana nunca).
        function registros(modo, nombre, ambito) {
            if (ambito) {
                const k = llave(modo, nombre, ambito), l = lineas.get(k);
                return l ? [[k, l]] : [];
            }
            const exacta = llave(modo, nombre), sufijo = ':' + String(nombre || '').toUpperCase();
            const out = [];
            lineas.forEach((l, k) => {
                if (k === exacta || (k.startsWith((modo || '') + ':') && k.endsWith(sufijo))) out.push([k, l]);
            });
            return out;
        }

        function registra(modo, nombre, puntos, carril, ambito) {
            if (!Array.isArray(puntos) || puntos.length < 2) return false;
            const pts = [];
            for (const p of puntos) {
                const lat = Array.isArray(p) ? p[0] : p.lat;
                const lon = Array.isArray(p) ? p[1] : (p.lng != null ? p.lng : p.lon);
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
                const u = pts[pts.length - 1];
                if (!u || Math.abs(u[0] - lat) > 1e-9 || Math.abs(u[1] - lon) > 1e-9) pts.push([lat, lon]);
            }
            if (pts.length < 2) return false;
            const k = llave(modo, nombre, ambito);
            let lin = lineas.get(k);
            if (!lin) { lin = { trozos: [], rejilla: new Map(), vistos: new Set() }; lineas.set(k, lin); }
            // network.js pinta filo + vía con la misma geometría: registrar
            // dos veces el mismo trozo duplicaría el índice sin aportar nada.
            const firma = pts.length + ':' + pts[0] + ':' + pts[pts.length - 1]
                + ':' + pts[Math.floor(pts.length / 2)] + ':' + (carril || 0);
            if (lin.vistos.has(firma)) return false;
            lin.vistos.add(firma);
            const tr = mide(pts);
            tr.carril = carril || 0;
            tr.idx = lin.trozos.length;
            tr.llave = k;   // de qué registro salió: los índices no cruzan líneas
            lin.trozos.push(tr);
            for (let i = 1; i < pts.length; i++) {
                const a = pts[i - 1], b = pts[i];
                const i0 = Math.floor(Math.min(a[0], b[0]) / CELDA), i1 = Math.floor(Math.max(a[0], b[0]) / CELDA);
                const j0 = Math.floor(Math.min(a[1], b[1]) / CELDA), j1 = Math.floor(Math.max(a[1], b[1]) / CELDA);
                // Un segmento larguísimo (recta de AVE) no debe llenar miles
                // de celdas: si abarca demasiado, se parte al indexar.
                const pasos = Math.max(i1 - i0, j1 - j0);
                if (pasos > 40) {
                    for (let s = 0; s <= pasos; s++) {
                        const lat = a[0] + (b[0] - a[0]) * s / pasos;
                        const lon = a[1] + (b[1] - a[1]) * s / pasos;
                        mete(lin, lat, lon, tr.idx, i - 1);
                    }
                } else {
                    for (let ci = i0; ci <= i1; ci++)
                        for (let cj = j0; cj <= j1; cj++) meteCelda(lin, ci, cj, tr.idx, i - 1);
                }
            }
            generacion++;
            return true;
        }
        function mete(lin, lat, lon, trozo, seg) {
            meteCelda(lin, Math.floor(lat / CELDA), Math.floor(lon / CELDA), trozo, seg);
        }
        function meteCelda(lin, ci, cj, trozo, seg) {
            const k = ci + ':' + cj;
            let celda = lin.rejilla.get(k);
            if (!celda) { celda = []; lin.rejilla.set(k, celda); }
            celda.push([trozo, seg]);
        }

        const tiene = (modo, nombre, ambito) =>
            registros(modo, nombre, ambito).some(([, l]) => l.trozos.length);
        const trozosDe = (modo, nombre, ambito) => {
            const r = registros(modo, nombre, ambito);
            return r.length ? r.flatMap(([, l]) => l.trozos) : null;
        };

        // Proyecta (lat, lon) sobre la línea pintada. Devuelve null si no hay
        // geometría o si la lectura queda a más de maxDesvio: quien llama
        // decide no pintar, nunca pintar fuera.
        function proyecta(modo, nombre, lat, lon, maxDesvio, ambito) {
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
            const tope = maxDesvio == null ? MAX_DESVIO_GPS : maxDesvio;
            let mejorGlobal = null;
            for (const [k, lin] of registros(modo, nombre, ambito)) {
                if (!lin.trozos.length) continue;
                // Radio de celdas que hay que mirar para cubrir el desvío máximo.
                const radio = Math.max(1, Math.ceil((tope / M_POR_GRADO) / CELDA));
                const ci = Math.floor(lat / CELDA), cj = Math.floor(lon / CELDA);
                let mejor = null;
                const mirados = new Set();
                for (let i = ci - radio; i <= ci + radio; i++) {
                    for (let j = cj - radio; j <= cj + radio; j++) {
                        const celda = lin.rejilla.get(i + ':' + j);
                        if (!celda) continue;
                        for (const [ti, seg] of celda) {
                            const id = ti + ':' + seg;
                            if (mirados.has(id)) continue;
                            mirados.add(id);
                            const tr = lin.trozos[ti];
                            const q = proyectaSegmento(lat, lon, tr.pts[seg], tr.pts[seg + 1]);
                            if (!mejor || q.d < mejor.d) {
                                mejor = { d: q.d, trozo: tr, llave: k,
                                    s: tr.acum[seg] + q.t * (tr.acum[seg + 1] - tr.acum[seg]) };
                            }
                        }
                    }
                }
                if (mejor && (!mejorGlobal || mejor.d < mejorGlobal.d)) mejorGlobal = mejor;
            }
            const mejor = mejorGlobal;
            if (!mejor || mejor.d > tope) return null;
            const p = enArco(mejor.trozo, mejor.s);
            return {
                lat: p.lat, lon: p.lon, dir: p.dir,
                s: mejor.s, d: mejor.d, trozo: mejor.trozo, llave: mejor.llave,
                carril: mejor.trozo.carril || 0,
                modo, nombre: String(nombre || '').toUpperCase()
            };
        }

        // Camino por la vía entre dos proyecciones de la misma línea: mismo
        // trozo, arco directo; trozos distintos, Dijkstra sobre extremos
        // (los trozos de una línea se tocan en estaciones y bifurcaciones).
        // Devuelve un trozo medido listo para avanzar por arco, o null si no
        // hay camino razonable: entonces el vehículo salta a la nueva
        // posición ya proyectada, pero jamás viaja en recta fuera de la vía.
        function camino(modo, nombre, desde, hasta) {
            if (!desde || !hasta || !desde.trozo || !hasta.trozo) return null;
            // Los índices de trozo solo valen DENTRO de su registro: una
            // proyección que cayó a otra línea/ámbito (lineaFiltro que no
            // casó y se usó el nombre a secas) no puede indexar esta.
            const kD = desde.llave || desde.trozo.llave, kH = hasta.llave || hasta.trozo.llave;
            if (kD && kH && kD !== kH) return null;
            if (desde.trozo === hasta.trozo) {
                return recorta(desde.trozo, desde.s, hasta.s);
            }
            const lin = (kD && lineas.get(kD)) || lineas.get(llave(modo, nombre));
            if (!lin || lin.trozos[desde.trozo.idx] !== desde.trozo
                     || lin.trozos[hasta.trozo.idx] !== hasta.trozo) return null;
            const trozos = lin.trozos;
            const M = trozos.length;
            if (M > 120) return null;
            const SRC = 2 * M, DST = 2 * M + 1, N = 2 * M + 2;
            const adj = Array.from({ length: N }, () => []);
            const extremo = u => {
                const tr = trozos[u >> 1];
                return (u & 1) ? tr.pts[tr.pts.length - 1] : tr.pts[0];
            };
            for (let i = 0; i < M; i++) {
                adj[2 * i].push({ to: 2 * i + 1, w: trozos[i].largo, seg: i, s1: 0, s2: trozos[i].largo });
                adj[2 * i + 1].push({ to: 2 * i, w: trozos[i].largo, seg: i, s1: trozos[i].largo, s2: 0 });
            }
            for (let u = 0; u < 2 * M; u++) {
                for (let v = u + 1; v < 2 * M; v++) {
                    if ((u >> 1) === (v >> 1)) continue;
                    const d = dist(extremo(u), extremo(v));
                    if (d <= 200) {
                        adj[u].push({ to: v, w: d * 1.4 });
                        adj[v].push({ to: u, w: d * 1.4 });
                    }
                }
            }
            const iD = desde.trozo.idx, iH = hasta.trozo.idx;
            adj[SRC].push({ to: 2 * iD, w: desde.s, seg: iD, s1: desde.s, s2: 0 });
            adj[SRC].push({ to: 2 * iD + 1, w: desde.trozo.largo - desde.s, seg: iD, s1: desde.s, s2: desde.trozo.largo });
            adj[2 * iH].push({ to: DST, w: hasta.s, seg: iH, s1: 0, s2: hasta.s });
            adj[2 * iH + 1].push({ to: DST, w: hasta.trozo.largo - hasta.s, seg: iH, s1: hasta.trozo.largo, s2: hasta.s });

            const distN = new Float64Array(N).fill(Infinity);
            const vis = new Uint8Array(N);
            const prev = new Array(N).fill(null);
            distN[SRC] = 0;
            for (let paso = 0; paso < N; paso++) {
                let u = -1, mejor = Infinity;
                for (let i = 0; i < N; i++) if (!vis[i] && distN[i] < mejor) { mejor = distN[i]; u = i; }
                if (u < 0 || u === DST) break;
                vis[u] = 1;
                for (const e of adj[u]) {
                    const nd = mejor + e.w;
                    if (nd < distN[e.to]) { distN[e.to] = nd; prev[e.to] = { from: u, e }; }
                }
            }
            if (!Number.isFinite(distN[DST])) return null;
            const pasos = [];
            for (let cur = DST; cur !== SRC && prev[cur]; cur = prev[cur].from) {
                if (prev[cur].e.seg !== undefined) pasos.push(prev[cur].e);
            }
            pasos.reverse();
            const pts = [];
            for (const p of pasos) {
                const sub = recorta(trozos[p.seg], p.s1, p.s2);
                if (!sub) continue;
                pts.push(...(pts.length ? sub.pts.slice(1) : sub.pts));
            }
            if (pts.length < 2) return null;
            const cam = mide(pts);
            cam.carril = hasta.carril;
            return cam;
        }

        function recorta(tr, s1, s2) {
            const rev = s2 < s1;
            const desde = Math.max(0, Math.min(s1, s2));
            const hasta = Math.min(tr.largo, Math.max(s1, s2));
            const pIni = enArco(tr, desde), pFin = enArco(tr, hasta);
            const pts = [[pIni.lat, pIni.lon]];
            for (let i = 1; i < tr.pts.length - 1; i++) {
                if (tr.acum[i] > desde + 0.5 && tr.acum[i] < hasta - 0.5) pts.push(tr.pts[i]);
            }
            pts.push([pFin.lat, pFin.lon]);
            if (rev) pts.reverse();
            const cam = mide(pts);
            cam.carril = tr.carril || 0;
            return cam;
        }

        return {
            registra, tiene, trozosDe, proyecta, camino,
            get generacion() { return generacion; },
            get cuantas() { return lineas.size; }
        };
    }

    // Desplaza un punto proyectado al carril pintado: el offset de
    // leaflet.polylineoffset es en píxeles de pantalla, a la derecha del
    // sentido en que se dibujó el segmento. Sin mapa (tests) se devuelve el
    // punto del eje y el desplazamiento en píxeles para comprobarlo.
    function aplicaCarril(mapa, proy, offsetPx) {
        if (!proy) return null;
        if (!offsetPx || !mapa || !mapa.latLngToContainerPoint || !mapa.containerPointToLatLng) {
            return { lat: proy.lat, lon: proy.lon, dx: 0, dy: 0 };
        }
        // dir = [norte, este]; en pantalla x=este, y=-norte. Derecha del
        // sentido dibujado: (dx, dy) = (-dirY, dirX) con dirY=-norte.
        const este = proy.dir[1], norte = proy.dir[0];
        const dx = norte * offsetPx, dy = este * offsetPx;
        const p = mapa.latLngToContainerPoint([proy.lat, proy.lon]);
        const q = mapa.containerPointToLatLng([p.x + dx, p.y + dy]);
        return { lat: q.lat, lon: q.lng, dx, dy };
    }

    const registro = creaRegistro();
    const api = {
        registro,
        registra: registro.registra,
        tiene: registro.tiene,
        trozosDe: registro.trozosDe,
        proyecta: registro.proyecta,
        camino: registro.camino,
        creaRegistro, mide, enArco, aplicaCarril, dist,
        MAX_DESVIO_GPS, MAX_DESVIO_EST
    };
    if (typeof window !== 'undefined') { window.SobreLinea = api; window.Linea = api; }
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
