#!/usr/bin/env python3
"""Genera la tabla de conjuntos del NAP con tiempo real (GTFS-RT / SIRI).

Lee el manifiesto `nap-catalog.json` (lo deja `scripts/nap_catalog.py`, ver
docs/nap-espana.md en la rama feat/nap-espana) y escribe tres salidas con los
mismos datos, cada una para su consumidor:

  relay/nap-rt.json  inventario completo: la allowlist del relé y la fuente
                     que se revisa en un diff.
  relay/nap-rt.js    el mismo inventario como módulo ES. El worker lo importa
                     así y no como JSON porque el import de JSON con
                     atributos no funciona igual en Node 20 (CI) que en
                     wrangler; un módulo JS funciona en los dos.
  nap-rt.js          tabla ligera para el cliente (id, nombre, bbox, modo):
                     decide qué feeds intersectan el viewport sin bajar el
                     manifiesto entero al teléfono.

El manifiesto no trae coordenadas: solo nombres de región (comunidad,
provincia, municipio). El bbox de cada conjunto es por tanto APROXIMADO y
curado aquí abajo (el área que sirve cada operador, con margen); solo sirve
para decidir si merece la pena pedir el feed. Las posiciones que se pintan
se filtran después contra el viewport real, así que un bbox generoso cuesta
una petición de más y uno corto escondería vehículos: se peca de generoso.
Para un conjunto nuevo sin entrada curada se usa la unión de los bbox de sus
comunidades autónomas.

`cubierto` marca los conjuntos cuya posición en vivo la app ya tiene por
fuente propia (FGC, Renfe, AMB): el relé los sirve igual (la allowlist es de
36), pero el cliente no los pide para no pintar cada vehículo dos veces.

Uso: python3 scripts/nap_rt_table.py [--catalog nap-catalog.json]
"""
import argparse
import json
import os
import sys

# bbox [sur, oeste, norte, este] aproximado por comunidad, para conjuntos
# futuros sin entrada curada.
BBOX_CA = {
    "Andalucía": [35.95, -7.55, 38.75, -1.60],
    "Aragón": [39.85, -2.20, 42.95, 0.85],
    "Asturias": [42.85, -7.20, 43.75, -4.50],
    "Cantabria": [42.75, -4.90, 43.55, -3.15],
    "Castilla y León": [40.05, -7.05, 43.25, -1.75],
    "Castilla-La Mancha": [38.00, -5.45, 41.35, -0.90],
    "Cataluña": [40.50, 0.15, 42.90, 3.35],
    "Comunidad Valenciana": [37.85, -1.55, 40.80, 0.75],
    "Extremadura": [37.95, -7.55, 40.50, -4.65],
    "Galicia": [41.80, -9.35, 43.80, -6.70],
    "Madrid": [39.85, -4.60, 41.20, -3.05],
    "Murcia": [37.35, -2.35, 38.80, -0.65],
    "Navarra": [41.90, -2.55, 43.35, -0.72],
    "País Vasco": [42.45, -3.50, 43.50, -1.72],
    "La Rioja": [41.90, -3.15, 42.65, -1.70],
    "Islas Baleares": [38.60, 1.20, 40.10, 4.35],
    "Canarias": [27.60, -18.20, 29.45, -13.35],
    "Ceuta": [35.85, -5.45, 35.95, -5.30],
    "Melilla": [35.25, -2.98, 35.35, -2.90],
}
BBOX_ESPANA = [35.90, -9.40, 44.00, 3.40]

