/* Máquina de estados del viaje guiado.
 *
 * El bug que esto arregla: la navegación proyectaba el GPS sobre el segmento
 * globalmente más cercano de la ruta, sin memoria. Al montar en el bus, el
 * tramo a pie hasta la parada y el tramo en bus se solapan (la misma calle),
 * el GPS del usuario no coincide con el icono estimado del vehículo, y la
 * proyección caía otra vez en el tramo a pie: «camina hasta la parada» con
 * el usuario ya sentado dentro. Locura.
 *
 * Aquí la referencia a bordo es el progreso del usuario sobre la ruta, no la
 * coincidencia con ningún icono:
 *  - el tramo (leg) confirmado nunca retrocede y el progreso mostrado es
 *    monótono salvo histéresis pequeña;
 *  - una vez detectado el embarque (velocidad + avance a lo largo del tramo
 *    en transporte, o paso de la siguiente parada), jamás se vuelve a
 *    instruir caminar a la parada de origen;
 *  - los saltos GPS imposibles se retienen hasta confirmarse;
 *  - sin señal se mantiene el estado y se dice;
 *  - solo se avisa de sentido contrario con retroceso sostenido y grande.
 *
 * Módulo puro: sin DOM ni Leaflet, para poder probarlo con trazas sintéticas
 * en tests/test_viaje.js. En el navegador cuelga de window.Viaje.
 */
