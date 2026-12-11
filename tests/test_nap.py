#!/usr/bin/env python3
"""Tests sintéticos del build NAP España entera: sin red y sin clave.

Dos GTFS mínimos solapados (urbano local prioritario + nacional que repite
una ruta y una parada, aporta otra ruta y trae una agencia ya cubierta)
deben compilar a nap/ por celdas deduplicados. También se comprueba que el
modo histórico de gtfs_shards sigue produciendo stops.json/lines.json.

Uso: python3 tests/test_nap.py
"""
import csv
import io
import json
import os
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import build_nap
import gtfs_shards


def gtfs(path, agencias, rutas, paradas, viajes, horarios):
    """Escribe un GTFS mínimo. viajes: (route, trip, headsign);
    horarios: (trip, hora, stop, secuencia)."""
    def escribe(zf, nombre, cabecera, filas):
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(cabecera)
        w.writerows(filas)
        zf.writestr(nombre, buf.getvalue())

    with zipfile.ZipFile(path, "w") as zf:
        escribe(zf, "agency.txt",
                ["agency_id", "agency_name", "agency_url", "agency_timezone"],
                [[aid, nombre, "https://example.invalid", "Europe/Madrid"]
                 for aid, nombre in agencias])
        escribe(zf, "routes.txt",
                ["route_id", "agency_id", "route_short_name",
                 "route_long_name", "route_type", "route_color",
                 "route_text_color"],
                rutas)
        escribe(zf, "stops.txt",
                ["stop_id", "stop_name", "stop_lat", "stop_lon", "location_type"],
                paradas)
        escribe(zf, "calendar.txt",
                ["service_id", "monday", "tuesday", "wednesday", "thursday",
                 "friday", "saturday", "sunday", "start_date", "end_date"],
                [["S1", 1, 1, 1, 1, 1, 1, 1, "20200101", "20351231"]])
        escribe(zf, "trips.txt",
                ["route_id", "service_id", "trip_id", "trip_headsign"],
                [[r, "S1", t, h] for r, t, h in viajes])
        escribe(zf, "stop_times.txt",
                ["trip_id", "arrival_time", "departure_time", "stop_id",
                 "stop_sequence"],
                [[t, hora, hora, s, seq] for t, hora, s, seq in horarios])


def conjunto(cid, nombre, org, comunidades=("Castilla-La Mancha",)):
    return {"id": cid, "nombre": nombre, "organizacion": org,
            "regiones": [{"id": 1, "nombre": c, "tipo": "ComunidadAutonoma"}
                         for c in comunidades],
            "operadores": [], "ficheros": [], "obsoleto": False}


