#!/usr/bin/env python3
"""Tests sintéticos del build NAP España entera: sin red y sin clave.

Dos GTFS mínimos solapados (urbano local prioritario + nacional que repite
una ruta y una parada, aporta otra ruta y trae una agencia ya cubierta)
deben compilar a nap/ por celdas deduplicados. También se comprueba que el
modo histórico de gtfs_shards sigue produciendo stops.json/lines.json.

Uso: python3 tests/test_nap.py
"""
import csv
import datetime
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
import validate_nap


def gtfs(path, agencias, rutas, paradas, viajes, horarios,
         calendario=("20200101", "20351231"), fechas=None):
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
                [["S1", 1, 1, 1, 1, 1, 1, 1, calendario[0], calendario[1]]])
        if fechas:
            escribe(zf, "calendar_dates.txt",
                    ["service_id", "date", "exception_type"], fechas)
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
            {**conjunto(929, "Cercanías Renfe", "RENFE"),
             "ficheros": [{"id": 1130, "tipo": "GTFS-ZIP", "paradas": 1}]},
            {**conjunto(932, "ALSA", "ALSA"),
             "ficheros": [{"id": 1133, "tipo": "GTFS-ZIP", "paradas": 1},
                          {"id": 9, "tipo": "GTFS RT", "paradas": 0}]},
        ]}
        elegidos = build_nap.seleccionar(manifiesto)
        # Cercanías entra: la fuente propia solo cubre Rodalies de Catalunya.
        self.assertEqual(sorted(c["id"] for c, _ in elegidos), [929, 932])
        self.assertFalse(build_nap.agencia_cubierta("Renfe Cercanias"))
        self.assertTrue(build_nap.agencia_cubierta("TMB"))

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
        self.assertEqual(plaza[0], "1:s1")          # canónica: la del urbano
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
        self.assertEqual(lineas["1"][6], "1:l1")    # route_id prefijado
        grupos1 = [g for g in horarios["stops"]["1:s1"]
                   if horarios["lines"][g[0]][0] == "1"]
        salidas = [m for _li, _hi, _svc, mins, _pi, _k in grupos1 for m in mins]
        # v198: cada grupo lleva patrón exacto + posición, y el fichero
        # del patrón trae el recorrido real de esa expedición.
        pi, k = grupos1[0][4], grupos1[0][5]
        self.assertEqual(k, 0)
        with open(os.path.join(out, "p", f"{pi}.json"), encoding="utf-8") as f:
            patron = json.load(f)
        self.assertEqual([n[1] for n in patron["nodes"]],
                         ["Plaza Mayor", "Estación"])
        self.assertEqual(patron["nodes"][1][4], 10)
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

    def _compila(self, feeds, nombre="nap"):
        out = os.path.join(self.tmp.name, nombre)
        resultado = build_nap.construir(
            feeds, out, days_ahead=3,
            merged_path=os.path.join(self.tmp.name, nombre + "-merged.zip"))
        with open(os.path.join(out, "celdas.json"), encoding="utf-8") as f:
            celdas = json.load(f)
        paradas = []
        for clave in celdas["celdas"]:
            with open(os.path.join(out, f"{clave}.json"), encoding="utf-8") as f:
                paradas += json.load(f)["s"]
        return out, resultado, celdas, paradas

    def test_mismo_numero_distinta_ciudad_no_colapsa(self):
        # El bug de Zaragoza/Renfe: mismo operador y mismo nombre corto
        # («1», «AVE») sin nombre largo en ciudades/relaciones distintas.
        d = self.tmp.name
        cuenca = os.path.join(d, "cuenca.zip")
        gtfs(cuenca, [("A", "Avanza")],
             [["1", "A", "1", "", "3", "", ""]],
             [["S1", "Plaza Mayor", 40.0700, -2.1300, 0],
              ["S2", "Estación", 40.0650, -2.1400, 0]],
             [("1", "T1", "Estación")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2)])
        zaragoza = os.path.join(d, "zaragoza.zip")
        gtfs(zaragoza, [("A", "Avanza")],
             [["1", "A", "1", "", "3", "", ""],
              ["AVE1", "A", "AVE", "", "2", "", ""],
              ["AVE2", "A", "AVE", "", "2", "", ""]],
             [["S1", "Delicias", 41.6490, -0.8890, 0],
              ["S2", "Actur", 41.6600, -0.9000, 0],
              ["S3", "Madrid Atocha", 40.4060, -3.6900, 0],
              ["S4", "Barcelona Sants", 41.3790, 2.1400, 0],
              ["S5", "Sevilla Santa Justa", 37.3920, -5.9750, 0]],
             [("1", "T1", "Actur"), ("AVE1", "T2", "Barcelona Sants"),
              ("AVE2", "T3", "Sevilla Santa Justa")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2),
              ("T2", "09:00:00", "S3", 1), ("T2", "11:30:00", "S4", 2),
              ("T3", "09:00:00", "S3", 1), ("T3", "11:30:00", "S5", 2)])
        feeds = [(conjunto(10, "Urbano de Cuenca", "Avanza"), cuenca),
                 (conjunto(11, "Urbano de Zaragoza", "Avanza",
                           comunidades=("Aragón",)), zaragoza)]
        _out, resultado, _celdas, paradas = self._compila(feeds)
        self.assertEqual(resultado.get("rutas_duplicadas", 0), 0)
        nombres = {p[1] for p in paradas}
        self.assertTrue({"Plaza Mayor", "Delicias", "Barcelona Sants",
                         "Sevilla Santa Justa"} <= nombres)
        informe = resultado["informe"]
        self.assertEqual(informe["10"]["lineas_vivas"], 1)
        self.assertEqual(informe["11"]["lineas_vivas"], 3)

    def test_duplicada_con_extremos_invertidos_si_deduplica(self):
        d = self.tmp.name
        copia = os.path.join(d, "copia.zip")
        gtfs(copia, [("LOC", "LocalBus")],
             [["R1", "LOC", "1", "Plaza Mayor - Estación", "3", "", ""]],
             [["X1", "Estación", 40.0650, -2.1400, 0],
              ["X2", "Plaza Mayor", 40.0700, -2.1300, 0]],
             [("R1", "U1", "Plaza Mayor")],
             [("U1", "08:00:00", "X1", 1), ("U1", "08:10:00", "X2", 2)])
        feeds = [self.feeds[0],
                 (conjunto(2, "Nacional", "LocalBus"), copia)]
        _out, resultado, _celdas, _paradas = self._compila(feeds, "nap2")
        self.assertEqual(resultado["rutas_duplicadas"], 1)

    def test_calendario_futuro_y_caducado_con_fechas_reales(self):
        hoy = datetime.date.today()
        fmt = lambda d: d.strftime("%Y%m%d")
        d = self.tmp.name
        futuro = os.path.join(d, "futuro.zip")
        gtfs(futuro, [("F", "Futura")],
             [["1", "F", "1", "A - B", "3", "", ""]],
             [["S1", "A", 40.0700, -2.1300, 0], ["S2", "B", 40.0800, -2.1200, 0]],
             [("1", "T1", "B")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2)],
             calendario=(fmt(hoy + datetime.timedelta(30)),
                         fmt(hoy + datetime.timedelta(400))))
        caducado = os.path.join(d, "caducado.zip")
        gtfs(caducado, [("C", "Caducada")],
             [["1", "C", "1", "C - D", "3", "", ""]],
             [["S1", "C", 41.6490, -0.8890, 0], ["S2", "D", 41.6600, -0.9000, 0]],
             [("1", "T1", "D")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2)],
             calendario=(fmt(hoy - datetime.timedelta(400)),
                         fmt(hoy - datetime.timedelta(100))))
        muerto = os.path.join(d, "muerto.zip")
        gtfs(muerto, [("M", "Muerta")],
             [["1", "M", "1", "E - F", "3", "", ""]],
             [["S1", "E", 37.3890, -5.9840, 0], ["S2", "F", 37.4000, -5.9700, 0]],
             [("1", "T1", "F")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2)],
             calendario=(fmt(hoy - datetime.timedelta(900)),
                         fmt(hoy - datetime.timedelta(500))))
        feeds = [(conjunto(20, "Futura", "Futura"), futuro),
                 (conjunto(21, "Caducada", "Caducada",
                           comunidades=("Aragón",)), caducado),
                 (conjunto(22, "Muerta", "Muerta",
                           comunidades=("Andalucía",)), muerto)]
        out, resultado, _celdas, paradas = self._compila(feeds, "nap3")
        nombres = {p[1] for p in paradas}
        self.assertIn("A", nombres)          # empieza en 30 días: entra
        self.assertIn("C", nombres)          # caducó hace 100 días: entra
        # Caducó hace 500 días y es el único servicio de su feed: entra
        # como presente caducado declarado, no desaparece en silencio.
        self.assertIn("E", nombres)
        informe = resultado["informe"]
        self.assertEqual(informe["20"]["estado_calendario"], "futuro")
        self.assertEqual(informe["21"]["estado_calendario"], "caducado")
        self.assertEqual(informe["22"]["estado_calendario"], "caducado")
        self.assertEqual(informe["22"]["fecha_max"],
                         (hoy - datetime.timedelta(500)).isoformat())
        # Y con sus fechas reales, no con fechas inventadas de hoy.
        fechas = set()
        for raiz, _dirs, ficheros in os.walk(os.path.join(out, "h")):
            for fichero in ficheros:
                with open(os.path.join(raiz, fichero), encoding="utf-8") as f:
                    fechas.update(json.load(f)["dates"])
        self.assertIn(fmt(hoy + datetime.timedelta(30)), fechas)
        self.assertIn(fmt(hoy - datetime.timedelta(100)), fechas)
        self.assertNotIn(fmt(hoy), fechas)

    def test_fecha_con_guiones_no_mata_el_feed(self):
        d = self.tmp.name
        ruta = os.path.join(d, "guiones.zip")
        gtfs(ruta, [("G", "Guiones")],
             [["1", "G", "1", "A - B", "3", "", ""]],
             [["S1", "A", 40.0700, -2.1300, 0], ["S2", "B", 40.0800, -2.1200, 0]],
             [("1", "T1", "B")],
             [("T1", "08:00:00", "S1", 1), ("T1", "08:10:00", "S2", 2)],
             calendario=("2020-01-01", "2035-12-31"))
        _out, _r, _c, paradas = self._compila(
            [(conjunto(30, "Guiones", "Guiones"), ruta)], "nap4")
        self.assertEqual({p[1] for p in paradas}, {"A", "B"})

    def test_formatos_reales_que_dejaban_a_cero(self):
        # Ourense (1387) y Baleària (1326) quedaron a 0 líneas vivas con
        # vigencia amplia en la recompilación de CI. Sin clave local no se
        # puede ver su formato exacto, así que se blindan todas las
        # variantes que reproducían el cero: fechas españolas/con hora,
        # booleanos X, delimitador ';', paradas location_type=1 (puertos),
        # coordenadas con coma decimal, horas HH.MM, service_id con ceros
        # a la izquierda, calendar_dates con exception_type 1.0 y
        # frecuencias sin ninguna hora en stop_times.
        base = {
            "agency.txt": "agency_id,agency_name,agency_url,agency_timezone\n"
                          "A,Op,https://x,Europe/Madrid\n",
            "routes.txt": "route_id,agency_id,route_short_name,"
                          "route_long_name,route_type\nR,A,1,A-B,4\n",
            "stops.txt": "stop_id,stop_name,stop_lat,stop_lon,location_type\n"
                         "S1,Puerto A,42.336,-7.864,0\n"
                         "S2,Puerto B,42.340,-7.860,0\n",
            "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,"
                            "friday,saturday,sunday,start_date,end_date\n"
                            "SVC,1,1,1,1,1,1,1,20200101,99991230\n",
            "trips.txt": "route_id,service_id,trip_id,trip_headsign\n"
                         "R,SVC,T,Puerto B\n",
            "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,"
                              "stop_sequence\n"
                              "T,08:00:00,08:00:00,S1,1\n"
                              "T,08:10:00,08:10:00,S2,2\n",
        }
        variantes = {
            "fecha_ddmmyyyy": {"calendar.txt": base["calendar.txt"]
                               .replace("20200101", "01/01/2020")
                               .replace("99991230", "30/12/9999")},
            "fecha_con_hora": {"calendar.txt": base["calendar.txt"]
                               .replace("20200101", "2020-01-01 00:00:00")
                               .replace("99991230", "9999-12-30 00:00:00")},
            "weekday_X": {"calendar.txt": base["calendar.txt"].replace(
                ",1,1,1,1,1,1,1,", ",X,X,X,X,X,X,X,")},
            "punto_y_coma": {k: base[k].replace(",", ";") for k in
                             ("calendar.txt", "trips.txt", "stop_times.txt")},
            "location_type_1": {"stops.txt": base["stops.txt"].replace(
                ",0\n", ",1\n")},
            "coord_coma_decimal": {"stops.txt":
                "stop_id,stop_name,stop_lat,stop_lon,location_type\n"
                'S1,Puerto A,"42,336","-7,864",0\n'
                'S2,Puerto B,"42,340","-7,860",0\n'},
            "hora_con_punto": {"stop_times.txt": base["stop_times.txt"]
                               .replace("08:00:00", "08.00")
                               .replace("08:10:00", "08.10")},
            "service_con_ceros": {
                "calendar.txt": base["calendar.txt"].replace("SVC", "01"),
                "trips.txt": base["trips.txt"].replace("SVC", "1")},
            "calendar_dates_1_0": {
                "calendar.txt": "service_id,monday,tuesday,wednesday,"
                                "thursday,friday,saturday,sunday,"
                                "start_date,end_date\n",
                "calendar_dates.txt": "service_id,date,exception_type\n"
                                      "SVC,20261211,1.0\n"
                                      "SVC,20261212,1.0\n"},
            "frecuencias_sin_horas": {
                "stop_times.txt": "trip_id,arrival_time,departure_time,"
                                  "stop_id,stop_sequence\n"
                                  "T,,,S1,1\nT,,,S2,2\n",
                "frequencies.txt": "trip_id,start_time,end_time,"
                                   "headway_secs,exact_times\n"
                                   "T,08:00:00,10:00:00,900,0\n"},
        }
        for nombre, cambios in variantes.items():
            with self.subTest(variante=nombre):
                ruta = os.path.join(self.tmp.name, nombre + ".zip")
                ficheros = dict(base)
                ficheros.update(cambios)
                with zipfile.ZipFile(ruta, "w") as zf:
                    for fichero, texto in ficheros.items():
                        zf.writestr(fichero, texto)
                _out, resultado, _celdas, paradas = self._compila(
                    [(conjunto(1387, "Autobús urbano de Ourense", "Avanza",
                               comunidades=("Galicia",)), ruta)],
                    "nap-" + nombre)
                informe = resultado["informe"]["1387"]
                self.assertEqual(informe["lineas_vivas"], 1, nombre)
                self.assertEqual(informe["paradas_servidas"], 2, nombre)
                self.assertGreaterEqual(informe["viajes_vivos"], 1, nombre)
                self.assertEqual({p[1] for p in paradas},
                                 {"Puerto A", "Puerto B"}, nombre)

    def test_formatos_que_todavia_dejaban_a_cero(self):
        # Segunda ronda Ourense/Baleària: el parser tolerante no bastó.
        # Hipótesis nuevas, cada una reproducía el cero antes del arreglo:
        # service_id/route_id en blanco, stop_times citando stop_code o
        # parent_station, ficheros .csv, cabeceras en español (lunes…),
        # horas AM/PM, fecha-hora y fracción Excel, fechas serial Excel,
        # booleanos -1/verdadero, exception_type en blanco, vigencia
        # invertida, coordenadas intercambiadas e IDs con otra caja.
        base = {
            "agency.txt": "agency_id,agency_name,agency_url,agency_timezone\n"
                          "A,Op,https://x,Europe/Madrid\n",
            "routes.txt": "route_id,agency_id,route_short_name,"
                          "route_long_name,route_type\nR,A,1,A-B,4\n",
            "stops.txt": "stop_id,stop_code,stop_name,stop_lat,stop_lon,"
                         "location_type,parent_station\n"
                         "S1,C1,Puerto A,42.336,-7.864,0,EST1\n"
                         "S2,C2,Puerto B,42.340,-7.860,0,EST2\n",
            "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,"
                            "friday,saturday,sunday,start_date,end_date\n"
                            "SVC,1,1,1,1,1,1,1,20200101,99991230\n",
            "trips.txt": "route_id,service_id,trip_id,trip_headsign\n"
                         "R,SVC,T,Puerto B\n",
            "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,"
                              "stop_sequence\n"
                              "T,08:00:00,08:00:00,S1,1\n"
                              "T,08:10:00,08:10:00,S2,2\n",
        }
        variantes = {
            "sin_service_id": {
                "calendar.txt": base["calendar.txt"].replace("SVC,", ","),
                "trips.txt": base["trips.txt"].replace(",SVC,", ",,")},
            "sin_route_id": {
                "routes.txt": base["routes.txt"].replace("\nR,", "\n,"),
                "trips.txt": base["trips.txt"].replace("\nR,", "\n,")},
            "cita_stop_code": {"stop_times.txt": base["stop_times.txt"]
                               .replace(",S1,", ",C1,").replace(",S2,", ",C2,")},
            "cita_parent_station": {"stop_times.txt": base["stop_times.txt"]
                                    .replace(",S1,", ",EST1,")
                                    .replace(",S2,", ",EST2,")},
            "ficheros_csv": None,   # se renombran abajo
            "cabeceras_espanol": {
                "calendar.txt": "servicio_id,lunes,martes,miercoles,jueves,"
                                "viernes,sabado,domingo,fecha_inicio,fecha_fin\n"
                                "SVC,1,1,1,1,1,1,1,20200101,99991230\n"},
            "hora_ampm": {"stop_times.txt": base["stop_times.txt"]
                          .replace("08:00:00", "8:00 AM")
                          .replace("08:10:00", "8:10 AM")},
            "hora_fecha_hora": {"stop_times.txt": base["stop_times.txt"]
                                .replace("08:00:00", "2026-12-11 08:00:00")
                                .replace("08:10:00", "2026-12-11 08:10:00")},
            "hora_fraccion_excel": {"stop_times.txt": base["stop_times.txt"]
                                    .replace("08:00:00", "0.333333")
                                    .replace("08:10:00", "0.340278")},
            "fecha_serial_excel": {"calendar.txt": base["calendar.txt"]
                                   .replace("20200101", "43831")
                                   .replace("99991230", "2958465")},
            "weekday_menos_uno": {"calendar.txt": base["calendar.txt"].replace(
                ",1,1,1,1,1,1,1,", ",-1,-1,-1,-1,-1,-1,-1,")},
            "exception_en_blanco": {
                "calendar.txt": "service_id,monday,tuesday,wednesday,"
                                "thursday,friday,saturday,sunday,"
                                "start_date,end_date\n",
                "calendar_dates.txt": "service_id,date,exception_type\n"
                                      "SVC,20261211,\nSVC,20261212,\n"},
            "vigencia_invertida": {"calendar.txt": base["calendar.txt"]
                                   .replace("20200101,99991230",
                                            "99991230,20200101")},
            "coords_intercambiadas": {"stops.txt": base["stops.txt"]
                                      .replace("42.336,-7.864", "-7.864,42.336")
                                      .replace("42.340,-7.860", "-7.860,42.340")},
            "ids_otra_caja": {
                "trips.txt": "route_id,service_id,trip_id,trip_headsign\n"
                             "r,svc,t,Puerto B\n",
                "stop_times.txt": base["stop_times.txt"]
                .replace("\nT,", "\nt,").replace(",S1,", ",s1,")
                .replace(",S2,", ",s2,")},
        }
        for nombre, cambios in variantes.items():
            with self.subTest(variante=nombre):
                ruta = os.path.join(self.tmp.name, nombre + ".zip")
                ficheros = dict(base)
                if cambios:
                    ficheros.update(cambios)
                if nombre == "ficheros_csv":
                    ficheros = {k.replace(".txt", ".csv"): v
                                for k, v in ficheros.items()}
                with zipfile.ZipFile(ruta, "w") as zf:
                    for fichero, texto in ficheros.items():
                        zf.writestr(fichero, texto)
                _out, resultado, _celdas, paradas = self._compila(
                    [(conjunto(1387, "Autobús urbano de Ourense", "Avanza",
                               comunidades=("Galicia",)), ruta)],
                    "nap2-" + nombre)
                informe = resultado["informe"]["1387"]
                self.assertEqual(informe["lineas_vivas"], 1, nombre)
                self.assertEqual(informe["paradas_servidas"], 2, nombre)
                self.assertEqual({p[1] for p in paradas},
                                 {"Puerto A", "Puerto B"}, nombre)

    def test_ourense_y_balearia_caducados_presentes(self):
        # Réplica exacta del diagnóstico CI 48792971787: feeds perfectos
        # con viajes_vivos=0 porque su calendario real ya caducó.
        # Ourense: calendar 539/540/541 en 20230101..20241231 y servicio
        # centinela 999 en 99990101..99991231. Baleària: sin calendar,
        # calendar_dates tipo 1 con service_id=fecha, todas pasadas.
        d = self.tmp.name

        def crudo(path, ficheros):
            with zipfile.ZipFile(path, "w") as zf:
                for nombre, texto in ficheros.items():
                    zf.writestr(nombre, texto)

        def base(rutas, paradas, viajes, horarios):
            return {
                "agency.txt": "agency_id,agency_name,agency_url,"
                              "agency_timezone\nA,Op,https://x.invalid,"
                              "Europe/Madrid\n",
                "routes.txt": "route_id,agency_id,route_short_name,"
                              "route_long_name,route_type\n" + rutas,
                "stops.txt": "stop_id,stop_name,stop_lat,stop_lon,"
                             "location_type\n" + paradas,
                "trips.txt": "route_id,service_id,trip_id,trip_headsign\n"
                             + viajes,
                "stop_times.txt": "trip_id,arrival_time,departure_time,"
                                  "stop_id,stop_sequence\n" + horarios,
            }

        ourense = os.path.join(d, "ourense.zip")
        ficheros = base(
            "".join(f"R{i},A,{i},A{i} - B{i},3\n" for i in range(12)),
            "S1,Ourense Centro,42.336,-7.864,0\n"
            "S2,Ourense Estación,42.340,-7.860,0\n",
            "".join(f"R{i},{539 + i % 3},T{i},Estación\n" for i in range(12)),
            "".join(f"T{i},08:00:00,08:00:00,S1,1\n"
                    f"T{i},08:10:00,08:10:00,S2,2\n" for i in range(12)))
        ficheros["calendar.txt"] = (
            "service_id,monday,tuesday,wednesday,thursday,friday,saturday,"
            "sunday,start_date,end_date\n"
            "539,1,1,1,1,1,0,0,20230101,20241231\n"
            "540,0,0,0,0,0,1,0,20230101,20241231\n"
            "541,0,0,0,0,0,0,1,20230101,20241231\n"
            "999,1,1,1,1,1,1,1,99990101,99991231\n")
        crudo(ourense, ficheros)

        balearia = os.path.join(d, "balearia.zip")
        fechas = [datetime.date(2024, 6, 17) + datetime.timedelta(days=i)
                  for i in range(288)]
        ficheros = base(
            "".join(f"F{i},A,F{i},Palma - Alcúdia {i},4\n" for i in range(12)),
            "P1,Port de Palma,39.560,2.640,1\n"
            "P2,Port d'Alcúdia,39.835,3.140,1\n",
            "".join(f"F{i},{fechas[i * 24].strftime('%Y%m%d')},V{i},Alcúdia\n"
                    for i in range(12)),
            "".join(f"V{i},09:00:00,09:00:00,P1,1\n"
                    f"V{i},11:00:00,11:00:00,P2,2\n" for i in range(12)))
        ficheros["calendar_dates.txt"] = (
            "service_id,date,exception_type\n" + "".join(
                f"{f.strftime('%Y%m%d')},{f.strftime('%Y%m%d')},1\n"
                for f in fechas))
        crudo(balearia, ficheros)

        feeds = [(conjunto(1387, "Autobús urbano de Ourense", "Avanza",
                           comunidades=("Galicia",)), ourense),
                 (conjunto(1326, "Ferry Baleària", "Baleària",
                           comunidades=("Islas Baleares",)), balearia)]
        out, resultado, _celdas, paradas = self._compila(feeds, "nap-cad")
        informe = resultado["informe"]
        for cid in ("1387", "1326"):
            self.assertEqual(informe[cid]["lineas_vivas"], 12, cid)
            self.assertGreater(informe[cid]["viajes_vivos"], 0, cid)
            self.assertEqual(informe[cid]["estado_calendario"], "caducado", cid)
            self.assertNotIn("diagnostico", informe[cid], cid)
        # Fechas reales más cercanas: Ourense cierra 2024-12-31 (martes,
        # servicio 539) y el centinela 9999 no contamina; Baleària, su
        # última fecha de calendar_dates.
        self.assertEqual(informe["1387"]["fecha_max"], "2024-12-31")
        self.assertEqual(informe["1326"]["fecha_max"],
                         fechas[11 * 24].isoformat())
        nombres = {p[1] for p in paradas}
        self.assertTrue({"Ourense Centro", "Port de Palma"} <= nombres)
        fechas_compiladas = set()
        for raiz, _dirs, ficheros_h in os.walk(os.path.join(out, "h")):
            for fichero in ficheros_h:
                with open(os.path.join(raiz, fichero), encoding="utf-8") as f:
                    fechas_compiladas.update(json.load(f)["dates"])
        self.assertIn("20241231", fechas_compiladas)
        self.assertFalse(any(f.startswith("9999")
                             for f in fechas_compiladas))
        # La validación los cuenta presente-caducados (aviso), no cero:
        # ningún fallo puede nombrarlos aunque el manifiesto mienta
        # (Ourense vigencia hasta 9999, Baleària hasta 2029).
        catalogo = {"conjuntos": [
            {**conjunto(1387, "Autobús urbano de Ourense", "Avanza",
                        comunidades=("Galicia",)),
             "ficheros": [{"id": 1, "tipo": "GTFS-ZIP", "paradas": 2,
                           "rutas": 12, "desde": "2022-12-31T00:00:00",
                           "hasta": "9999-12-30T00:00:00"}]},
            {**conjunto(1326, "Ferry Baleària", "Baleària",
                        comunidades=("Islas Baleares",)),
             "ficheros": [{"id": 2, "tipo": "GTFS-ZIP", "paradas": 2,
                           "rutas": 12, "desde": "2024-06-16T00:00:00",
                           "hasta": "2029-12-31T00:00:00"}]}]}
        fallos = validate_nap.valida(out, catalogo,
                                     hoy=datetime.date(2026, 12, 11))
        self.assertFalse(any("1387" in f or "1326" in f for f in fallos),
                         fallos)

    def test_diagnostico_conjunto_a_cero(self):
        # Si aun así un conjunto queda a cero, el informe trae el embudo
        # estructural para saber en qué etapa muere, y validate lo imprime.
        ruta = os.path.join(self.tmp.name, "muerto.zip")
        gtfs(ruta, [("A", "Op")],
             [[f"R{i}", "A", str(i), f"A{i} - B{i}", "3", "", ""]
              for i in range(12)],
             [["S1", "A", 42.336, -7.864, 0], ["S2", "B", 42.340, -7.860, 0]],
             [(f"R{i}", f"T{i}", "B") for i in range(12)],
             [(f"T{i}", "08:00:00", "S1", 1) for i in range(12)] +
             [(f"T{i}", "08:10:00", "S2", 2) for i in range(12)],
             calendario=("20200101", "20201231"),
             # Anulada su última fecha real: ni el rescate de caducados
             # puede inventar servicio; queda a cero y con diagnóstico.
             fechas=[["S1", "20201231", 2]])
        out, resultado, _celdas, _paradas = self._compila(
            [(conjunto(1387, "Autobús urbano de Ourense", "Avanza",
                       comunidades=("Galicia",)), ruta)], "nap-diag")
        informe = resultado["informe"]["1387"]
        self.assertEqual(informe["lineas_vivas"], 0)
        diag = informe["diagnostico"]
        self.assertEqual(diag["filas"]["routes.txt"], 12)
        self.assertEqual(diag["embudo"]["viajes_ruta_casa"], 12)
        self.assertEqual(diag["embudo"]["stop_times_hora_parseable"], 24)
        self.assertIn("calendar.txt", diag["cabeceras"])
        with open(os.path.join(out, "informe.json"), encoding="utf-8") as f:
            self.assertIn("diagnostico",
                          json.load(f)["conjuntos"]["1387"])
        # El merged intermedio va sin comprimir: comprimirlo era minutos.
        with zipfile.ZipFile(os.path.join(self.tmp.name,
                                          "nap-diag-merged.zip")) as zf:
            self.assertEqual(zf.getinfo("stop_times.txt").compress_type,
                             zipfile.ZIP_STORED)


    def test_validacion_detecta_agujero(self):
        # Un nap/ de mentira con totales sanos pero una capital sin paradas
        # y un conjunto vigente a cero: tiene que fallar, no pasar verde.
        d = os.path.join(self.tmp.name, "napfalso")
        os.makedirs(os.path.join(d, "h"))
        celdas = {"v": "2026-12-11", "celda_grados": 0.2, "paradas": 90000,
                  "lineas": 1000,
                  "celdas": {f"{la}_{lo}": {"n": 300, "comunidades": ["Madrid"]}
                             for la in range(180, 220) for lo in range(-30, -18)}}
        with open(os.path.join(d, "celdas.json"), "w", encoding="utf-8") as f:
            json.dump(celdas, f)
        informe = {"conjuntos": {"975": {
            "nombre": "Transporte urbano de Zaragoza",
            "comunidades": ["Aragón"], "rutas_feed": 53,
            "rutas_duplicadas": 0, "rutas_cubiertas": 0, "lineas_vivas": 1,
            "paradas_canonicas": 39, "paradas_servidas": 39}}}
        with open(os.path.join(d, "informe.json"), "w", encoding="utf-8") as f:
            json.dump(informe, f)
        catalogo = {"conjuntos": [{
            **conjunto(975, "Transporte urbano de Zaragoza", "Avanza",
                       comunidades=("Aragón",)),
            "ficheros": [{"id": 1, "tipo": "GTFS-ZIP", "paradas": 984,
                          "rutas": 53, "desde": "2025-09-16T00:00:00",
                          "hasta": "2027-12-27T00:00:00"}]}]}
        fallos = validate_nap.valida(d, catalogo,
                                     hoy=datetime.date(2026, 12, 11))
        self.assertTrue(any("975" in f for f in fallos), fallos)
        self.assertTrue(any("Aragón" in f for f in fallos), fallos)


if __name__ == "__main__":
    unittest.main(verbosity=2)
