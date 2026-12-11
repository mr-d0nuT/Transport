#!/usr/bin/env python3
"""España entera desde el NAP: descarga, deduplicación y celdas.

Lee el manifiesto de scripts/nap_catalog.py (nap-catalog.json), descarga los
GTFS-ZIP activos vía downloadLink, descarta lo que la app ya tiene con fuente
propia y en vivo (TMB, FGC, Renfe Cercanías, TRAM, AMB) y la versión
simplificada de Catalunya, fusiona el resto prefijando cada ID con su
conjunto, deduplica paradas (proximidad <30 m + nombre normalizado) y rutas
(operador + nombre corto + nombre largo + extremos reales del recorrido, y
solo si el nombre largo existe: con la clave corta a secas, el «1» de
Zaragoza colisionaba con el «1» de otra ciudad del mismo operador y el
«AVE» de Madrid-Barcelona con todos los demás AVE de Renfe — 682 rutas de
Renfe MD quedaron en 7 y el bus urbano de Zaragoza en el tranvía) y compila nap/ por celdas geográficas de 0,2° con
gtfs_shards.build(index_cells=True). El teléfono solo baja las celdas que
mira; ver docs/nap-espana.md.

Uso: NAP_API_KEY=... PYTHONPATH=scripts python3 scripts/build_nap.py
     [--catalog nap-catalog.json] [--out nap] [--cache-dir /tmp/nap-cache]
     [--only 932,1677] [--days-ahead 10] [--jobs 4]
"""
import argparse
import hashlib
import collections
import concurrent.futures
import csv
import datetime
import io
import json
import math
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import zipfile

import gtfs_shards

NAP = "https://nap.transportes.gob.es/api"

# Conjuntos que no entran: la simplificada duplica la completa de Catalunya;
# TMB/FGC/TRAM/AMB ya tienen fuente propia y en vivo en la app;
# el urbano de Madrid del CRTM duplica el de la EMT (operador local manda).
# Cercanías Renfe (929) SÍ entra: la fuente propia es solo Rodalies de
# Catalunya, y excluirlo dejaba sin cercanías a Madrid, València o Sevilla.
# En Catalunya manda la fuente propia en el cliente (no pinta la parada NAP
# que ya tiene señal propia al lado).
CONJUNTOS_EXCLUIDOS = {
    1535: "Catalunya simplificada, duplicada de la completa (1536)",
    1127: "TMB, fuente propia en vivo",
    1373: "FGC, fuente propia en vivo",
    1128: "TRAM Baix, fuente propia",
    1129: "TRAM Besòs, fuente propia",
    1295: "AMB metropolitano, fuente propia en vivo",
    934: "urbano de Madrid del CRTM, duplicado del de la EMT (896)",
}

# Agencias ya cubiertas dentro de feeds mixtos (p. ej. la Catalunya completa
# trae TMB/FGC/TRAM dentro). Renfe (Cercanías y Operadora) NO está en la
# lista: fuera de Catalunya no hay fuente propia que lo cubra.
AGENCIAS_CUBIERTAS = (
    "tmb", "transports metropolitans de barcelona",
    "fgc", "ferrocarrils de la generalitat",
    "trambaix", "trambesos", "tram barcelona",
    "amb", "area metropolitana de barcelona",
)


_normaliza_cache = {}
def normaliza(txt):
    """Minúsculas sin acentos ni puntuación, para comparar nombres.
    Cacheado: se llama por parada y por comparación de deduplicación."""
    clave = txt or ""
    if clave in _normaliza_cache:
        return _normaliza_cache[clave]
    resultado = _normaliza_sin_cache(clave)
    if len(_normaliza_cache) < 300000:
        _normaliza_cache[clave] = resultado
    return resultado


def _normaliza_sin_cache(txt):
    txt = unicodedata.normalize("NFKD", (txt or "").lower())
    txt = "".join(c for c in txt if not unicodedata.combining(c))
    txt = re.sub(r"[^a-z0-9]+", " ", txt)
    return re.sub(r"\s+", " ", txt).strip()


def agencia_cubierta(nombre):
    n = normaliza(nombre)
    return any(n == c or n.startswith(c + " ") for c in AGENCIAS_CUBIERTAS)


def prioridad(conjunto, fichero):
    """Urbano local > autonómico > nacional de empresa; a igualdad, el
    conjunto más pequeño (más específico) gana la deduplicación."""
    nombre = normaliza(conjunto.get("nombre"))
    org = normaliza(conjunto.get("organizacion"))
    comunidades = {r.get("nombre") for r in conjunto.get("regiones") or []
                   if r.get("tipo") == "ComunidadAutonoma"}
    provincias = {r.get("nombre") for r in conjunto.get("regiones") or []
                  if r.get("tipo") == "Provincia"}
    urbano = any(p in nombre for p in
                 ("urbano", "urbana", "municipal", "metropolitano",
                  "metropolitana", "comarca", "isla", "ciudad"))
    autonomico = any(p in org for p in
                     ("generalitat", "gobierno", "xunta", "junta", "consorcio",
                      "diputacion", "cabildo", "consell"))
    if urbano and len(comunidades) <= 2:
        categoria = 3
    elif len(comunidades) > 2:
        categoria = 1
    elif autonomico or len(comunidades) <= 2:
        categoria = 2
    else:
        categoria = 1
    return (-categoria, len(comunidades), len(provincias),
            fichero.get("paradas") or 0, conjunto.get("id") or 0)


