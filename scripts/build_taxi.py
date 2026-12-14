#!/usr/bin/env python3
"""Paradas de taxi de Barcelona, del portal de datos abiertos del Ayuntamiento.

Por qué compilarlas en vez de pedirlas en vivo como el Bicing: el fichero que
publica el Ayuntamiento son 3,8 MB para 293 paradas, porque cada una arrastra
distrito, barrio, códigos de calle, geometrías en tres sistemas de coordenadas
y HTML. Bajarse eso en el móvil para pintar 293 puntos no tiene ningún sentido:
aquí se queda el nombre y las coordenadas, y pesa unas cien veces menos.

Y una parada de taxi no se mueve: lo que cambia (que haya taxis o no) no lo
publica nadie. El fichero se regenera cada mes por si el Ayuntamiento añade o
quita alguna.

Salida: taxi-parades.json -> {"v", "fecha", "p": [[nom, lat, lon], ...]}
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date

URL = ("https://opendata-ajuntament.barcelona.cat/data/dataset/"
       "ce78ed24-885d-4c94-894c-e49a6c09b357/resource/"
       "cce46b4d-fbfe-45d7-a096-d75148d30cf8/download")
SALIDA = "taxi-parades.json"


def baja(url, intentos=4):
    """Como en gtfs_shards: un tropiezo del servidor no debe tirar el mes."""
    ultimo = None
    for intento in range(1, intentos + 1):
        try:
            pet = urllib.request.Request(url, headers={"User-Agent": "transport-bcn-build/1.0"})
            return urllib.request.urlopen(pet, timeout=300).read()
        except urllib.error.HTTPError as e:
            ultimo = e
            if e.code in (404, 410):
                raise
            print(f"  aviso: HTTP {e.code} (intento {intento}/{intentos})", flush=True)
        except urllib.error.URLError as e:
            ultimo = e
            print(f"  aviso: no responde ({e.reason}) (intento {intento}/{intentos})", flush=True)
        if intento < intentos:
            time.sleep(intento * 15)
    raise ultimo


def punto(dirs):
    """Coordenadas en grados. El portal las da en location_4326 como
    GeometryCollection y con el par al revés de lo normal: [lat, lon]. Se
    comprueba por el valor, no por fe: Barcelona cae en lat 41,3-41,5 y
    lon 2,0-2,3, así que si vinieran cambiadas se nota y se enderezan."""
    for d in dirs or []:
        geo = (d.get("location_4326") or {}).get("geometries") or []
        for g in geo:
            c = g.get("coordinates")
            if not c or len(c) < 2:
                continue
            a, b = float(c[0]), float(c[1])
            if 41.0 <= a <= 42.0 and 1.5 <= b <= 2.5:
                return a, b
            if 41.0 <= b <= 42.0 and 1.5 <= a <= 2.5:
                return b, a
    return None


def limpia(nombre):
    """«Parada de taxis * C Almogàvers, 125» -> «C Almogàvers, 125». El
    prefijo lo dice ya el icono; repetirlo 293 veces en el mapa es ruido."""
    n = re.sub(r"^\s*parada\s+de\s+taxis?\s*\*?\s*", "", nombre or "", flags=re.I)
    return n.strip(" *-\t") or (nombre or "").strip()


def main():
    # Con un fichero por argumento se compila sin red: así se puede probar el
    # compilador sin depender del portal (y sin certificados, que el Python de
    # macOS no trae y no es motivo para no poder trabajar).
    if len(sys.argv) > 1:
        print(f"Leyendo {sys.argv[1]}")
        crudo = open(sys.argv[1], "rb").read()
    else:
        print(f"Bajando paradas de taxi de {URL[:60]}...")
        crudo = baja(URL)
    print(f"  {len(crudo) / 1e6:.1f} MB")
    datos = json.loads(crudo)
    paradas = []
    vistas = set()
    for e in datos:
        if str(e.get("status") or "").lower() not in ("published", ""):
            continue
        p = punto(e.get("addresses"))
        if not p:
            continue
        nom = limpia(e.get("name"))
        clave = (round(p[0], 5), round(p[1], 5))
        if clave in vistas:
            continue
        vistas.add(clave)
        paradas.append([nom, round(p[0], 6), round(p[1], 6)])

    paradas.sort(key=lambda x: x[0])
    if len(paradas) < 200:
        sys.exit(f"Solo {len(paradas)} paradas: el fichero ha venido a medias, no se escribe")

    out = {"v": 1, "fecha": date.today().isoformat(), "p": paradas}
    with open(SALIDA, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{SALIDA}: {len(paradas)} paradas, {os.path.getsize(SALIDA) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
