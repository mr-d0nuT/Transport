#!/usr/bin/env python3
"""Horarios de metro y bus de TMB a partir de su GTFS estático oficial.

Con esto la app deja de depender de que haya cobertura y de que iBus/iMetro
respondan: bajo tierra, con la API caída o en las líneas automáticas L9 y L10
—que no publican tiempo real— siempre puede decir a qué hora pasa el siguiente,
y hasta qué hora hay servicio.

Las paradas se guardan por stop_code, que es el número que usan la API de TMB y
la propia app ("523"), no por el stop_id del GTFS ("1.523"). El metro lleva una
"m" delante porque los dos numeran desde el 1 y chocan: el 523 es a la vez la
estación Sagrada Família y una parada de bus en Via Augusta.

Formato y troceado: ver scripts/gtfs_shards.py
"""
import os, re, sys

import gtfs_shards

BASE = "https://api.tmb.cat/v1/static/datasets/gtfs.zip"
OUT_DIR = "tmb-sched"


def credentials():
    """Obtiene APP_ID y APP_KEY desde variables de entorno (TMB_APP_ID /
    TMB_APP_KEY en CI) o, como respaldo, desde el código del cliente."""
    env_id = os.environ.get("TMB_APP_ID", "").strip()
    env_key = os.environ.get("TMB_APP_KEY", "").strip()
    if env_id and env_key:
        return env_id, env_key
    mirados = []
    for fichero in ("app.js", "index.html"):
        try:
            src = open(fichero, encoding="utf-8").read()
        except OSError:
            continue
        mirados.append(fichero)
        app_id = re.search(r"const APP_ID = '([^']+)'", src)
        app_key = re.search(r"const APP_KEY = '([^']+)'", src)
        if app_id and app_key:
            return app_id.group(1), app_key.group(1)
    sys.exit("No encuentro APP_ID/APP_KEY en " + (", ".join(mirados) or "ningún fichero"))

def clave_parada(fila):
    """Metro y bus numeran por separado y sus códigos chocan: el metro se marca."""
    code = (fila.get("stop_code") or "").strip()
    return ("m" + code) if fila["stop_id"].startswith("1.") else code


def main():
    app_id, app_key = credentials()
    gtfs_shards.build(f"{BASE}?app_id={app_id}&app_key={app_key}", OUT_DIR,
                      color_default=("DA291C", "FFFFFF"), stop_key_fn=clave_parada)


if __name__ == "__main__":
    main()
