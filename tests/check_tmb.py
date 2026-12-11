#!/usr/bin/env python3
"""Comprueba las rutas de tranvía del GTFS estático de TMB.

Credenciales por entorno, nunca en el repo:
    TMB_APP_ID=... TMB_APP_KEY=... python3 tests/check_tmb.py
"""
import csv
import io
import os
import sys
import urllib.parse
import urllib.request
import zipfile

app_id = os.environ.get("TMB_APP_ID")
app_key = os.environ.get("TMB_APP_KEY")
if not app_id or not app_key:
    sys.exit("Faltan TMB_APP_ID / TMB_APP_KEY en el entorno")

query = urllib.parse.urlencode({"app_id": app_id, "app_key": app_key})
url = f"https://api.tmb.cat/v1/static/datasets/gtfs.zip?{query}"
req = urllib.request.Request(url, headers={"User-Agent": "transport-bcn-check/1.0"})
# TLS verificado por defecto: nada de CERT_NONE.
raw = urllib.request.urlopen(req, timeout=60).read()
zf = zipfile.ZipFile(io.BytesIO(raw))
with zf.open("routes.txt") as f:
    for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig")):
        if r.get("route_type") == "0":
            print(r.get("route_short_name"), r.get("route_color"))
