#!/usr/bin/env python3
"""Copia pública, sin credenciales, de las bocas oficiales del metro TMB."""
import argparse
import datetime
import json
from pathlib import Path
from urllib.request import Request, urlopen

RELAY = "https://transport-bcn-relay.mr-d0nut.workers.dev/tmb/v1/transit/"
PREVIO = "https://mr-d0nut.github.io/Transport/accesos-metro-tmb.json"
CAPAS = ("estacions/accessos", "linies/metro/estacions/accessos")
PROPS = ("ID_ACCES", "CODI_GRUP_ESTACIO", "NOM_ESTACIO", "NOM_ACCES", "NUM_ASCENSORS", "DATA")
MAXIMO = 2_000_000


def compacta(datos):
    if not isinstance(datos, dict) or not isinstance(datos.get("features"), list):
        raise ValueError("TMB no devolvió una colección de accesos")
    entradas = {}
    fechas = []
    for f in datos["features"]:
        if not isinstance(f, dict):
            continue
        p = f.get("properties") or {}
        g = f.get("geometry") or {}
        c = g.get("coordinates")
        i = p.get("ID_ACCES")
        if (g.get("type") != "Point" or not isinstance(c, list) or len(c) != 2
                or not all(type(v) in (float, int) for v in c)
                or not 1.95 < c[0] < 2.36 or not 41.20 < c[1] < 41.57
                or type(i) is not int or type(p.get("CODI_GRUP_ESTACIO")) is not int
                or not isinstance(p.get("NOM_ESTACIO"), str) or not p["NOM_ESTACIO"].strip()):
            continue
        ficha = {"type": "Feature", "geometry": {"type": "Point", "coordinates": c},
                 "properties": {k: p[k] for k in PROPS if k in p}}
        anterior = entradas.get(i)
        if not anterior or p.get("NUM_ASCENSORS") and not anterior["properties"].get("NUM_ASCENSORS"):
            entradas[i] = ficha
        try:
            fechas.append(datetime.date.fromisoformat(str(p.get("DATA", ""))[:10]))
        except ValueError:
            pass
    estaciones = {f["properties"]["CODI_GRUP_ESTACIO"] for f in entradas.values()}
    if len(entradas) < 200 or len(estaciones) < 100 or not fechas:
        raise ValueError("Colección de metro parcial o sin fecha de TMB")
    return {"type": "FeatureCollection", "v": max(fechas).isoformat(),
            "estaciones": len(estaciones), "features": [entradas[i] for i in sorted(entradas)]}


def descarga(url):
    peticion = Request(url, headers={"Accept": "application/json", "User-Agent": "somhi-pages/1.0"})
    with urlopen(peticion, timeout=14) as r:
        contenido = r.read(MAXIMO + 1)
    if len(contenido) > MAXIMO:
        raise ValueError("respuesta de accesos demasiado grande")
    return json.loads(contenido)


def genera(destino, origen=None):
    if origen is not None:
        datos = compacta(json.loads(origen.read_text(encoding="utf-8")))
    else:
        for nombre, url in [(c, RELAY + c) for c in CAPAS] + [("Pages anterior", PREVIO)]:
            try:
                datos = compacta(descarga(url))
                print(f"Accesos obtenidos de {nombre}")
                break
            except (OSError, ValueError) as e:
                print(f"::warning::Sin accesos válidos de {nombre}: {e}")
        else:
            raise SystemExit("No se publica una versión sin un respaldo de accesos de metro verificado")
    destino.parent.mkdir(parents=True, exist_ok=True)
    temporal = destino.with_suffix(".tmp")
    temporal.write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n",
                       encoding="utf-8")
    temporal.replace(destino)
    print(f"TMB {datos['v']}: {len(datos['features'])} bocas publicadas en {datos['estaciones']} estaciones")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--input", type=Path, help="fichero de la fuente oficial para desarrollo local")
    args = p.parse_args()
    genera(args.out, args.input)


if __name__ == "__main__":
    main()
