#!/usr/bin/env python3
"""Compila un GTFS grande en horarios por parada, troceados por zonas.

Lo usan build_ambbus.py (red de AMB) y build_tmb.py (metro y bus de TMB), que
son demasiado grandes para bajárselos de una pieza en el móvil: la app pide
solo el trozo de la zona que estás mirando.

Salida en <out_dir>/:
  stops.json  -> {"v", "s": [[codi, nom, lat, lon, tros, [línies]], ...]}
  lines.json  -> {"v", "r": [[línia, destí, [codi, ...]], ...],
                  "c": {línia: [color, color_text]}}
  <tros>.json -> {"v", "lines": [[curt, llarg, color, color_text]], "heads": [...],
                  "dates": {"YYYYMMDD": [svcIdx]},
                  "stops": {codi: [[lineIdx, headIdx, svcIdx, [minut, ...]], ...]}}

El nombre del trozo va escrito en cada parada de stops.json: la app no necesita
saber cómo se ha troceado, mira la parada y pide su fichero.

Los minutos van desde medianoche del día de servicio y pueden pasar de 1440
(la madrugada se escribe como horas 24-31 del día anterior).

Con index_cells=True (España entera desde el NAP, scripts/build_nap.py) no hay
stops.json nacional: celdas.json es el manifiesto ligero, <celda>.json trae
las paradas de cada celda de 0,2° y h/<trozo>.json sus horarios.
"""
import collections, csv, hashlib, io, json, math, os, shutil, sys, urllib.request, zipfile
from datetime import date, timedelta


def fetch_gtfs(url, headers=None):
    """Descarga un GTFS y lo abre como zip. Con GTFS_CACHE apuntando a un
    directorio lo reutiliza entre ejecuciones (cómodo en local, irrelevante en CI).
    `headers` es para las fuentes que piden credencial (el NAP del Ministerio
    quiere la suya en la cabecera ApiKey).

    Vivía en gtfs_compact.py, que se borró al pasar la Hispano a build_catbus.py
    sin caer en que este módulo también lo usaba: desde entonces los builds de
    AMB y TMB reventaban al arrancar y sus horarios se quedaron congelados."""
    cache_dir = os.environ.get("GTFS_CACHE")
    cache = None
    if cache_dir:
        os.makedirs(cache_dir, exist_ok=True)
        cache = os.path.join(cache_dir, hashlib.sha1(url.encode()).hexdigest() + ".zip")
        if os.path.exists(cache):
            return zipfile.ZipFile(cache)
    cab = {"User-Agent": "transport-bcn-build/1.0"}
    cab.update(headers or {})
    raw = urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=900).read()
    if cache:
        with open(cache, "wb") as f:
            f.write(raw)
    return zipfile.ZipFile(io.BytesIO(raw))

DAYS_AHEAD = 10          # se regenera cada semana; con 10 días sobra margen
CELL = 20                # 1/0,05° : celdas de ~5 km. Una red urbana densa las
                         # quiere pequeñas; una red de todo un país, grandes: si
                         # no salen miles de ficheros de 1 KB (ver `cell=`)
MAX_CELL_BYTES = 400_000 # por encima de esto, la celda se parte en trozos


def cell_of(lat, lon, cell=CELL):
    return f"{int(round(lat * cell))}_{int(round(lon * cell))}"


def cell_floor(lat, lon, cell=5):
    """Celda geográfica para el índice nacional: suelo, no redondeo.

    Con cell=5 la celda mide 0,2° y el cliente puede calcular qué ficheros
    intersectan el viewport con floor(lat*5)/floor(lon*5) sin ambigüedad en
    los bordes. El troceado histórico (cat-bus/amb-bus/tmb) sigue con round.
    """
    return f"{math.floor(lat * cell)}_{math.floor(lon * cell)}"


def to_min(hms):
    parts = (hms or "").split(":")
    if len(parts) < 2 or not parts[0].strip().isdigit():
        return None
    return int(parts[0]) * 60 + int(parts[1])


