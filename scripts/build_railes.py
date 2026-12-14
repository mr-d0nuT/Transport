#!/usr/bin/env python3
"""Compila rail-lines-es.json: el trazado de Cercanías de toda España.

Por qué: el mapa solo dibujaba líneas en Catalunya. En Madrid salían las
estaciones de Cercanías (C1…C10) pero ni una vía: paradas sueltas sobre el
callejero, sin saber qué une con qué. Lo mismo en Asturias, Bilbao, Sevilla,
València, Málaga, Murcia, Cádiz, San Sebastián, Santander y Zaragoza.

De dónde: el GTFS público de Cercanías de Renfe (el mismo fichero que ya baja
build_renfemd.py para los horarios, que lo recorta a Catalunya y tira el
resto). Trae shapes.txt con la geometría real de cada línea y routes.txt con
su COLOR OFICIAL. Sin clave, sin registro.

El núcleo 51 (Catalunya) se deja fuera a propósito: Rodalies ya viene en
rail-lines.json desde el visor oficial de Renfe/Adif, con mejor trazado.

Los recorridos «_INV» tampoco entran: son la misma vía en sentido contrario.

Salida: mismo formato que rail-lines.json, así que network.js lo pinta con el
mismo código. Unos 115 KB (35 KB comprimidos) para 53 líneas.

Uso: python3 scripts/build_railes.py
"""
import collections
import csv
import gzip
import io
import json
import math
import os
import sys
import urllib.request
import zipfile

GTFS = "https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"
SALIDA = "rail-lines-es.json"
CATALUNYA = "51"          # ya está en rail-lines.json, con mejor geometría
TOL = 0.00018             # ~16 m: una vía no se mueve de su sitio
MIN_PTS = 4

# El código de núcleo que Renfe usa en los identificadores de recorrido.
# No se adivina: sale del propio fichero (shape_id = "<núcleo>_<línea>") y
# aquí solo se le pone nombre para el aviso del build.
NUCLEOS = {
    "10": "Madrid", "20": "Asturias", "30": "Sevilla", "31": "Cádiz",
    "32": "Málaga", "40": "València", "41": "Múrcia/Alacant", "45": "Cartagena",
    "46": "Ferrol", "47": "León", "50": "Catalunya", "51": "Catalunya",
    "60": "Bilbao", "61": "San Sebastián", "62": "Santander", "70": "Zaragoza",
}


def _baja(url):
    """Descarga. El Python de macOS no trae certificados: se cae a curl,
    que usa el llavero del sistema. En CI (Linux) urllib va directo."""
    try:
        with urllib.request.urlopen(url, timeout=180) as r:
            return r.read()
    except Exception as e:
        print(f"  urllib no puede ({e}); pruebo con curl", flush=True)
        import subprocess
        hecho = subprocess.run(["curl", "-sSL", "--max-time", "180", url],
                               capture_output=True)
        if hecho.returncode or not hecho.stdout:
            raise SystemExit(f"No se ha podido bajar {url}: "
                             f"{hecho.stderr.decode()[:200] or e}")
        return hecho.stdout


def _leer(z, nombre):
    """Lee un .txt del GTFS. Renfe rellena cabeceras y valores con espacios."""
    with z.open(nombre) as f:
        d = csv.DictReader(io.TextIOWrapper(f, "utf-8-sig"))
        d.fieldnames = [c.strip() for c in (d.fieldnames or [])]
        for fila in d:
            yield {k: (v or "").strip() for k, v in fila.items()}


def _rdp(puntos, tol):
    """Douglas-Peucker iterativo: la recursión se come la pila con 4.000 puntos."""
    if len(puntos) < 3:
        return puntos
    guarda = [False] * len(puntos)
    guarda[0] = guarda[-1] = True
    pila = [(0, len(puntos) - 1)]
    while pila:
        ini, fin = pila.pop()
        if fin - ini < 2:
            continue
        a, b = puntos[ini], puntos[fin]
        dx, dy = b[0] - a[0], b[1] - a[1]
        norma = math.hypot(dx, dy)
        peor, idx = 0.0, ini
        for i in range(ini + 1, fin):
            p = puntos[i]
            d = (abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / norma if norma
                 else math.hypot(p[0] - a[0], p[1] - a[1]))
            if d > peor:
                peor, idx = d, i
        if peor > tol:
            guarda[idx] = True
            pila.append((ini, idx))
            pila.append((idx, fin))
    return [p for p, s in zip(puntos, guarda) if s]


def build(out_path=SALIDA):
    print("Bajando el GTFS de Cercanías de Renfe…", flush=True)
    crudo = _baja(GTFS)
    z = zipfile.ZipFile(io.BytesIO(crudo))

    color = {}
    for fila in _leer(z, "routes.txt"):
        c = fila.get("route_color") or ""
        if c and fila.get("route_short_name"):
            color.setdefault(fila["route_short_name"], "#" + c)

    puntos = collections.defaultdict(list)
    for fila in _leer(z, "shapes.txt"):
        puntos[fila["shape_id"]].append((
            int(fila["shape_pt_sequence"]),
            float(fila["shape_pt_lat"]),
            float(fila["shape_pt_lon"])))

    salida = {}
    por_nucleo = collections.Counter()
    crudos = simples = 0
    for sid, p in puntos.items():
        if sid.endswith("_INV"):
            continue
        nucleo, _, linea = sid.partition("_")
        if not linea or nucleo == CATALUNYA:
            continue
        p.sort()
        g = [[round(x[2], 5), round(x[1], 5)] for x in p]     # [lon, lat]
        crudos += len(g)
        g = _rdp(g, TOL)
        if len(g) < MIN_PTS:
            continue
        simples += len(g)
        salida[f"{nucleo}:{linea}"] = {
            "red": "renfe",
            "linea": linea,
            "nucleo": nucleo,
            "color": color.get(linea, "#777777"),
            "g": [[[round(x, 5), round(y, 5)] for x, y in g]],
        }
        por_nucleo[nucleo] += 1

    if not salida:
        raise SystemExit("El GTFS no trae ni una línea fuera de Catalunya: no escribo nada.")

    texto = json.dumps(salida, ensure_ascii=False, separators=(",", ":"))
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(texto)

    kb = len(texto.encode()) / 1024
    kbz = len(gzip.compress(texto.encode())) / 1024
    print(f"{out_path}: {len(salida)} líneas · {crudos} puntos -> {simples} · "
          f"{kb:.0f} KB ({kbz:.0f} KB comprimido)")
    for n, cuantas in sorted(por_nucleo.items(), key=lambda x: -x[1]):
        print(f"  núcleo {n:>2} {NUCLEOS.get(n, '?'):<16} {cuantas} líneas")
    return salida


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    build(sys.argv[1] if len(sys.argv) > 1 else SALIDA)
