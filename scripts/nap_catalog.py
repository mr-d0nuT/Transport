#!/usr/bin/env python3
"""Auditoría del catálogo completo del NAP (Punto de Acceso Nacional).

La app solo usa hoy un fichero del NAP: el GTFS completo de Catalunya
(scripts/build_catgtfs.py). El NAP publica conjuntos de toda España —urbano,
interurbano, metro, tranvía, tren, GTFS y GTFS-RT— y la orden es usarlos
todos: primero hay que saber exactamente qué hay, con qué ficheros, de qué
regiones y dónde se solapan (el mismo operador puede venir en el conjunto de
su comunidad, en el nacional de su empresa y en el urbano de su ciudad).

Este script pide el catálogo entero con la clave del repo (NAP_API_KEY) y
deja un resumen en nap-catalog-summary.json: cuántos conjuntos y ficheros,
qué claves trae cada nivel y una muestra normalizada. Con eso se diseña la
ingesta España entera sin adivinar el esquema.

Uso: NAP_API_KEY=... python3 scripts/nap_catalog.py
"""
import collections
import json
import os
import sys
import urllib.request

NAP = "https://nap.transportes.gob.es/api"
SALIDA = "nap-catalog-summary.json"


def pide(ruta, clave):
    req = urllib.request.Request(
        NAP + ruta,
        headers={"ApiKey": clave, "accept": "application/json",
                 "User-Agent": "transport-bcn-build/1.0"},
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def claves_de(obj, profundidad=0, contador=None):
    """Frecuencia de claves por nivel, para conocer el esquema real."""
    contador = contador if contador is not None else collections.Counter()
    if isinstance(obj, dict):
        for k, v in obj.items():
            contador[f"{profundidad}:{k}"] += 1
            if profundidad < 3:
                claves_de(v, profundidad + 1, contador)
    elif isinstance(obj, list):
        for v in obj[:200]:
            claves_de(v, profundidad, contador)
    return contador


def busca_textos(obj, agujas, salida, profundidad=0):
    """Recoge valores de texto cuyas claves contengan alguna aguja."""
    if profundidad > 4:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str) and any(a in k.lower() for a in agujas):
                salida[v.strip()] += 1
            else:
                busca_textos(v, agujas, salida, profundidad + 1)
    elif isinstance(obj, list):
        for v in obj:
            busca_textos(v, agujas, salida, profundidad + 1)


def main():
    clave = os.environ.get("NAP_API_KEY", "").strip()
    if not clave:
        sys.exit("Falta NAP_API_KEY: sin clave del NAP no hay catálogo que auditar")

    resumen = {"fuente": NAP + "/Fichero/GetList"}
    catalogo = pide("/Fichero/GetList", clave)
    resumen["catalogo_tipo"] = type(catalogo).__name__
    if isinstance(catalogo, list):
        resumen["conjuntos"] = len(catalogo)
        resumen["muestra_claves"] = sorted(catalogo[0].keys()) if catalogo and isinstance(catalogo[0], dict) else []
    elif isinstance(catalogo, dict):
        resumen["catalogo_claves"] = sorted(catalogo.keys())
        for k, v in catalogo.items():
            if isinstance(v, list):
                resumen[f"lista_{k}"] = len(v)
    resumen["claves_por_nivel"] = dict(claves_de(catalogo).most_common(120))

    for nombre, agujas in (
        ("tipos_fichero", ("tipofichero", "tipo_fichero", "formato")),
        ("tipos_transporte", ("tipotransporte", "tipo_transporte", "modo")),
        ("regiones", ("region", "provincia", "comunidad")),
    ):
        contador = collections.Counter()
        busca_textos(catalogo, agujas, contador)
        resumen[nombre] = dict(contador.most_common(80))

    for ruta in ("/Region", "/TipoFichero", "/TipoTransporte"):
        try:
            datos = pide(ruta, clave)
            resumen[ruta] = {
                "tipo": type(datos).__name__,
                "cuantos": len(datos) if isinstance(datos, (list, dict)) else None,
                "muestra": datos[:3] if isinstance(datos, list) else datos,
            }
        except Exception as e:  # la auditoría sigue con lo que haya
            resumen[ruta] = {"error": str(e)}

    # Manifiesto normalizado: un registro por conjunto con lo que la ingesta
    # necesita para decidir qué descargar y qué solapa con qué. Sin imágenes
    # ni metadatos crudos, que pesan y no aportan.
    conjuntos = catalogo.get("conjuntosDatoDto", []) if isinstance(catalogo, dict) else []
    manifiesto = []
    for c in conjuntos:
        org = c.get("organizacion") or {}
        manifiesto.append({
            "id": c.get("conjuntoDatoId"),
            "nombre": c.get("nombre"),
            "descripcion": (c.get("descripcion") or "")[:300],
            "obsoleto": bool(c.get("isObsolete")),
            "organizacion": org.get("nombre"),
            "tiposTransporte": [
                {"id": t.get("tipoTransporteId"), "nombre": t.get("nombre")}
                for t in c.get("tiposTransporte") or []
            ],
            "regiones": [
                {"id": r.get("regionId"), "nombre": r.get("nombre"),
                 "tipo": r.get("tipoNombre")}
                for r in c.get("regiones") or []
            ],
            "operadores": [
                {"id": o.get("operadorId"), "nombre": o.get("nombre")}
                for o in c.get("operadores") or []
            ],
            "ficheros": [
                {"id": f.get("ficheroId"), "tipo": f.get("tipoFicheroNombre"),
                 "paradas": f.get("numeroParadas"), "rutas": f.get("numeroRutas"),
                 "viajes": f.get("numeroViajes"), "tamanio": f.get("tamanio"),
                 "validado": f.get("validado"),
                 "actualizado": f.get("fechaActualizacion"),
                 "desde": f.get("fechaDesde"), "hasta": f.get("fechaHasta")}
                for f in c.get("ficherosDto") or []
            ],
        })
    manifiesto.sort(key=lambda c: (c["nombre"] or "").lower())
    with open("nap-catalog.json", "w", encoding="utf-8") as f:
        json.dump({"conjuntos": manifiesto}, f, ensure_ascii=False, indent=1)
    resumen["manifiesto"] = {
        "conjuntos": len(manifiesto),
        "obsoletos": sum(1 for c in manifiesto if c["obsoleto"]),
        "ficheros": sum(len(c["ficheros"]) for c in manifiesto),
        "operadores": len({o["id"] for c in manifiesto for o in c["operadores"]}),
        "paradas_gtfs": sum(f["paradas"] or 0 for c in manifiesto
                            for f in c["ficheros"] if f["tipo"] == "GTFS-ZIP"),
    }

    with open(SALIDA, "w", encoding="utf-8") as f:
        json.dump(resumen, f, ensure_ascii=False, indent=1)
    print(f"Catálogo auditado -> {SALIDA}")
    print(json.dumps({k: v for k, v in resumen.items()
                      if k not in ("claves_por_nivel",)}, ensure_ascii=False)[:2000])


if __name__ == "__main__":
    main()