def build(gtfs_url, out_dir, color_default=("FFAA00", "343434"), keep_route=None,
          days_ahead=DAYS_AHEAD, stop_key_fn=None, headers=None, zf=None, cell=CELL,
          index_cells=False, stop_extra=None, fuera_de_horizonte=False):
    """stop_key_fn(fila de stops.txt) -> con qué identificador se guarda cada
    parada. Por defecto el stop_id; TMB necesita el stop_code, que es el número
    que usan su API y la app ("523" y no "1.523").

    index_cells=True es el modo España entera (NAP): no se publica un
    stops.json nacional —serían decenas de MB en el teléfono—, sino
    celdas.json (manifiesto ligero) + <celda>.json con las paradas de cada
    celda de 0,2° + h/<trozo>.json con sus horarios. stop_extra puede aportar
    por parada {"operadores": [...], "modos": [...], "comunidades": [...]}.
    Sin index_cells la salida es exactamente la histórica."""
    stop_key_fn = stop_key_fn or (lambda s: s["stop_id"])
    stop_extra = stop_extra or {}
    zf = zf or fetch_gtfs(gtfs_url, headers)
    # Algunos GTFS traen los .txt dentro de una carpeta o con ./ delante.
    nombres = {}
    for nombre in zf.namelist():
        base = nombre.rsplit("/", 1)[-1].lower()
        if base not in nombres or "/" not in nombre:
            nombres[base] = nombre

    def rows(name):
        real = nombres.get(name.lower())
        if not real:
            return
        with zf.open(real) as f:
            for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig")):
                yield {(k or "").strip(): (v or "").strip() for k, v in r.items() if k}

    agencias = {}
    for a in rows("agency.txt"):
        aid = a.get("agency_id", "")
        nom = a.get("agency_name", "")
        if nom:
            agencias[aid] = nom
    multi_agencia = len(set(agencias.values())) > 1
    unica_agencia = next(iter(agencias.values()), "") if len(agencias) == 1 else ""

    routes, routes_meta = {}, {}
    for r in rows("routes.txt"):
        if keep_route and not keep_route(r):
            continue
        rid = r.get("route_id", "")
        if not rid:
            continue
        operador = agencias.get(r.get("agency_id", ""), "") or unica_agencia
        op = operador if multi_agencia else ""
        base = (r.get("route_short_name") or r.get("route_long_name", ""),
                r.get("route_long_name", ""),
                (r.get("route_color") or color_default[0]).upper(),
                (r.get("route_text_color") or color_default[1]).upper())
        routes[rid] = base + ((op,) if op else ())
        routes_meta[rid] = (operador, r.get("route_type", ""))
    lines, line_idx = [], {}
    for rid, info in sorted(routes.items(), key=lambda kv: kv[1][0]):
        line_idx[rid] = len(lines)
        if index_cells:
            operador, modo = routes_meta[rid]
            lines.append([info[0], info[1], info[2], info[3], operador, modo, rid])
        else:
            lines.append(list(info))

    # calendario antes que viajes: con 168 feeds no se puede guardar en RAM
    # cada trip de cada GTFS, solo los que circulan en el horizonte.
    # Desde ayer, porque la madrugada es del día de servicio anterior.
    today = date.today()
    horizon = {today + timedelta(d) for d in range(-1, days_ahead)}
    svc_dates = collections.defaultdict(set)
    weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

    def fecha(txt):
        # GTFS manda YYYYMMDD, pero hay feeds que escriben YYYY-MM-DD y
        # parsearlo a pelo los dejaba sin ningún servicio vivo.
        digitos = "".join(ch for ch in (txt or "") if ch.isdigit())
        if len(digitos) != 8:
            return None
        try:
            return date(int(digitos[:4]), int(digitos[4:6]), int(digitos[6:8]))
        except ValueError:
            return None

    def circula(c, d):
        return str(c.get(weekdays[d.weekday()], "")).strip().lower() in ("1", "true")

    # Servicios vigentes pero fuera del horizonte de 10 días (empiezan la
    # semana que viene, son de temporada, o el feed caducó hace meses y es
    # la única fuente de su ciudad): sin esto la ciudad entera desaparecía
    # del mapa en silencio (Segovia, Santander, Terrassa…). Con
    # fuera_de_horizonte se les guardan sus fechas REALES más cercanas
    # —las próximas si vienen, la última si caducó hace menos de 400 días—
    # y el cliente dice la verdad: «empieza el…» / «horario caducado el…»,
    # nunca una cuenta atrás inventada. Solo lo pide el build nacional;
    # el modo histórico (cat/amb/tmb) queda como estaba.
    candidatas = {}   # service_id -> fechas reales fuera de horizonte
    for c in rows("calendar.txt"):
        d0, d1 = fecha(c.get("start_date", "")), fecha(c.get("end_date", ""))
        if not d0 or not d1 or not c.get("service_id"):
            continue
        for d in horizon:
            if d0 <= d <= d1 and circula(c, d):
                svc_dates[c["service_id"]].add(d)
        if not fuera_de_horizonte or c["service_id"] in svc_dates:
            continue
        futuras = []
        d = max(today, d0)
        while d <= min(d1, today + timedelta(370)) and len(futuras) < 3:
            if circula(c, d):
                futuras.append(d)
                d += timedelta(7)
            else:
                d += timedelta(1)
        if futuras:
            candidatas[c["service_id"]] = futuras
        elif d1 < today and d1 >= today - timedelta(400):
            d = d1
            while d >= d0 and not circula(c, d):
                d -= timedelta(1)
            if d >= d0:
                candidatas[c["service_id"]] = [d]
    pasadas = {}      # service_id -> última fecha caducada (calendar_dates)
    for c in rows("calendar_dates.txt"):
        d = fecha(c.get("date", ""))
        if not d or not c.get("service_id"):
            continue
        if d in horizon:
            if c.get("exception_type") == "1":
                svc_dates[c["service_id"]].add(d)
            else:
                svc_dates[c["service_id"]].discard(d)
        elif fuera_de_horizonte and c.get("exception_type") == "1":
            if today < d <= today + timedelta(370):
                lista = candidatas.setdefault(c["service_id"], [])
                if d not in lista:
                    lista.append(d)
                    lista.sort()
                    del lista[3:]       # solo las 3 próximas: fechas reales
            elif today - timedelta(400) <= d < today:
                if d > pasadas.get(c["service_id"], date.min):
                    pasadas[c["service_id"]] = d
        elif fuera_de_horizonte and c.get("exception_type") != "1":
            # Excepción de anulación sobre una fecha candidata: fuera.
            if c["service_id"] in candidatas and d in candidatas[c["service_id"]]:
                candidatas[c["service_id"]].remove(d)
    if fuera_de_horizonte:
        for sid, fechas in candidatas.items():
            if fechas and not svc_dates.get(sid):
                svc_dates[sid] = set(fechas)
        for sid, d in pasadas.items():
            if not svc_dates.get(sid):
                svc_dates[sid] = {d}
    svc_dates = {s: ds for s, ds in svc_dates.items() if ds}

    # trip_id -> (route_id, service_id, headsign); tuplas, no dicts enteros.
    trips = {}
    for t in rows("trips.txt"):
        if t.get("route_id") in routes and t.get("service_id") in svc_dates and t.get("trip_id"):
            trips[t["trip_id"]] = (t["route_id"], t["service_id"],
                                   t.get("trip_headsign", ""))

    services = sorted({t[1] for t in trips.values()} & set(svc_dates))
    svc_idx = {s: i for i, s in enumerate(services)}
    dates = collections.defaultdict(list)
    for s in services:
        for d in svc_dates[s]:
            dates[d.strftime("%Y%m%d")].append(svc_idx[s])
    dates = {k: sorted(v) for k, v in sorted(dates.items())}

    heads, head_idx = [], {}
    def head_of(headsign, respaldo=""):
        # Hay operadores que no rellenan trip_headsign (media Catalunya). Sin
        # destino la ficha pone "cap a" y se queda colgada, así que se usa la
        # última parada del viaje, que es exactamente lo que significa.
        h = (headsign or "").strip() or respaldo
        if h not in head_idx:
            head_idx[h] = len(heads)
            heads.append(h)
        return head_idx[h]

    stops_meta, stop_key = {}, {}
    for s in rows("stops.txt"):
        # location_type 1 y 2 son la estación madre y sus accesos, no paradas
        if s.get("location_type") not in ("", "0", None):
            continue
        try:
            clave = (stop_key_fn(s) or "").strip()
        except (KeyError, TypeError, AttributeError):
            continue
        if not clave or not s.get("stop_id"):
            continue
        try:
            lat, lon = float(s["stop_lat"]), float(s["stop_lon"])
        except (TypeError, ValueError, KeyError):
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180) or (lat == 0 and lon == 0):
            continue
        stops_meta[clave] = ((s.get("stop_name") or "").strip(),
                             round(lat, 5), round(lon, 5))
        stop_key[s["stop_id"]] = clave

    # viajes por frecuencia: en vez de una hora fija, "cada X minutos de A a B"
    freqs = collections.defaultdict(list)
    for f in rows("frequencies.txt"):
        if f.get("trip_id") not in trips:
            continue
        try:
            cada = int(float(f.get("headway_secs") or 0)) // 60
        except ValueError:
            continue
        ini, fin = to_min(f.get("start_time", "")), to_min(f.get("end_time", ""))
        if ini is not None and fin is not None and cada > 0:
            freqs[f["trip_id"]].append((ini, fin, cada))

    print("Recorriendo stop_times…", file=sys.stderr)
    # Agrupado desde el principio: guardar una lista por salida (decenas de
    # millones en España entera) es lo que reventaría la RAM de CI.
    grouped = {}
    lines_at = collections.defaultdict(set)
    patterns = {}
    seg_times = collections.defaultdict(collections.Counter)

    def volcar(trip_id, filas):
        """Cierra un viaje: interpola las paradas sin hora y reparte sus salidas.

        TMB solo publica la hora en los puntos de control (el 47 % de las filas
        viene vacío); el resto se saca repartiendo el tiempo entre la parada
        anterior y la siguiente que sí la tengan."""
        t = trips.get(trip_id)
        if not t or not filas:
            return
        filas.sort()
        anclas = [i for i, f in enumerate(filas) if f[2] is not None]
        if not anclas:
            return
        for i in range(len(filas)):
            if filas[i][2] is not None:
                continue
            antes = [a for a in anclas if a < i]
            despues = [a for a in anclas if a > i]
            if antes and despues:
                a, b = antes[-1], despues[0]
                ta, tb = filas[a][2], filas[b][2]
                filas[i][2] = ta + round((tb - ta) * (i - a) / (b - a))
            else:
                filas[i][2] = filas[anclas[-1] if antes else anclas[0]][2]

        li = line_idx[t[0]]
        hi = head_of(t[2], stops_meta.get(filas[-1][1], ("",))[0])
        svc = svc_idx[t[1]]
        repeticiones = None
        if trip_id in freqs:
            base = filas[0][2]
            repeticiones = [(salida - base) for ini, fin, cada in freqs[trip_id]
                            for salida in range(ini, fin + 1, cada)]
        for _, sid, when in filas:
            destino = grouped.setdefault(sid, {}).setdefault((li, hi, svc), set())
            if repeticiones is None:
                destino.add(when)
            else:
                destino.update(when + delta for delta in repeticiones)
            lines_at[sid].add(lines[li][0])
        # Solo se conserva el recorrido más largo por línea+destino, no la
        # secuencia de cada viaje (millones de listas en el build nacional).
        seq = [f[1] for f in filas]
        if len(seq) > len(patterns.get((li, hi), ())):
            patterns[(li, hi)] = seq
        # tiempos entre paradas consecutivas: hacen falta para saber dónde está
        # un tren cuando solo sabes en cuántos minutos llega a cada estación
        for a, b in zip(filas, filas[1:]):
            seg_times[(li, hi, a[1], b[1])][max(0, b[2] - a[2])] += 1

    trip_actual, buffer = None, []
    for st in rows("stop_times.txt"):
        sid = stop_key.get(st.get("stop_id"))
        if sid is None or st.get("trip_id") not in trips:
            continue
        if st["trip_id"] != trip_actual:
            volcar(trip_actual, buffer)
            trip_actual, buffer = st["trip_id"], []
        try:
            secuencia = int(float(st.get("stop_sequence") or len(buffer) + 1))
        except ValueError:
            secuencia = len(buffer) + 1
        buffer.append([secuencia, sid,
                       to_min(st.get("departure_time") or st.get("arrival_time"))])
    volcar(trip_actual, buffer)

    def mediana(contador):
        if not contador:
            return 1
        objetivo = sum(contador.values()) // 2
        acumulado = 0
        for valor in sorted(contador):
            acumulado += contador[valor]
            if acumulado > objetivo:
                return valor
        return max(contador)

    # minutos de una parada a la siguiente, en cada línea y sentido
    pattern_times = {}
    for (li, hi), pat in patterns.items():
        pattern_times[(li, hi)] = [mediana(seg_times.get((li, hi, a, b)))
                                   for a, b in zip(pat, pat[1:])]
    seg_times.clear()

    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    os.makedirs(out_dir)
    if index_cells:
        os.makedirs(os.path.join(out_dir, "h"))

    # De conjuntos a listas ordenadas, parada a parada para no duplicar RAM.
    for sid in list(grouped):
        grouped[sid] = [[li, hi, svc, sorted(mins)]
                        for (li, hi, svc), mins in sorted(grouped[sid].items())]

    nombre_celda = cell_floor if index_cells else cell_of
    raw_cells = collections.defaultdict(list)
    for sid in grouped:
        _, lat, lon = stops_meta[sid]
        raw_cells[nombre_celda(lat, lon, cell)].append(sid)

    shard_of, shards = {}, collections.defaultdict(dict)
    for celda, sids in raw_cells.items():
        sids.sort(key=lambda s: (stops_meta[s][1], stops_meta[s][2]))
        chunk, size, part = [], 0, 1

        def flush(chunk, part, multi, celda=celda):
            name = f"{celda}-{part}" if multi else celda
            for s2 in chunk:
                shard_of[s2] = name
                shards[name][s2] = grouped[s2]

        for sid in sids:
            weight = sum(12 + 5 * len(g[3]) for g in grouped[sid])
            if chunk and size + weight > MAX_CELL_BYTES:
                flush(chunk, part, True)
                chunk, size, part = [], 0, part + 1
            chunk.append(sid)
            size += weight
        if chunk:
            flush(chunk, part, part > 1)

    stop_list = []
    for sid in grouped:
        name, lat, lon = stops_meta[sid]
        fila = [sid, name, lat, lon, shard_of[sid], sorted(lines_at[sid])]
        if index_cells:
            extra = stop_extra.get(sid) or {}
            fila += [sorted(extra.get("operadores") or []),
                     sorted(extra.get("modos") or [])]
        stop_list.append(fila)
    stop_list.sort(key=lambda s: s[0])

    version = today.isoformat()
    if not index_cells:
        with open(os.path.join(out_dir, "stops.json"), "w", encoding="utf-8") as f:
            json.dump({"v": version, "s": stop_list}, f, ensure_ascii=False, separators=(",", ":"))
        with open(os.path.join(out_dir, "lines.json"), "w", encoding="utf-8") as f:
            json.dump({"v": version,
                       "r": [[lines[li][0], heads[hi], pat, pattern_times[(li, hi)]]
                             for (li, hi), pat in sorted(patterns.items())],
                       "c": {l[0]: [l[2], l[3]] for l in lines}},
                      f, ensure_ascii=False, separators=(",", ":"))
        # El GTFS-RT identifica cada expedición por route_id ("142"), no por el
        # nombre de la línea ("B24"): sin esta tabla no se puede casar el tiempo
        # real con el horario. Va aparte porque la app solo la baja si hay RT.
        with open(os.path.join(out_dir, "routes.json"), "w", encoding="utf-8") as f:
            json.dump({"v": version, "r": {rid: info[0] for rid, info in sorted(routes.items())}},
                      f, ensure_ascii=False, separators=(",", ":"))
    else:
        # Paradas por celda geográfica; si una celda densa pasa de ~400 KB se
        # parte en <celda>-1, <celda>-2… y el manifiesto dice qué hay.
        por_celda = collections.defaultdict(list)
        for fila in stop_list:
            por_celda[cell_floor(fila[2], fila[3], cell)].append(fila)
        manifiesto = {}
        for celda in sorted(por_celda):
            filas = sorted(por_celda[celda], key=lambda s: (s[2], s[3], s[0]))
            trozos, actual, peso = [], [], 0
            for fila in filas:
                w = len(json.dumps(fila, ensure_ascii=False)) + 1
                if actual and peso + w > MAX_CELL_BYTES:
                    trozos.append(actual)
                    actual, peso = [], 0
                actual.append(fila)
                peso += w
            if actual:
                trozos.append(actual)
            for i, trozo in enumerate(trozos, 1):
                nombre = celda if len(trozos) == 1 else f"{celda}-{i}"
                with open(os.path.join(out_dir, f"{nombre}.json"), "w", encoding="utf-8") as f:
                    json.dump({"v": version, "celda": celda, "s": trozo},
                              f, ensure_ascii=False, separators=(",", ":"))
                comunidades = sorted({c for fila in trozo
                                      for c in (stop_extra.get(fila[0]) or {}).get("comunidades") or []})
                # Manifiesto ligero de verdad: celda y h solo se escriben
                # cuando difieren del nombre del fichero (subdivisiones).
                entrada = {"n": len(trozo), "comunidades": comunidades}
                if nombre != celda:
                    entrada["celda"] = celda
                horarios = sorted({fila[4] for fila in trozo})
                if horarios != [nombre]:
                    entrada["h"] = horarios
                manifiesto[nombre] = entrada
        with open(os.path.join(out_dir, "celdas.json"), "w", encoding="utf-8") as f:
            json.dump({"v": version, "celda_grados": 1 / cell,
                       "paradas": len(stop_list), "lineas": len(lines),
                       "celdas": manifiesto},
                      f, ensure_ascii=False, separators=(",", ":"))

    # Cada trozo se lleva SOLO las líneas, destinos y servicios que usan sus
    # paradas, renumerados de cero. Antes llevaba las tablas enteras de la red:
    # en AMB daba igual (140 líneas), pero con las 2.267 de toda Catalunya y sus
    # decenas de miles de servicios la misma tabla repetida en 2.345 trozos eran
    # 1,1 GB de los que el 97 % era la misma lista copiada una y otra vez.
    total = 0
    for trozo, stops in shards.items():
        usa_l, usa_h, usa_s = set(), set(), set()
        for deps in stops.values():
            for li, hi, svc, _mins in deps:
                usa_l.add(li); usa_h.add(hi); usa_s.add(svc)
        ml = {v: i for i, v in enumerate(sorted(usa_l))}
        mh = {v: i for i, v in enumerate(sorted(usa_h))}
        ms = {v: i for i, v in enumerate(sorted(usa_s))}
        payload = {
            "v": version,
            "lines": [lines[v] for v in sorted(usa_l)],
            "heads": [heads[v] for v in sorted(usa_h)],
            "dates": {d: [ms[x] for x in sv if x in ms] for d, sv in dates.items()},
            "stops": {sid: [[ml[li], mh[hi], ms[svc], mins] for li, hi, svc, mins in deps]
                      for sid, deps in stops.items()},
        }
        payload["dates"] = {d: v for d, v in payload["dates"].items() if v}
        # Sin recorridos ("r") en el modo celdas: repetir el patrón de cada
        # línea en cada celda que atraviesa multiplicaría el tamaño nacional.
        # El recorrido por línea se resolverá en la fase del cliente.
        path = (os.path.join(out_dir, "h", f"{trozo}.json") if index_cells
                else os.path.join(out_dir, f"{trozo}.json"))
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        total += os.path.getsize(path)

    sizes = []
    for raiz, _dirs, ficheros in os.walk(out_dir):
        sizes += [os.path.getsize(os.path.join(raiz, f)) for f in ficheros]
    sizes.sort()
    print(f"{out_dir}/: {len(stop_list)} paradas · {len(lines)} líneas · {len(shards)} trozos · "
          f"{total / 1e6:.1f} MB de horarios · fichero mediano {sizes[len(sizes) // 2] / 1024:.0f} KB · "
          f"mayor {sizes[-1] / 1024:.0f} KB", file=sys.stderr)
    resultado = {"paradas": len(stop_list), "lineas": len(lines), "trozos": len(shards)}
    if index_cells:
        # Qué líneas han sobrevivido de verdad, por conjunto (el route_id
        # lleva el conjunto delante): es lo que permite validar que ningún
        # feed vigente se ha quedado a cero en silencio.
        vivas = collections.Counter()
        for li in {li for stops in shards.values() for deps in stops.values()
                   for li, _hi, _svc, _mins in deps}:
            rid = lines[li][6] if len(lines[li]) > 6 else ""
            vivas[rid.split(":")[0]] += 1
        resultado["lineas_vivas_por_conjunto"] = dict(vivas)
        resultado["paradas_por_conjunto"] = dict(collections.Counter(
            sid.split(":")[0] for sid in grouped))
    return resultado