def seleccionar(manifiesto, only=None):
    """[(conjunto, fichero)] GTFS-ZIP activos a descargar, por prioridad."""
    elegidos = []
    for c in manifiesto.get("conjuntos") or []:
        if c.get("obsoleto") or c.get("id") in CONJUNTOS_EXCLUIDOS:
            continue
        if only and c.get("id") not in only:
            continue
        for f in c.get("ficheros") or []:
            if f.get("tipo") == "GTFS-ZIP" and f.get("id"):
                elegidos.append((c, f))
    elegidos.sort(key=lambda cf: prioridad(cf[0], cf[1]))
    return elegidos


def _busca_url(obj):
    if isinstance(obj, str) and obj.startswith("http"):
        return obj
    if isinstance(obj, dict):
        for clave in ("url", "enlaceDescarga", "downloadLink", "link", "href"):
            if isinstance(obj.get(clave), str) and obj[clave].startswith("http"):
                return obj[clave]
        for v in obj.values():
            u = _busca_url(v)
            if u:
                return u
    if isinstance(obj, list):
        for v in obj:
            u = _busca_url(v)
            if u:
                return u
    return None


def descargar(fichero_id, clave, cache_dir, reintentos=3, version=""):
    """Descarga un GTFS-ZIP a disco (nunca entero en RAM) y devuelve la ruta."""
    os.makedirs(cache_dir, exist_ok=True)
    # La versión (actualizado+tamaño del manifiesto) entra en el nombre:
    # con actions/cache entre ejecuciones, reutilizar por id a secas
    # serviría el feed viejo para siempre.
    sufijo = ("-" + hashlib.sha1(version.encode()).hexdigest()[:12]) if version else ""
    destino = os.path.join(cache_dir, f"{fichero_id}{sufijo}.zip")
    if os.path.exists(destino) and zipfile.is_zipfile(destino):
        return destino
    ultimo = None
    for intento in range(reintentos):
        try:
            cabeceras = {"User-Agent": "transport-bcn-build/1.0"}
            try:
                req = urllib.request.Request(
                    f"{NAP}/Fichero/downloadLink/{fichero_id}",
                    headers={"ApiKey": clave, "accept": "application/json",
                             **cabeceras})
                with urllib.request.urlopen(req, timeout=120) as r:
                    cuerpo = r.read().decode("utf-8", "replace").strip()
                try:
                    url = _busca_url(json.loads(cuerpo))
                except json.JSONDecodeError:
                    url = cuerpo if cuerpo.startswith("http") else None
                if not url:
                    raise ValueError(f"downloadLink sin URL: {cuerpo[:120]}")
            except Exception:
                # Respaldo: el download directo (obsoleto pero vivo, es el que
                # usa build_catgtfs.py) con la clave en cabecera.
                url = f"{NAP}/Fichero/download/{fichero_id}"
                cabeceras["ApiKey"] = clave
                cabeceras["accept"] = "application/octet-stream"
            # El enlace temporal caduca: se descarga acto seguido, en streaming.
            req = urllib.request.Request(url, headers=cabeceras)
            parcial = destino + ".part"
            with urllib.request.urlopen(req, timeout=600) as r, \
                    open(parcial, "wb") as f:
                while True:
                    trozo = r.read(1 << 20)
                    if not trozo:
                        break
                    f.write(trozo)
            if not zipfile.is_zipfile(parcial):
                raise ValueError("lo descargado no es un ZIP")
            os.replace(parcial, destino)
            return destino
        except Exception as e:  # red, enlace caducado, ZIP corrupto…
            ultimo = e
            time.sleep(5 * (intento + 1))
    raise RuntimeError(f"fichero {fichero_id}: {ultimo}")


def filas(zf, nombre):
    """Filas GTFS con el parser tolerante de gtfs_shards (delimitador,
    cabeceras y BOM): un feed con ';' no puede compilar a cero en silencio."""
    yield from gtfs_shards.iter_rows(zf, nombre)


def _distancia_m(lat1, lon1, lat2, lon2):
    dy = (lat1 - lat2) * 111_320
    dx = (lon1 - lon2) * 111_320 * math.cos(math.radians((lat1 + lat2) / 2))
    return math.hypot(dx, dy)