# Entradas curadas por conjunto: bbox del área servida (con margen), modo
# para el dibujo del vehículo y si ya hay fuente propia en vivo.
CURADOS = {
    1161: {"bbox": [42.40, -3.30, 43.10, -2.20]},                      # Alavabus (Álava)
    1065: {"bbox": [42.80, -3.00, 43.35, -2.40]},                      # Autobuses La Unión
    1295: {"bbox": [41.15, 1.85, 41.65, 2.45], "cubierto": "AMB metropolitano, fuente propia en vivo"},
    896: {"bbox": [40.30, -3.85, 40.55, -3.55]},                       # EMT Madrid
    1293: {"bbox": [36.60, -4.65, 36.85, -4.30]},                      # EMT Málaga
    1539: {"bbox": [43.35, -2.85, 43.50, -2.60]},                      # Bermibusa
    1259: {"bbox": [43.20, -3.05, 43.35, -2.85]},                      # Bilbobus
    1061: {"bbox": [43.05, -3.45, 43.45, -2.40]},                      # Bizkaibus
    929: {"bbox": BBOX_ESPANA, "modo": "tren", "cubierto": "Renfe Cercanías, visor propio en vivo"},
    995: {"bbox": [43.28, -2.05, 43.35, -1.90]},                       # Dbus Donostia
    1628: {"bbox": [40.25, -3.85, 40.35, -3.70]},                      # EMT Fuenlabrada
    1542: {"bbox": [43.27, -2.99, 43.33, -2.92]},                      # Erandio
    1541: {"bbox": [43.22, -2.94, 43.28, -2.87]},                      # Etxebarri
    1062: {"bbox": [43.00, -3.10, 43.45, -1.75], "modo": "tren"},      # Euskotren (tren/tranvía)
    1373: {"bbox": [41.20, 0.90, 42.45, 2.30], "modo": "tren", "cubierto": "FGC, fuente propia en vivo"},
    1544: {"bbox": [43.27, -3.05, 43.32, -2.95]},                      # Kbus Barakaldo
    1537: {"bbox": [43.30, -3.02, 43.36, -2.95]},                      # Leioa
    997: {"bbox": [43.03, -2.55, 43.09, -2.45]},                       # Arrasate
    999: {"bbox": [43.16, -2.52, 43.22, -2.42]},                       # Eibar
    1000: {"bbox": [43.30, -1.95, 43.40, -1.75]},                      # Ekialdebus (Irun/Hondarribia)
    1001: {"bbox": [43.15, -2.60, 43.35, -1.90]},                      # Lurraldebus Euskotren bus
    1028: {"bbox": [42.95, -2.30, 43.15, -2.00]},                      # Goierrialdea
    1003: {"bbox": [43.05, -2.50, 43.35, -1.85]},                      # La Guipuzcoana
    1031: {"bbox": [43.28, -1.92, 43.34, -1.83]},                      # Oiartzun
    1032: {"bbox": [42.80, -3.00, 43.40, -1.75]},                      # Transportes Pesa
    1393: {"bbox": [43.10, -2.15, 43.35, -1.90]},                      # Tolosa-Buruntzaldea
    1034: {"bbox": [42.95, -2.25, 43.25, -1.95]},                      # Tolosaldea
    1036: {"bbox": [43.25, -2.22, 43.32, -2.12]},                      # Zarautz
    1066: {"bbox": [43.20, -3.10, 43.40, -2.85], "modo": "metro"},     # Metro Bilbao
    897: {"bbox": BBOX_ESPANA, "modo": "tren", "cubierto": "Renfe MD/LD/AVE, visor propio en vivo"},
    1540: {"bbox": [43.35, -3.02, 43.42, -2.95]},                      # Sopelbus
    1070: {"bbox": [42.80, -2.75, 42.92, -2.60]},                      # TUVISA Vitoria
    1033: {"bbox": [43.30, -1.95, 43.35, -1.88]},                      # Errenteria
    1029: {"bbox": [43.25, -2.02, 43.30, -1.95]},                      # Hernani
    1538: {"bbox": [42.98, -2.48, 43.05, -2.38]},                      # Oñati
    1543: {"bbox": [43.11, -2.10, 43.17, -2.02]},                      # Tolosa
}


def union_bbox(cajas):
    return [min(c[0] for c in cajas), min(c[1] for c in cajas),
            max(c[2] for c in cajas), max(c[3] for c in cajas)]


def construye(manifiesto):
    conjuntos = []
    for c in manifiesto.get("conjuntos") or []:
        if c.get("obsoleto"):
            continue
        ficheros = c.get("ficheros") or []
        rt = sorted(f["id"] for f in ficheros if f.get("tipo") == "GTFS RT")
        siri = sorted(f["id"] for f in ficheros if f.get("tipo") == "SIRI")
        if not rt and not siri:
            continue
        gtfs = sorted(f["id"] for f in ficheros if f.get("tipo") == "GTFS-ZIP")
        comunidades = sorted({r["nombre"] for r in c.get("regiones") or []
                              if r.get("tipo") == "ComunidadAutonoma"})
        provincias = sorted({r["nombre"] for r in c.get("regiones") or []
                             if r.get("tipo") == "Provincia"})
        curado = CURADOS.get(c["id"]) or {}
        if curado.get("bbox"):
            bbox = curado["bbox"]
        else:
            cajas = [BBOX_CA[n] for n in comunidades if n in BBOX_CA]
            bbox = union_bbox(cajas) if cajas else list(BBOX_ESPANA)
        tipos = [t.get("nombre") for t in c.get("tiposTransporte") or []]
        modo = curado.get("modo") or ("tren" if tipos == ["Ferroviario"] else "bus")
        conjuntos.append({
            "id": c["id"],
            "nombre": c.get("nombre") or "",
            "organizacion": c.get("organizacion") or "",
            "comunidades": comunidades,
            "provincias": provincias,
            "modo": modo,
            "bbox": bbox,
            "gtfs": gtfs,
            "rt": rt,
            "siri": siri,
            "cubierto": curado.get("cubierto") or None,
        })
    conjuntos.sort(key=lambda c: c["id"])
    return conjuntos


