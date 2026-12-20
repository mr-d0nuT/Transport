#!/usr/bin/env python3
"""Genera renfe-md.json: el horario de tren de Catalunya, Rodalies incluida.

La app pregunta los horarios en directo a horarios.renfe.com/cer, pero ese
servicio solo cubre Rodalies. Los Regionales, Media Distancia, Avant y AVE no
salen: por eso "Lleida → Barcelona" —cuarenta trenes al día— devolvía que no
hay transporte. Renfe publica ese horario en GTFS abierto (sin clave) y aquí se
compila conservando el recorrido completo de los servicios de alta velocidad.

Mismo formato que catbus.json (ver build_catbus.py), así que la app lo lee con
el mismo código; el cuarto campo de cada línea es "T" y por eso los tramos se
pintan como tren y no como autobús.
"""
import sys

import build_catbus as base

# Media y larga distancia (Regional, MD, Avant, AVE) y Rodalies. Los dos hacen
# falta: sin Rodalies no se puede encadenar "bus del pueblo → tren → bus", que es
# como se llega de verdad a media Catalunya.
GTFS_MD = "https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip"
GTFS_CER = "https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"
OUT = "renfe-md.json"
# Catalunya con un margen: incluye Vinaròs y la Franja, que dan servicio a las
# Terres de l'Ebre y al Segrià
BBOX = (40.45, 0.10, 42.95, 3.40)


ESTACIONES_AV = {"71801", "04104", "04307", "79300", "78400"}


def recorrido_completo(linea, paradas):
    return (linea.upper().startswith(("AVE", "AVANT", "AVLO", "INTERCITY", "ALVIA", "EUROMED"))
            and any(sid in ESTACIONES_AV for _, sid, *_ in paradas))


def numero_rodalies(trip):
    # Renfe codifica el bloque como servicio + número (5151V18126).
    # No extraer cifras arbitrarias del trip_id ni perder ceros iniciales.
    bloque, servicio = trip.get("block_id", ""), trip["service_id"]
    numero = bloque[len(servicio):]
    if bloque.startswith(servicio) and len(numero) == 5 and numero.isdigit():
        return numero


def completa_trenes(out, acc):
    """Metadatos por patrón y posición de salida, sin cambiar el formato GTFS compacto."""
    trenes = []
    estancias = {}
    for p in out["pats"]:
        patron = (p[0], p[1], tuple(p[2]), tuple(p[3]))
        fila = []
        minutos = {}
        for i in range(0, len(p[4]), 2):
            salida = tuple(p[4][i:i+2])
            numeros = acc.numeros.get((patron, salida), ())
            fila.append(next(iter(numeros)) if len(numeros) == 1 else None)
            espera = acc.estancias.get((patron, salida), ())
            if len(espera) == 1:
                minutos[i // 2] = next(iter(espera))
        if minutos:
            estancias[len(trenes)] = minutos
        trenes.append(fila)
    out["trenes"] = trenes
    out["estancias"] = estancias


def build(out_path=OUT):
    base.FUENTES = [
        {"tag": "RNF", "operador": "Renfe", "url": GTFS_MD, "recorridos_completos": recorrido_completo, "numero_tren": lambda t: t.get("trip_short_name"), "bbox": BBOX, "modo": "T"},
        {"tag": "RCE", "operador": "Rodalies de Catalunya", "url": GTFS_CER, "numero_tren": numero_rodalies, "bbox": BBOX, "modo": "T"},
    ]
    def validar(out, acc):
        completa_trenes(out, acc)
        cubiertas = {out["stops"][si][0].split(":")[-1]
                     for pi in out["estancias"] for si in out["pats"][pi][2]}
        if ESTACIONES_AV - cubiertas:
            raise ValueError(f"Faltan estaciones de alta velocidad: {ESTACIONES_AV - cubiertas}")

    return base.build(out_path=out_path, completar=validar)


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else OUT)
