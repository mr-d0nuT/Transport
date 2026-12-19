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
Con index_cells, cada grupo lleva además [patrón, posición] y el recorrido
EXACTO de esa expedición vive una sola vez en p/<patrón>.json (nodos con
nombre/coordenadas/minutos desde cabecera): desplegar una salida NAP ya no
depende de adivinar la variante por línea+destino.

El nombre del trozo va escrito en cada parada de stops.json: la app no necesita
saber cómo se ha troceado, mira la parada y pide su fichero.

Los minutos van desde medianoche del día de servicio y pueden pasar de 1440
(la madrugada se escribe como horas 24-31 del día anterior).

Con index_cells=True (España entera desde el NAP, scripts/build_nap.py) no hay
stops.json nacional: celdas.json es el manifiesto ligero, <celda>.json trae
las paradas de cada celda de 0,2° y h/<trozo>.json sus horarios.
"""
import collections, csv, hashlib, io, json, math, os, re, shutil, sys, time, urllib.error, urllib.request, zipfile
from datetime import date, timedelta


def _baja_con_reintentos(url, cab, intentos=4):
    """Baja el ZIP reintentando: el servidor de AMB suelta 401 de vez en
    cuando sin que la clave tenga nada de malo (falló el 10/11 y el 08/12 de
    2026, y funcionó las semanas de en medio con la misma clave). Sin esto, un
    401 de un segundo tiraba el build de la semana entera y los horarios se
    quedaban viejos hasta el martes siguiente. Se espera cada vez un poco más,
    por si lo que hay detrás es un limitador."""
    ultimo = None
    for intento in range(1, intentos + 1):
        try:
            pet = urllib.request.Request(url, headers=cab)
            return urllib.request.urlopen(pet, timeout=900).read()
        except urllib.error.HTTPError as e:
            ultimo = e
            # 404 o 410 no se arreglan esperando: la URL ha cambiado y hay que
            # enterarse, no reintentar tres veces para fallar igual.
            if e.code in (404, 410):
                raise
            print(f"  aviso: {url} ha dado HTTP {e.code} (intento {intento}/{intentos})", flush=True)
        except urllib.error.URLError as e:
            ultimo = e
            print(f"  aviso: {url} no responde ({e.reason}) (intento {intento}/{intentos})", flush=True)
        if intento < intentos:
            time.sleep(intento * 20)
    raise ultimo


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
    raw = _baja_con_reintentos(url, cab)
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
    """Minutos desde medianoche, tolerante con los formatos reales del NAP.

    GTFS manda HH:MM:SS, pero hay feeds que escriben HH.MM, H:MM, HHMM,
    HHMMSS, «8:00 AM», una fecha-hora completa o la fracción de día de
    Excel (0,5 = mediodía). Antes todo eso se descartaba en silencio y
    un feed entero podía quedar a cero líneas vivas."""
    txt = str(hms or "").strip()
    if not txt:
        return None
    # Camino rápido: el 99 % es HH:MM:SS y esto corre millones de veces.
    if len(txt) >= 5 and txt[2] == ":" and txt[:2].isdigit() and txt[3:5].isdigit():
        hora, minuto = int(txt[:2]), int(txt[3:5])
        return hora * 60 + minuto if hora <= 48 and minuto <= 59 else None
    mayus = txt.upper()
    ampm = None
    if mayus.endswith(("AM", "PM")):
        ampm, txt = mayus[-2:], txt[:-2].strip()
    if " " in txt or "T" in txt:      # fecha-hora: quédate con la hora
        txt = re.split(r"[ T]", txt)[-1]
    m = re.fullmatch(r"(\d{1,3})[:.hH](\d{1,2})(?:[:.](\d{1,2}))?", txt)
    if m:
        hora, minuto = int(m.group(1)), int(m.group(2))
    elif re.fullmatch(r"\d{3,4}", txt):          # HMM / HHMM
        hora, minuto = int(txt[:-2]), int(txt[-2:])
    elif re.fullmatch(r"\d{5,6}", txt):          # HMMSS / HHMMSS
        hora, minuto = int(txt[:-4]), int(txt[-4:-2])
    else:
        try:
            fraccion = float(txt.replace(",", "."))
        except ValueError:
            return None
        if not 0 <= fraccion < 1:                 # fracción de día Excel
            return None
        return round(fraccion * 1440) % 1440
    if ampm == "PM" and hora < 12:
        hora += 12
    elif ampm == "AM" and hora == 12:
        hora = 0
    if minuto > 59 or hora > 48:
        return None
    return hora * 60 + minuto


def parse_fecha(txt):
    """Fecha GTFS tolerante: YYYYMMDD, YYYY-MM-DD[ HH:MM:SS], DD/MM/YYYY…

    El NAP trae vigencias como 2022-12-31..9999-12-30 (Ourense) y feeds
    que escriben la fecha con hora o en orden español. Extraer los dígitos
    a pelo convertía 31/12/2022 en el año 3112 y el feed entero moría."""
    txt = str(txt or "").strip()
    if not txt:
        return None
    m = re.match(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T].*)?$", txt)
    if m:
        anio, mes, dia = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
    else:
        m = re.match(r"(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T].*)?$", txt)
        if m:
            dia, mes, anio = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
        elif re.fullmatch(r"\d{8}", txt):
            anio, mes, dia = int(txt[:4]), int(txt[4:6]), int(txt[6:8])
        elif re.fullmatch(r"\d{5,7}(\.\d+)?", txt):
            # Serial de Excel (días desde 1899-12-30): hojas exportadas tal cual.
            try:
                return min(date.max, date(1899, 12, 30) + timedelta(days=min(int(float(txt)), 2958465)))
            except (ValueError, OverflowError):
                return None
        else:
            return None
    try:
        return date(anio, mes, dia)
    except ValueError:
        return None


_VERDAD = frozenset(("1", "true", "t", "yes", "y", "s", "si", "sí", "x",
                     "verdadero", "v", "check", "-1"))
def es_verdad(valor):
    """Booleano GTFS tolerante: 1, 1.0/1.00, true, T, yes, S/Sí, X,
    verdadero, -1 (booleano de Access)…"""
    txt = str(valor or "").strip().lower()
    if txt in _VERDAD:
        return True
    try:
        return float(txt.replace(",", ".")) == 1
    except ValueError:
        return False


def excepcion_anade(valor):
    """exception_type que añade servicio: 1, 1.0, true, added… y vacío.

    En calendar_dates el campo es obligatorio, pero hay generadores que
    lo dejan en blanco en las filas que añaden servicio (las únicas que
    escriben); tratarlo como anulación mataba el feed entero."""
    txt = str(valor or "").strip().lower()
    if txt in ("", "added", "add", "anade", "añade", "a"):
        return True
    return es_verdad(txt)


def parse_coord(valor):
    """Coordenada tolerante: decimal con coma («42,336») entrecomillado."""
    try:
        return float(str(valor).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None


def id_norm(valor):
    """ID para cruzar ficheros: «01», «1» y «1.0» son el mismo servicio.

    Hay generadores que escriben el service_id con ceros a la izquierda en
    calendar.txt y sin ellos en trips.txt (o como float desde una hoja de
    cálculo), y otros que cambian la capitalización entre ficheros
    («VERANO»/«verano»): sin normalizar, ningún viaje casa con su
    calendario. Camino rápido sin regex: esto corre por cada fila."""
    txt = str(valor or "").strip()
    if not txt:
        return ""
    if txt.isdigit():
        return txt.lstrip("0") or "0"
    if txt[0] in "+-" and txt[1:].isdigit():
        return str(int(txt))
    if txt.endswith(".0") and txt[:-2].lstrip("+-").isdigit():
        return str(int(txt[:-2]))
    return txt.casefold()


_ALIAS_CABECERA = {
    "latitud": "stop_lat", "latitude": "stop_lat", "lat": "stop_lat",
    "stop_latitude": "stop_lat", "longitud": "stop_lon",
    "longitude": "stop_lon", "lng": "stop_lon", "lon": "stop_lon",
    "stop_longitude": "stop_lon", "codigo_parada": "stop_code",
    "parada_id": "stop_id", "linea_id": "route_id", "viaje_id": "trip_id",
    "servicio_id": "service_id", "lunes": "monday", "martes": "tuesday",
    "miercoles": "wednesday", "miércoles": "wednesday",
    "jueves": "thursday", "viernes": "friday", "sabado": "saturday",
    "sábado": "saturday", "domingo": "sunday",
    "fecha_inicio": "start_date", "fecha_fin": "end_date",
    "hora_llegada": "arrival_time", "hora_salida": "departure_time",
    "secuencia": "stop_sequence", "nombre_parada": "stop_name",
}

def _cabecera_norm(nombre):
    nombre = (nombre or "").strip().lstrip("\ufeff").strip()
    nombre = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", nombre)
    nombre = re.sub(r"[\s\-]+", "_", nombre).lower()
    return _ALIAS_CABECERA.get(nombre, nombre)


def _indice_zip(zf):
    """base-en-minúsculas -> nombre real, cacheado en el propio ZipFile:
    iter_rows se llama por fichero y por feed, y namelist() no es gratis."""
    indice = getattr(zf, "_transport_indice", None)
    if indice is None:
        indice = {}
        for n in zf.namelist():
            base = n.rsplit("/", 1)[-1].lower()
            if base not in indice or "/" not in n:
                indice[base] = n
        try:
            zf._transport_indice = indice
        except AttributeError:
            pass
    return indice


def iter_rows(zf, nombre):
    """Filas de un .txt del GTFS, tolerante con el formato real del NAP.

    Delimitador detectado de la cabecera (coma, punto y coma, tabulador o
    barra: hay feeds españoles en Excel con ';'), cabeceras normalizadas
    (camelCase, espacios, BOM, alias en español) y valores recortados.
    También acepta el fichero como .csv/.tsv o sin extensión. Sin esto,
    un feed así compilaba a cero líneas vivas en silencio.

    Rendimiento: las cabeceras se normalizan UNA vez y las filas se leen
    posicionales; antes _cabecera_norm (dos regex) corría dos veces por
    columna y fila, millones de veces en el build nacional."""
    nombres = _indice_zip(zf)
    tallo = nombre.lower().rsplit(".", 1)[0]
    real = None
    for candidato in (nombre.lower(), tallo + ".csv", tallo + ".tsv", tallo):
        if candidato in nombres:
            real = nombres[candidato]
            break
    if not real:
        return
    with zf.open(real) as f:
        primera = f.readline()
        if not primera:
            return
        cabecera = primera.decode("utf-8-sig", "replace")
        delimitador = "\t" if real.lower().endswith(".tsv") else \
            max(",;\t|", key=cabecera.count)
        if cabecera.count(delimitador) == 0:
            delimitador = ","
        f.seek(0)
        texto = io.TextIOWrapper(f, encoding="utf-8-sig", errors="replace",
                                 newline="")
        lector = csv.reader(texto, delimiter=delimitador)
        claves = []
        for cruda in next(lector, []):
            clave = _cabecera_norm(cruda)
            claves.append(clave if clave and clave not in claves else None)
        for fila in lector:
            if not fila:
                continue
            yield {clave: valor.strip()
                   for clave, valor in zip(claves, fila) if clave}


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
    _t0 = time.monotonic()
    def _fase(nombre):
        print(f"  [compila] {nombre}: {time.monotonic() - _t0:.1f}s",
              file=sys.stderr)

    def rows(name):
        yield from iter_rows(zf, name)

    agencias = {}
    for a in rows("agency.txt"):
        aid = a.get("agency_id", "")
        nom = a.get("agency_name", "")
        if nom:
            agencias[aid] = nom
    multi_agencia = len(set(agencias.values())) > 1
    unica_agencia = next(iter(agencias.values()), "") if len(agencias) == 1 else ""

    routes, routes_meta = {}, {}
    filas_rutas = [r for r in rows("routes.txt")
                   if not keep_route or keep_route(r)]
    for i, r in enumerate(filas_rutas):
        # route_id en blanco: con una sola ruta es inequívoco; con varias
        # se les da identidad por orden (los viajes sin route_id solo
        # pueden casar si hay una, ver abajo) en vez de borrar la red.
        rid = id_norm(r.get("route_id", "")) or f"__ruta_{i}"
        if rid in routes:
            continue
        operador = agencias.get(r.get("agency_id", ""), "") or unica_agencia
        op = operador if multi_agencia else ""
        base = (r.get("route_short_name") or r.get("route_long_name", ""),
                r.get("route_long_name", ""),
                (r.get("route_color") or color_default[0]).upper(),
                (r.get("route_text_color") or color_default[1]).upper())
        routes[rid] = base + ((op,) if op else ())
        routes_meta[rid] = (operador, r.get("route_type", ""))
    ruta_unica = next(iter(routes)) if len(routes) == 1 else None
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

    fecha = parse_fecha

    def circula(c, d):
        return es_verdad(c.get(weekdays[d.weekday()], ""))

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
    # Rescate de feed entero caducado/futuro (Ourense 1387, Baleària 1326):
    # sus calendarios reales acabaron hace más de 400 días (Ourense
    # 2023-01-01..2024-12-31, con un servicio centinela 999 en
    # 9999-01-01..9999-12-31) o solo traen calendar_dates pasadas, así que
    # la ventana de rescate de 400/370 días los dejaba a cero pese a ser
    # feeds estructuralmente perfectos. Criterio: si un conjunto no tiene
    # NINGÚN servicio en horizonte ni en la ventana de rescate, se compila
    # con sus fechas reales más cercanas aunque sean antiguas —presente
    # caducado declarado, la ficha dice «horario caducado el…»— en vez de
    # desaparecer del mapa en silencio. Si el conjunto sí tiene servicio
    # vigente, los servicios viejos siguen fuera (papel viejo). Las fechas
    # centinela (año >= 9000) no son servicio real y nunca se rescatan.
    lejanas_pasadas = {}   # service_id -> última fecha real caducada
    lejanas_futuras = {}   # service_id -> primera fecha real futura
    for c in rows("calendar.txt"):
        d0, d1 = fecha(c.get("start_date", "")), fecha(c.get("end_date", ""))
        sid = id_norm(c.get("service_id")) or "__sin_servicio"
        if not d0 or not d1:
            continue
        if d0 > d1:      # vigencia invertida en el feed: no es un cero
            d0, d1 = d1, d0
        for d in horizon:
            if d0 <= d <= d1 and circula(c, d):
                svc_dates[sid].add(d)
        if not fuera_de_horizonte or sid in svc_dates:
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
            candidatas[sid] = futuras
        elif d1 < today:
            d = d1
            while d >= d0 and not circula(c, d):
                d -= timedelta(1)
            if d >= d0:
                if d >= today - timedelta(400):
                    candidatas[sid] = [d]
                elif d > lejanas_pasadas.get(sid, date.min):
                    lejanas_pasadas[sid] = d
        elif d0 > today + timedelta(370) and d0.year < 9000:
            d = d0
            while d <= d1 and d < d0 + timedelta(7) and not circula(c, d):
                d += timedelta(1)
            if d <= d1 and d < lejanas_futuras.get(sid, date.max):
                lejanas_futuras[sid] = d
    pasadas = {}      # service_id -> última fecha caducada (calendar_dates)
    for c in rows("calendar_dates.txt"):
        d = fecha(c.get("date", ""))
        sid = id_norm(c.get("service_id")) or "__sin_servicio"
        if not d:
            continue
        if d in horizon:
            if excepcion_anade(c.get("exception_type")):
                svc_dates[sid].add(d)
            else:
                svc_dates[sid].discard(d)
        elif fuera_de_horizonte and excepcion_anade(c.get("exception_type")):
            if today < d <= today + timedelta(370):
                lista = candidatas.setdefault(sid, [])
                if d not in lista:
                    lista.append(d)
                    lista.sort()
                    del lista[3:]       # solo las 3 próximas: fechas reales
            elif today - timedelta(400) <= d < today:
                if d > pasadas.get(sid, date.min):
                    pasadas[sid] = d
            elif d < today - timedelta(400):
                if d > lejanas_pasadas.get(sid, date.min):
                    lejanas_pasadas[sid] = d
            elif d > today + timedelta(370) and d.year < 9000:
                if d < lejanas_futuras.get(sid, date.max):
                    lejanas_futuras[sid] = d
        elif fuera_de_horizonte and not excepcion_anade(c.get("exception_type")):
            # Excepción de anulación sobre una fecha candidata: fuera.
            if sid in candidatas and d in candidatas[sid]:
                candidatas[sid].remove(d)
            if lejanas_pasadas.get(sid) == d:
                del lejanas_pasadas[sid]
            if lejanas_futuras.get(sid) == d:
                del lejanas_futuras[sid]
    if fuera_de_horizonte:
        for sid, fechas in candidatas.items():
            if fechas and not svc_dates.get(sid):
                svc_dates[sid] = set(fechas)
        for sid, d in pasadas.items():
            if not svc_dates.get(sid):
                svc_dates[sid] = {d}
        # Feed entero sin servicio en horizonte ni en ventana de rescate:
        # presente caducado/futuro declarado con su fecha real más cercana.
        # Se prefiere el pasado real a un futuro lejano (un centinela o una
        # temporada remota no debe tapar el último horario conocido).
        def grupo(sid):
            return sid.split(":", 1)[0] if ":" in sid else ""
        con_servicio = {grupo(s) for s, ds in svc_dates.items() if ds}
        for lejanas in (lejanas_pasadas, lejanas_futuras):
            for sid, d in lejanas.items():
                if grupo(sid) not in con_servicio and not svc_dates.get(sid):
                    svc_dates[sid] = {d}
            con_servicio |= {grupo(s) for s, ds in svc_dates.items() if ds}
    svc_dates = {s: ds for s, ds in svc_dates.items() if ds}

    # trip_id -> (route_id, service_id, headsign); tuplas, no dicts enteros.
    trips = {}
    for t in rows("trips.txt"):
        rid = id_norm(t.get("route_id")) or ruta_unica
        sid = id_norm(t.get("service_id")) or "__sin_servicio"
        tid = id_norm(t.get("trip_id"))
        if rid in routes and sid in svc_dates and tid:
            trips[tid] = (rid, sid, t.get("trip_headsign", ""))
    _fase(f"calendario+viajes ({len(trips)} viajes vivos)")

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
        # No se filtra por location_type: una estación/puerto (1) solo se
        # pinta si stop_times lo referencia, y hay feeds (ferris, urbanos)
        # donde TODAS las paradas de servicio vienen marcadas como estación.
        # Filtrarlas dejaba el conjunto entero a cero.
        try:
            clave = (stop_key_fn(s) or "").strip()
        except (KeyError, TypeError, AttributeError):
            clave = ""
        clave = clave or (s.get("stop_code") or "").strip()
        if not clave:
            continue
        lat, lon = parse_coord(s.get("stop_lat")), parse_coord(s.get("stop_lon"))
        if lat is None or lon is None or (lat == 0 and lon == 0):
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            lat, lon = lon, lat          # coordenadas intercambiadas
        elif -20 <= lat <= 10 and 25 <= lon <= 50:
            lat, lon = lon, lat          # España con lat/lon al revés
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        stops_meta[clave] = ((s.get("stop_name") or "").strip(),
                             round(lat, 5), round(lon, 5))
        # stop_times puede referenciar el stop_id, el stop_code o la
        # estación madre (parent_station) en vez de la parada hija.
        for alias in (s.get("stop_id"), s.get("stop_code"),
                      s.get("parent_station")):
            alias = id_norm(alias)
            if alias and alias not in stop_key:
                stop_key[alias] = clave
    _fase(f"paradas ({len(stops_meta)})")

    # viajes por frecuencia: en vez de una hora fija, "cada X minutos de A a B"
    freqs = collections.defaultdict(list)
    for f in rows("frequencies.txt"):
        if id_norm(f.get("trip_id")) not in trips:
            continue
        try:
            cada = int(float(f.get("headway_secs") or 0)) // 60
        except ValueError:
            continue
        ini, fin = to_min(f.get("start_time", "")), to_min(f.get("end_time", ""))
        if ini is not None and fin is not None and cada > 0:
            freqs[id_norm(f["trip_id"])].append((ini, fin, cada))

    print("Recorriendo stop_times…", file=sys.stderr)
    # Agrupado desde el principio: guardar una lista por salida (decenas de
    # millones en España entera) es lo que reventaría la RAM de CI.
    grouped = {}
    lines_at = collections.defaultdict(set)
    patterns = {}
    patrones_nap = {}   # id -> (línea, destino, secuencia, offsets)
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
            # Frecuencias sin ninguna hora en stop_times: la salida de
            # cabecera sí se conoce (frequencies) y el resto se estima por
            # distancia entre paradas a velocidad urbana/ferri prudente.
            # Antes el viaje entero se descartaba y la línea quedaba muerta.
            if trip_id not in freqs:
                return
            filas[0][2] = freqs[trip_id][0][0]
            for a, b in zip(filas, filas[1:]):
                ma, mb = stops_meta.get(a[1]), stops_meta.get(b[1])
                minutos = 2
                if ma and mb:
                    dy = (ma[1] - mb[1]) * 111.32
                    dx = (ma[2] - mb[2]) * 111.32 * math.cos(
                        math.radians((ma[1] + mb[1]) / 2))
                    minutos = max(1, round(math.hypot(dx, dy) / 25 * 60))
                b[2] = a[2] + minutos
            anclas = list(range(len(filas)))
        # Interpolación lineal con puntero (antes: dos listas por hueco,
        # cuadrático en viajes largos con muchas paradas sin hora).
        ai = 0
        for i in range(len(filas)):
            if filas[i][2] is not None:
                continue
            while ai + 1 < len(anclas) and anclas[ai + 1] < i:
                ai += 1
            a = anclas[ai] if anclas[ai] < i else None
            b = anclas[ai + 1] if ai + 1 < len(anclas) else None
            if a is not None and b is not None:
                ta, tb = filas[a][2], filas[b][2]
                filas[i][2] = ta + round((tb - ta) * (i - a) / (b - a))
            elif a is not None:
                filas[i][2] = filas[a][2]
            else:
                filas[i][2] = filas[anclas[0]][2]

        li = line_idx[t[0]]
        hi = head_of(t[2], stops_meta.get(filas[-1][1], ("",))[0])
        svc = svc_idx[t[1]]
        repeticiones = None
        if trip_id in freqs:
            base = filas[0][2]
            repeticiones = [(salida - base) for ini, fin, cada in freqs[trip_id]
                            for salida in range(ini, fin + 1, cada)]
        pi_nap = ""
        if index_cells:
            # Patrón exacto de ESTA expedición (variantes de una misma
            # línea+destino paran en sitios distintos: Altafulla R15
            # 10:05 no es el patrón largo de las 09:35). Se guarda una
            # vez por patrón en p/<id>.json, no repetido por celda.
            seq = tuple(f[1] for f in filas)
            offsets = tuple(f[2] - filas[0][2] for f in filas)
            clave_pat = (li, hi, seq, offsets)
            pi_nap = hashlib.sha1(repr(clave_pat).encode()).hexdigest()[:16]
            previo = patrones_nap.get(pi_nap)
            if previo is not None and previo != clave_pat:
                raise RuntimeError(f"colisión de patrón NAP {pi_nap}")
            patrones_nap[pi_nap] = clave_pat
        for k, (_, sid, when) in enumerate(filas):
            por_parada = grouped.setdefault(sid, {})
            clave_grupo = (li, hi, svc, pi_nap, k if index_cells else 0)
            destino = por_parada.get(clave_grupo)
            if destino is None:
                destino = por_parada[clave_grupo] = set()
                lines_at[sid].add(lines[li][0])
            if repeticiones is None:
                destino.add(when)
            else:
                destino.update(when + delta for delta in repeticiones)
        if index_cells:
            return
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
        sid = stop_key.get(id_norm(st.get("stop_id")))
        tid = id_norm(st.get("trip_id"))
        if sid is None or tid not in trips:
            continue
        if tid != trip_actual:
            volcar(trip_actual, buffer)
            trip_actual, buffer = tid, []
        try:
            secuencia = int(float(st.get("stop_sequence") or len(buffer) + 1))
        except ValueError:
            secuencia = len(buffer) + 1
        buffer.append([secuencia, sid,
                       to_min(st.get("departure_time") or st.get("arrival_time"))])
    volcar(trip_actual, buffer)
    _fase(f"stop_times ({len(grouped)} paradas servidas)")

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
        grouped[sid] = [[li, hi, svc, sorted(mins)] + ([pi, k] if index_cells else [])
                        for (li, hi, svc, pi, k), mins in sorted(grouped[sid].items())]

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
            weight = sum(28 + 5 * len(g[3]) for g in grouped[sid])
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
                w = 60 + len(fila[0]) + len(fila[1]) + 12 * len(fila[5])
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
            for li, hi, svc, _mins, *_pat in deps:
                usa_l.add(li); usa_h.add(hi); usa_s.add(svc)
        ml = {v: i for i, v in enumerate(sorted(usa_l))}
        mh = {v: i for i, v in enumerate(sorted(usa_h))}
        ms = {v: i for i, v in enumerate(sorted(usa_s))}
        # Fechas solo de los servicios usados en este trozo (antes se
        # recorría el calendario nacional entero por cada una de las
        # ~1.500 celdas).
        fechas_trozo = collections.defaultdict(list)
        for svc in usa_s:
            for d in svc_dates[services[svc]]:
                fechas_trozo[d.strftime("%Y%m%d")].append(ms[svc])
        payload = {
            "v": version,
            "lines": [lines[v] for v in sorted(usa_l)],
            "heads": [heads[v] for v in sorted(usa_h)],
            "dates": {d: sorted(v) for d, v in sorted(fechas_trozo.items())},
            "stops": {sid: [[ml[li], mh[hi], ms[svc], mins] + list(pat)
                            for li, hi, svc, mins, *pat in deps]
                      for sid, deps in stops.items()},
        }
        # La terminal sigue en el mapa y en el patrón completo. Marcar
        # su posición sin cambiar el formato de los grupos de salidas.
        if index_cells:
            payload["terminales"] = {
                pi: k for deps in stops.values() for li, _, _, _, pi, k in deps
                if k == len(patrones_nap[pi][2]) - 1
                and str(lines[li][5]) in ("2", "100", "101", "102", "103", "104",
                                          "105", "106", "107", "108", "109")
            }
        # Sin recorridos ("r") repetidos en cada celda: el patrón exacto
        # de cada expedición va una sola vez en p/<id>.json (abajo) y el
        # grupo de la parada solo lleva su id y la posición en él.
        path = (os.path.join(out_dir, "h", f"{trozo}.json") if index_cells
                else os.path.join(out_dir, f"{trozo}.json"))
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        total += os.path.getsize(path)

    if index_cells:
        os.makedirs(os.path.join(out_dir, "p"), exist_ok=True)
        for pi, (li, hi, seq, offsets) in patrones_nap.items():
            nodos = []
            for sid, offset in zip(seq, offsets):
                nombre, lat, lon = stops_meta[sid]
                nodos.append([sid, nombre, lat, lon, offset])
            with open(os.path.join(out_dir, "p", f"{pi}.json"), "w",
                      encoding="utf-8") as f:
                json.dump({"v": version, "line": lines[li][0],
                           "head": heads[hi], "nodes": nodos}, f,
                          ensure_ascii=False, separators=(",", ":"))
    sizes = []
    for raiz, _dirs, ficheros in os.walk(out_dir):
        sizes += [os.path.getsize(os.path.join(raiz, f)) for f in ficheros]
    sizes.sort()
    print(f"{out_dir}/: {len(stop_list)} paradas · {len(lines)} líneas · {len(shards)} trozos · "
          f"{total / 1e6:.1f} MB de horarios · fichero mediano {sizes[len(sizes) // 2] / 1024:.0f} KB · "
          f"mayor {sizes[-1] / 1024:.0f} KB", file=sys.stderr)
    _fase("escritura de celdas y horarios")
    resultado = {"paradas": len(stop_list), "lineas": len(lines), "trozos": len(shards)}
    if index_cells:
        # Qué líneas han sobrevivido de verdad, por conjunto (el route_id
        # lleva el conjunto delante): es lo que permite validar que ningún
        # feed vigente se ha quedado a cero en silencio.
        vivas = collections.Counter()
        for li in {li for stops in shards.values() for deps in stops.values()
                   for li, _hi, _svc, _mins, *_pat in deps}:
            rid = lines[li][6] if len(lines[li]) > 6 else ""
            vivas[rid.split(":")[0]] += 1
        resultado["lineas_vivas_por_conjunto"] = dict(vivas)
        resultado["paradas_por_conjunto"] = dict(collections.Counter(
            sid.split(":")[0] for sid in grouped))
        # Viajes cuyo servicio está vivo, por conjunto: si un feed queda a
        # cero líneas, esto distingue «calendario muerto» (0 viajes) de
        # «stop_times que no casan» (viajes vivos, 0 paradas servidas).
        resultado["viajes_vivos_por_conjunto"] = dict(collections.Counter(
            t[0].split(":")[0] for t in trips.values()))
        # Rango real de fechas compiladas por conjunto: permite declarar
        # presente-caducado/futuro en el informe y en la validación, en
        # vez de contar una línea caducada como si estuviera vigente.
        fechas_por_conjunto = {}
        for rid, sid, _head in trips.values():
            cid = rid.split(":")[0]
            for d in svc_dates.get(sid, ()):
                rango = fechas_por_conjunto.setdefault(cid, [d, d])
                rango[0] = min(rango[0], d)
                rango[1] = max(rango[1], d)
        resultado["fechas_por_conjunto"] = {
            cid: [r[0].isoformat(), r[1].isoformat()]
            for cid, r in fechas_por_conjunto.items()}
    return resultado
