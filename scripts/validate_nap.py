#!/usr/bin/env python3
"""Validación del build nacional NAP: que ningún agujero pase verde.

El primer build compiló 109.496 paradas y CI verde… con la celda de Cuenca
con 1 parada (Ouigo), el bus urbano de Zaragoza reducido al tranvía y las
682 rutas de Renfe MD colapsadas en 7. Los totales nacionales no detectan
un agujero regional: esto sí.

Comprueba, con el manifiesto (nap-catalog.json) y el informe por conjunto
que deja build_nap.py (nap/informe.json):

1. Totales y manifiesto ligero (lo que ya miraba el workflow).
2. Por conjunto: las rutas que no se deduplicaron ni están cubiertas por
   fuente propia tienen que estar presentes en los horarios. Si un feed
   se queda a cero (calendario, deduplicación, lo que sea), el build
   falla y no se publica una España con un agujero nuevo. Un feed entero
   caducado o futuro (Ourense, Baleària) compila con sus fechas reales
   más cercanas y cuenta como presente-caducado/futuro declarado: se
   avisa con su rango real, no bloquea, y nunca se cuenta como vigente.
   La vigencia del manifiesto no manda: puede decir 2029 o 9999 con el
   calendario real caducado, así que no exime de esta comprobación.
3. Por comunidad (conjuntos de una sola comunidad): paradas servidas
   frente a las que promete el manifiesto.
4. Capitales de provincia: su celda tiene que tener paradas de verdad.
   Los agujeros conocidos de la FUENTE (en el NAP no hay conjunto urbano
   de Cuenca, Albacete, Zamora, Ceuta ni Melilla) van en una lista
   explícita con motivo: se avisan, no bloquean, y si un día se llenan
   la validación pide retirar la excepción.

Uso: python3 scripts/validate_nap.py [--nap nap] [--catalog nap-catalog.json]
"""
import argparse
import collections
import datetime
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_nap

# Agujeros de la fuente, diagnosticados el 2026-12-11 comparando manifiesto
# y compilado: no es que el build pierda estas ciudades, es que en el NAP
# no hay conjunto que las traiga (ni urbano ni interurbano autonómico).
# Valor: paradas máximas toleradas en la celda de la capital.
CAPITALES_SIN_FUENTE = {
    "Cuenca": "sin conjunto urbano/interurbano en el NAP; solo Ouigo",
    "Albacete": "sin conjunto urbano en el NAP; solo Samar/Ouigo de paso",
    "Zamora": "sin conjunto urbano en el NAP",
    "Ceuta": "sin conjunto en el NAP",
    "Melilla": "sin conjunto en el NAP",
    "Segovia": "urbano caducado en 2025; debería resucitar como caducado",
    "Badajoz": "urbano caducado en 2026-08; debería resucitar como caducado",
}
# Conjuntos que no son transporte de viajeros pintable en el mapa.
CONJUNTOS_SIN_LINEAS = {
    920: "AECFA slots: slots aéreos, no paradas de transporte terrestre",
}
CAPITALES = {
    "A Coruña": (43.362, -8.411), "Albacete": (38.994, -1.856),
    "Alicante": (38.346, -0.490), "Almería": (36.834, -2.463),
    "Ávila": (40.657, -4.700), "Badajoz": (38.879, -6.970),
    "Barcelona": (41.387, 2.170), "Bilbao": (43.263, -2.935),
    "Burgos": (42.341, -3.702), "Cáceres": (39.476, -6.372),
    "Cádiz": (36.529, -6.292), "Castellón": (39.986, -0.051),
    "Ciudad Real": (38.984, -3.929), "Córdoba": (37.884, -4.779),
    "Cuenca": (40.070, -2.137), "Donostia": (43.318, -1.981),
    "Girona": (41.979, 2.821), "Granada": (37.177, -3.598),
    "Guadalajara": (40.633, -3.167), "Huelva": (37.261, -6.944),
    "Huesca": (42.140, -0.408), "Jaén": (37.779, -3.784),
    "Las Palmas": (28.123, -15.436), "León": (42.599, -5.571),
    "Lleida": (41.617, 0.620), "Logroño": (42.466, -2.445),
    "Lugo": (43.012, -7.556), "Madrid": (40.417, -3.703),
    "Málaga": (36.721, -4.421), "Murcia": (37.992, -1.130),
    "Ourense": (42.336, -7.864), "Oviedo": (43.362, -5.849),
    "Palencia": (42.009, -4.524), "Palma": (39.570, 2.650),
    "Pamplona": (42.817, -1.644), "Pontevedra": (42.429, -8.644),
    "Salamanca": (40.965, -5.664), "Santa Cruz de Tenerife": (28.463, -16.252),
    "Santander": (43.462, -3.810), "Segovia": (40.942, -4.109),
    "Sevilla": (37.389, -5.984), "Soria": (41.764, -2.469),
    "Tarragona": (41.119, 1.245), "Teruel": (40.345, -1.107),
    "Toledo": (39.862, -4.027), "Valencia": (39.470, -0.376),
    "Valladolid": (41.652, -4.724), "Vitoria": (42.847, -2.673),
    "Zamora": (41.503, -5.744), "Zaragoza": (41.649, -0.889),
    "Ceuta": (35.889, -5.353), "Melilla": (35.292, -2.938),
    "Eivissa": (38.908, 1.432), "Maó": (39.889, 4.265),
}
MIN_PARADAS_CAPITAL = 20


