#!/usr/bin/env python3
"""Tests del generador de la tabla NAP-RT con un manifiesto sintético:
sin red y sin clave. Comprueba que solo entran conjuntos con tiempo real,
que el bbox curado manda, que el de comunidad es el respaldo y que un
conjunto RT sin GTFS estático se detecta."""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import nap_rt_table as tabla  # noqa: E402


def conjunto(cid, nombre, ficheros, comunidades=("País Vasco",), obsoleto=False):
    return {
        "id": cid, "nombre": nombre, "organizacion": nombre, "obsoleto": obsoleto,
        "tiposTransporte": [{"id": 1, "nombre": "Autobús"}],
        "regiones": [{"id": 1, "nombre": n, "tipo": "ComunidadAutonoma"} for n in comunidades],
        "operadores": [],
        "ficheros": [{"id": i, "tipo": t} for i, t in ficheros],
    }


manifiesto = {"conjuntos": [
    conjunto(1259, "Bilbobus", [(1460, "GTFS-ZIP"), (2373, "GTFS RT"), (2374, "SIRI")]),
    conjunto(9999, "Urbano inventado", [(1, "GTFS-ZIP"), (2, "GTFS RT")],
             comunidades=("Madrid",)),
    conjunto(8888, "Solo estático", [(3, "GTFS-ZIP")]),
    conjunto(7777, "Obsoleto con RT", [(4, "GTFS-ZIP"), (5, "GTFS RT")], obsoleto=True),
    conjunto(1373, "FGC", [(1571, "GTFS-ZIP"), (2395, "GTFS RT")],
             comunidades=("Cataluña",)),
]}

conjuntos = tabla.construye(manifiesto)
ids = [c["id"] for c in conjuntos]
assert ids == [1259, 1373, 9999], f"solo tiempo real y no obsoletos: {ids}"

bilbo = next(c for c in conjuntos if c["id"] == 1259)
assert bilbo["rt"] == [2373] and bilbo["siri"] == [2374] and bilbo["gtfs"] == [1460]
assert bilbo["bbox"] == tabla.CURADOS[1259]["bbox"], "el bbox curado manda"
assert bilbo["cubierto"] is None

inventado = next(c for c in conjuntos if c["id"] == 9999)
assert inventado["bbox"] == tabla.BBOX_CA["Madrid"], "sin curar, bbox de su comunidad"

fgc = next(c for c in conjuntos if c["id"] == 1373)
assert fgc["cubierto"], "FGC marcado como ya cubierto por fuente propia"

assert tabla.valida(conjuntos) == []
roto = tabla.construye({"conjuntos": [
    conjunto(6666, "RT sin estático", [(9, "GTFS RT")])]})
assert tabla.valida(roto), "RT sin GTFS-ZIP asociado debe dar error"

with tempfile.TemporaryDirectory() as raiz:
    os.makedirs(os.path.join(raiz, "relay"))
    tabla.escribe(conjuntos, raiz)
    inventario = json.load(open(os.path.join(raiz, "relay", "nap-rt.json"), encoding="utf-8"))
    assert [c["id"] for c in inventario["conjuntos"]] == ids
    assert os.path.exists(os.path.join(raiz, "relay", "nap-rt.js"))
    ligera = open(os.path.join(raiz, "nap-rt.js"), encoding="utf-8").read()
    assert '"cubierto": true' in ligera and '"id": 1259' in ligera

print("✓ Generador tabla NAP-RT: filtro, bbox curado/respaldo, cubiertos y validación")