(function (raiz) {
    'use strict';

    var M_LAT = 110540;
    function mLon(lat) { return 111320 * Math.cos(lat * Math.PI / 180); }
    function distM(aLat, aLon, bLat, bLon) {
        var dx = (bLon - aLon) * mLon((aLat + bLat) / 2);
        var dy = (bLat - aLat) * M_LAT;
        return Math.hypot(dx, dy);
    }

    /* ruta: { pts:[[lat,lon]...], cum:[m...], segLeg:[legIdx por segmento],
     *         legs:[{transit:bool}...], paradas:[{li, along, nombre}] } */
    function crea(ruta) {
        var rangos = ruta.legs.map(function () { return null; });
        ruta.segLeg.forEach(function (li, seg) {
            var ini = ruta.cum[seg], fin = ruta.cum[seg + 1];
            if (!rangos[li]) rangos[li] = { ini: ini, fin: fin };
            else { rangos[li].ini = Math.min(rangos[li].ini, ini); rangos[li].fin = Math.max(rangos[li].fin, fin); }
        });
        return {
            ruta: ruta, rangos: rangos,
            fase: 'pie',            // pie | espera | bordo | bajada | pie-final | llegado
            legIdx: 0,              // tramo confirmado: nunca retrocede
            alongMax: 0,            // progreso máximo confirmado (m sobre la ruta)
            proj: null,             // última proyección aceptada
            ultimoFix: null, ultimaPos: null, velocidad: 0,
            rapidoSeguido: 0,       // fixes seguidos a velocidad de vehículo
            sospechoso: null,       // salto GPS retenido esperando confirmación
            contrarioDesde: 0, contrarioFixes: 0, alerta: null,
            sinSenal: false, impreciso: false,
        };
    }

    function candidatos(est, lat, lon, ahora) {
        var r = est.ruta, escLon = mLon(lat);
        var px = lon * escLon, py = lat * M_LAT;
        var dt = est.ultimoFix != null ? Math.max(1, (ahora - est.ultimoFix) / 1000) : 0;
        var avancePlausible = est.proj ? 400 + dt * 38 : Infinity;
        var mejor = null;
        for (var i = 0; i < r.pts.length - 1; i++) {
            var ax = r.pts[i][1] * escLon, ay = r.pts[i][0] * M_LAT;
            var bx = r.pts[i + 1][1] * escLon, by = r.pts[i + 1][0] * M_LAT;
            var dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
            var t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
            t = Math.max(0, Math.min(1, t));
            var d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
            var along = r.cum[i] + t * Math.sqrt(len2);
            var li = r.segLeg[i];
            var score = d;
            // retroceder de tramo confirmado sale muy caro: es el bug original
            if (li < est.legIdx) score += 600;
            // a bordo, un tramo a pie ya pasado no puede ganar nunca
            if ((est.fase === 'bordo' || est.fase === 'bajada') && !r.legs[li].transit && li <= est.legIdx) score += 800;
            // regresión de progreso: penalizada pero no imposible, para poder
            // detectar el sentido contrario real si es sostenido y grande
            if (along < est.alongMax - 40) score += (est.alongMax - 40 - along) * 0.6;
            // salto hacia delante imposible en el tiempo transcurrido
            if (along > est.alongMax + avancePlausible) score += (along - est.alongMax - avancePlausible) * 0.8;
            if (!mejor || score < mejor.score) mejor = { seg: i, t: t, dist: d, along: along, legIdx: li, score: score };
        }
        return mejor;
    }

    function proximoTransporte(est) {
        for (var li = est.legIdx; li < est.ruta.legs.length; li++)
            if (est.ruta.legs[li].transit && est.rangos[li]) return li;
        return -1;
    }

    function resultado(est) {
        var r = est.ruta;
        var li = est.legIdx;
        var paradas = (r.paradas || []).filter(function (p) { return p.li === li; });
        var along = est.proj ? est.proj.along : 0;
        var siguientes = paradas.filter(function (p) { return p.along > along + 40; });
        var bajada = paradas.length ? paradas[paradas.length - 1] : null;
        var aviso = null;
        if (est.fase === 'bordo' || est.fase === 'bajada') {
            if (bajada && bajada.along - along < 60) aviso = 'bajate';
            else if (siguientes.length === 1 || (bajada && bajada.along - along < 400)) aviso = 'preparate';
        }
        return {
            fase: est.fase, legIdx: li, proj: est.proj,
            velocidad: est.velocidad, sinSenal: est.sinSenal, impreciso: est.impreciso,
            alerta: est.alerta, avisoBajada: aviso,
            proximaParada: siguientes[0] || null, quedanParadas: siguientes.length,
            paradaBajada: bajada,
        };
    }

    /* fix: { lat, lon, accuracy, speed (m/s, puede faltar), t (ms) } */
    function actualiza(est, fix) {
        var ahora = fix.t != null ? fix.t : Date.now();
        var acc = fix.accuracy != null ? fix.accuracy : 30;

        // Fix demasiado impreciso a bordo: se mantiene lo último bueno. Un
        // círculo de 150 m dentro de un bus no debe mover la instrucción.
        if (acc > 120 && est.proj && (est.fase === 'bordo' || est.fase === 'bajada')) {
            est.impreciso = true;
            return resultado(est);
        }
        est.impreciso = acc > 60;

        // Salto imposible: se retiene un fix; si el siguiente lo confirma
        // (está cerca del sospechoso), era un túnel/salida y se acepta.
        if (est.ultimaPos && est.ultimoFix != null) {
            var dtS = Math.max(0.5, (ahora - est.ultimoFix) / 1000);
            var salto = distM(est.ultimaPos.lat, est.ultimaPos.lon, fix.lat, fix.lon);
            if (salto / dtS > 50 && salto > 300) {
                if (est.sospechoso && distM(est.sospechoso.lat, est.sospechoso.lon, fix.lat, fix.lon) < 200) {
                    est.sospechoso = null; // confirmado: se acepta abajo
                } else {
                    est.sospechoso = { lat: fix.lat, lon: fix.lon };
                    return resultado(est);
                }
            } else est.sospechoso = null;
        }

        // Velocidad: la del GPS si viene; si no, derivada y suavizada.
        var vel = (fix.speed != null && isFinite(fix.speed) && fix.speed >= 0) ? fix.speed : null;
        if (vel == null && est.ultimaPos && est.ultimoFix != null) {
            var dt2 = Math.max(0.5, (ahora - est.ultimoFix) / 1000);
            vel = distM(est.ultimaPos.lat, est.ultimaPos.lon, fix.lat, fix.lon) / dt2;
        }
        if (vel != null) { est.velocidadCruda = vel; est.velocidad = est.ultimaPos ? est.velocidad * 0.5 + vel * 0.5 : vel; }

        var cand = candidatos(est, fix.lat, fix.lon, ahora);
        if (!cand) return resultado(est);

        var liTransporte = proximoTransporte(est);
        var rangoT = liTransporte >= 0 ? est.rangos[liTransporte] : null;

        // --- detección de embarque ---
        if ((est.fase === 'pie' || est.fase === 'espera') && rangoT) {
            var avanceEnTramo = cand.along - rangoT.ini;
            var cercaRuta = cand.dist < 150;
            if (est.velocidad > 4 && cercaRuta && avanceEnTramo > 40) est.rapidoSeguido++;
            else if (est.velocidad < 2.5) est.rapidoSeguido = 0;
            var paradasT = (est.ruta.paradas || []).filter(function (p) { return p.li === liTransporte; });
            var pasoSegunda = paradasT.length > 1 && cand.along > paradasT[1].along - 20 && cercaRuta;
            var embarcado = cercaRuta && (
                (avanceEnTramo > 100 && est.velocidad > 2.5) ||
                est.rapidoSeguido >= 2 ||
                pasoSegunda
            );
            if (embarcado) {
                est.fase = 'bordo';
                est.legIdx = Math.max(est.legIdx, liTransporte);
                est.alerta = null;
            } else if (cand.dist < 200 && Math.abs(cand.along - rangoT.ini) < 70 && est.velocidad < 2) {
                est.fase = 'espera';
            } else if (est.fase === 'espera' && Math.abs(cand.along - rangoT.ini) > 140) {
                est.fase = 'pie';
            }
        }

        // --- a bordo: progreso monótono con histéresis ---
        var alongMostrado = cand.along;
        if (est.fase === 'bordo' || est.fase === 'bajada' || est.fase === 'pie-final') {
            // sentido contrario real: retroceso grande y sostenido
            if (est.alongMax - cand.along > 250 && cand.dist < 200) {
                if (!est.contrarioDesde) { est.contrarioDesde = ahora; est.contrarioFixes = 0; }
                est.contrarioFixes++;
                if (ahora - est.contrarioDesde >= 30000 && est.contrarioFixes >= 3) est.alerta = 'sentido-contrario';
            } else { est.contrarioDesde = 0; est.contrarioFixes = 0; if (est.alerta === 'sentido-contrario' && cand.along >= est.alongMax - 60) est.alerta = null; }
            if (est.alerta !== 'sentido-contrario')
                alongMostrado = Math.max(cand.along, est.alongMax - 60);
        }
        est.alongMax = Math.max(est.alongMax, Math.min(cand.along, alongMostrado + 60));
        // El tramo confirmado solo avanza a otro tramo en transporte desde
        // a bordo; pasar al tramo a pie lo decide la detección de bajada,
        // no que un fix caiga ya sobre la acera de destino.
        if (cand.legIdx > est.legIdx && est.fase !== 'pie' && est.fase !== 'espera' && est.ruta.legs[cand.legIdx].transit)
            est.legIdx = cand.legIdx;

        est.proj = { seg: cand.seg, t: cand.t, dist: cand.dist, along: alongMostrado, alongCrudo: cand.along, legIdx: Math.max(cand.legIdx, est.legIdx) };
        est.ultimoFix = ahora;
        est.ultimaPos = { lat: fix.lat, lon: fix.lon };
        est.sinSenal = false;

        // --- bajada y tramo final ---
        var rango = est.rangos[est.legIdx];
        if ((est.fase === 'bordo') && rango && est.ruta.legs[est.legIdx].transit && alongMostrado >= rango.fin - 50)
            est.fase = 'bajada';
        if ((est.fase === 'bordo' || est.fase === 'bajada') && rango && alongMostrado > rango.fin + 80 && Math.min(est.velocidad, est.velocidadCruda != null ? est.velocidadCruda : 99) < 3) {
            var siguiente = proximoTransporte({ ruta: est.ruta, rangos: est.rangos, legIdx: est.legIdx + 1 });
            if (siguiente >= 0) { est.legIdx = siguiente - 1; est.fase = 'pie'; est.rapidoSeguido = 0; }
            else est.fase = 'pie-final';
        }
        var total = est.ruta.cum[est.ruta.cum.length - 1] || 0;
        if (total && alongMostrado >= total - 25) est.fase = 'llegado';

        return resultado(est);
    }

    /* Embarque confirmado por el usuario («OK, he pujat»): manda su palabra,
     * no el GPS. Pasa a bordo en el tramo en transporte indicado (o el
     * próximo) y desde ahí vale todo lo demás: progreso monótono y jamás
     * instrucción de volver a pie a la parada de origen. */
    function confirmaEmbarque(est, legIdx) {
        var li = legIdx != null ? legIdx : proximoTransporte(est);
        if (li < 0 || !est.ruta.legs[li] || !est.ruta.legs[li].transit) return resultado(est);
        est.fase = 'bordo';
        est.legIdx = Math.max(est.legIdx, li);
        est.alerta = null;
        est.rapidoSeguido = 0;
        var rango = est.rangos[li];
        if (rango) {
            est.alongMax = Math.max(est.alongMax, rango.ini);
            if (!est.proj || est.proj.along < rango.ini) {
                var seg = 0;
                while (seg < est.ruta.cum.length - 2 && est.ruta.cum[seg + 1] < rango.ini) seg++;
                est.proj = { seg: seg, t: 0, dist: 0, along: rango.ini, alongCrudo: rango.ini, legIdx: li };
            }
        }
        return resultado(est);
    }

    /* Bajada confirmada por el usuario («He baixat»): manda su palabra.
     * Si quedan transportes, a pie hacia el siguiente; si solo queda el
     * tramo a pie final, pie-final; si el destino era la parada, llegado
     * (la app cierra el viaje directo). Nunca retrocede de tramo. */
    function confirmaBajada(est) {
        if (est.fase !== 'bordo' && est.fase !== 'bajada') return resultado(est);
        var siguiente = proximoTransporte({ ruta: est.ruta, rangos: est.rangos, legIdx: est.legIdx + 1 });
        est.alerta = null;
        est.rapidoSeguido = 0;
        if (siguiente >= 0) { est.legIdx = Math.max(est.legIdx, siguiente - 1); est.fase = 'pie'; }
        else if (est.legIdx + 1 < est.ruta.legs.length) { est.legIdx = est.legIdx + 1; est.fase = 'pie-final'; }
        else est.fase = 'llegado';
        return resultado(est);
    }

    /* Trayecto directo fijado: parada → transporte elegido → destino que es
     * parada de ese mismo transporte en ese sentido. Un solo tramo, esa
     * línea y ninguna otra: no se recalcula ni se manda a coger otro
     * transporte. nodes va en orden de recorrido; desde/hasta son índices
     * (origen = parada donde se sube). Devuelve null si el destino no está
     * por delante en ese sentido. La duración es estimada por distancia y
     * paradas (se marca _est), salvo que venga la llegada prevista. */
    /* v234: el trazo del viaje, por donde va de verdad la línea.
     *
     * Hasta ahora el camino del trayecto se dibujaba uniendo las paradas con
     * rectas: en una línea que rodea una manzana o sigue una vía que hace
     * curva, el arcoíris cortaba por encima de los edificios y no se parecía
     * a lo que ibas a recorrer. La geometría buena ya está en la app: es la
     * que se pinta en el mapa y sobre la que se proyectan los vehículos
     * (linea.js). Aquí se le pide el camino entre parada y parada.
     *
     * Entre dos paradas, si no se puede (línea sin registrar, parada lejos
     * del trazado, o un camino absurdo por una bifurcación equivocada), ese
     * trecho se queda recto. Un tramo raro no estropea el resto. */
    function modosDeGeometria(modo) {
        var m = String(modo || '').toLowerCase();
        if (m === 'bus') return ['bus', 'amb', 'altres'];
        if (m === 'cat' || m === 'cbus' || m === 'hbus') return ['altres'];
        if (m === 'nap') return ['renfe', 'fgc', 'metro', 'tram', 'bus', 'amb'];
        if (m === 'metro' || m === 'subway') return ['metro'];
        if (m === 'tram') return ['tram'];
        if (m === 'fgc') return ['fgc'];
        if (m === 'train' || m === 'rail') return ['renfe', 'fgc'];
        return ['bus', 'amb', 'altres', 'metro', 'tram', 'renfe', 'fgc'];
    }

    function puntosDelTramo(tramo, linea, modo) {
        var reg = (typeof window !== 'undefined') && (window.SobreLinea || window.Linea);
        var recta = tramo.map(function (n) { return [n.lat, n.lon]; });
        Object.defineProperty(recta, '_trazado', { value: 'sin' });
        if (!reg || !reg.proyecta || !reg.camino || !linea) return recta;
        var candidatos = modosDeGeometria(modo).filter(function (m) {
            return !reg.tiene || reg.tiene(m, linea);
        });
        if (!candidatos.length) return recta;
        var pts = [[tramo[0].lat, tramo[0].lon]];
        var usados = 0;
        for (var i = 1; i < tramo.length; i++) {
            var a = tramo[i - 1], b = tramo[i];
            var directa = distM(a.lat, a.lon, b.lat, b.lon);
            var trecho = null;
            for (var k = 0; k < candidatos.length && !trecho; k++) {
                var m = candidatos[k];
                try {
                    // 120 m: una parada está al lado de su línea. Más lejos es
                    // que esta no es su geometría y se dibujaría un camino de
                    // otra calle.
                    var pa = reg.proyecta(m, linea, a.lat, a.lon, 120);
                    var pb = reg.proyecta(m, linea, b.lat, b.lon, 120);
                    if (!pa || !pb) continue;
                    var cam = reg.camino(m, linea, pa, pb);
                    if (!cam || !cam.pts || cam.pts.length < 2) continue;
                    // Un camino mucho más largo que la recta entre las dos
                    // paradas es la línea dando la vuelta entera o la rama
                    // equivocada de una bifurcación: mejor recta que mentira.
                    if (cam.largo != null && cam.largo > directa * 2.6 + 350) continue;
                    trecho = cam.pts;
                } catch (e) { /* sin geometría: recta en este trecho */ }
            }
            if (trecho) {
                usados++;
                for (var j = 0; j < trecho.length; j++) {
                    var pt = trecho[j];
                    var ult = pts[pts.length - 1];
                    if (ult && ult[0] === pt[0] && ult[1] === pt[1]) continue;
                    pts.push([pt[0], pt[1]]);
                }
                var fin = pts[pts.length - 1];
                // La parada manda sobre su proyección: el trazo tiene que
                // acabar EN la parada, no unos metros antes sobre la vía.
                if (fin[0] !== b.lat || fin[1] !== b.lon) pts.push([b.lat, b.lon]);
            } else {
                pts.push([b.lat, b.lon]);
            }
        }
        if (!usados) return recta;
        // La traza buena se declara: quien pinta no puede reemplazarla por
        // paradas unidas ni pintarla sólida si algún trecho quedó recto.
        Object.defineProperty(pts, '_trazado', { value: usados >= tramo.length - 1 ? 'real' : 'parcial' });
        return pts;
    }

    /* Sentido de un recorrido que la fuente publica en un orden fijo.
     *
     * Metro y TRAM publican la línea siempre en el mismo orden, pero una
     * salida concreta va hacia una de las dos cabeceras. Quedarse con el
     * orden fijo (y, si el andén no casaba, con el índice 0) hacía que
     * Passeig de Gràcia -> Sagrada Família en L2 acabase esperando en
     * Paral·lel, con el destino fuera de la tira. Aquí el origen se busca
     * por cualquiera de sus códigos (una estación de enlace los trae
     * separados por comas) o por su nombre, el destino de ESA salida decide
     * el sentido y el recorrido se corta en él. Si origen o destino no
     * están, null: no se inventa un sentido ni se cae a la primera parada. */
    function normNombre(x) {
        return String(x || '').toLowerCase().normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    }
    function indiceNombre(nodes, nombre) {
        var buscado = normNombre(nombre);
        if (!buscado) return -1;
        // «Ciutadella|V.O.» y «Ciutadella | Vila Olímpica» son la misma
        // parada: el trozo de antes de la barra también identifica.
        var cabeza = normNombre(String(nombre || '').split('|')[0]);
        var mejor = -1, mejorPuntos = 0;
        nodes.forEach(function (n, i) {
            var suyo = normNombre(n && n.name);
            var suCabeza = normNombre(String((n && n.name) || '').split('|')[0]);
            var puntos = 0;
            if (suyo === buscado) puntos = 100;
            else if (suyo.length >= 5 && buscado.length >= 5
                && (suyo.indexOf(buscado) >= 0 || buscado.indexOf(suyo) >= 0)) puntos = 80;
            else if (cabeza.length >= 5 && cabeza === suCabeza) puntos = 70;
            if (puntos > mejorPuntos) { mejor = i; mejorPuntos = puntos; }
        });
        return mejor;
    }
    function recorridoEnSentido(nodes, op) {
        op = op || {};
        if (!Array.isArray(nodes) || nodes.length < 2) return null;
        var codigos = (Array.isArray(op.origenCodigos) ? op.origenCodigos
            : String(op.origenCodigos == null ? '' : op.origenCodigos).split(','))
            .map(function (c) { return String(c).trim(); }).filter(Boolean);
        // El horario TMB marca el metro con «m» delante; la topología, no.
        var variantes = {};
        codigos.forEach(function (c) {
            variantes[c] = true;
            variantes[c.replace(/^m(?=\d)/, '')] = true;
            variantes['m' + c] = true;
        });
        var origen = nodes.findIndex(function (n) {
            return n && n.code != null && variantes[String(n.code).trim()];
        });
        if (origen < 0) origen = indiceNombre(nodes, op.origenNombre);
        var destino = indiceNombre(nodes, op.destinoNombre);
        if (origen < 0 || destino < 0 || origen === destino) return null;
        var tramo = destino > origen
            ? nodes.slice(origen, destino + 1)
            : nodes.slice(destino, origen + 1).reverse();
        if (tramo.length < 2) return null;
        return tramo.map(function (n, i) {
            var copia = {};
            Object.keys(n).forEach(function (k) { copia[k] = n[k]; });
            copia.hl = i === 0;   // tu parada es una, y es la primera
            return copia;
        });
    }

    /* El modo del viaje, no el nombre de la fuente que lo contó: una salida
     * «rsched» es un tren (RAIL), no un modo desconocido que cae a velocidad
     * e icono de bus. */
    function modoDeTransporte(modo, vehiculo) {
        var m = String(modo || '').trim();
        if (/^(BUS|RAIL|SUBWAY|TRAM|FERRY)$/.test(m)) return m;
        m = m.toLowerCase();
        if (m === 'tmbs') return vehiculo === 'metro' ? 'SUBWAY' : 'BUS';
        if (m === 'nap')
            return ({ tren: 'RAIL', metro: 'SUBWAY', tram: 'TRAM', ferry: 'FERRY' })[vehiculo] || 'BUS';
        return ({ metro: 'SUBWAY', tram: 'TRAM', train: 'RAIL', fgc: 'RAIL',
                  rsched: 'RAIL', fgcsched: 'RAIL', rail: 'RAIL' })[m] || 'BUS';
    }

    /* ¿En qué parada de lo que le queda a ESE vehículo subes tú?
       La más cercana a ti, y nunca la última: bajarse donde subes no es
       un viaje. Los buses de TMB no publican GPS (sus marcadores son
       posiciones estimadas), así que el que tocas en el mapa no tiene
       por qué ser aquel en el que vas; y un tren puede ir dos paradas
       por delante. Si lo que le queda NO pasa cerca de ti, devuelve
       null: antes de v251 se caía en «súbete en la primera que le
       queda» y plantaba al viajero 2,2 km por delante de sí mismo, con
       lo que su parada quedaba a un nodo y el timbre sonaba a ocho
       paradas de ella (el 47 de Via Laietana a Rosselló - Bailèn). */
    var ALCANCE_SUBIDA = 2000;   // m hasta la parada donde subes
    function paradaDeSubida(nodes, pos, alcance) {
        if (!nodes || nodes.length < 2) return null;
        if (!pos || pos.lat == null || pos.lon == null) return { i: 0, dist: null };
        var tope = alcance != null ? alcance : ALCANCE_SUBIDA;
        var mejor = -1, mejorD = Infinity;
        for (var i = 0; i < nodes.length - 1; i++) {
            var n = nodes[i];
            if (!n || n.lat == null || n.lon == null) continue;
            var d = distM(pos.lat, pos.lon, n.lat, n.lon);
            if (d < mejorD) { mejorD = d; mejor = i; }
        }
        if (mejor < 0) return { i: 0, dist: null };
        return mejorD > tope ? null : { i: mejor, dist: mejorD };
    }

    function itinerarioDirecto(op) {
        var nodes = (op && op.nodes) || [];
        var desde = op.desde != null ? op.desde : 0;
        var hasta = op.hasta;
        if (!(hasta > desde) || hasta >= nodes.length) return null;
        var tramo = nodes.slice(desde, hasta + 1);
        if (tramo.length < 2 || tramo.some(function (n) { return n.lat == null || n.lon == null; })) return null;
        var dist = 0;
        for (var i = 1; i < tramo.length; i++)
            dist += distM(tramo[i - 1].lat, tramo[i - 1].lon, tramo[i].lat, tramo[i].lon);
        var modo = modoDeTransporte(op.mode, op.vehiculo);
        var velocidad = modo === 'RAIL' ? 13 : modo === 'SUBWAY' ? 9 : modo === 'TRAM' ? 7 : 5; // m/s, estimación honesta
        var rideMs = Math.max(60000, dist / velocidad * 1000 + (tramo.length - 1) * 20000);
        var ahora = op.ahora != null ? op.ahora : Date.now();
        // Un horario caducado se puede mirar en la ficha, pero no arranca
        // ninguna guía: reanclarlo a «ahora» inventaba un vehículo que hoy
        // no existe. Lo mismo una salida de hace más de seis horas (el tren
        // ya en marcha de v200 se enseña dos horas, no medio día).
        if (op.caducado) return null;
        var depConocida = Number.isFinite(op.arriveAt) ? op.arriveAt
            : (Number.isFinite(tramo[0].arrival) ? tramo[0].arrival
            : (Number.isFinite(tramo[0].en) ? tramo[0].en : null));
        if (depConocida != null && depConocida < ahora - 6 * 3600000) return null;
        var dep = depConocida != null ? depConocida : ahora;
        // v206/v217: la hora real de cada parada viaja con el directo:
        // arrival/en en ms si la fuente la da, o horaMin (minutos del
        // servicio) anclada a la salida de tu parada. Sin hora de la
        // fuente no se inventa ninguna. Y si la parada de bajada tiene
        // hora, ESA es el fin del plan: antes endTime salía de
        // distancia/velocidad (R16 captura 09:22: plan 10:09) mientras
        // las paradas decían Sants 09:39 y Passeig 09:44; tres cuentas
        // distintas en la misma pantalla.
        var stops = tramo.map(function (n) {
            var llegada = n.arrival != null ? n.arrival
                : (n.en != null ? n.en
                // horaMin solo se ancla a una salida REAL conocida. Sin
                // ella, anclarla a «ahora» era el bug del R16 de las 12:35
                // enseñado a las 12:14: horas con pinta de horario y
                // ninguna verdad detrás.
                : (depConocida != null && n.horaMin != null && tramo[0].horaMin != null
                    ? depConocida + (n.horaMin - tramo[0].horaMin) * 60000 : null));
            return { name: n.name, lat: n.lat, lon: n.lon, code: n.code || null, arrival: llegada };
        });
        var iniHorario = stops[0].arrival, finHorario = stops[stops.length - 1].arrival;
        if (iniHorario != null) dep = iniHorario;
        var fin = finHorario != null && finHorario > dep ? finHorario : dep + rideMs;
        rideMs = Math.max(60000, fin - dep);
        var leg = {
            transitLeg: true, mode: modo, _est: true, _directo: true,
            routeShortName: op.linea, routeColor: String(op.color || '').replace(/^#/, '') || null,
            headsign: op.dest || tramo[tramo.length - 1].name,
            from: { name: tramo[0].name, lat: tramo[0].lat, lon: tramo[0].lon },
            to: { name: tramo[tramo.length - 1].name, lat: tramo[tramo.length - 1].lat, lon: tramo[tramo.length - 1].lon },
            startTime: dep, endTime: fin, duration: rideMs / 1000, distance: dist,
            intermediateStops: null,
            _stops: stops,
            _pts: null,
        };
        leg._pts = puntosDelTramo(tramo, op.linea, op.modo || op.mode);
        leg._real = leg._pts._trazado === 'real' || leg._pts._trazado === 'parcial';
        leg._sinTrazado = leg._pts._trazado !== 'real';
        return {
            startTime: dep, endTime: leg.endTime, duration: rideMs / 1000,
            legs: [leg], _directoFijado: true, _esperaOk: true,
        };
    }

    /* Sin fixes: el estado se mantiene y se dice, no se inventa movimiento. */
    function tick(est, ahora) {
        if (est.ultimoFix != null && ahora - est.ultimoFix > 30000) est.sinSenal = true;
        return resultado(est);
    }

    var api = { crea: crea, actualiza: actualiza, tick: tick, distM: distM,
                confirmaEmbarque: confirmaEmbarque, confirmaBajada: confirmaBajada, itinerarioDirecto: itinerarioDirecto,
                puntosDelTramo: puntosDelTramo, recorridoEnSentido: recorridoEnSentido,
                paradaDeSubida: paradaDeSubida,
                modoDeTransporte: modoDeTransporte };
    raiz.Viaje = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