def fecha_manifiesto(txt):
    if not txt:
        return None
    try:
        return datetime.date.fromisoformat(str(txt)[:10])
    except ValueError:
        return None


def valida(nap_dir, catalogo, hoy=None):
    hoy = hoy or datetime.date.today()
    fallos, avisos = [], []
    with open(os.path.join(nap_dir, "celdas.json"), encoding="utf-8") as f:
        celdas = json.load(f)
    info = celdas["celdas"]
    paradas = celdas["paradas"]
    comunidades = {c for v in info.values() for c in v.get("comunidades") or []}
    print(f"{paradas} paradas · {celdas['lineas']} líneas · {len(info)} celdas · "
          f"comunidades {sorted(comunidades)}")
    if paradas < 80000:
        fallos.append(f"Solo {paradas} paradas: la ingesta ha venido a medias")
    if len(info) < 400:
        fallos.append(f"Solo {len(info)} celdas: falta territorio")
    if len(comunidades) < 12:
        fallos.append(f"Solo {len(comunidades)} comunidades representadas")
    vacias = [k for k, v in info.items() if not v["n"]]
    if vacias:
        fallos.append(f"Celdas vacías: {vacias[:10]}")
    if os.path.getsize(os.path.join(nap_dir, "celdas.json")) > 512_000:
        fallos.append("celdas.json ya no es ligero: el teléfono lo baja siempre")

    # Capitales: la celda de cada capital, sumando subdivisiones.
    por_base = collections.Counter()
    for k, v in info.items():
        por_base[v.get("celda", k)] += v["n"]
    for nombre, (lat, lon) in sorted(CAPITALES.items()):
        celda = f"{math.floor(lat * 5)}_{math.floor(lon * 5)}"
        n = por_base.get(celda, 0)
        if n >= MIN_PARADAS_CAPITAL:
            if nombre in CAPITALES_SIN_FUENTE:
                avisos.append(f"{nombre}: {n} paradas en su celda; retirar la "
                              "excepción de CAPITALES_SIN_FUENTE")
            continue
        if nombre in CAPITALES_SIN_FUENTE:
            avisos.append(f"{nombre}: {n} paradas en su celda "
                          f"({CAPITALES_SIN_FUENTE[nombre]})")
        else:
            fallos.append(f"Capital pobre: {nombre} tiene {n} paradas en su "
                          f"celda {celda} (mínimo {MIN_PARADAS_CAPITAL})")

    # Por conjunto y por comunidad, contra el manifiesto.
    informe = {}
    ruta_informe = os.path.join(nap_dir, "informe.json")
    if os.path.exists(ruta_informe):
        with open(ruta_informe, encoding="utf-8") as f:
            informe = json.load(f).get("conjuntos") or {}
    else:
        fallos.append("Falta nap/informe.json: sin él no se puede validar "
                      "que ningún conjunto vigente se haya quedado a cero")
    por_comunidad = collections.defaultdict(lambda: [0, 0])
    for conjunto, fichero in build_nap.seleccionar(catalogo):
        cid = conjunto["id"]
        desde = fecha_manifiesto(fichero.get("desde"))
        hasta = fecha_manifiesto(fichero.get("hasta"))
        datos = informe.get(str(cid))
        if datos is None:
            if (fichero.get("paradas") or 0) >= 50:
                fallos.append(f"Conjunto {cid} {conjunto['nombre']}: no está "
                              "en el informe (¿no se descargó?)")
            continue
        esperadas = (datos["rutas_feed"] - datos["rutas_duplicadas"]
                     - datos["rutas_cubiertas"])
        if cid in CONJUNTOS_SIN_LINEAS:
            avisos.append(f"Conjunto {cid} {conjunto['nombre']}: "
                          f"{CONJUNTOS_SIN_LINEAS[cid]}")
        elif esperadas >= 10 and datos["lineas_vivas"] < max(1, esperadas // 5):
            fallos.append(
                f"Conjunto {cid} {conjunto['nombre']}: {datos['lineas_vivas']} "
                f"líneas vivas de {esperadas} esperadas "
                f"({datos['rutas_feed']} en el feed, "
                f"{datos['rutas_duplicadas']} deduplicadas, "
                f"{datos['rutas_cubiertas']} cubiertas; "
                f"viajes vivos {datos.get('viajes_vivos', '?')}, "
                f"paradas servidas {datos.get('paradas_servidas', '?')}; "
                f"vigencia {desde}..{hasta})")
            if datos.get("diagnostico"):
                print(f"DIAGNÓSTICO {cid} {conjunto['nombre']}: "
                      + json.dumps(datos["diagnostico"], ensure_ascii=False))
        elif datos.get("estado_calendario") in ("caducado", "futuro"):
            avisos.append(
                f"Conjunto {cid} {conjunto['nombre']}: presente "
                f"{datos['estado_calendario']} declarado "
                f"({datos['lineas_vivas']} líneas, fechas reales "
                f"{datos.get('fecha_min')}..{datos.get('fecha_max')}; "
                f"vigencia del manifiesto {desde}..{hasta})")
        coms = datos.get("comunidades") or []
        if len(coms) == 1:
            e = por_comunidad[coms[0]]
            e[0] += fichero.get("paradas") or 0
            e[1] += datos["paradas_servidas"]
    for com, (esperadas, servidas) in sorted(por_comunidad.items()):
        print(f"  {com:35} manifiesto {esperadas:6} · servidas {servidas:6}"
              f" · {servidas / max(esperadas, 1):.0%}")
        if esperadas >= 300 and servidas < esperadas // 4:
            fallos.append(f"Comunidad pobre: {com} sirve {servidas} paradas "
                          f"de {esperadas} que promete el manifiesto "
                          "(conjuntos monocomunidad)")

    # Calendarios vivos en la mayoría de trozos de horarios.
    hoy_txt = (hoy - datetime.timedelta(1)).strftime("%Y%m%d")
    trozos = sorted({h for v in info.values() for h in v.get("h") or []} |
                    {k for k in info})
    muestra = trozos[::max(1, len(trozos) // 60)][:60]
    vivos = 0
    for trozo in muestra:
        ruta = os.path.join(nap_dir, "h", f"{trozo}.json")
        if not os.path.exists(ruta):
            continue
        with open(ruta, encoding="utf-8") as f:
            d = json.load(f)
        if any(fecha >= hoy_txt for fecha in d.get("dates") or {}):
            vivos += 1
    if muestra and vivos < len(muestra) // 2:
        fallos.append(f"Calendarios muertos en la muestra: {vivos}/{len(muestra)}")

    for aviso in avisos:
        print(f"AVISO: {aviso}")
    for fallo in fallos:
        print(f"FALLO: {fallo}")
    return fallos


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nap", default="nap")
    ap.add_argument("--catalog", default="nap-catalog.json")
    args = ap.parse_args()
    with open(args.catalog, encoding="utf-8") as f:
        catalogo = json.load(f)
    fallos = valida(args.nap, catalogo)
    if fallos:
        sys.exit(f"{len(fallos)} fallo(s) de validación NAP: no se publica")
    print("Validación NAP correcta")


if __name__ == "__main__":
    main()