def valida(conjuntos):
    errores = []
    for c in conjuntos:
        s, o, n, e = c["bbox"]
        if not (-90 <= s <= n <= 90 and -180 <= o <= e <= 180):
            errores.append(f"conjunto {c['id']}: bbox no válido {c['bbox']}")
        if c["rt"] and not c["gtfs"]:
            errores.append(f"conjunto {c['id']} ({c['nombre']}): GTFS-RT sin GTFS estático asociado")
        if len(set(c["rt"])) != len(c["rt"]) or len(set(c["siri"])) != len(c["siri"]):
            errores.append(f"conjunto {c['id']}: ficheros duplicados")
    ids = [c["id"] for c in conjuntos]
    if len(set(ids)) != len(ids):
        errores.append("conjuntos duplicados en la tabla")
    return errores


CABECERA = ("// GENERADO por scripts/nap_rt_table.py desde nap-catalog.json — no editar a mano.\n"
            "// Conjuntos del NAP con GTFS-RT/SIRI; bbox aproximado solo para decidir\n"
            "// si el feed intersecta el viewport (ver el generador).\n")


def _lineas(registros, sangria=""):
    # Un conjunto por línea: el diff de una regeneración se lee de un vistazo
    # y el cliente no baja kilobytes de sangría.
    return ",\n".join(sangria + json.dumps(r, ensure_ascii=False) for r in registros)


def escribe(conjuntos, raiz):
    cuerpo = ('{\n "v": 1,\n "fuente": "nap-catalog.json (manifiesto del NAP)",\n'
              ' "conjuntos": [\n' + _lineas(conjuntos, "  ") + "\n ]\n}")
    with open(os.path.join(raiz, "relay", "nap-rt.json"), "w", encoding="utf-8") as f:
        f.write(cuerpo + "\n")
    with open(os.path.join(raiz, "relay", "nap-rt.js"), "w", encoding="utf-8") as f:
        f.write(CABECERA)
        f.write("export default " + cuerpo + ";\n")
    ligeros = [{
        "id": c["id"], "nombre": c["nombre"], "comunidades": c["comunidades"],
        "modo": c["modo"], "bbox": c["bbox"], "cubierto": bool(c["cubierto"]),
        "rt": bool(c["rt"]),
    } for c in conjuntos]
    with open(os.path.join(raiz, "nap-rt.js"), "w", encoding="utf-8") as f:
        f.write(CABECERA)
        f.write("/* Tabla ligera para el cliente: qué conjuntos con tiempo real hay,\n"
                "   dónde operan (bbox aproximado) y cuáles ya cubre una fuente propia\n"
                "   (cubierto: no se piden, para no pintar cada vehículo dos veces). */\n")
        f.write("(function () {\n    'use strict';\n    const NAP_RT = [\n"
                + _lineas(ligeros, "        ")
                + "\n    ];\n    if (typeof window !== 'undefined') window.NAP_RT = NAP_RT;\n"
                "    if (typeof module !== 'undefined' && module.exports) module.exports = NAP_RT;\n})();\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalog", default="nap-catalog.json")
    ap.add_argument("--root", default=".")
    args = ap.parse_args()
    if not os.path.exists(args.catalog):
        sys.exit(f"No existe {args.catalog}: regenera el manifiesto con "
                 "scripts/nap_catalog.py (workflow nap-catalog) y vuelve a intentarlo. "
                 "La tabla ya generada en relay/nap-rt.json sigue siendo válida.")
    with open(args.catalog, encoding="utf-8") as f:
        manifiesto = json.load(f)
    conjuntos = construye(manifiesto)
    errores = valida(conjuntos)
    if errores:
        sys.exit("Tabla no generada:\n- " + "\n- ".join(errores))
    escribe(conjuntos, args.root)
    con_rt = [c for c in conjuntos if c["rt"]]
    print(f"{len(conjuntos)} conjuntos con tiempo real · "
          f"{len(con_rt)} con GTFS-RT ({sum(len(c['rt']) for c in con_rt)} ficheros) · "
          f"{sum(len(c['siri']) for c in conjuntos)} ficheros SIRI en "
          f"{sum(1 for c in conjuntos if c['siri'])} conjuntos · "
          f"{sum(1 for c in conjuntos if c['cubierto'])} ya cubiertos por fuente propia")


if __name__ == "__main__":
    main()