class TestNap(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = self.tmp.name
        # Urbano local de Cuenca: manda en la deduplicación.
        self.urbano = os.path.join(d, "urbano.zip")
        gtfs(self.urbano,
             [("LOC", "LocalBus")],
             [["L1", "LOC", "1", "Plaza Mayor - Estación", "3", "AA0000", "FFFFFF"]],
             [["S1", "Plaza Mayor", 40.0700, -2.1300, 0],
              ["S2", "Estación", 40.0650, -2.1400, 0]],
             [("L1", "T1", "Estación"), ("L1", "T2", "Estación")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2),
              ("T2", "09:00:00", "S1", 1), ("T2", "09:10:00", "S2", 2)])
        # Nacional: repite ruta 1 y Plaza Mayor (a ~8 m, mismo nombre),
        # aporta la ruta 2 y una ruta TMB que debe quedar fuera.
        self.nacional = os.path.join(d, "nacional.zip")
        gtfs(self.nacional,
             [("LOC", "LocalBus"), ("TMB", "TMB")],
             [["R1", "LOC", "1", "Plaza Mayor - Estación", "3", "", ""],
              ["R2", "LOC", "2", "Plaza Mayor - Hospital", "3", "", ""],
              ["M1", "TMB", "L3", "Metro cubierto", "1", "", ""]],
             [["X1", "Plaza Mayor", 40.07007, -2.1300, 0],
              ["X2", "Estación", 40.0650, -2.1400, 0],
              ["X3", "Hospital", 40.0800, -2.1200, 0],
              ["X4", "Parada TMB", 41.3800, 2.1700, 0]],
             [("R1", "U1", "Estación"), ("R2", "U2", "Hospital"),
              ("M1", "U3", "Metro")],
             [("U1", "08:00:00", "X1", 1), ("U1", "08:10:00", "X2", 2),
              ("U2", "08:05:00", "X1", 1), ("U2", "08:20:00", "X3", 2),
              ("U3", "08:00:00", "X4", 1), ("U3", "08:05:00", "X3", 2)])
        self.feeds = [
            (conjunto(1, "Autobús urbano de Cuenca", "Ayuntamiento de Cuenca"),
             self.urbano),
            (conjunto(2, "Autobuses Nacionales", "LocalBus",
                      comunidades=("Castilla-La Mancha", "Madrid", "Aragón")),
             self.nacional),
        ]

    def tearDown(self):
        self.tmp.cleanup()

    def test_seleccionar_excluye(self):
        manifiesto = {"conjuntos": [
            {**conjunto(1535, "Cataluña simplificada", "Generalitat"),
             "ficheros": [{"id": 2059, "tipo": "GTFS-ZIP", "paradas": 1}]},
            {**conjunto(1127, "TMB", "TMB"),
             "ficheros": [{"id": 1328, "tipo": "GTFS-ZIP", "paradas": 1}]},
            {**conjunto(99, "Obsoleto", "X"), "obsoleto": True,
             "ficheros": [{"id": 1, "tipo": "GTFS-ZIP", "paradas": 1}]},
            {**conjunto(932, "ALSA", "ALSA"),
             "ficheros": [{"id": 1133, "tipo": "GTFS-ZIP", "paradas": 1},
                          {"id": 9, "tipo": "GTFS RT", "paradas": 0}]},
        ]}
        elegidos = build_nap.seleccionar(manifiesto)
        self.assertEqual([c["id"] for c, _ in elegidos], [932])

    def test_dedupe_y_celdas(self):
        out = os.path.join(self.tmp.name, "nap")
        resultado = build_nap.construir(
            self.feeds, out, days_ahead=3,
            merged_path=os.path.join(self.tmp.name, "merged.zip"))
        self.assertEqual(resultado["rutas_duplicadas"], 1)
        self.assertEqual(resultado["rutas_cubiertas"], 1)
        self.assertGreaterEqual(resultado["paradas_duplicadas"], 2)

        with open(os.path.join(out, "celdas.json"), encoding="utf-8") as f:
            celdas = json.load(f)
        self.assertEqual(celdas["celda_grados"], 0.2)
        self.assertFalse(os.path.exists(os.path.join(out, "stops.json")))
        # Cuenca: floor(40.07*5)=200, floor(-2.13*5)=-11
        self.assertIn("200_-11", celdas["celdas"])
        info = celdas["celdas"]["200_-11"]
        self.assertIn("Castilla-La Mancha", info["comunidades"])

        with open(os.path.join(out, "200_-11.json"), encoding="utf-8") as f:
            paradas = json.load(f)["s"]
        nombres = [p[1] for p in paradas]
        self.assertEqual(nombres.count("Plaza Mayor"), 1)
        self.assertEqual(nombres.count("Estación"), 1)
        self.assertIn("Hospital", nombres)
        self.assertNotIn("Parada TMB", nombres)
        plaza = next(p for p in paradas if p[1] == "Plaza Mayor")
        self.assertEqual(plaza[0], "1:S1")          # canónica: la del urbano
        self.assertIn("LocalBus", plaza[6])         # operadores
        self.assertIn("3", plaza[7])                # modos
        self.assertEqual(sorted(plaza[5]), ["1", "2"])

        trozo = plaza[4]
        with open(os.path.join(out, "h", f"{trozo}.json"), encoding="utf-8") as f:
            horarios = json.load(f)
        lineas = {l[0]: l for l in horarios["lines"]}
        self.assertIn("1", lineas)
        self.assertIn("2", lineas)
        self.assertNotIn("L3", lineas)
        self.assertEqual(lineas["1"][4], "LocalBus")
        self.assertEqual(lineas["1"][6], "1:L1")    # route_id prefijado
        salidas = [m for li, _hi, _svc, mins in horarios["stops"]["1:S1"]
                   if horarios["lines"][li][0] == "1" for m in mins]
        # 08:00 y 09:00 del urbano; la copia nacional no duplica salidas.
        self.assertEqual(sorted(salidas), [480, 540])
        self.assertTrue(horarios["dates"])
        self.assertNotIn("r", horarios)             # sin recorridos repetidos

    def test_modo_historico_intacto(self):
        out = os.path.join(self.tmp.name, "cat-bus")
        with zipfile.ZipFile(self.urbano) as zf:
            gtfs_shards.build(None, out, zf=zf, cell=5, days_ahead=3)
        for nombre in ("stops.json", "lines.json", "routes.json"):
            self.assertTrue(os.path.exists(os.path.join(out, nombre)), nombre)
        with open(os.path.join(out, "stops.json"), encoding="utf-8") as f:
            paradas = json.load(f)["s"]
        self.assertEqual(len(paradas), 2)
        self.assertEqual(len(paradas[0]), 6)        # formato histórico


if __name__ == "__main__":
    unittest.main(verbosity=2)