class Fusion:
    """Plan de fusión: qué rutas/paradas sobreviven y a qué ID canónico va
    cada ID de cada feed. Se construye en orden de prioridad."""

    def __init__(self):
        self.rutas_ok = {}          # (conjunto, route_id) -> route_id prefijado
        self.rutas_vistas = {}      # clave dedupe -> (conjunto, route_id)
        self.paradas_ok = {}        # (conjunto, stop_id) -> stop_id canónico
        self.paradas_canon = {}     # canónico -> (nombre, lat, lon)
        self._rejilla = collections.defaultdict(list)  # celda -> canónicos
        self.agencias = {}          # (conjunto, agency_id) -> nombre
        self.stats = collections.Counter()
        self.stats_conjunto = {}    # cid -> Counter (para el informe)

    def _celda(self, lat, lon):
        return (math.floor(lat / 0.0005), math.floor(lon / 0.0005))

    def planificar(self, conjunto, ruta_zip):
        cid = conjunto["id"]
        st = self.stats_conjunto.setdefault(cid, collections.Counter())
        with zipfile.ZipFile(ruta_zip) as zf:
            agencias = {}
            for a in filas(zf, "agency.txt"):
                if a.get("agency_name"):
                    agencias[gtfs_shards.id_norm(a.get("agency_id", ""))] = a["agency_name"]
                    self.agencias[(cid, gtfs_shards.id_norm(a.get("agency_id", "")))] = a["agency_name"]
            unica = next(iter(agencias.values()), "") if len(agencias) == 1 else ""
            rutas = []
            for i, r in enumerate(filas(zf, "routes.txt")):
                rid = gtfs_shards.id_norm(r.get("route_id", "")) or f"__ruta_{i}"
                st["rutas_feed"] += 1
                operador = agencias.get(gtfs_shards.id_norm(r.get("agency_id", "")), "") or unica \
                    or conjunto.get("organizacion") or ""
                if agencia_cubierta(operador):
                    self.stats["rutas_cubiertas"] += 1
                    st["rutas_cubiertas"] += 1
                    continue
                rutas.append((rid, operador,
                              normaliza(r.get("route_short_name")),
                              normaliza(r.get("route_long_name"))))
            for s in filas(zf, "stops.txt"):
                # Sin filtro de location_type: puertos/estaciones (1) son la
                # parada de servicio en ferris y algunos urbanos; solo se
                # pintan si stop_times los referencia (ver gtfs_shards).
                sid = gtfs_shards.id_norm(s.get("stop_id", "")) or \
                    gtfs_shards.id_norm(s.get("stop_code", ""))
                if not sid:
                    continue
                lat = gtfs_shards.parse_coord(s.get("stop_lat"))
                lon = gtfs_shards.parse_coord(s.get("stop_lon"))
                if lat is None or lon is None or (lat == 0 and lon == 0):
                    continue
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    lat, lon = lon, lat
                elif -20 <= lat <= 10 and 25 <= lon <= 50:
                    lat, lon = lon, lat   # España con lat/lon al revés
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    continue
                nombre = (s.get("stop_name") or "").strip()
                canon = None
                cx, cy = self._celda(lat, lon)
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for otro in self._rejilla.get((cx + dx, cy + dy), ()):
                            onombre, olat, olon = self.paradas_canon[otro]
                            if normaliza(onombre) == normaliza(nombre) and \
                                    _distancia_m(lat, lon, olat, olon) < 30:
                                canon = otro
                                break
                        if canon:
                            break
                    if canon:
                        break
                if canon is None:
                    canon = f"{cid}:{sid}"
                    self.paradas_canon[canon] = (nombre, lat, lon)
                    self._rejilla[(cx, cy)].append(canon)
                    self.stats["paradas"] += 1
                    st["paradas_canonicas"] += 1
                else:
                    self.stats["paradas_duplicadas"] += 1
                    st["paradas_duplicadas"] += 1
                self.paradas_ok[(cid, sid)] = canon
                # stop_times puede citar stop_code o la estación madre.
                for alias in (s.get("stop_code"), s.get("parent_station")):
                    alias = gtfs_shards.id_norm(alias)
                    if alias and (cid, alias) not in self.paradas_ok:
                        self.paradas_ok[(cid, alias)] = canon
            # Extremos reales de cada ruta (primera y última parada del viaje
            # más frecuente): sin esto, deduplicar por operador+número
            # colapsaba líneas distintas de ciudades distintas (ver cabecera).
            candidatas = {rid for rid, _op, corto, largo in rutas if corto and largo}
            extremos = {}
            if candidatas:
                ruta_de_viaje = {}
                for t in filas(zf, "trips.txt"):
                    rid = gtfs_shards.id_norm(t.get("route_id"))
                    tid = gtfs_shards.id_norm(t.get("trip_id"))
                    if rid in candidatas and tid:
                        ruta_de_viaje[tid] = rid
                puntas = {}   # trip_id -> [seq_min, nombre_min, seq_max, nombre_max]
                for fila in filas(zf, "stop_times.txt"):
                    tid = gtfs_shards.id_norm(fila.get("trip_id"))
                    if tid not in ruta_de_viaje:
                        continue
                    canon = self.paradas_ok.get(
                        (cid, gtfs_shards.id_norm(fila.get("stop_id", ""))))
                    if not canon:
                        continue
                    try:
                        seq = int(float(fila.get("stop_sequence") or 0))
                    except ValueError:
                        seq = 0
                    nombre = normaliza(self.paradas_canon[canon][0])
                    p = puntas.get(tid)
                    if p is None:
                        puntas[tid] = [seq, nombre, seq, nombre]
                    else:
                        if seq < p[0]:
                            p[0], p[1] = seq, nombre
                        if seq > p[2]:
                            p[2], p[3] = seq, nombre
                votos = collections.defaultdict(collections.Counter)
                for tid, p in puntas.items():
                    if p[1] and p[3]:
                        votos[ruta_de_viaje[tid]][frozenset((p[1], p[3]))] += 1
                extremos = {rid: c.most_common(1)[0][0]
                            for rid, c in votos.items() if c}
            for rid, operador, corto, largo in rutas:
                # Solo se deduplica con nombre corto Y largo Y extremos
                # iguales. Sin nombre largo no hay forma de saber si el «1»
                # de aquí es el «1» de allí, y borrar una red entera es
                # mucho peor que pintar una línea repetida (la ficha agrupa
                # por línea+destino y las paradas ya van deduplicadas).
                clave = None
                if corto and largo and rid in extremos:
                    clave = (normaliza(operador), corto, largo, extremos[rid])
                if clave and clave in self.rutas_vistas:
                    self.stats["rutas_duplicadas"] += 1
                    st["rutas_duplicadas"] += 1
                    continue
                if clave:
                    self.rutas_vistas[clave] = (cid, rid)
                self.rutas_ok[(cid, rid)] = f"{cid}:{rid}"
                self.stats["rutas"] += 1
                st["rutas"] += 1

