#!/usr/bin/env python3
"""Horarios de TODO el bus de Catalunya, operador a operador.

Hasta ahora la app conocía el interurbano de la Generalitat (934 líneas) y seis
urbanos sueltos. Pero el Ministerio publica en su Punto de Acceso Nacional el
fichero «Autobuses y trenes en Cataluña (versión completa)», que es la red
entera: 197 operadores, 2.447 líneas y 34.567 paradas. Ahí están los que
faltaban —Alsina Graells, Teisa, Plana, HIFE, Marfina, Osona Bus, BusManresa,
Figueres de Serveis, los urbanos de medio país— y las líneas de pueblo que no
salen en ningún otro sitio.

Pide la clave del NAP en la variable NAP_API_KEY (en CI, el secreto del repo).
Sin clave no se genera nada y el que hubiera se queda como estaba.

Se deja fuera lo que la app ya tiene por su cuenta y mejor:
  · TMB, FGC, Renfe/Rodalies y los dos trams, que tienen datos propios y en
    vivo. Meterlos otra vez sería pintar cada parada dos veces.
  · Todo lo que no sea autobús (route_type 3) o autocar (200).

Formato y troceado por zonas: ver scripts/gtfs_shards.py. La app baja solo el
trozo del sitio que estás mirando, no los 30 MB.
"""
import os, sys
import gtfs_shards

# «Autobuses y trenes en Cataluña (versión completa)», conjunto 1536 del NAP.
# El identificador es el del FICHERO, no el del conjunto.
FICHERO_NAP = 2060
NAP = "https://nap.transportes.gob.es/api/Fichero/download/"
OUT_DIR = "cat-bus"

# Operadores que la app ya cubre con datos propios (y en vivo). Se comparan en
# mayúsculas y por trozos, que el GTFS escribe el mismo nombre de varias formas.
YA_CUBIERTOS = (
    "TMB", "FGC", "RENFE", "RODALIES", "TRAMBAIX", "TRAMBESÒS", "TRAMBESOS",
)
# Solo autobús urbano/interurbano (3) y autocar de larga distancia (200)
MODOS = {"3", "200"}


def main():
    clave = os.environ.get("NAP_API_KEY", "").strip()
    if not clave:
        sys.exit("Falta NAP_API_KEY: sin la clave del Ministerio no hay fichero que bajar")

    # agency_id → nombre, para poder descartar por operador
    import csv, io as _io
    zf = gtfs_shards.fetch_gtfs(NAP + str(FICHERO_NAP),
                                {"ApiKey": clave, "accept": "application/octet-stream"})
    with zf.open("agency.txt") as f:
        agencias = {a["agency_id"]: (a.get("agency_name") or "").upper()
                    for a in csv.DictReader(_io.TextIOWrapper(f, "utf-8-sig"))}

    def quedarse(r):
        if (r.get("route_type") or "").strip() not in MODOS:
            return False
        nombre = agencias.get((r.get("agency_id") or "").strip(), "")
        return not any(x in nombre for x in YA_CUBIERTOS)

    # Celdas de ~20 km: la red es de todo un país y en el Pallars o las Garrigues
    # una celda de 5 km son cuatro paradas. Con celdas grandes salen ficheros
    # llenos, y el troceado por tamaño sigue partiendo los que se pasan de 400 KB.
    gtfs_shards.build(None, OUT_DIR, color_default=("5B6B7B", "FFFFFF"),
                      keep_route=quedarse, zf=zf, cell=5)


if __name__ == "__main__":
    main()
