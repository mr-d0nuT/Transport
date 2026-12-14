#!/usr/bin/env python3
"""Validación semántica de los datos generados antes de publicar a main.

Los workflows de datos validaban solo conteos: un GTFS caducado o desplazado
con suficientes paradas se publicaba solo. Esto comprueba, además:
  · cada JSON parsea, no está vacío y tiene tamaño plausible
  · si trae fecha de versión ('v': 'YYYY-MM-DD'), no está caducada
  · tram-sched.json tiene hoy/ayer con servicios
  · las geometrías de líneas caen donde les toca: en Catalunya, salvo las
    de España entera (rail-lines-es.json), que caen en España y NO en
    Catalunya —esa ya la trae rail-lines.json, con mejor trazado

Uso: python3 scripts/validate_data.py [--max-age-days N] ruta [ruta...]
"""
import argparse
import datetime
import json
import pathlib
import sys

# Catalunya y alrededores, con margen.
LON_MIN, LON_MAX = -1.0, 4.5
LAT_MIN, LAT_MAX = 40.0, 43.5
# Península, Baleares y Canarias, con margen.
ES_LON_MIN, ES_LON_MAX = -18.5, 4.6
ES_LAT_MIN, ES_LAT_MAX = 27.4, 43.9
# Los ficheros cuya geometría es de toda España y NO de Catalunya.
FUERA_DE_CATALUNYA = {"rail-lines-es.json"}


def errores_de_fichero(path, max_age_days):
    errores = []
    try:
        raw = path.read_bytes()
    except OSError as e:
        return [f"{path}: no se puede leer ({e})"]
    if len(raw) < 100:
        errores.append(f"{path}: sospechosamente pequeño ({len(raw)} bytes)")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        return errores + [f"{path}: JSON inválido ({e})"]
    if isinstance(data, (dict, list)) and not data:
        errores.append(f"{path}: vacío")

    if isinstance(data, dict) and isinstance(data.get("v"), str):
        try:
            fecha = datetime.date.fromisoformat(data["v"][:10])
            edad = (datetime.date.today() - fecha).days
            if edad > max_age_days:
                errores.append(f"{path}: dato caducado, versión {fecha} ({edad} días)")
            if edad < -2:
                errores.append(f"{path}: versión en el futuro ({fecha})")
        except ValueError:
            pass  # 'v' no siempre es fecha

    if path.name == "tram-sched.json" and isinstance(data, dict):
        for clave in ("hoy", "ayer"):
            if not isinstance(data.get(clave), dict) or not data[clave]:
                errores.append(f"{path}: falta '{clave}' con servicios")

    # Geometrías tipo {linea: {g: [[[lon, lat], ...], ...]}}
    if isinstance(data, dict) and data and all(
        isinstance(v, dict) and "g" in v for v in list(data.values())[:5]
    ):
        es_espana = path.name in FUERA_DE_CATALUNYA
        zona = "España" if es_espana else "Catalunya"
        lon_min, lon_max = (ES_LON_MIN, ES_LON_MAX) if es_espana else (LON_MIN, LON_MAX)
        lat_min, lat_max = (ES_LAT_MIN, ES_LAT_MAX) if es_espana else (LAT_MIN, LAT_MAX)
        fuera = 0
        total = 0
        dentro_cat = 0
        for linea in data.values():
            if not isinstance(linea, dict):
                continue
            for tramo in linea.get("g") or []:
                for punto in tramo or []:
                    if not (isinstance(punto, (list, tuple)) and len(punto) >= 2):
                        continue
                    lon, lat = punto[0], punto[1]
                    if not (isinstance(lon, (int, float)) and isinstance(lat, (int, float))):
                        continue
                    total += 1
                    if not (lon_min <= lon <= lon_max and lat_min <= lat <= lat_max):
                        fuera += 1
                    if (LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX):
                        dentro_cat += 1
        if total and fuera / total > 0.02:
            errores.append(
                f"{path}: {fuera}/{total} puntos fuera de {zona} "
                "(¿lat/lon intercambiados o GTFS de otra zona?)"
            )
        # El de España entera además NO puede ser Catalunya disfrazada: si
        # casi todo cae dentro de Catalunya, el filtro por núcleo se ha roto
        # y estaríamos pintando Rodalies dos veces, una encima de la otra.
        if es_espana and total and dentro_cat / total > 0.5:
            errores.append(
                f"{path}: {dentro_cat}/{total} puntos en Catalunya "
                "(esa red ya está en rail-lines.json: ¿se ha colado el núcleo 51?)"
            )
    return errores


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-age-days", type=int, default=45)
    ap.add_argument("rutas", nargs="+")
    args = ap.parse_args()

    errores = []
    revisados = 0
    for ruta in args.rutas:
        p = pathlib.Path(ruta)
        ficheros = sorted(p.rglob("*.json")) if p.is_dir() else [p]
        if not ficheros:
            errores.append(f"{ruta}: sin ficheros JSON")
        for f in ficheros:
            revisados += 1
            errores.extend(errores_de_fichero(f, args.max_age_days))

    if errores:
        print("VALIDACIÓN DE DATOS FALLIDA:")
        for e in errores:
            print(" -", e)
        return 1
    print(f"✓ Datos validados: {revisados} fichero(s) JSON con sentido")
    return 0


if __name__ == "__main__":
    sys.exit(main())