def _escribe_csv(zout, nombre, cabecera, filas_iter):
    with zout.open(nombre, "w") as f:
        texto = io.TextIOWrapper(f, encoding="utf-8", newline="")
        w = csv.writer(texto)
        w.writerow(cabecera)
        for fila in filas_iter:
            w.writerow(fila)
        texto.flush()
        texto.detach()


def fusionar(feeds, fusion, ruta_merged):
    """Escribe el GTFS fusionado en streaming y recoge stop_extra.

    feeds: [(conjunto, ruta_zip)] ya en orden de prioridad.
    Devuelve {stop_id canónico: {operadores, modos, comunidades}}.
    """
    extra = {}
    rutas_por_conjunto = collections.defaultdict(list)
    for (c2, _r), prefijada in fusion.rutas_ok.items():
        rutas_por_conjunto[c2].append(prefijada)

    def toca(sid, operador=None, modo=None, comunidades=()):
        e = extra.setdefault(sid, {"operadores": set(), "modos": set(),
                                   "comunidades": set()})
        if operador:
            e["operadores"].add(operador)
        if modo:
            e["modos"].add(modo)
        e["comunidades"].update(comunidades)

    # ZIP_STORED: es un intermedio local que se lee acto seguido; comprimir
    # decenas de millones de stop_times con DEFLATE era minutos tirados.
    with zipfile.ZipFile(ruta_merged, "w", zipfile.ZIP_STORED) as zout:
        def agencias():
            for conjunto, ruta in feeds:
                cid = conjunto["id"]
                with zipfile.ZipFile(ruta) as zf:
                    for a in filas(zf, "agency.txt"):
                        yield [f"{cid}:{gtfs_shards.id_norm(a.get('agency_id',''))}",
                               a.get("agency_name", ""), a.get("agency_url", ""),
                               a.get("agency_timezone", "Europe/Madrid"),
                               a.get("agency_lang", "es")]
        _escribe_csv(zout, "agency.txt",
                     ["agency_id", "agency_name", "agency_url",
                      "agency_timezone", "agency_lang"], agencias())

        def paradas():
            for sid, (nombre, lat, lon) in sorted(fusion.paradas_canon.items()):
                yield [sid, nombre, f"{lat:.6f}", f"{lon:.6f}", "0"]
        _escribe_csv(zout, "stops.txt",
                     ["stop_id", "stop_name", "stop_lat", "stop_lon",
                      "location_type"], paradas())

        rutas_meta = {}   # route_id prefijado -> (operador, modo)
        def rutas():
            for conjunto, ruta in feeds:
                cid = conjunto["id"]
                with zipfile.ZipFile(ruta) as zf:
                    agencias_feed = {gtfs_shards.id_norm(a.get("agency_id", "")):
                                     a.get("agency_name", "")
                                     for a in filas(zf, "agency.txt")}
                    unica = next(iter(agencias_feed.values()), "") \
                        if len(agencias_feed) == 1 else ""
                    for i, r in enumerate(filas(zf, "routes.txt")):
                        rid = gtfs_shards.id_norm(r.get("route_id", "")) or f"__ruta_{i}"
                        prefijada = fusion.rutas_ok.get((cid, rid))
                        if not prefijada:
                            continue
                        operador = agencias_feed.get(gtfs_shards.id_norm(r.get("agency_id", "")), "") \
                            or unica or conjunto.get("organizacion") or ""
                        rutas_meta[prefijada] = (operador, r.get("route_type", ""))
                        yield [prefijada, f"{cid}:{gtfs_shards.id_norm(r.get('agency_id',''))}",
                               r.get("route_short_name", ""),
                               r.get("route_long_name", ""),
                               r.get("route_type", "3"),
                               r.get("route_color", ""), r.get("route_text_color", "")]
        _escribe_csv(zout, "routes.txt",
                     ["route_id", "agency_id", "route_short_name",
                      "route_long_name", "route_type", "route_color",
                      "route_text_color"], rutas())

        # Viajes vivos por feed: hacen falta para filtrar stop_times y
        # frequencies sin guardar todos los viajes de España en RAM a la vez
        # más allá de un conjunto de IDs prefijados por feed.
        viajes_ok = {}   # cid -> {trip_id: route_id prefijada}
        def viajes():
            for conjunto, ruta in feeds:
                cid = conjunto["id"]
                vivos = {}
                rutas_feed = rutas_por_conjunto.get(cid, [])
                unica = rutas_feed[0] if len(rutas_feed) == 1 else None
                with zipfile.ZipFile(ruta) as zf:
                    for t in filas(zf, "trips.txt"):
                        prefijada = fusion.rutas_ok.get(
                            (cid, gtfs_shards.id_norm(t.get("route_id", "")))) or unica
                        tid = gtfs_shards.id_norm(t.get("trip_id"))
                        if not prefijada or not tid:
                            continue
                        vivos[tid] = prefijada
                        servicio = gtfs_shards.id_norm(t.get("service_id", "")) \
                            or "__sin_servicio"
                        yield [prefijada, f"{cid}:{servicio}",
                               f"{cid}:{tid}", t.get("trip_headsign", ""),
                               t.get("direction_id", "")]
                viajes_ok[cid] = vivos
        _escribe_csv(zout, "trips.txt",
                     ["route_id", "service_id", "trip_id", "trip_headsign",
                      "direction_id"], viajes())

        def calendario(nombre, cabecera, campos):
            def gen():
                for conjunto, ruta in feeds:
                    cid = conjunto["id"]
                    with zipfile.ZipFile(ruta) as zf:
                        for c in filas(zf, nombre):
                            servicio = gtfs_shards.id_norm(c.get("service_id")) \
                                or "__sin_servicio"
                            yield [f"{cid}:{servicio}"] + \
                                  [c.get(campo, "") for campo in campos]
            _escribe_csv(zout, nombre, cabecera, gen())
        calendario("calendar.txt",
                   ["service_id", "monday", "tuesday", "wednesday", "thursday",
                    "friday", "saturday", "sunday", "start_date", "end_date"],
                   ["monday", "tuesday", "wednesday", "thursday", "friday",
                    "saturday", "sunday", "start_date", "end_date"])
        calendario("calendar_dates.txt",
                   ["service_id", "date", "exception_type"],
                   ["date", "exception_type"])

        def frecuencias():
            for conjunto, ruta in feeds:
                cid = conjunto["id"]
                with zipfile.ZipFile(ruta) as zf:
                    for f in filas(zf, "frequencies.txt"):
                        if gtfs_shards.id_norm(f.get("trip_id")) in viajes_ok.get(cid, ()):
                            yield [f"{cid}:{gtfs_shards.id_norm(f['trip_id'])}",
                                   f.get("start_time", ""),
                                   f.get("end_time", ""), f.get("headway_secs", ""),
                                   f.get("exact_times", "")]
        _escribe_csv(zout, "frequencies.txt",
                     ["trip_id", "start_time", "end_time", "headway_secs",
                      "exact_times"], frecuencias())

        def horarios():
            for conjunto, ruta in feeds:
                cid = conjunto["id"]
                comunidades = sorted({r["nombre"] for r in conjunto.get("regiones") or []
                                      if r.get("tipo") == "ComunidadAutonoma"})
                # Solo si el conjunto es de una comunidad se puede atribuir:
                # un feed nacional toca todas y contaminaría cada celda.
                comunidades = comunidades if len(comunidades) == 1 else []
                ruta_de_viaje = viajes_ok.get(cid, {})
                with zipfile.ZipFile(ruta) as zf:
                    for st in filas(zf, "stop_times.txt"):
                        tid = gtfs_shards.id_norm(st.get("trip_id"))
                        if tid not in viajes_ok.get(cid, ()):
                            continue
                        canon = fusion.paradas_ok.get(
                            (cid, gtfs_shards.id_norm(st.get("stop_id", ""))))
                        if not canon:
                            continue
                        operador, modo = rutas_meta.get(
                            ruta_de_viaje.get(tid), ("", ""))
                        toca(canon, operador or None, modo or None, comunidades)
                        yield [f"{cid}:{tid}",
                               st.get("arrival_time", ""),
                               st.get("departure_time", ""), canon,
                               st.get("stop_sequence", "")]
        _escribe_csv(zout, "stop_times.txt",
                     ["trip_id", "arrival_time", "departure_time", "stop_id",
                      "stop_sequence"], horarios())

    return {sid: {k: sorted(v) for k, v in e.items()} for sid, e in extra.items()}


