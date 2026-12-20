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
    // Tope de un ciclo entero: una sonda colgada no secuestra `pidiendo`
    // para siempre. Ajustable con window.ESTIMADOS_PLAZO_MS (ver refresca).
    const PLAZO_DURO = 25000;
    const DESLIZA = 29500;    // ventana de corrección entre sondas
    // Cubrir el medio segundo hasta el sondeo y hasta 2 s de latencia.
    // Si la respuesta se pierde, no seguir extrapolando el recorrido.
    const FIN_AVANCE = REFRESCO + 2000;
    const ZOOM_MIN = 13;      // más lejos no se distingue una parada de otra
    const SONDAS_METRO = 5;
    const SONDAS_BUS = 10;
    const SONDAS_AMB = 5;
    const CADUCA = 65000;     // 1 vuelta de margen si una petición falla, sin acumular fantasmas
    // El metro da segundos RELATIVOS: repetir el mismo payload lo hace
    // parecer fresco para siempre (bus/AMB dan hora absoluta y caducan
    // solos por su ventana). La misma firma de metro más de 6 min es una
    // fuente congelada, no un tren.
    const EDAD_MAX_METRO = 360000;
    const SALTO = 260;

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
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const normTxt = s => String(s || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

    let capa = null, reloj = null, cuadro = null, pidiendo = false, encendido = false;
    // v216: error de fuente ≠ vacío válido. fetchJson devuelve null si la
    // petición falla y []/{} si la fuente responde sin vehículos; se
    // cuentan las sondas caídas para que el contador lo declare.
    let sondasCaidas = 0, sondasTotales = 0, refrescaGen = 0, yaPinto = false;
    let vueloGen = 0, refrescoPendiente = false, ultimaZona = null;
    const datosCaducadosEst = new Map();   // clave+firma de metro ya caducada por edad
    function apuntaSondas(res, gen) {
        if (gen != null && gen !== refrescaGen) return;   // sondas de una vista relevada no cuentan
        sondasTotales += res.length;
        sondasCaidas += res.filter(x => x == null).length;
    }
    // El indicador sigue la consulta de cada modo, aunque Renfe o el TRAM
    // ya estén pintados. Solo se muestra si faltan vehículos en esta vista.
    const pendientes = new Map(), duraciones = new Map();
    let relojCarga = null;
    function muestraCarga() {
        const panel = document.getElementById('tmb-carga');
        if (!panel) return;
        panel.hidden = !pendientes.size;
        if (!pendientes.size) {
            clearInterval(relojCarga);
            relojCarga = null;
            return;
        }
        const ahora = Date.now();
        const filas = [...pendientes].map(([modo, inicio]) => {
            const segundos = Math.floor((ahora - inicio) / 1000);
            const previa = duraciones.get(modo);
            const nombre = modo === 'metro' ? 'Metro' : 'Bus';
            const nota = segundos >= Math.max(6, (previa || 0) + 2)
                ? T('La conexión tarda más de lo habitual')
                : previa ? T('Última consulta · {s} s', { s: previa }) : '';
            return '<div><b>' + nombre + '</b><span>' + segundos + ' s</span>'
                + (nota ? '<small>' + esc(nota) + '</small>' : '') + '</div>';
        });
        panel.innerHTML = '<strong>' + esc(T('Consultando TMB')) + '</strong>' + filas.join('');
        if (!relojCarga) relojCarga = setInterval(muestraCarga, 1000);
    }
    function iniciaCarga(modo, gen) {
        if (gen !== refrescaGen || !document.getElementById('tmb-carga')) return;
        const m = elMapa();
        if (!m || m.getZoom() < ZOOM_MIN) return;
        const b = m.getBounds();
        for (const x of vivos.values()) {
            if (x.datos.red === 'tmb' && x.datos.modo === modo && !x.datos.horarioTmb
                && b.contains(x.marker.getLatLng())) return;
        }
        pendientes.set(modo, Date.now());
        muestraCarga();
    }
    function terminaCarga(modo, gen, ok) {
        if (gen !== refrescaGen || !pendientes.has(modo)) return;
        if (ok) duraciones.set(modo, Math.max(1, Math.ceil((Date.now() - pendientes.get(modo)) / 1000)));
        pendientes.delete(modo);
        muestraCarga();
    }
    function limpiaCarga() {
        pendientes.clear();
        muestraCarga();
    }
    function pintaContador(estado) {
        try {
            let el = document.getElementById('envivo-estado');
            if (!el) {
                el = document.createElement('div'); el.id = 'envivo-estado';
                el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
                el.innerHTML = '<span class="ev-punto"></span><span class="ev-txt"></span>';
                document.body.appendChild(el);
            }
            const trenes = (window.Vehiculos && window.Vehiculos.cuantos) || 0;
            const n = vivos.size + trenes;
            if (window.RedNap?.cuantos) { el.className = ''; return; }
            // Solo carga / cero / fallo: con vehículos pintados se retira.
            if (estado === 'pintado' && n > 0) { el.className = ''; return; }
            el.className = 'on ' + (estado === 'fallo' ? 'mal' : '');
            el.querySelector('.ev-txt').textContent =
                estado === 'fallo' ? T('Una fuente en directo no responde')
                : estado === 'cero' ? T('Sin vehículos en esta zona ahora')
                : T('Buscando vehículos en directo…');
        } catch (e) { /* el contador nunca rompe el pintado */ }
    }
    let ultimoReparto = 0;
    const vivos = new Map();

    const TABLA = {
        tmb: { rec: null, lista: null, par: null },
        amb: { rec: null, lista: null, par: null }
    };

    /* v244: la última lista buena de paradas se guarda.
     * ensure*Stops puede volver VACÍA en una llamada posterior (la caché a
     * medias, un fetch que falla, lo persistido corrupto). Cuando pasaba,
     * no quedaba ni una parada que sondear, se salía antes de preguntar y
     * el mapa se quedaba sin un solo vehículo en vivo... diciendo «Sin
     * vehículos en esta zona ahora», que es mentira: no es que no hubiera,
     * es que no se había preguntado. Es la trampa de v169, que vigila
     * tests/test_estimados_sin_sondas.js. */
    const ULTIMAS = { tmb: null, amb: null };
    async function paradasDe(red, pide) {
        try {
            const nuevas = await pide();
            if (nuevas && nuevas.length) ULTIMAS[red] = nuevas;
        } catch { /* se queda la de antes, que es mejor que ninguna */ }
        return ULTIMAS[red] || [];
    }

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

    async function cargaTmb() {
        if (!TABLA.tmb.rec && typeof ensureTmbLines === 'function' && typeof ensureTmbStops === 'function') {
            const [lin, par] = await Promise.all([
                ensureTmbLines().catch(() => null), ensureTmbStops().catch(() => null)]);
            // La lista que sirve para la tabla sirve para sondear: se guarda
            // como última buena (ver ULTIMAS) por si la próxima vuelve vacía.
            try {
                if (lin && lin.r && par) { TABLA.tmb = indexa(lin, par); if (par.length) ULTIMAS.tmb = par; }
            } catch (e) { console.warn('[estimados] horario TMB', e && e.message); }
        }
    }
    async function cargaAmb() {
        if (!TABLA.amb.rec && typeof ensureAmbLines === 'function' && typeof ensureAmbStops === 'function') {
            const [lin, par] = await Promise.all([
                ensureAmbLines().catch(() => null), ensureAmbStops().catch(() => null)]);
            try {
                if (lin && lin.r && par) { TABLA.amb = indexa(lin, par); if (par.length) ULTIMAS.amb = par; }
            } catch (e) { console.warn('[estimados] horario AMB', e && e.message); }
        }

    }

    // Empareja línea + destino ignorando mayúsculas/acentos ("CANYELLES" vs
    // "Canyelles", "Passeig Marítim" vs "Pg. Marítim") para no elegir jamás el
    // recorrido en sentido contrario.
    function recorrido(red, linea, destino, codigo) {
        const T = TABLA[red];
        if (!T || !T.rec) return null;
        const exacto = T.rec.get(linea + '|' + destino);
        // Sonda en el origen (índice 0) también vale: avance() ya no
        // pinta si aún no ha salido (faltan > 0) y sí si acaba de salir.
        if (exacto && exacto.stops.indexOf(codigo) >= 0) return exacto;

        const linUp = String(linea || '').toUpperCase();
        const dNorm = normTxt(destino);
        const cands = (T.lista || []).filter(r => r.lineaUp === linUp && r.stops.indexOf(codigo) > 0);
        if (!cands.length) return null;
        if (cands.length === 1 || !dNorm) return cands[0];

        const hit = cands.find(r => r.destNorm === dNorm)
            || cands.find(r => r.destNorm.includes(dNorm) || dNorm.includes(r.destNorm));
        if (hit) return hit;

        // Última pista: puntuar palabras del destino contra destino y
        // última parada de cada candidato y quedarse con el mejor único.
        // Antes ganaba el primer candidato que compartiera UNA palabra
        // genérica («sant», «plaza»…): sentido contrario incluido.
        const palabras = dNorm.split(' ').filter(w => w.length >= 3);
        if (palabras.length && T.par) {
            let mejor = null, mejorNota = 0, empate = false;
            for (const r of cands) {
                const ult = T.par.get(r.stops[r.stops.length - 1]);
                const ultNorm = ult ? normTxt(ult[0]) : '';
                let nota = 0;
                for (const w of palabras) {
                    if (r.destNorm.split(' ').includes(w)) nota += w.length;
                    else if (ultNorm.split(' ').includes(w)) nota += w.length * 0.8;
                    else if (r.destNorm.includes(w) || ultNorm.includes(w)) nota += 1;
                }
                if (nota > mejorNota) { mejor = r; mejorNota = nota; empate = false; }
                else if (nota === mejorNota && nota > 0) empate = true;
            }
            if (mejor && !empate) return mejor;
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
    // Fracción del tramo que el vehículo pasa parado en la parada de
    // salida (puertas). v192: metro ~24 s, bus ~15 s; sin modo, 18 s.
    // Tope 30% del tramo para tramos muy cortos.
    function paradaFrac(tramoMin, modo) {
        const tramo = Math.max(0.4, tramoMin || 1);
        const paradaSeg = modo === 'metro' ? 24 : (modo ? 15 : 18);
        return Math.min(0.3, (paradaSeg / 60) / tramo);
    }

    function fraccionArco(f, tramoMin, modo) {
        f = Math.max(0, Math.min(1, f));
        const parada = paradaFrac(tramoMin, modo);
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

    // Instante (ms) en que el vehículo llega a la parada `idx`, anclado
    // a la hora API en la sonda k. Firmado: si la siguiente parada está
    // MÁS ALLÁ de la sonda (vehículo que ya la pasó, seg<0), se SUMA el
    // horario sonda->siguiente. Antes se restaba minutosEntre(j+1,k),
    // que vale 0 cuando j+1>k: llegaEn quedaba en el pasado, la pill
    // marcaba 0 s y cerca de la parada se declaraba «parado» un bus que
    // aún rodaba hacia ella.
    function instanteEnParada(r, k, at, idx) {
        if (!Number.isFinite(at)) return null;
        return idx >= k
            ? at + minutosEntre(r, k, idx) * 60000
            : at - minutosEntre(r, idx, k) * 60000;
    }

    // Destino del deslizamiento de esta ventana (29,5 s):
    // - Normal: dónde estará al acabar (sin retraso perpetuo, v192).
    // - Retraso creciente (la estimación nueva va por detrás de lo ya
    //   pintado, uCrudo < u): se desliza desde uCrudo, no desde u. Si la
    //   estimación aún no alcanza lo pintado ni al final de la ventana,
    //   el icono ESPERA quieto; si lo alcanza, converge suave. Antes se
    //   deslizaba desde u y el icono seguía avanzando de mentira por
    //   delante de la ficha vuelta tras vuelta, sin esperar jamás.
    // - Corrección acotada por detrás (u < uCrudo): manda u, el tope de
    //   0,45 paradas no se salta deslizándose hasta la estimación.
    // - Parado en parada: no pasa del fin del dwell en esta ventana, así
    //   el distintivo «parado» no acompaña a un icono ya rodando.
    function destinoDesliza(r, v, uAntes) {
        const base = Math.min(v.u, v.uCrudo != null ? v.uCrudo : v.u);
        let uA = conElReloj(r, base, DESLIZA);
        if (v.parado) {
            const enParada = Math.round(v.u);
            uA = Math.min(uA, enParada >= r.stops.length - 1
                ? r.stops.length - 1
                : enParada + paradaFrac(r.times[enParada], v.modo));
        }
        return Math.max(uAntes != null ? uAntes : v.u, uA);
    }

    // Avanzar con el reloj de la sonda, sin repartir una espera o una
    // llegada a terminal por toda la ventana. Si ya estábamos por delante,
    // esperar EXACTAMENTE hasta que nos alcance. Si hay que recuperar,
    // sumar solo el desfase con derivada cero en ambos extremos.
    function posicionAnimada(x, ms) {
        const r = x.reloj || x.r, v = x.datos;
        if (ms <= 0) return x.uDe;
        if (ms >= DESLIZA) {
            if (v.parado || v.obsoletoRele || x.uA <= x.uDe) return x.uA;
            return conElReloj(r, x.uA, Math.min(ms, FIN_AVANCE) - DESLIZA);
        }
        const base = Math.min(v.u, v.uCrudo ?? v.u);
        let u;
        if (base <= x.uDe) {
            u = conElReloj(r, base, ms);
        } else {
            const desfase = minutosEntre(r, x.uDe, base) * 60000;
            const k = ms / DESLIZA;
            u = conElReloj(r, x.uDe, ms + desfase * k * k * (3 - 2 * k));
        }
        return Math.max(x.uDe, Math.min(u, x.uA));
    }

    // --- reconstrucción continua del trazado de cada línea ------------------
    const TRAZO = new Map();
    const CAMINO_PAR = new Map();
    const ANCLAS = new Map();
    let trazoSello = -1, capaTrazado = null;

    // En Leaflet getLayers() construye una lista de TODA la red. Comprobar
    // su tamaño una vez por lote y no una vez por vehículo y fotograma.
    function revisaTrazado() {
        const red = window.Red && window.Red.capa;
        const n = red && red.getLayers ? red.getLayers().length : -1;
        if (red !== capaTrazado || n !== trazoSello) {
            TRAZO.clear();
            CAMINO_PAR.clear(); ANCLAS.clear();
            trazoSello = n;
            capaTrazado = red;
        }
    }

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
        const nom = String(linea || '').toUpperCase();
        const llave = (modo || '') + ':' + nom;
        if (TRAZO.has(llave)) return TRAZO.get(llave);
        const crudos = [];
        red.eachLayer(l => {
            if (l._nombre !== nom || !l.getLatLngs || l._sinTrazado) return;   // paradas unidas no son vía
            if (modo && l._modo && l._modo !== modo) return;
            const pts = l.getLatLngs();
            if (!Array.isArray(pts) || pts.length < 2 || typeof pts[0].lat !== 'number') return;
            if (crudos.some(t => t.length === pts.length
                && t.every((p, i) => p.lat === pts[i].lat && p.lng === pts[i].lng))) return;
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
        let i = 1, fin = A.length - 1;
        while (i < fin) {
            const medio = (i + fin) >> 1;
            if (A[medio] < s) i = medio + 1;
            else fin = medio;
        }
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
        if (capaTrazado !== (window.Red && window.Red.capa)) revisaTrazado();
        if (CAMINO_PAR.has(llave)) return CAMINO_PAR.get(llave);
        const trozos = trazosDe(linea, modo);
        if (!trozos) {
            CAMINO_PAR.set(llave, null);
            return null;
        }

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
        if (u >= r.stops.length - 1) return anclaParada(b, linea, modo);
        // fracción de arco con parada/aceleración/frenada, no fracción cruda
        const g = fraccionArco(f, r.times[j], modo);
        // El TRAM se dibuja uniendo estaciones (network.js). Seguir
        // exactamente ese segmento discontinuo, sin atribuirle vía GPS.
        if (modo === 'tram') return [a[1]+(b[1]-a[1])*g, a[2]+(b[2]-a[2])*g];
        const via = porLaVia(linea, modo, a, b, g);
        if (via) return via;
        // Sin conexión fiable no proyectar la cuerda sobre ramales
        // distintos. Mantener la última parada hasta alcanzar la siguiente.
        return anclaParada(a, linea, modo);
    }

    function anclaParada(p, linea, modo) {
        if (capaTrazado !== (window.Red && window.Red.capa)) revisaTrazado();
        const clave = [modo, linea, p[1], p[2]].join('|');
        if (!ANCLAS.has(clave)) ANCLAS.set(clave, pegaAlTrazado([p[1], p[2]], linea, modo));
        return ANCLAS.get(clave);
    }

    // v216: pega sobre los trozos ya cacheados por trazosDe (antes recorría
    // TODAS las capas de la red en cada frame de cada vehículo). La caché
    // se invalida con 'redlista' y también si cambia el nº de capas.
    function pegaAlTrazado(p, linea, modo) {
        const trozos = trazosDe(linea, modo);
        if (!trozos || !trozos.length) return p;
        let mejor = null, mejorD = Infinity;
        for (const tr of trozos) {
            const pr = proyecta(tr, p[0], p[1]);
            if (pr.d < mejorD) { mejorD = pr.d; mejor = { tr, s: pr.s }; }
        }
        if (!mejor || mejorD > SALTO) return p;
        return enMetro(mejor.tr, mejor.s);
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('redlista', () => {
            TRAZO.clear(); CAMINO_PAR.clear(); ANCLAS.clear(); trazoSello = -1;
        });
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
        if (v.red === 'nap' && /^#[a-f0-9]{6}$/i.test(v.color)) return v.color;
        if (v.modo === 'tram') return TRAM_COLOR;
        if (v.modo === 'metro' && typeof METRO_COLORS !== 'undefined' && METRO_COLORS[v.linea])
            return METRO_COLORS[v.linea];
        if (v.red === 'amb') return /^N/i.test(v.linea) ? '#1D3C78' : '#FFAA00';
        if (v.modo === 'bus' && typeof busColor === 'function') return busColor(v.linea);
        return v.modo === 'metro' ? '#CE1126' : '#DA291C';
    }

    function corta(d) {
        d = String(d || '').trim();
        return d.length > 27 ? d.slice(0, 26).trimEnd() + '…' : d;
    }

    const T = (s, v) => (typeof window.t === 'function' ? window.t(s, v) : s);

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
                const v = x.datos, par = TABLA[x.red] && TABLA[x.red].par;
                const puntos = x.r && x.r.stops;
                const fin = par && puntos && par.get(puntos[puntos.length - 1]);
                const ini = par && puntos && par.get(puntos[0]);
                window.Red.pulsaVehiculo(mk, v.modo, v.linea,
                    fin && { lat: fin[1], lon: fin[2] }, colorDe(v), ini && { lat: ini[1], lon: ini[2] });
            }
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos(true);
        };
        const cierra = () => {
            if (window.Red && window.Red.quitaPulso) window.Red.quitaPulso(mk);
            tapa(mk, false);
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos(true);
            if (window.registraCogible) window.registraCogible(null, clave);
        };
        if (window.Fichas && window.Fichas.enganchaVehiculo)
            window.Fichas.enganchaVehiculo(mk, getHTML, abre, cierra, clave);
        else if (mk.bindPopup) mk.bindPopup(getHTML, { className: 'veh-popup', closeButton: false });
    }

    const relojPill = min => !Number.isFinite(min) ? ''
        : min < 1 ? Math.max(0, Math.round(min * 60)) + ' s' : Math.round(min) + ' min';
    // Firma de lo que la pill muestra: si cambia, hay que repintar el
    // icono. Antes solo se repintaba al cambiar «parado» y la cuenta
    // atrás de la pill quedaba congelada desde la primera aparición.
    function firmaIcono(v) {
        return [v.linea, v.destino || '', v.parado ? 'stop' : relojPill(v.faltanSig)].join('|');
    }

    function icono(v) {
        const c = colorDe(v);
        const tipo = typeof window.VehiculoTipo === 'function'
            ? window.VehiculoTipo(v.modo === 'amb' ? 'bus' : v.modo, v.linea)
            : (v.modo === 'amb' ? 'bus' : v.modo);
        const dibujo = (DIBUJO()[tipo] || '');
        const reloj = relojPill;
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
    function ficha(v, registra) {
        const c = colorDe(v);
        const ahora = Date.now();
        // La animación solo necesita un avance corto. La ficha y el
        // selector de destino han de compartir el recorrido completo.
        const prox = v.cogible?.length ? v.cogible.map(p => ({ nom:p.name, en:p.en }))
            : (v.proximas || []);
        const siguiente = v.parado && prox.length ? (prox[1] ? prox[1].nom : '') : (v.siguiente || (prox[0] && prox[0].nom) || '');
        const llegaEn = Number.isFinite(v.llegaEn) ? v.llegaEn
            : (Number.isFinite(v.faltanSig) ? ahora + v.faltanSig * 60000 : null);
        const resto = prox.slice(v.parado ? 2 : 1).map(p => ({
            nombre: p.nom,
            en: Number.isFinite(p.en) ? p.en : Number.isFinite(p.min) ? ahora + p.min * 60000 : null
        }));
        // v217: si es TU vehículo, siguiente/hora/próximas de verdadViaje.
        const verdadFicha = typeof window.verdadViajeFicha === 'function'
            ? window.verdadViajeFicha({ linea: v.linea, destino: v.destino,
                siguiente, lat: v.pos && v.pos[0], lon: v.pos && v.pos[1] }) : null;
        const datos = {
            linea: v.linea, destino: v.destino, origen: v.origen,
            color: c, tinta: tinta(c),
            sobre: window.VehiculoSobreBlanco ? window.VehiculoSobreBlanco(c) : c,
            estadoTipo: v.horarioTmb ? 'horario' : 'estimado',
            // v216: edad real del dato y umbral de obsoleto, como trenes GPS.
            estadoDesde: v.horarioTmb ? null : v.datoDesde || null,
            estadoUmbral: 75000,
            estadoObsoleto: !!v.obsoletoRele,
            paradoEn: v.parado ? (v.enParada || (prox[0] && prox[0].nom) || '') : '',
            paradoDesde: null,
            salioDe: !v.parado ? (v.anterior || '') : '',
            salioEn: !v.parado && Number.isFinite(v.salioEn) ? v.salioEn : null,
            salioAprox: true,
            siguiente: verdadFicha && verdadFicha.siguiente ? verdadFicha.siguiente : siguiente,
            llegaEn: verdadFicha && verdadFicha.llegaEn != null ? verdadFicha.llegaEn
                : (v.parado && prox[1] ? (Number.isFinite(prox[1].en) ? prox[1].en : ahora + prox[1].min * 60000) : llegaEn),
            proximas: verdadFicha?.proximas?.length
                ? (verdadFicha.siguiente === siguiente && resto.length
                    ? resto.map(p => verdadFicha.proximas.find(q => q.nombre === p.nombre) || p)
                    : verdadFicha.proximas)
                : resto,
            coger: !!(v.cogible && v.cogible.length >= 2 && window.registraCogible),
            cogerClave: 'e:' + v.clave,
            // v230: la pastilla de arriba ya dice «Posició calculada · actualitzat
            // fa 1 min», con la edad del dato y su explicación al tocarla. Este
            // chip de abajo repetía lo mismo con menos información.
            chips: v.red === 'nap' ? [{ texto: T('Recorrido aproximado · Posición según horario') }]
                : v.modo === 'tram' ? [{ texto: T(v.horarioTram ? 'Según horario' : 'Previsión de parada') }] : []
        };
        const vivoF = vivos.get(v.clave);
        if (datos.coger && (registra || (vivoF && fichaAbierta(vivoF.marker))))
            window.registraCogible({
                clave: datos.cogerClave,
                linea: v.linea, destino: v.destino, color: c,
                modo: v.modo === 'metro' ? 'SUBWAY' : v.modo === 'tram' ? 'TRAM' : 'BUS', nodes: v.cogible });
        if (window.Fichas && window.Fichas.vehiculoHTML) return window.Fichas.vehiculoHTML(datos);
        return `<div class="veh-pop" style="--c:${c};--ct:${tinta(c)};--cg:${datos.sobre}">`
            + `<div class="vp-h"><span class="vp-l">${esc(v.linea)}</span></div></div>`;
    }

    // --- pintar y deslizar por la vía a velocidad uniforme ------------------
    function coloca(v, r, ruta) {
        const m = elMapa();
        if (!m || !v.pos) return;
        if (!capa) capa = L.layerGroup().addTo(m);
        const ya = vivos.get(v.clave);
        if (!ya) {
            const mk = L.marker(v.pos, { icon: icono(v), zIndexOffset: 400, riseOnHover: true, keyboard: false });
            enganchaTapa(mk, () => {
                const vivo = vivos.get(v.clave);
                return ficha(vivo && vivo.datos ? vivo.datos : v, true);
            }, 'e:' + v.clave);
            mk.addTo(capa);
            // v192: también el recién aparecido desliza desde el primer
            // instante hacia dónde estará en 29,5 s; antes se quedaba
            // quieto una vuelta entera y luego arrancaba de golpe.
            vivos.set(v.clave, {
                marker: mk, de: v.pos, a: v.pos, uDe: v.u,
                uA: destinoDesliza(r, v, v.u), uActual: v.u, r: ruta, reloj: r, red: v.red,
                t0: Date.now(), llegado: false, datos: v, u: v.u, uSello: Date.now(),
                visto: Date.now(),
                firma: firmaIcono(v)
            });
            arrancaDesliza();
            return;
        }
        const antes = ya.marker.getLatLng();
        const uAntes = ya.uActual != null ? ya.uActual : (ya.u != null ? ya.u : v.u);
        const quieto = Math.abs(antes.lat - v.pos[0]) < 1e-6 && Math.abs(antes.lng - v.pos[1]) < 1e-6;
        const eraParado = !!(ya.datos && ya.datos.parado);
        const cambiaRuta = ya.r !== ruta;
        const saltoBrusco = cambiaRuta
            || distCoords([antes.lat, antes.lng], v.pos) > 1600
            || Math.abs(v.u - uAntes) > 2.8;

        ya.datos = v;
        ya.r = ruta;
        ya.reloj = r;
        ya.red = v.red;
        ya.u = v.u;
        ya.uSello = Date.now();
        ya.visto = Date.now();
        // v216: solo la ficha abierta se rehace (y registra su cogible);
        // rehacer todas pisaba el cogible con otro bus tras cada refresco.
        if (fichaAbierta(ya.marker)) actualizaFicha(ya.marker, ficha(v));
        const firma = firmaIcono(v);
        if (eraParado !== !!v.parado || ya.firma !== firma) {
            ya.marker.setIcon(icono(v)); tapa(ya.marker); ya.firma = firma;
        }
        const uA = destinoDesliza(r, v, uAntes);
        // Posición igual que antes NO significa «no tocar»: la trayectoria
        // anterior podía seguir avanzando (retraso creciente) y hay que
        // sustituirla por la espera. Solo se deja quieto si el destino
        // del deslizamiento también es donde ya está.
        if (!cambiaRuta && quieto && Math.abs(uA - uAntes) < 1e-4) {
            ya.de = v.pos; ya.a = v.pos; ya.uDe = uAntes; ya.uA = uAntes;
            ya.uActual = uAntes; ya.llegado = true;
            return;
        }

        if (saltoBrusco) {
            // Si el id se reutiliza, no recorrer la ruta anterior ni
            // quedarse congelado hasta el siguiente sondeo.
            mueveMarcador(ya.marker, v.pos);
            ya.de = v.pos; ya.a = v.pos;
            ya.uDe = v.u; ya.uA = destinoDesliza(r, v, v.u); ya.uActual = v.u;
            ya.t0 = Date.now(); ya.llegado = false;
            arrancaDesliza();
            return;
        }
        ya.de = [antes.lat, antes.lng];
        ya.a = v.pos;
        ya.uDe = uAntes;
        // Destino: dónde estará al acabar la ventana (v192), esperando
        // si el retraso crece y sin salir del dwell si está parado.
        ya.uA = uA;
        ya.t0 = Date.now();
        ya.llegado = false;
        arrancaDesliza();
    }

    function mueveMarcador(marker, pos) {
        if (window.Vehiculos && window.Vehiculos.mueveMarcador)
            window.Vehiculos.mueveMarcador(marker, pos);
        else marker.setLatLng(pos);
    }

    // La etiqueta también avanza entre sondeos. Cambiar solo el texto,
    // sin reconstruir el icono ni alterar las horas usadas por la guía.
    function actualizaCuenta(x, ahora) {
        const v = x.datos;
        if (v.parado || v.obsoletoRele || ahora < x.proximaCuenta) return;
        x.proximaCuenta = ahora + 1000;
        const el = x.marker.getElement && x.marker.getElement();
        const etiqueta = el && el.querySelector && el.querySelector('.veh-t');
        if (!etiqueta) return;
        const prox = v.proximas.find(p => p.en > ahora);
        const texto = prox ? relojPill((prox.en - ahora) / 60000) : '';
        if (etiqueta.textContent !== texto) {
            etiqueta.textContent = texto;
            x.firma = null; // reconciliar con la lectura siguiente
        }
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
            if (window.Capas && (!window.Capas.on(x.datos.modo)
                || (window.Capas.lineaOn && !window.Capas.lineaOn(x.datos.modo, x.datos.linea)))) return;
            const ms = ahora - x.t0;
            let pos = null;
            const tabla = TABLA[x.red];
            if (tabla && tabla.par && x.r && x.uDe != null && x.uA != null && x.uA >= x.uDe) {
                const uAct = Math.max(x.uActual, posicionAnimada(x, ms));
                x.uActual = uAct;
                pos = puntoDe(tabla.par, x.reloj, uAct, x.datos.linea, x.datos.modo);
            }
            // Sin punto sobre la vía no se interpola en línea recta campo
            // a través: el icono se queda donde está hasta el próximo
            // refresco (siempre sobre su línea pintada).
            if (pos) {
                const anterior = x.marker.getLatLng();
                if (anterior.lat !== pos[0] || anterior.lng !== pos[1]) mueveMarcador(x.marker, pos);
            }
            actualizaCuenta(x, ahora);
            if (ms >= FIN_AVANCE || x.uActual >= x.r.stops.length - 1) x.llegado = true;
            else moviendo = true;
        });
        if (ahora - ultimoReparto > 320 && typeof window.reparteVehiculos === 'function') {
            ultimoReparto = ahora;
            window.reparteVehiculos();
        }
        if (moviendo) cuadro = requestAnimationFrame(desliza);
    }

    function barre(vistos, frescos, modo) {
        const ahora = Date.now();
        datosCaducadosEst.forEach((cuando, k) => {
            if (ahora - cuando > 21600000) datosCaducadosEst.delete(k);
        });
        vivos.forEach((x, clave) => {
            // Pintar una fuente no barre las demás: la que aún viene de
            // camino no ha dicho que sus vehículos desaparecieran.
            if (modo && x.datos && x.datos.modo !== modo) return;
            // Firma de metro congelada: fuera por edad del dato aunque
            // el payload repetido lo traiga en cada ciclo, y esa firma
            // exacta no resucita en el siguiente.
            if (x.datos && x.datos.modo === 'metro' && x.datos.datoDesde
                && ahora - x.datos.datoDesde >= EDAD_MAX_METRO) {
                if (x.datos.firmaDato)
                    datosCaducadosEst.set(clave + '\n' + x.datos.firmaDato, ahora);
                if (window.Fichas && window.Fichas.cierraVehiculo)
                    window.Fichas.cierraVehiculo(x.marker);
                if (capa) capa.removeLayer(x.marker);
                vivos.delete(clave);
                return;
            }
            if (vistos.has(clave)) { x.visto = ahora; return; }
            if (!x.visto) x.visto = ahora;
            // v216: la ficha abierta NO rejuvenece el visto: un bus que ya
            // no viene caduca y su sheet se cierra, no queda inmortal.
            // v185: nunca borrar al instante por «sustituido». Al cambiar
            // las sondas con el zoom, un fresco cercano de la misma línea
            // podía ser OTRO de los tres vehículos juntos y este desaparecía
            // en pantalla. Solo caduca por edad sin noticias.
            // En terminal y sin noticias: ha acabado el viaje o ha
            // cambiado de sentido (identidad nueva); no dejar el fantasma
            // 65 s junto al que sale en sentido contrario.
            const enTerminal = x.r && x.datos && x.datos.u >= x.r.stops.length - 1 - 1e-6;
            if (modo === 'tram' || x.datos?.horarioTmb || ahora - x.visto > (enTerminal ? 12000 : CADUCA)) {
                if (window.Fichas && window.Fichas.cierraVehiculo)
                    window.Fichas.cierraVehiculo(x.marker);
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
        // Separación según el tamaño del encuadre: de lejos las sondas se
        // abren para cubrir los bordes (líneas que no pasan por el centro
        // también se ven); de cerca se cierran y la sonda queda más
        // próxima al vehículo, con estimación más fiable.
        let sep = 1100;
        if (b.getNorthEast && b.getSouthWest) {
            const ne = b.getNorthEast(), sw = b.getSouthWest();
            const diag = Math.hypot(ne.lat - sw.lat, (ne.lng - sw.lng) * 0.75) * 111320;
            sep = Math.max(650, Math.min(2100, diag / 5));
        }
        const elegidas = [];
        for (const c of orden) {
            if (elegidas.length >= cuantas) break;
            const separada = elegidas.every(e =>
                Math.hypot(c.lat - e.lat, (c.lon - e.lon) * 0.75) * 111320 >= sep);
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

    // Fetch con plazo: una petición colgada no debe bloquear `pidiendo`
    // para siempre y congelar todos los estimados en el mapa.
    /* v250: lo vivo de todas las paradas del refresco en UNA petición.
     *
     * Antes salía una petición por parada y por refresco. Medido en
     * Barcelona: 30 cada 20 s de un solo usuario, y el relé —no TMB— era el
     * techo de la app. Agrupando, el mismo dato cuesta 2 viajes en vez de
     * 30, y la capa en vivo pinta antes en el móvil, que es lo que se nota.
     *
     * El relé devuelve cada parada con su edad y su obsoleto propios, y
     * null la que no ha contestado: la cuenta de sondas caídas sigue siendo
     * exacta, que es de lo que vive el aviso honrado de «no he podido
     * preguntar». Si el relé todavía no tiene la ruta se vuelve a lo de
     * siempre, y tras tres intentos en balde se deja de probar.
     */
    const UNA = { metro: '/tmb/v1/imetro/estacions/', bus: '/tmb/v1/itransit/bus/parades/' };
    // Solo si falla el modo entero. Una respuesta válida sin llegadas se respeta.
    async function horarioTmb(modo, sondas, salida) {
        if (typeof tmbSchedArrivals !== 'function') return;
        const metro = modo === 'metro';
        const grupos = await Promise.all(sondas.map(({ id }) =>
            tmbSchedArrivals({ type: modo, id, code: id }, 15).catch(() => [])));
        grupos.forEach((filas, i) => {
            const cod = (metro ? 'm' : '') + sondas[i].id;
            for (const d of filas) {
                if (!d.sched || d.caducado || !Number.isFinite(d.arriveAt)) continue;
                const ruta = TABLA.tmb.rec.get(d.line + '|' + d.dest);
                if (!ruta || ruta.stops.indexOf(cod) < 1) continue;
                // Un fallo aislado no sustituye un coche aún reciente
                // por otro inferido del horario de la misma expedición.
                const salida0 = d.arriveAt / 60000 - ruta.acum[ruta.stops.indexOf(cod)];
                const reciente = [...vivos.values()].some(x => x.r === ruta && !x.datos.horarioTmb
                    && Date.now() - x.visto < CADUCA && Math.abs(x.datos.salida0 - salida0) < 2);
                if (reciente) continue;
                salida.push({ red: 'tmb', modo, cod, linea: d.line, destino: d.dest,
                    at: d.arriveAt, horarioTmb: true, matricula: false });
            }
        });
    }

    let fallosTanda = 0, ultimoFalloTanda = 0;
    async function sondeaVivo(tipo, sondas) {
        if (Date.now() - ultimoFalloTanda > 120000) fallosTanda = 0;
        const unaAUna = () => Promise.all(sondas.map(x =>
            fetchJson(`${RELAY}${UNA[tipo]}${x.id}`, 5000)));
        if (fallosTanda >= 3 || sondas.length < 2) return unaAUna();
        const ids = sondas.map(x => String(x.id));
        const tanda = await fetchJson(`${RELAY}/tmb/vivo?${tipo}=${encodeURIComponent(ids.join(','))}`, 5000);
        if (!tanda || !tanda[tipo]) { fallosTanda++; ultimoFalloTanda = Date.now(); return unaAUna(); }
        fallosTanda = 0;
        const ahora = Date.now();
        return Promise.all(ids.map(async id => {
            const e = tanda[tipo][id];
            const dato = e && e.d;
            if (!dato || typeof dato !== 'object') return fetchJson(`${RELAY}${UNA[tipo]}${id}`, 5000);
            const edadSeg = Number(e.edadSeg) || 0;
            dato._frescura = { obsoleto: !!e.obsoleto, edadSeg, desde: ahora - edadSeg * 1000 };
            return dato;
        }));
    }

    async function fetchJson(url, plazo = 9000) {
        let ctrl = null, timer = null;
        const opts = { cache: 'no-store' };
        if (typeof AbortController !== 'undefined') {
            ctrl = new AbortController();
            opts.signal = ctrl.signal;
            timer = setTimeout(() => ctrl.abort(), plazo);
        }
        try {
            const r = await fetch(url, opts);
            if (!r || !r.ok) return null;
            const d = await r.json();
            // Frescura del relé (db.js): una copia stale de hasta 180 s
            // no puede alimentar estimados como si acabara de nacer. Viaja
            // con el payload; sin cabeceras o sin db.js, dato de ahora.
            if (d && typeof d === 'object')
                d._frescura = window.FrescuraRele ? window.FrescuraRele(r)
                    : { obsoleto: false, edadSeg: 0, desde: Date.now() };
            return d;
        } catch (e) {
            return null;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    // v211 (47 parado en Pau Claris-Aragó sin icono): el bus que está
    // EN la parada seleccionada ya no sale en iTransit de esa parada
    // —solo el siguiente, a 18:51— y las 5 sondas repartidas podían
    // no incluir ninguna parada siguiente de su línea. Con una parada
    // abierta se sondean también las dos siguientes de cada recorrido
    // que pasa por ella: desde ahí el bus en tu parada llega en
    // 2-4 min y avance() lo retrocede exactamente hasta ti.
    function sondasSeleccionada(red, modo) {
        const sel = (window.salidaMapa && window.salidaMapa.parada) || window.paradaSeleccionada;
        const T = TABLA[red];
        if (!sel || !T || !T.lista || !T.par) return [];
        if (red === 'amb' && sel.type !== 'bus') return [];
        if (modo && sel.type && sel.type !== modo) return [];
        const codigo = String(sel.code != null ? sel.code : (sel.id != null ? sel.id : ''));
        if (!codigo) return [];
        const codigos = [codigo];
        if (red === 'tmb' && sel.type === 'metro') codigos.push('m' + codigo.split(',')[0]);
        if (red === 'amb') codigos.push(codigo.padStart(6, '0'));
        const out = [], vistas = new Set();
        for (const r of T.lista) {
            for (const cod of codigos) {
                const k = r.stops.indexOf(cod);
                if (k < 0) continue;
                for (const j of [k, k + 1, k + 2]) {
                    const id = r.stops[j];
                    if (!id || vistas.has(id)) continue;
                    const par = T.par.get(id);
                    if (!par) continue;
                    vistas.add(id);
                    out.push({ id: String(id).replace(/^m/, ''), lat: par[1], lon: par[2], peso: 99 });
                }
            }
            if (out.length >= 12) break;
        }
        return out.slice(0, 12);
    }
    function conSeleccionada(red, sondas, modo) {
        const extra = sondasSeleccionada(red, modo);
        if (!extra.length) return sondas;
        const ids = new Set(sondas.map(x => String(x.id)));
        return sondas.concat(extra.filter(x => !ids.has(String(x.id))));
    }

    // --- metro ---------------------------------------------------------------
    // AMB publica minutos por estación y sentido. Usar solo secuencias
    // contiguas del día de servicio: con obras puede haber dos T5 disjuntos.
    const destinoTram = s => normTxt(s).replace(/ /g, '');
    const tablasTram = new WeakMap();
    function tablaTram(dia) {
        if (tablasTram.has(dia)) return tablasTram.get(dia);
        const codigos = new Map(), par = new Map(), lista = [], rec = new Map();
        for (const [nombre, lat, lon, ida, vuelta] of TRAM_STOPS) {
            par.set(nombre, [nombre, lat, lon]);
            for (const code of [ida, vuelta]) if (code != null) codigos.set(String(code), nombre);
        }
        for (const [num, paradas] of Object.entries(TRAM_LINES)) {
            const linea = 'T' + num, grupos = new Map();
            paradas.forEach(([nombre, lat, lon], i) => {
                let cerca, radio = 150;
                for (const s of dia.s) {
                    const d = distCoords([lat,lon], s);
                    if (d < radio) { radio = d; cerca = s; }
                }
                if (!cerca) return;
                for (const [l, dest, minutos] of cerca[3]) {
                    if (l !== linea || !minutos.length) continue;
                    if (!grupos.has(dest)) grupos.set(dest, []);
                    grupos.get(dest).push({ nombre, i, amb: cerca[2], minutos });
                }
            });
            for (const [destino, filas] of grupos) {
                if (filas.length < 2 || filas.some((f,i) => f.i !== filas[0].i+i)) continue;
                if (destinoTram(filas[0].amb) === destinoTram(destino)) filas.reverse();
                if (destinoTram(filas.at(-1).amb) !== destinoTram(destino)) continue;
                const times = [], acum = [0];
                for (let i=1; i<filas.length; i++) {
                    const prev = filas[i-1].minutos;
                    const tramos = filas[i].minutos.map((m,k) => m-prev[k]).filter(m => m>0 && m<=10).sort((a,b)=>a-b);
                    if (!tramos.length) break;
                    const t = tramos[Math.floor(tramos.length/2)];
                    times.push(t); acum.push(acum.at(-1)+t);
                }
                if (times.length !== filas.length-1) continue;
                const id = linea + '|' + destino;
                const r = { id, lineaUp: linea, destino, destNorm:normTxt(destino), filas, times, acum,
                    stops: filas.map(f=>f.nombre) };
                lista.push(r);
                rec.set(id,r);
            }
        }
        const tabla = { codigos, lista, par, rec };
        tablasTram.set(dia,tabla);
        return tabla;
    }

    // Los dos operadores reutilizan números y un mismo coche puede
    // anunciar varias vueltas. Solo situar el paso inminente de cada uno.
    function pasosTram(tabla, datos, ahora) {
        const activos = new Map();
        for (const x of datos) {
            if (!x || x.vehicleId == null || !String(x.vehicleId).trim()) continue;
            const linea = String(x.lineName || '').toUpperCase().replace(/^T?([1-6])$/, 'T$1');
            const cod = tabla.codigos.get(String(x.code));
            const r = tabla.lista.find(p => p.lineaUp === linea && destinoTram(p.destino) === destinoTram(x.destination));
            if (!r || !cod) continue;
            const k = r.stops.indexOf(cod);
            if (k < 0) continue;
            const at = tramHoraEpoch(x.arrivalTime, ahora);
            if (!Number.isFinite(at) || at < ahora-3000 || at > ahora+600000) continue;
            const clave = 'tram:' + (Number(linea.slice(1)) <= 3 ? 'baix:' : 'besos:') + x.vehicleId;
            if (activos.has(clave) && activos.get(clave).at <= at) continue;
            activos.set(clave, { clave, matricula:true, red:'tram', modo:'tram', linea, cod,
                destino:r.destino, at, datoDesdeRele: datos.frescura?.desde, vehiculoTram:String(x.vehicleId) });
        }
        return [...activos.values()].filter(v => {
            const r = tabla.rec.get(v.linea+'|'+v.destino), k = r.stops.indexOf(v.cod);
            return k > 0 && v.at-ahora <= r.times[k-1]*60000;
        });
    }

    function horarioTram(tabla, inicio, ahora) {
        const pasos = [];
        for (const r of tabla.lista) {
            const [origen] = r.filas;
            origen.minutos.forEach((m,i) => {
                if (inicio + m*60000 > ahora) return;
                const horas = r.filas.map(f=>inicio+f.minutos[i]*60000);
                const k = horas.findIndex(h=>h>ahora);
                if (k <= 0 || !horas.every((h,j) => Number.isFinite(h) && (!j || h>=horas[j-1] && h-horas[j-1]<=600000))) return;
                pasos.push({ clave:'tram:plan:'+r.id+':'+horas[0], matricula:true, red:'tram', modo:'tram',
                    linea:r.lineaUp, destino:r.destino, cod:r.stops[k], at:horas[k], horarioTram:true,
                    tiemposTram:horas.slice(1).map((h,j)=>Math.max(.4,(h-horas[j])/60000)) });
            });
        }
        return pasos;
    }

    async function horarioTramActual() {
        const d = await ensureTramSched();
        const ahora = Date.now();
        const civil = Object.fromEntries(horaCivilTram.formatToParts(ahora).map(p=>[p.type,p.value]));
        const fecha = civil.year + civil.month + civil.day;
        const dia = [d?.hoy,d?.ayer].find(x => x && x.fecha === fecha);
        if (!dia) return null;
        const inicio = tramHoraEpoch(civil.year+'-'+civil.month+'-'+civil.day+'T00:00:00',ahora);
        const anterior = [d.ayer,d.hoy].find(x => x && x.fecha === new Date(inicio-12*3600000).toISOString().slice(0,10).replace(/-/g,''));
        return { tabla:tablaTram(dia), inicio, anterior };
    }

    async function tramoTram(lineId, origen, destino) {
        const actual = await horarioTramActual();
        const r = actual?.tabla.lista.find(p => p.lineaUp === 'T'+lineId && destinoTram(p.destino) === destinoTram(destino));
        if (!r) return null;
        const k = r.stops.findIndex(s=>destinoTram(s) === destinoTram(origen));
        if (k < 0 || k === r.stops.length-1) return null;
        return r.stops.slice(k).map((nombre,i) => {
            const [name,lat,lon] = actual.tabla.par.get(nombre);
            return { name, lat, lon, hl:i===0 || nombre===r.stops.at(-1) };
        });
    }

    async function deTram(b, salida, gen) {
        if (typeof TRAM_LINES === 'undefined' || typeof tramStopTimes !== 'function'
            || !window.Capas?.on('tram') || !TRAM_STOPS.some(p=>b.contains([p[1],p[2]]))) return;
        const [actual, datos] = await Promise.all([horarioTramActual(), tramStopTimes().catch(()=>null)]);
        if (!actual || gen !== refrescaGen) return;
        const { tabla, inicio, anterior } = actual;
        TABLA.tram = tabla;
        const ahora = Date.now();
        if (datos?.length && !datos.frescura?.obsoleto) salida.push(...pasosTram(tabla,datos,ahora));
        else {
            salida.push(...horarioTram(tabla,inicio,ahora));
            if (anterior && ahora-inicio < 4*3600000) {
                const f = anterior.fecha;
                const ayer = tramHoraEpoch(f.slice(0,4)+'-'+f.slice(4,6)+'-'+f.slice(6)+'T00:00:00',ahora);
                for (const v of horarioTram(tablaTram(anterior),ayer,ahora)) {
                    const r = tabla.rec.get(v.linea+'|'+v.destino);
                    if (r && r.stops.join('|') === tablaTram(anterior).rec.get(r.id).stops.join('|')) salida.push(v);
                }
            }
        }
    }

    async function deMetro(b, salida, gen) {
        if (!window.Capas || !window.Capas.on('metro')) return;
        if (typeof getMetroStations !== 'function' || (typeof RELAY === 'undefined' || !RELAY)) return;
        // Los códigos de andén ya están en el GTFS local. No esperar a
        // descargar de nuevo todas las estaciones para consultar iMetro.
        const locales = (ULTIMAS.tmb || []).filter(x => /^m\d+$/.test(x[0]));
        const todas = locales.length ? locales.map(([id, name, lat, lon]) =>
            ({ id: id.slice(1), name, lat, lon })) : await getMetroStations().catch(() => []);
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

        const sondas = conSeleccionada('tmb', reparte(dentro, SONDAS_METRO, b), 'metro');
        iniciaCarga('metro', gen);
        const res = await sondeaVivo('metro', sondas);
        apuntaSondas(res, gen);
        if (res.length && res.every(x => x == null)) return horarioTmb('metro', sondas, salida);

        const porTren = new Map();
        const ahoraM = Date.now();
        res.forEach(d => (d || []).forEach(via => {
            const frescura = (d && d._frescura) || { obsoleto: false, desde: ahoraM };
            const cod = 'm' + via.codi_estacio;
            (via.propers_trens || []).slice(0, 3).forEach(tr => {
                // temps_restant es relativo a cuando nació el dato en el
                // relé, no a esta recepción: una copia stale de 120 s con
                // «faltan 240» son 120 s reales. La firma de congelado
                // sigue usando el crudo (segCrudo), que es lo que se repite.
                const segCrudo = tr.temps_restant;
                if (segCrudo == null || segCrudo < -60 || segCrudo > 1800) return;
                const at = frescura.desde + segCrudo * 1000;
                const seg = (at - ahoraM) / 1000;
                // seg ligeramente negativo = acaba de pasar la sonda:
                // avance() lo sitúa más allá, como en bus/AMB. Más allá de
                // 3 min ya no es ese tren en esta sonda, es historia.
                if (seg < -180) return;
                const mat = tr.codi_servei && String(tr.codi_servei).trim() !== '0'
                    ? String(tr.codi_servei).trim() : '';
                const dedup = mat
                    ? 'M' + (tr.nom_linia || '') + ':' + (tr.codi_trajecte || '') + ':' + mat
                    : 'M' + (tr.nom_linia || '') + ':' + cod + ':' + (tr.codi_trajecte || '') + ':' + Math.round(seg / 30);
                // Una misma matrícula en DOS estaciones aporta dos horas.
                // Solo colapsar duplicados de la misma estación aquí.
                const muestra = mat ? dedup + ':' + cod : dedup;
                const ya = porTren.get(muestra);
                if (ya && ya.seg <= seg) return;
                porTren.set(muestra, {
                    clave: mat ? dedup : '',
                    matricula: !!mat,
                    red: 'tmb', modo: 'metro', linea: tr.nom_linia || '',
                    destino: tr.desti_trajecte || '', cod, seg, segCrudo, at,
                    datoDesdeRele: frescura.desde, obsoletoRele: !!frescura.obsoleto
                });
            });
        }));
        porTren.forEach(v => salida.push(v));
    }

    // --- bus TMB -------------------------------------------------------------
    async function deBus(b, salida, gen) {
        if (!window.Capas || !window.Capas.on('bus')) return;
        if ((typeof RELAY === 'undefined' || !RELAY)) return;
        /* v244: la geometría pintada se PIDE, pero no se espera. Son 620 KB,
         * y esperarlos dejaba la ciudad entera sin un solo bus hasta que
         * bajara el fichero: con red lenta, o con la petición colgada, no
         * se pintaba nada nunca. Es justo la regresión de v166 que vigila
         * tests/test_estimados_regresion.js, y había vuelto por aquí.
         * Los buses salen ya sobre el recorrido compilado, que para eso
         * está; cuando la geometría llega, 'redlista' limpia la caché de
         * trazos y el siguiente frame los pega a la línea dibujada. */
        if (window.Red && typeof window.Red.cargaBus === 'function') {
            try {
                const p = window.Red.cargaBus();
                if (p && typeof p.catch === 'function') p.catch(() => 0);
            } catch { /* pedirla es una mejora, no un requisito */ }
        }
        const todas = TABLA.tmb.par && typeof ensureTmbStops === 'function'
            ? await paradasDe('tmb', ensureTmbStops) : [];
        const dentro = [];
        for (const x of todas) {
            if (String(x[0]).startsWith('m')) continue;
            if (b.contains([x[2], x[3]])) dentro.push({ id: String(x[0]), lat: x[2], lon: x[3], peso: (x[5] || []).length });
        }
        if (!dentro.length) return;

        const sondas = conSeleccionada('tmb', reparte(dentro, SONDAS_BUS, b), 'bus');
        iniciaCarga('bus', gen);
        const res = await sondeaVivo('bus', sondas);
        apuntaSondas(res, gen);
        if (res.length && res.every(x => x == null)) return horarioTmb('bus', sondas, salida);

        const ahora = Date.now();
        res.forEach((d, i) => {
            // iTransit da hora absoluta (no se corrige), pero la edad y el
            // stale del relé se declaran en la ficha igual que en metro.
            const frescura = (d && d._frescura) || { obsoleto: false, desde: ahora };
            const parada = (((d || {}).parades || [])[0]) || {};
            const cod = String(sondas[i].id);
            (parada.linies_trajectes || []).forEach(l => {
                const sentit = String(l.id_sentit || l.desti_trajecte || '');
                (l.propers_busos || []).slice(0, 3).forEach(bus => {
                    if (!bus.temps_arribada) return;
                    const seg = (bus.temps_arribada - ahora) / 1000;
                    // v211: recién pasado por la sonda (parado en la
                    // parada o arrancando) sigue pintándose 3 min más
                    // allá de la sonda, no desaparece al llegar.
                    if (seg < -180 || seg > 1800) return;
                    // En iTransit los viajes aún no asignados traen id_bus="0":
                    // jamás usar "0" como matrícula o todos los buses sin asignar
                    // de V27 colisionan en un único icono que cruza la ciudad.
                    const idBus = matriculaValida(bus.id_bus);
                    salida.push({
                        clave: idBus ? (`B${l.nom_linia || ''}:${sentit}:${idBus}`) : '',
                        matricula: !!idBus,
                        red: 'tmb', modo: 'bus', linea: l.nom_linia || '',
                        destino: l.desti_trajecte || '', cod, seg,
                        at: Number(bus.temps_arribada),
                        datoDesdeRele: frescura.desde, obsoletoRele: !!frescura.obsoleto
                    });
                });
            });
        });
    }

    // --- AMB: metropolitanos y NitBus ---------------------------------------
    async function deAmb(b, salida, gen) {
        if (!window.Capas || !window.Capas.on('amb')) return;
        if (typeof ensureAmbStops !== 'function' || typeof ambLiveStop !== 'function') return;
        const todas = await paradasDe('amb', ensureAmbStops);
        const dentro = [];
        for (const x of todas) {
            if (b.contains([x[2], x[3]])) dentro.push({ id: String(x[0]), lat: x[2], lon: x[3], peso: (x[5] || []).length });
        }
        if (!dentro.length) return;

        const sondas = conSeleccionada('amb', reparte(dentro, SONDAS_AMB, b), 'bus');
        const res = await Promise.all(sondas.map(x => ambLiveStop(x.id).catch(() => null)));
        apuntaSondas(res, gen);
        const ahora = Date.now();
        res.forEach((lista, i) => {
            // ambLiveStop (app.js) ya fecha el relativo desde el nacimiento
            // del dato y adjunta la frescura: aquí solo se declara.
            const frescura = (lista && lista.frescura)
                || { obsoleto: !!(lista && lista.obsoleto), desde: ahora };
            const porLinea = new Map();
            (lista || []).slice().sort((a, b2) => (a.at || 0) - (b2.at || 0)).forEach(x => {
                const llave = (x.line || '') + '|' + (x.dest || '');
                const n = (porLinea.get(llave) || 0) + 1;
                porLinea.set(llave, n);
                if (n > 3) return;   // como bus/metro: 3 por línea y sonda
                const seg = (x.at - ahora) / 1000;
                if (!x.at || seg < -60 || seg > 1800) return;
                salida.push({
                    clave: '',
                    matricula: false,
                    red: 'amb', modo: 'amb', linea: x.line || '',
                    destino: x.dest || '', cod: String(sondas[i].id), seg,
                    at: Number(x.at),
                    datoDesdeRele: frescura.desde, obsoletoRele: !!frescura.obsoleto
                });
            });
        });
    }

    // v185: mismo vehículo visto desde varias sondas = misma salida
    // estimada (salida0) y posición casi igual. Antes bastaban 3,2
    // paradas o 1.150 m para fusionar: tres vehículos juntos de la misma
    // línea se convertían en uno o dos al cambiar de sondas con el zoom.
    function esDuplicado(x, c) {
        // Dos matrículas distintas son dos vehículos, siempre. Pero el
        // mismo bus puede venir con matrícula desde una sonda y sin
        // asignar (id_bus=0) desde otra: sin este caso se pintaba dos
        // veces. Umbral más estrecho que sin matrícula en ambos.
        if (x.v.matricula && c.v.matricula) return false;
        if (x.v.red !== c.v.red || x.v.linea !== c.v.linea || x.r !== c.r) return false;
        const dSalida = Math.abs(x.salida0 - c.salida0);
        const dU = Math.abs(x.u - c.u);
        const dGeo = (x.posPrelim && c.posPrelim) ? distCoords(x.posPrelim, c.posPrelim) : Infinity;
        if (x.v.matricula || c.v.matricula)
            return dSalida <= 0.9 && dU <= 0.7;
        return (dSalida <= 1.2 && dU <= 1.1)
            || (dU <= 0.45 && dGeo <= 320 && dSalida <= 2.2);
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

    // Para el mismo servicio, acotar la posición entre dos predicciones
    // contiguas. Nunca combinar matrículas ausentes, recorridos distintos,
    // relojes obsoletos ni vueltas ambiguas de una línea circular.
    function acotaEntreSondas(grupo) {
        const c = grupo.find(x => x.v.seg >= 0 && !x.v.obsoletoRele);
        if (!c || !c.k) return null;
        const { r, k, v } = c;
        const previo = grupo.find(x => x.r === r && x.k === k - 1
            && !x.v.obsoletoRele && x.v.seg <= 0);
        if (!previo || [k - 1, k].some(i => r.stops.lastIndexOf(r.stops[i]) !== i)) return null;
        const min = (v.at - previo.v.at) / 60000;
        const previsto = r.acum[k] - r.acum[k - 1];
        // Una pareja incompatible puede ser otro viaje con el mismo id.
        // Mantener el horario si la velocidad se saldría del doble o la mitad.
        if (min < Math.max(0.4, previsto / 2) || min > previsto * 2) return null;
        const times = r.times.slice();
        times[k - 1] = min;
        c.reloj = { stops: r.stops, times };
        c.u = avance(c.reloj, k, v.seg / 60);
        return c;
    }

    function resuelveIdentidades(crudos) {
        const candidatos = [], porId = new Map();
        const ahora = Date.now();
        for (const v of crudos) {
            const tabla = TABLA[v.red];
            if (!tabla || !tabla.rec || !Number.isFinite(v.at)) continue;
            const r = recorrido(v.red, v.linea, v.destino, v.cod);
            if (!r) continue;
            const k = r.stops.indexOf(v.cod);
            // Todas las sondas usan el mismo instante, incluso si una tardó más.
            v.seg = (v.at - ahora) / 1000;
            const reloj = v.tiemposTram ? { stops:r.stops, times:v.tiemposTram } : r;
            const u = avance(reloj, k, v.seg / 60);
            const salida0 = (v.at / 60000) - r.acum[k];
            v.salida0 = salida0;
            const c = { v, r, reloj, tabla, u, salida0, k };
            if (v.matricula && v.clave) {
                if (!porId.has(v.clave)) porId.set(v.clave, []);
                porId.get(v.clave).push(c);
            } else if (u >= 0) candidatos.push(c);
        }
        // En ausencia de pareja fiable, preferir la hora más cercana al
        // presente. Una parada recién pasada pesa más que una a 15 min.
        const prioridad = (a, b) => Number(!!a.v.obsoletoRele) - Number(!!b.v.obsoletoRele)
            || Math.abs(a.v.seg) - Math.abs(b.v.seg)
            || Number(a.v.seg < 0) - Number(b.v.seg < 0);
        for (const grupo of porId.values()) {
            grupo.sort(prioridad);
            const valido = acotaEntreSondas(grupo) || grupo.find(x => x.u >= 0);
            if (valido && valido.u >= 0) candidatos.push(valido);
        }
        candidatos.sort(prioridad);

        // 1. Deduplicar dentro de la misma vuelta: sin matrícula (como en AMB
        // L80), cinco paradas seguidas ven el MISMO autobús con ligeras
        // diferencias entre el horario GTFS y el tráfico real del día.
        const unicos = [];
        for (const c of candidatos) {
            c.posPrelim = puntoDe(c.tabla.par, c.reloj || c.r, c.u, c.v.linea, c.v.modo);
            const dup = unicos.find(x => esDuplicado(x, c));
            if (!dup) { unicos.push(c); continue; }
            // Mismo vehículo con y sin matrícula: se conserva la posición
            // del candidato más cercano a su sonda (orden por seg) pero
            // la identidad estable de la matrícula.
            if (c.v.matricula && !dup.v.matricula) {
                dup.v.clave = c.v.clave;
                dup.v.matricula = true;
            }
        }

        // 2. Emparejar con vehículos vivos por continuidad física, con
        // asignación global (menor diferencia primero): un vivo no se lo
        // queda el primer candidato que pase si otro está más cerca.
        const usados = new Set();
        const pares = [];
        unicos.forEach((c, ci) => {
            if (c.v.matricula && c.v.clave) { usados.add(c.v.clave); return; }
            vivos.forEach((ya, clave) => {
                if (!ya.datos || ya.datos.red !== c.v.red || ya.datos.linea !== c.v.linea) return;
                if (ya.r !== c.r || ya.u == null) return;
                const uEsp = conElReloj(c.r, ya.u, ahora - (ya.uSello || ahora));
                const diff = c.u - uEsp;
                const dSalida = (ya.datos.salida0 != null)
                    ? Math.abs(c.salida0 - ya.datos.salida0) : Infinity;
                // Ventana normal por continuidad física; ventana ancha
                // solo si la salida estimada coincide (mismo viaje con
                // un salto de retraso): identidad estable en vez de
                // fantasma + icono nuevo conviviendo un minuto.
                const vale = (diff >= -1.2 && diff <= 2.2)
                    || (dSalida <= 1.0 && diff >= -2.5 && diff <= 3.5);
                if (!vale) return;
                pares.push({ ci, clave, coste: Math.abs(diff) + (Number.isFinite(dSalida) ? dSalida * 0.5 : 0) });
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

    // Pintado de UNA fuente en cuanto llega: metro, bus y AMB ya no se
    // esperan ni se tumban entre sí. El barrido va acotado a su modo.
    function pintaCrudos(crudos, modo) {
        revisaTrazado();
        const unicos = resuelveIdentidades(crudos);
        const vistos = new Set();

        const pintaUno = ({ v, r: ruta, reloj: r = ruta, tabla, u: uCrudo, k }) => {
            let u = uCrudo;
            const ya = vivos.get(v.clave);
            const mismaRuta = ya && ya.r === ruta && ya.u != null;
            if (mismaRuta) {
                // Una demora mantenida no acumula avance en un reloj ficticio.
                // La referencia de la corrección es el último plan mostrado.
                const ms = Date.now() - ya.uSello;
                const uReloj = posicionAnimada(ya, ms);
                u = limitaCorreccion(u, uReloj);
                // v192: si la estimación nueva va por detrás (retraso
                // creciente), el icono se queda quieto esperando a que
                // la estimación le alcance: ni marcha atrás ni seguir
                // avanzando de mentira por delante de la ficha.
                const uVista = ya.uActual != null ? ya.uActual : uReloj;
                if (u < uVista) u = uVista;
            }
            v.u = u;
            v.uCrudo = uCrudo;

            const pos = puntoDe(tabla.par, r, u, v.linea, v.modo);
            if (!pos) return;
            v.pos = pos;
            v.faltan = v.seg / 60;

            const j = Math.max(0, Math.min(r.stops.length - 2, Math.floor(u)));
            v.siguiente = (tabla.par.get(r.stops[j + 1]) || ['?'])[0];
            v.origen = (tabla.par.get(r.stops[0]) || [''])[0];
            // Instantes de la ficha: anclados a la hora API en la
            // sonda (v.at) con signo correcto si la siguiente está
            // más allá de la sonda, pero nunca antes de lo que el
            // icono pintado puede llegar: si la corrección va
            // acotada por detrás, la cuenta atrás sigue al icono;
            // si el icono espera por retraso creciente, manda la
            // API. Cuenta atrás, pill e icono, misma historia.
            const ahoraMs = Date.now();
            const tramoJ = Math.max(0.4, r.times[j] || 1);
            const llegaApi = instanteEnParada(r, k, v.at, j + 1);
            const llegaIcono = ahoraMs + minutosEntre(r, u, j + 1) * 60000;
            v.llegaEn = llegaApi != null ? Math.max(llegaApi, llegaIcono) : llegaIcono;
            v.faltanSig = Math.max(0, (v.llegaEn - ahoraMs) / 60000);
            // «Salió de» solo si de verdad ya salió: con el icono
            // esperando por delante de la estimación, la salida de
            // la parada anterior puede aún estar en el futuro y la
            // ficha no debe decir que salió antes de llegar.
            const salioEn = v.llegaEn - tramoJ * 60000;
            v.anterior = salioEn <= ahoraMs ? (tabla.par.get(r.stops[j]) || [''])[0] : '';
            v.salioEn = salioEn <= ahoraMs ? salioEn : null;
            const proximas = [];
            let acumMin = v.faltanSig;
            for (let m = j + 1; m < r.stops.length && proximas.length < 4; m++) {
                const par = tabla.par.get(r.stops[m]);
                if (par) proximas.push({ nom: par[0], min: acumMin, en: ahoraMs + acumMin * 60000 });
                acumMin += Math.max(0.4, r.times[m] || 1);
            }
            v.proximas = proximas;
            // v214: recorrido real que le queda a este vehículo, para
            // «Voy a cogerlo»: paradas siguientes con su hora estimada.
            v.cogible = [];
            let acumCoger = v.faltanSig;
            for (let m = j + 1; m < r.stops.length; m++) {
                const par = tabla.par.get(r.stops[m]);
                if (par) v.cogible.push({ name: par[0], lat: par[1], lon: par[2],
                    en: ahoraMs + acumCoger * 60000 });
                acumCoger += Math.max(0.4, r.times[m] || 1);
            }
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
            // Metro relativo repetido = mismo dato: su edad corre desde
            // la primera firma, no desde esta recepción.
            v.firmaDato = v.modo === 'metro'
                ? [v.red, v.linea, v.cod, v.destino || '',
                   v.segCrudo != null ? v.segCrudo : v.seg].join('|') : '';
            if (v.firmaDato && datosCaducadosEst.has(v.clave + '\n' + v.firmaDato)) return;
            // Edad real: la del relé si la trae, y con la misma firma de
            // metro la más vieja de las dos (repetir no rejuvenece).
            const desdeRele = Number.isFinite(v.datoDesdeRele) ? v.datoDesdeRele : ahoraMs;
            v.datoDesde = (v.firmaDato && ya && ya.datos
                && ya.datos.firmaDato === v.firmaDato && ya.datos.datoDesde)
                ? Math.min(ya.datos.datoDesde, desdeRele) : desdeRele;
            vistos.add(v.clave);
            coloca(v, r, ruta);
        };
        // Un vehículo que explota al pintarse no se lleva a los demás.
        unicos.forEach(x => {
            try { pintaUno(x); }
            catch (e) { console.warn('[estimados] coloca', x && x.v && x.v.clave, e && e.message); }
        });
        barre(vistos, unicos, modo);
        destaca();
        aplicaCapas();
        if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
    }

    async function refresca(opc) {
        const m = elMapa();
        if (!m) return;
        // v191 «solo paradas»: ni sondas ni borrado; ocultos y al volver
        // capaschange refresca con la misma identidad.
        if (window.Capas && window.Capas.verTransportes && !window.Capas.verTransportes()) { aplicaCapas(); return; }
        // Al encuadrar una línea cabe toda la ciudad. Mantener solo el
        // vehículo elegido y limitar las sondas al entorno de la parada.
        const lejos = m.getZoom() < ZOOM_MIN;
        const sel = window.salidaMapa;
        const parada = lejos && sel && sel.prefijo === 'e:' && sel.parada;
        if (lejos && !parada) {
            // La zona de lejos no da por cubierta la vista de cerca, y lo
            // que viniera en vuelo para otra vista ya no pinta.
            ultimaZona = null;
            refrescaGen++;
            limpia();
            return;
        }
        // En vuelo sin cambio de vista: el ciclo pedido no se pierde, va
        // al acabar. Con vista nueva manda lo que se mira: relevo por
        // generación y la respuesta de la zona antigua no pisa la nueva.
        if (pidiendo && !(opc && opc.vista)) { refrescoPendiente = true; return; }
        pidiendo = true;
        const gen = ++refrescaGen;
        limpiaCarga();
        vueloGen = gen;
        refrescoPendiente = false;
        sondasCaidas = 0; sondasTotales = 0;
        let plazoVencido = false, falloFuente = false;
        if (!yaPinto) pintaContador('carga');
        try {
            const tmb = cargaTmb(), amb = cargaAmb();
            const b = parada ? L.latLng(parada.lat, parada.lon).toBounds(1600) : m.getBounds().pad(0.25);
            ultimaZona = b;
            // El mismo centro y zoom conservan las sondas al cambiar de
            // pantalla. Se cubre un margen para los vehículos que se acercan.
            const centro = b.getCenter?.();
            const radio = Math.max(700, 5000 * 2 ** (13 - m.getZoom()));
            const zonaTmb = !parada && centro?.toBounds ? centro.toBounds(2 * radio) : b;
            // Plazo total ajustable (window.ESTIMADOS_PLAZO_MS, como en
            // v163): en producción 25 s; quien lo necesita corto es quien
            // comprueba que el plazo duro existe sin esperarlo de verdad
            // (tests/test_estimados_cuelgue.js).
            const plazo = Number(window.ESTIMADOS_PLAZO_MS) > 0
                ? Number(window.ESTIMADOS_PLAZO_MS) : PLAZO_DURO;
            // Cada fuente con su salida y su catch: la que lanza pinta lo
            // que hubiera acumulado y no descarta a las demás; la que se
            // cuelga no retiene a las que ya llegaron.
            const fuente = (modo, fn, lista) => {
                const crudos = [];
                return Promise.resolve(lista).then(() => {
                        if (gen === refrescaGen) return fn(lista === tmb ? zonaTmb : b, crudos, gen);
                    })
                    .then(() => { if (gen === refrescaGen) pintaCrudos(crudos, modo); })
                    .catch(e => {
                        falloFuente = true;
                        console.warn('[estimados] ' + modo, e && e.message);
                        if (gen === refrescaGen && crudos.length) {
                            try { pintaCrudos(crudos, modo); }
                            catch (e2) { console.warn('[estimados] parcial ' + modo, e2 && e2.message); }
                        }
                    }).finally(() => terminaCarga(modo, gen, crudos.some(x => !x.horarioTmb)));
            };
            let temporizador = null;
            const llego = await Promise.race([
                Promise.all([fuente('tram', deTram), fuente('metro', deMetro, tmb),
                    fuente('bus', deBus, tmb), fuente('amb', deAmb, amb)]).then(() => true),
                new Promise(r => { temporizador = setTimeout(() => r(false), plazo); })
            ]);
            clearTimeout(temporizador);
            if (!llego && gen === refrescaGen) {
                // Plazo vencido honesto: parciales pintados se quedan, lo
                // tardío de esta generación fuera, el siguiente ciclo entra.
                console.warn('[estimados] plazo de ' + plazo + ' ms vencido; parciales conservados');
                plazoVencido = true;
                refrescaGen++;
            }
        } catch (e) {
            falloFuente = true;
            console.warn('[estimados] ciclo', e && e.message);
        } finally {
            if (vueloGen === gen) {
                limpiaCarga();
                vueloGen = 0;
                pidiendo = false;
                // v216: contador solo en carga/cero/fallo, con texto
                // traducido y honesto; al pintar vehículos se retira.
                const trenes = (window.Vehiculos && window.Vehiculos.cuantos) || 0;
                if (m.getZoom() < ZOOM_MIN) { /* de lejos el contador no canta */ }
                else if (vivos.size + trenes > 0) { yaPinto = true; pintaContador('pintado'); }
                else if (plazoVencido || falloFuente || sondasCaidas > 0) pintaContador('fallo');
                else pintaContador('cero');
                if (refrescoPendiente) { refrescoPendiente = false; setTimeout(() => refresca(), 0); }
            }
        }
    }

    function limpia() {
        limpiaCarga();
        if (!capa) return;
        if (window.Fichas && window.Fichas.cierraVehiculo) {
            vivos.forEach(x => window.Fichas.cierraVehiculo(x.marker));
        }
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
        const sel = window.salidaMapa;
        const elegido = sel && sel.prefijo === 'e:' ? sel.actualiza(vivos) : null;
        const m = elMapa();
        const cerca = !m || m.getZoom() >= ZOOM_MIN;
        vivos.forEach((x, id) => {
            const el = x.marker.getElement && x.marker.getElement();
            if (!el) return;
            if (el.classList) el.classList.toggle('veh-itinerario', elegido === id);
            if (!window.Capas) return;
            const ver = elegido === id || cerca && (!window.Capas.verTransportes || window.Capas.verTransportes())
                && window.Capas.on(x.datos.modo)
                && (!window.Capas.lineaOn || window.Capas.lineaOn(x.datos.modo, x.datos.linea));
            el.style.display = ver ? '' : 'none';
            if (!ver && window.Fichas && window.Fichas.cierraVehiculo)
                window.Fichas.cierraVehiculo(x.marker);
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
        let espera = null, estabaLejos = m.getZoom() < ZOOM_MIN;
        m.on('moveend zoomend', () => {
            if (typeof window.reparteVehiculos === 'function') window.reparteVehiculos();
            if (m.getZoom() < ZOOM_MIN) {
                if (window.salidaMapa && window.salidaMapa.prefijo === 'e:') {
                    aplicaCapas();
                    if (!estabaLejos) refresca({ vista: true });
                    estabaLejos = true;
                    return;
                }
                estabaLejos = true;
                refresca();   // limpia e invalida la zona/vuelo anterior
                return;
            }
            if (window.Encuadre && window.Encuadre.siguiendo) return;
            if (estabaLejos) {
                // Vuelta a zoom útil: antes el encuadre de cerca caía
                // «dentro» de la zona enorme de lejos y no se pintaba
                // nada hasta el intervalo. Ahora se pide ya.
                estabaLejos = false;
                clearTimeout(espera);
                refresca({ vista: true });
                return;
            }
            // v185: zoom-in sobre lo mismo NO re-pregunta con otras
            // sondas: los vehículos que se ven son los mismos, en el
            // mismo sitio. Solo se refresca si el encuadre sale de la
            // zona ya preguntada (zoom-out o desplazamiento grande).
            // ultimaZona la pone refresca() al preguntar de verdad:
            // ponerla aquí daba por pedida una zona cuyo ciclo moría
            // en `pidiendo` y el pan se perdía hasta el intervalo.
            const b = m.getBounds().pad(0.25);
            if (ultimaZona && ultimaZona.contains(b.getNorthEast()) && ultimaZona.contains(b.getSouthWest())) return;
            clearTimeout(espera); espera = setTimeout(() => refresca({ vista: true }), 700);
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

    // v232: igual que en vehicles.js, para los vehículos calculados.
    function abreFicha(clave) {
        const id = String(clave || '').replace(/^e:/, '');
        const vivo = vivos.get(id);
        const mk = vivo && vivo.marker;
        if (!mk || typeof mk.fire !== 'function') return false;
        try { mk.fire('click'); return true; } catch { return false; }
    }
    function posicionDe(clave) {
        const id = String(clave || '').replace(/^e:/, '');
        const vivo = vivos.get(id);
        const mk = vivo && vivo.marker;
        if (!mk || typeof mk.getLatLng !== 'function') return null;
        const p = mk.getLatLng();
        return p ? { lat: p.lat, lon: p.lng, desde: vivo.datos?.datoDesde,
            obsoleto: !!vivo.datos?.obsoletoRele } : null;
    }

    // v232: igual que en vehicles.js, pero aquí además sirve la lista de
    // próximas paradas: un bus calculado que aún está tres paradas antes
    // también es «el que viene a tu parada».
    // v234: a qué hora llega a esa parada el vehículo que ya sabes cuál es.
    // claveParaParada lo calculaba para elegir entre varios y lo tiraba; aquí
    // se devuelve, porque la cuenta de «llega a tu parada en» lo necesita
    // cuando la salida no traía hora (el caso del recorrido desplegado).
    function etaEnParada(clave, parada) {
        const id = String(clave || '').replace(/^e:/, '');
        const v = vivos.get(id);
        const d = v && v.datos;
        if (!d) return null;
        const P = String(parada || '').toLowerCase().trim();
        if (!P) return null;
        const casa = (a, b) => a && b && (a === b || a.includes(b) || b.includes(a));
        if (casa(String(d.siguiente || '').toLowerCase().trim(), P)) {
            return Number.isFinite(d.llegaEn) ? d.llegaEn : null;
        }
        const p = (d.cogible || []).find(x => casa(String(x.name || '').toLowerCase().trim(), P))
            || (d.proximas || []).find(x => casa(String(x.nom || '').toLowerCase().trim(), P));
        return p && Number.isFinite(p.en) ? p.en : null;
    }

    function claveParaParada(linea, parada, cuando) {
        const L = String(linea || '').toUpperCase().trim();
        const P = String(parada || '').toLowerCase().trim();
        if (!L || !P) return null;
        const casa = (a, b) => a && b && (a === b || a.includes(b) || b.includes(a));
        // Como en vehicles.js: con hora esperada manda el parecido, no el
        // primero de la línea. Dos 47 seguidos son dos buses distintos.
        const quiero = Number.isFinite(cuando) ? cuando : null;
        // La parada y el modelo de posiciones miden la misma llegada con dos
        // reglas distintas y se separan minutos: pedir que coincidan al cuarto
        // de minuto era pedir que no coincidieran nunca. Seis minutos de
        // margen; y si de esa línea solo viene UNO hacia tu parada, es ese,
        // porque no hay otro que pueda ser (hasta 20 min, por no agarrar el
        // de dentro de media hora).
        const TOLERANCIA = 360000, TOLERANCIA_UNICO = 1200000;
        let candidatos = 0;
        let mejor = null;
        vivos.forEach((vivo, clave) => {
            const v = vivo && vivo.datos;
            if (!v || String(v.linea || '').toUpperCase().trim() !== L) return;
            let t = null;
            if (casa(String(v.siguiente || '').toLowerCase().trim(), P)) {
                t = Number.isFinite(v.llegaEn) ? v.llegaEn : Date.now();
            } else {
                // v.proximas se corta en cuatro, y tu parada puede estar la
                // sexta: el 47 de Pepe Rubianes llegaba a Via Laietana - Comtal
                // dos paradas después del final de esa lista y no lo
                // encontrábamos. v.cogible es el recorrido ENTERO que le queda,
                // con su hora en cada parada, que es justo esta pregunta.
                const p = (v.cogible || []).find(x => casa(String(x.name || '').toLowerCase().trim(), P))
                    || (v.proximas || []).find(x => casa(String(x.nom || x.nombre || '').toLowerCase().trim(), P));
                if (p && Number.isFinite(p.en)) t = p.en;
            }
            if (t == null) return;
            const error = quiero != null ? Math.abs(t - quiero) : t;
            if (quiero != null && error > TOLERANCIA_UNICO) return;
            candidatos++;
            if (!mejor || error < mejor.error) mejor = { clave: 'e:' + clave, error };
        });
        if (!mejor) return null;
        if (quiero != null && mejor.error > TOLERANCIA && candidatos > 1) return null;
        return mejor.clave;
    }

    window.Estimados = {
        icono, ficha, actualizaFicha, fichaAbierta,
        refresca, apaga, aplicaCapas, destaca, marcadoresVisibles,
        abreFicha, posicionDe, claveParaParada, etaEnParada, tramoTram,
        get cuantos() { return vivos.size; },
        // para tests de invariantes (distancia a la línea, velocidad)
        _test: { tablaTram, pasosTram, horarioTram, ficha, pintaCrudos, posicionAnimada, barre, pegaAlTrazado, pintaContador, _vivos: vivos, avance, conElReloj, fraccionArco, paradaFrac, minutosEntre, uEnInstante, instanteEnParada, destinoDesliza, firmaIcono, recorrido, puntoDe, indexa, reparte, sondasSeleccionada, conSeleccionada, esDuplicado, claveEstable, limitaCorreccion, _tabla: TABLA, esParadoEstimado: faltanSeg => faltanSeg <= 3 }
    };

    /* El clearInterval, DESPUÉS de encender. Antes se limpiaba primero, así
     * que si enciende() reventaba -y reventaba, porque window.map podía ser
     * el <div id="map">- la capa se quedaba muerta en silencio para todo el
     * rato: ni vehículos, ni reintento, ni aviso. */
    let intentos = 0;
    const espera = setInterval(() => {
        if (++intentos > 150) {            // 75 s esperando al mapa, y se deja
            clearInterval(espera);
            console.warn('estimados.js: el mapa no ha aparecido; capa sin encender');
            return;
        }
        if (!elMapa() || !window.L) return;
        try {
            enciende();
            clearInterval(espera);
        } catch (e) {
            clearInterval(espera);
            console.error('estimados.js: no se ha podido encender la capa', e);
        }
    }, 500);
})();
