#!/usr/bin/env python3
"""Comprueba el compilador TRAM de AMB sin red; --live usa la API oficial."""
import argparse
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_tram


class TestTram(unittest.TestCase):
    def setUp(self):
        self.catalogo = {
            red: {
                "stops": [
                    {
                        "stop_id": str(i),
                        "stop_name": f"{red} {i}",
                        "location_type": 1,
                        "stop_lat": 41.4,
                        "stop_lon": 2.1,
                    }
                    for i in range(25)
                ],
            }
            for red in build_tram.REDES
        }
        self.rutas = {
            red: [{
                "route_id": id_linea,
                "itineraries_timetables": [{
                    "trips_headsign": "Destino",
                    "services_timetables": [
                        {"todayService": False, "timetable": ["05:00:00"]},
                        {"todayService": True,
                         "timetable": ["24:03:00", "06:10:00", "06:10:00"]},
                    ],
                }],
            }]
            for red, id_linea in (("trambaix", 1), ("trambesos", 4))
        }

    def respuesta_amb(self, req, *, timeout):
        self.assertEqual(req.get_header("Accept"), "application/json")
        self.assertEqual(req.get_header("X-api-key"), "clave-ficticia-de-prueba")
        self.assertGreater(timeout, 0)
        base = "https://api.ambmobilitat.cat/v2/gtfs"
        if req.full_url == f"{base}/routes-and-stops":
            dato = self.catalogo
        else:
            solicitudes = {
                f"{base}/{red}/stops/{s['stop_id']}/timetable": red
                for red, red_datos in self.catalogo.items()
                for s in red_datos["stops"]
            }
            self.assertIn(req.full_url, solicitudes)
            dato = self.rutas[solicitudes[req.full_url]]
        return io.BytesIO(json.dumps(dato).encode("utf-8"))

    def compilar(self, destino, respuesta):
        with patch.dict(os.environ, {"AMB_API_KEY": "clave-ficticia-de-prueba"}), \
             patch.object(build_tram, "OUT", destino), \
             patch.object(build_tram.time, "sleep"), \
             patch.object(build_tram.urllib.request, "urlopen", side_effect=respuesta):
            build_tram.main()

    def test_horario_oficial_con_ambas_redes(self):
        with tempfile.TemporaryDirectory() as carpeta:
            destino = Path(carpeta) / "tram-sched.json"
            self.compilar(destino, self.respuesta_amb)
            horario = json.loads(destino.read_text(encoding="utf-8"))
        self.assertEqual(horario["v"].replace("-", ""), horario["hoy"]["fecha"])
        paradas = horario["hoy"]["s"]
        self.assertEqual(len(paradas), 50)
        self.assertEqual({p[3][0][0] for p in paradas}, {"T1", "T4"})
        for _, _, _, salidas in paradas:
            self.assertEqual(len(salidas), 1)
            self.assertEqual(salidas[0][2], [370, 1443])

    def test_error_http_no_se_disfraza_de_exito(self):
        def error_http(req, **_):
            raise HTTPError(req.full_url, 401, "Unauthorized", {}, None)

        with tempfile.TemporaryDirectory() as carpeta:
            destino = Path(carpeta) / "tram-sched.json"
            original = '{"horario_anterior": true}'
            destino.write_text(original, encoding="utf-8")
            with self.assertRaises(HTTPError) as error:
                self.compilar(destino, error_http)
            self.assertEqual(error.exception.code, 401)
            self.assertEqual(destino.read_text(encoding="utf-8"), original)

    def test_catalogo_incompleto_no_se_publica(self):
        self.catalogo["trambesos"]["stops"].clear()
        with tempfile.TemporaryDirectory() as carpeta:
            destino = Path(carpeta) / "tram-sched.json"
            with self.assertRaisesRegex(SystemExit, "Solo 25 paradas"):
                self.compilar(destino, self.respuesta_amb)
            self.assertFalse(destino.exists())


def en_directo():
    if not os.environ.get("AMB_API_KEY", "").strip():
        sys.exit("Falta AMB_API_KEY. Usa la clave del entorno, nunca una clave en el repositorio.")
    # El compilador real escribe solo en una carpeta temporal; no toca la app.
    with tempfile.TemporaryDirectory() as carpeta:
        for script, args in (
            ("build_tram.py", []),
            ("validate_data.py", ["--max-age-days", "3", "tram-sched.json"]),
        ):
            resultado = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / script), *args],
                cwd=carpeta,
                timeout=1200,
            )
            if resultado.returncode:
                return resultado.returncode
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="consulta AMB con AMB_API_KEY")
    if parser.parse_args().live:
        sys.exit(en_directo())
    unittest.main()