def resumen_feed(ruta_zip):
    """Diagnóstico estructural seguro de un feed que quedó a cero.

    Sin datos personales: ficheros/tamaños, cabeceras, nº de filas,
    contadores de valores de control (route_type, location_type,
    booleanos de calendario, exception_type), rangos de fechas crudas,
    ejemplos de formato de hora/fecha e IDs (máx. 5) y el embudo de
    referencias cruzadas trips->routes/services y stop_times->trips/
    stops con hora parseable. Con esto, un cero en CI dice en qué etapa
    muere el feed sin tener que bajarlo a mano."""
    def ejemplos(valores, n=5):
        return sorted({str(v)[:40] for v in valores if str(v or "").strip()})[:n]
    resumen = {"ficheros": {}, "filas": {}, "cabeceras": {}}
    with zipfile.ZipFile(ruta_zip) as zf:
        for info in zf.infolist():
            resumen["ficheros"][info.filename] = info.file_size
        datos = {}
        for nombre in ("agency.txt", "routes.txt", "stops.txt", "calendar.txt",
                       "calendar_dates.txt", "trips.txt", "stop_times.txt",
                       "frequencies.txt"):
            filas_lista = list(filas(zf, nombre))
            datos[nombre] = filas_lista
            resumen["filas"][nombre] = len(filas_lista)
            if filas_lista:
                resumen["cabeceras"][nombre] = sorted(filas_lista[0])
    rutas = datos["routes.txt"]; paradas = datos["stops.txt"]
    cal = datos["calendar.txt"]; cald = datos["calendar_dates.txt"]
    viajes = datos["trips.txt"]; horarios = datos["stop_times.txt"]
    frec = datos["frequencies.txt"]
    idn = gtfs_shards.id_norm
    route_ids = {idn(r.get("route_id")) for r in rutas}
    service_ids = {idn(c.get("service_id")) for c in cal} | \
        {idn(c.get("service_id")) for c in cald}
    trip_ids = {idn(t.get("trip_id")) for t in viajes}
    stop_ids = {idn(s.get("stop_id")) for s in paradas}
    stop_alias = stop_ids | {idn(s.get("stop_code")) for s in paradas} | \
        {idn(s.get("parent_station")) for s in paradas}
    dias = ("monday", "tuesday", "wednesday", "thursday", "friday",
            "saturday", "sunday")
    coords = [(gtfs_shards.parse_coord(s.get("stop_lat")),
               gtfs_shards.parse_coord(s.get("stop_lon"))) for s in paradas]
    resumen.update({
        "route_types": dict(collections.Counter(
            r.get("route_type", "") for r in rutas)),
        "location_types": dict(collections.Counter(
            s.get("location_type", "") for s in paradas)),
        "route_id_vacios": sum(1 for r in rutas if not idn(r.get("route_id"))),
        "stop_id_vacios": sum(1 for s in paradas if not idn(s.get("stop_id"))),
        "coords_parseables": sum(1 for la, lo in coords
                                 if la is not None and lo is not None),
        "coords_00": sum(1 for la, lo in coords if la == 0 and lo == 0),
        "coords_fuera_rango": sum(
            1 for la, lo in coords if la is not None and lo is not None
            and not (-90 <= la <= 90 and -180 <= lo <= 180)),
        "lat_rango": [min((la for la, _ in coords if la is not None), default=None),
                      max((la for la, _ in coords if la is not None), default=None)],
        "lon_rango": [min((lo for _, lo in coords if lo is not None), default=None),
                      max((lo for _, lo in coords if lo is not None), default=None)],
        "calendar_weekday_valores": dict(collections.Counter(
            c.get(d, "") for c in cal for d in dias)),
        "calendar_fechas_ejemplo": ejemplos(
            [c.get("start_date") for c in cal] + [c.get("end_date") for c in cal]),
        "calendar_fechas_parseables": sum(
            1 for c in cal if gtfs_shards.parse_fecha(c.get("start_date"))
            and gtfs_shards.parse_fecha(c.get("end_date"))),
        "calendar_dates_exception": dict(collections.Counter(
            c.get("exception_type", "") for c in cald)),
        "calendar_dates_fechas_ejemplo": ejemplos(c.get("date") for c in cald),
        "service_ids_ejemplo": ejemplos(service_ids),
        "viajes_service_ejemplo": ejemplos(t.get("service_id") for t in viajes),
        "viajes_route_ejemplo": ejemplos(t.get("route_id") for t in viajes),
        "horas_ejemplo": ejemplos(
            [h.get("arrival_time") for h in horarios[:200]] +
            [h.get("departure_time") for h in horarios[:200]]),
        "embudo": {
            "viajes": len(viajes),
            "viajes_ruta_casa": sum(1 for t in viajes
                                    if idn(t.get("route_id")) in route_ids),
            "viajes_servicio_casa": sum(1 for t in viajes
                                        if idn(t.get("service_id")) in service_ids),
            "viajes_sin_servicio": sum(1 for t in viajes
                                       if not idn(t.get("service_id"))),
            "stop_times": len(horarios),
            "stop_times_viaje_casa": sum(1 for h in horarios
                                         if idn(h.get("trip_id")) in trip_ids),
            "stop_times_parada_casa": sum(1 for h in horarios
                                          if idn(h.get("stop_id")) in stop_ids),
            "stop_times_parada_alias_casa": sum(
                1 for h in horarios if idn(h.get("stop_id")) in stop_alias),
            "stop_times_hora_parseable": sum(
                1 for h in horarios if gtfs_shards.to_min(
                    h.get("departure_time") or h.get("arrival_time")) is not None),
            "stop_times_pickup_1": sum(1 for h in horarios
                                       if h.get("pickup_type") == "1"),
            "stop_times_dropoff_1": sum(1 for h in horarios
                                        if h.get("drop_off_type") == "1"),
            "frecuencias_viaje_casa": sum(1 for f in frec
                                          if idn(f.get("trip_id")) in trip_ids),
        },
    })
    return resumen



