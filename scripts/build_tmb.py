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


RELAY = os.environ.get(
    "RELAY_URL", "https://transport-bcn-relay.mr-d0nut.workers.dev").rstrip("/")


def origen():
    """De dónde se baja el GTFS de TMB: (url, cabeceras).

    Lo normal y lo mejor: los secretos TMB_APP_ID / TMB_APP_KEY, directo a
    api.tmb.cat sin pasar por nadie.

    Respaldo: v247 retiró la clave de TMB del cliente (bien hecho: estaba en
    una web pública) pero esos secretos nunca llegaron a crearse en el
    repositorio, así que este script murió y el horario de Barcelona se quedó
    a un día de caducar. Si faltan, se baja por el relé propio, que sí tiene
    la clave como secreto del Worker. La compilación se identifica con
    NAP_API_KEY, que ya existe en los dos lados, así que no hace falta
    inventar ningún secreto nuevo ni abrir el fichero a todo el mundo.
    """
    app_id = os.environ.get("TMB_APP_ID", "").strip()
    app_key = os.environ.get("TMB_APP_KEY", "").strip()
    if app_id and app_key:
        return f"{BASE}?app_id={app_id}&app_key={app_key}", None
    nap = os.environ.get("NAP_API_KEY", "").strip()
    if not nap:
        sys.exit("No hay forma de bajar el GTFS de TMB: ni TMB_APP_ID/TMB_APP_KEY "
                 "ni NAP_API_KEY para pasar por el relé.\n"
                 "Arreglo bueno: gh secret set TMB_APP_ID && gh secret set TMB_APP_KEY")
    print("[build_tmb] sin secretos de TMB: el GTFS se baja por el relé propio",
          file=sys.stderr)
    return f"{RELAY}/tmb/gtfs", {"X-Build-Key": nap}

def clave_parada(fila):
    """Metro y bus numeran por separado y sus códigos chocan: el metro se marca."""
    code = (fila.get("stop_code") or "").strip()
    return ("m" + code) if fila["stop_id"].startswith("1.") else code


def main():
    url, cabeceras = origen()
    gtfs_shards.build(url, OUT_DIR, headers=cabeceras,
                      color_default=("DA291C", "FFFFFF"), stop_key_fn=clave_parada)


if __name__ == "__main__":
    main()
