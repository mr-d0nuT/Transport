/* Red del visor nacional. El NAP publica secuencias de paradas y minutos
 * de paso. El punteado no es geometría de calle ni una posición GPS. */
(function () {
    'use strict';
    let generacion = 0, firma = '', capa, reloj, refresco;
    const rutas = new Map(), unidades = new Map();
    const vigente = turno => turno === generacion;
    const minuto = 60000;

    function limpia() {
        clearInterval(reloj);
        clearTimeout(refresco);
        capa?.clearLayers();
        rutas.clear();
        unidades.clear();
        firma = '';
    }
    function invalida(borra = false) {
        generacion++;
        clearTimeout(refresco);
        if (borra) limpia();
    }

    // Los días GTFS empiezan doce horas antes del mediodía local. Incluye
    // servicios de ayer que continúan después de las 24 y el horario canario.
    function diasServicio(ahora, region) {
        const zona = region === 'Islas Canarias' ? 'Atlantic/Canary' : 'Europe/Madrid';
        const formato = new Intl.DateTimeFormat('sv-SE', { timeZone: zona, year:'numeric',
            month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23' });
        const partes = ms => Object.fromEntries(formato.formatToParts(ms).map(p => [p.type, +p.value]));
        const p = partes(ahora);
        return [0, -1].map(d => {
            const doce = Date.UTC(p.year, p.month - 1, p.day + d, 12);
            const inicio = doce - partes(doce).hour * 3600000;
            return { fecha: new Date(doce).toISOString().slice(0,10).replace(/-/g,''), inicio };
        });
    }

    function posicion(nodos, salida, ahora) {
        const min = (ahora - salida) / minuto;
        if (min < nodos[0][4]) return null;
        const i = nodos.findIndex(n => n[4] > min);
        if (i <= 0) return null;
        const a = nodos[i-1], b = nodos[i], u = (min - a[4]) / (b[4] - a[4]);
        return { pos: [a[2] + u*(b[2]-a[2]), a[3] + u*(b[3]-a[3])],
            anterior: a[1], siguiente: b[1], salioEn: salida + a[4]*minuto,
            llegaEn: salida + b[4]*minuto, faltanSig: b[4] - min,
            indice:i };
    }

    function marcadoresVisibles() {
        const out = [];
        unidades.forEach(({mk}, id) => {
            const el = mk.getElement();
            if (el) out.push({clave: 'nap:' + id, marker:mk, el});
        });
        return out;
    }

    function mueve() {
        if (document.hidden || !window.Estimados) return;
        const ahora = Date.now(), caja = map.getBounds(), visibles = new Set(), ocupadas = new Set();
        const gps = window.Vehiculos?.marcadoresVisibles?.() || [];
        for (const [pi, r] of rutas) {
            for (const salida of r.salidas) {
                const id = pi + ':' + salida;
                const p = posicion(r.nodos, salida, ahora);
                if (!p || !caja.contains(p.pos)) continue;
                if (r.modo === 'tren' && gps.some(g =>
                    g.el.querySelector('.veh-l')?.textContent === r.linea &&
                    map.distance(g.marker.getLatLng(),p.pos) < 2500)) continue;
                const xy = map.latLngToContainerPoint(p.pos);
                const sitio = Math.floor(xy.x/68) + ':' + Math.floor(xy.y/58);
                let u = unidades.get(id);
                const abierta = u && Estimados.fichaAbierta(u.mk);
                if (!abierta && (ocupadas.has(sitio) || visibles.size >= 45)) continue;
                ocupadas.add(sitio);
                visibles.add(id);
                const v = { ...p, clave:id, red:'nap', modo:r.modo, color:r.color,
                    linea:r.linea, destino:r.destino || r.nodos.at(-1)[1], origen:r.nodos[0][1],
                    get proximas() {
                        return r.nodos.slice(p.indice).map(n => ({nom:n[1], en:salida+n[4]*minuto}));
                    } };
                const sello = Math.round(v.faltanSig*60);
                if (!u) {
                    const mk = L.marker(p.pos,{icon:Estimados.icono(v), zIndexOffset:390, keyboard:false}).addTo(capa);
                    u = { mk, v, sello };
                    unidades.set(id,u);
                    window.Fichas.enganchaVehiculo(mk, () => Estimados.ficha(u.v),
                        () => { mk.getElement()?.classList.add('veh-seleccionado'); r.trazo.setStyle({opacity:1,weight:6}); },
                        () => { mk.getElement()?.classList.remove('veh-seleccionado'); r.trazo.setStyle(r.estilo); },
                        'nap:' + id);
                } else {
                    u.v = v;
                    u.mk.setLatLng(p.pos);
                    if (u.sello !== sello) {
                        u.sello = sello;
                        u.mk.setIcon(Estimados.icono(v));
                        if (abierta) {
                            u.mk.getElement()?.classList.add('veh-seleccionado');
                            Estimados.actualizaFicha(u.mk, Estimados.ficha(v));
                        }
                    }
                }
            }
        }
        unidades.forEach(({mk},id) => {
            if (!visibles.has(id)) { capa.removeLayer(mk); unidades.delete(id); }
        });
        if (visibles.size) {
            document.getElementById('envivo-estado')?.classList.remove('on');
            window.reparteVehiculos?.();
        }
    }

    async function actualiza(turno, b, zoom, region, progreso) {
        const clave = [region,zoom,b.getSouth(),b.getWest(),b.getNorth(),b.getEast(),Nap.filtroModos,Nap.versionCargadas].join('/');
        if (firma === clave) {
            clearTimeout(refresco);
            refresco = setTimeout(() => { firma = ''; window.Paradas?.pinta(); }, 5*minuto);
            return true;
        }
        const centro = b.getCenter(), ahora = Date.now(), dias = diasServicio(ahora,region);
        const distancia = s => (s.lat-centro.lat)**2 + (s.lon-centro.lng)**2;
        const paradas = Nap.paradasCargadas().filter(s => s.shard && zoom >= s.desde &&
            b.contains([s.lat,s.lon]) && Nap.modoVisible(s)).sort((a,b) => distancia(a)-distancia(b));
        if (!paradas.length) { limpia(); return true; }
        progreso(0,0);
        const trozos = new Map(), candidatos = new Map();
        for (const s of paradas) {
            if (!trozos.has(s.shard) && trozos.size >= 8) continue;
            if (!trozos.has(s.shard)) trozos.set(s.shard,[]);
            trozos.get(s.shard).push(s);
        }
        let ok = true;
        const modos = Nap.modosOn;
        await Promise.all([...trozos].map(async ([shard, lista]) => {
            const d = await Nap.cargaHorario(shard);
            if (!vigente(turno)) return;
            if (!d?.stops) { ok = false; return; }
            const fechas = dias.map(x => ({ ...x, activos:new Set(d.dates?.[x.fecha] || []) }));
            for (const s of lista) {
                for (const [li, hi, svc, mins, pi, k] of d.stops[s.code] || []) {
                    const l = d.lines[li];
                    if (!l?.[0] || !pi) continue;
                    const modo = Nap.vehiculoDeLinea(l);
                    if (!modos[modo] || (modo === 'bus' && zoom < 14)) continue;
                    const dist = distancia(s);
                    let r = candidatos.get(pi);
                    if (!r) {
                        r = { pi, modo, linea:l[0], op:l[4], destino:d.heads[hi],
                            color:Nap.pastillaLegible(l).color, dist, pasos:[] };
                        candidatos.set(pi,r);
                    }
                    r.dist = Math.min(r.dist,dist);
                    for (const dia of fechas) {
                        if (!dia.activos.has(svc)) continue;
                        const actual = (ahora-dia.inicio)/minuto;
                        const cerca = mins.filter(m => Math.abs(m-actual) <= (modo === 'tren' ? 65 : 18));
                        if (cerca.length) r.pasos.push({k, code:s.code, horas:cerca.map(m => dia.inicio + m*minuto)});
                    }
                }
            }
        }));
        if (!vigente(turno)) return;
        const prioridad = r => (r.pasos.length ? 0 : 2) + (r.modo === 'bus' ? 1 : 0);
        const orden = [...candidatos.values()].sort((a,b) => prioridad(a)-prioridad(b) || a.dist-b.dist ||
            a.pi.localeCompare(b.pi));
        // Repartir el presupuesto entre líneas antes de repetir sentidos.
        const distintas = new Set(), elegidas = [], resto = [];
        for (const r of orden) {
            const k = [r.modo,r.op,r.linea].join('|');
            (distintas.has(k) ? resto : elegidas).push(r);
            distintas.add(k);
        }
        const lote = [...elegidas,...resto].slice(0,zoom >= 14 ? 32 : 20);
        limpia();
        if (!capa) capa = L.layerGroup().addTo(map);
        let hechas = 0;
        for (let i=0; i<lote.length && vigente(turno); i+=6) {
            await Promise.all(lote.slice(i,i+6).map(async r => {
                const nodos = (await Nap.patron(r.pi))?.nodes;
                if (!vigente(turno)) return;
                progreso(++hechas,lote.length);
                if (!Array.isArray(nodos) || !nodos.length || nodos.some(n =>
                    !Array.isArray(n) || !Number.isFinite(n[2]) || !Number.isFinite(n[3]))) {
                    ok = false; return;
                }
                // Un patrón de una parada (p. ej. Artxanda) se descargó
                // bien. La parada ya está en el mapa, pero no hay tramo.
                if (nodos.length === 1) return;
                r.nodos = nodos;
                r.salidas = new Set();
                if (nodos.every((n,i) => Number.isFinite(n[4]) && (!i || n[4] >= nodos[i-1][4]))) {
                    for (const p of r.pasos) {
                        const n = nodos[p.k];
                        if (n?.[0] === p.code) for (const t of p.horas) r.salidas.add(t - n[4]*minuto);
                    }
                }
                r.estilo = {color:r.color,opacity:r.modo === 'bus' ? .55 : .8,weight:r.modo === 'bus' ? 3 : 4};
                r.trazo = L.polyline(nodos.map(n=>[n[2],n[3]]),{...r.estilo, interactive:false,
                    dashArray:'5 7',pane:map.getPane('redPane') ? 'redPane' : 'overlayPane'}).addTo(capa);
                rutas.set(r.pi,r);
            }));
            if (vigente(turno)) mueve();
        }
        if (!vigente(turno)) return;
        if (ok) firma = clave;
        reloj = setInterval(mueve,1000);
        refresco = setTimeout(() => { firma = ''; window.Paradas?.pinta(); }, 5*minuto);
        return ok;
    }

    window.RedNap = { actualiza, invalida, turno:()=>generacion, vigente, marcadoresVisibles,
        get cuantos() { return unidades.size; }, get lineas() { return rutas.size; } };
})();