def construir(feeds, out_dir, days_ahead=10, merged_path=None):
    """feeds [(conjunto, ruta_zip)] en orden de prioridad -> nap/ por celdas."""
    _t0 = time.monotonic()
    fusion = Fusion()
    for conjunto, ruta in feeds:
        fusion.planificar(conjunto, ruta)
    print(f"Fusión: {dict(fusion.stats)} "
          f"[{time.monotonic() - _t0:.1f}s planificación]", file=sys.stderr)
    merged_path = merged_path or (out_dir.rstrip("/") + "-merged.zip")
    extra = fusionar(feeds, fusion, merged_path)
    print(f"  [build] GTFS fusionado escrito: {time.monotonic() - _t0:.1f}s",
          file=sys.stderr)
    with zipfile.ZipFile(merged_path) as zf:
        resultado = gtfs_shards.build(
            None, out_dir, color_default=("5B6B7B", "FFFFFF"), zf=zf,
            cell=5, days_ahead=days_ahead, index_cells=True, stop_extra=extra,
            fuera_de_horizonte=True)
    resultado.update(fusion.stats)
    # Informe por conjunto: qué entró, qué se deduplicó, qué quedó vivo.
    # Lo lee scripts/validate_nap.py para que ningún feed vigente se quede
    # a cero en silencio otra vez.
    vivas = resultado.pop("lineas_vivas_por_conjunto", {})
    servidas = resultado.pop("paradas_por_conjunto", {})
    viajes_vivos = resultado.pop("viajes_vivos_por_conjunto", {})
    fechas_conjunto = resultado.pop("fechas_por_conjunto", {})
    hoy = datetime.date.today().isoformat()
    informe = {}
    for conjunto, _ruta in feeds:
        cid = conjunto["id"]
        st = fusion.stats_conjunto.get(cid, {})
        rango = fechas_conjunto.get(str(cid))
        # Estado honesto del calendario compilado: una línea presente con
        # horario caducado/futuro no es una línea vigente ni una línea
        # desaparecida; validate_nap.py lo avisa y la ficha lo declara.
        if not rango:
            estado = "sin_servicio"
        elif rango[1] < hoy:
            estado = "caducado"
        elif rango[0] > hoy:
            estado = "futuro"
        else:
            estado = "vigente"
        informe[str(cid)] = {
            "nombre": conjunto.get("nombre", ""),
            "comunidades": sorted({r["nombre"] for r in conjunto.get("regiones") or []
                                   if r.get("tipo") == "ComunidadAutonoma"}),
            "rutas_feed": st.get("rutas_feed", 0),
            "rutas_duplicadas": st.get("rutas_duplicadas", 0),
            "rutas_cubiertas": st.get("rutas_cubiertas", 0),
            "lineas_vivas": vivas.get(str(cid), 0),
            "paradas_canonicas": st.get("paradas_canonicas", 0),
            "paradas_servidas": servidas.get(str(cid), 0),
            "viajes_vivos": viajes_vivos.get(str(cid), 0),
            "estado_calendario": estado,
            "fecha_min": rango[0] if rango else None,
            "fecha_max": rango[1] if rango else None,
        }
    # Diagnóstico definitivo de los conjuntos que quedaron a cero (o
    # bajo el umbral de validación): va en el informe y al log, y el
    # workflow lo sube como artefacto aunque la validación falle.
    rutas_por_cid = {c["id"]: r for c, r in feeds}
    for cid_txt, datos in informe.items():
        esperadas = (datos["rutas_feed"] - datos["rutas_duplicadas"]
                     - datos["rutas_cubiertas"])
        if esperadas >= 10 and datos["lineas_vivas"] < max(1, esperadas // 5):
            try:
                datos["diagnostico"] = resumen_feed(rutas_por_cid[int(cid_txt)])
            except Exception as e:      # el diagnóstico nunca rompe el build
                datos["diagnostico"] = {"error": str(e)}
            print(f"DIAGNÓSTICO conjunto {cid_txt} {datos['nombre']}: "
                  f"viajes_vivos={datos['viajes_vivos']} "
                  f"paradas_servidas={datos['paradas_servidas']} "
                  f"{json.dumps(datos['diagnostico'], ensure_ascii=False)}",
                  file=sys.stderr)
    with open(os.path.join(out_dir, "informe.json"), "w", encoding="utf-8") as f:
        json.dump({"v": resultado.get("paradas"), "conjuntos": informe},
                  f, ensure_ascii=False, separators=(",", ":"))
    resultado["informe"] = informe
    return resultado


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", default="nap-catalog.json")
    ap.add_argument("--out", default="nap")
    ap.add_argument("--cache-dir", default=os.environ.get("NAP_CACHE", "/tmp/nap-cache"))
    ap.add_argument("--only", default="", help="ids de conjunto separados por comas")
    ap.add_argument("--days-ahead", type=int, default=10)
    ap.add_argument("--jobs", type=int, default=8)
    args = ap.parse_args()

    clave = os.environ.get("NAP_API_KEY", "").strip()
    if not clave:
        sys.exit("Falta NAP_API_KEY: sin clave del NAP no se genera nada "
                 "y el nap/ anterior se queda como estaba")
    with open(args.catalog, encoding="utf-8") as f:
        manifiesto = json.load(f)
    only = {int(x) for x in args.only.split(",") if x.strip()} or None
    elegidos = seleccionar(manifiesto, only)
    print(f"{len(elegidos)} GTFS-ZIP activos a descargar "
          f"(excluidos {len(CONJUNTOS_EXCLUIDOS)} conjuntos cubiertos/duplicados)",
          file=sys.stderr)

    rutas, fallos = {}, []
    _t0 = time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.jobs)) as pool:
        futuros = {pool.submit(descargar, f["id"], clave, args.cache_dir,
                               version=f"{f.get('actualizado')}-{f.get('tamanio')}"): (c, f)
                   for c, f in elegidos}
        for futuro in concurrent.futures.as_completed(futuros):
            c, f = futuros[futuro]
            try:
                rutas[c["id"]] = futuro.result()
            except Exception as e:
                fallos.append((c, f, str(e)))
                print(f"  FALLO {c['id']} {c['nombre']}: {e}", file=sys.stderr)
    if fallos:
        grandes = [(c, f) for c, f, _ in fallos if (f.get("paradas") or 0) >= 10000]
        if grandes or len(fallos) > max(2, len(elegidos) // 20):
            sys.exit(f"{len(fallos)} descargas fallidas "
                     f"({len(grandes)} de conjuntos grandes): no se publica "
                     "una España a medias, el nap/ anterior se queda")
        print(f"Aviso: {len(fallos)} feeds pequeños sin descargar; se sigue",
              file=sys.stderr)

    print(f"  [build] descargas (con caché): {time.monotonic() - _t0:.1f}s",
          file=sys.stderr)
    # Poda de la caché: fuera ZIPs de versiones viejas, o actions/cache
    # crece sin límite guardando feeds que ya nadie pide.
    vigentes = {os.path.abspath(r) for r in rutas.values()}
    for nombre in os.listdir(args.cache_dir):
        ruta = os.path.join(args.cache_dir, nombre)
        if nombre.endswith(".zip") and os.path.abspath(ruta) not in vigentes:
            os.remove(ruta)
    feeds = [(c, rutas[c["id"]]) for c, _f in elegidos if c["id"] in rutas]
    resultado = construir(feeds, args.out, days_ahead=args.days_ahead,
                          merged_path="/tmp/nap-merged.zip")  # fuera de la caché de descargas
    print(f"nap/: {resultado}", file=sys.stderr)


if __name__ == "__main__":
    main()
