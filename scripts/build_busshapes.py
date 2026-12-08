#!/usr/bin/env python3
"""Compila el recorrido dibujado de las líneas de bus de AMB (y del Aerobús).

Por qué hace falta: la posición calculada de un bus se interpola entre dos
paradas. Si no sabemos por dónde va la línea, esa interpolación es una recta
y el icono acaba por dentro de las manzanas — con el A1, que tiene paradas a
kilómetros una de otra, cruzando media ciudad. Con el trazado de verdad el
bus va por su calle.

De dónde: el GTFS de AMB publicado en el NAP del Ministerio (conjunto 1295,
fichero 1496), que trae shapes.txt. El OpenData de ambmobilitat.cat dejó de
dejar entrar sin credencial. Necesita NAP_API_KEY.

Las 116 líneas de bus de TMB NO entran aquí: esas las pide network.js en vivo
a la API de TMB, con su color oficial.
"""
import io, json, math, os, csv, zipfile, urllib.request

FICHERO = 1496
SALIDA = "amb-lines.json"
TOL = 0.00018        # ~16 m: de sobra para que el bus se vea en su calle
MIN_PTS = 8


def baja():
    # NAP_ZIP: un GTFS ya descargado, para rehacer el fichero sin volver a
    # bajar 9 MB (y para máquinas sin los certificados raíz al día).
    local = os.environ.get("NAP_ZIP")
    if local:
        return zipfile.ZipFile(local)
    key = os.environ.get("NAP_API_KEY")
    if not key:
        raise SystemExit("falta NAP_API_KEY (o NAP_ZIP con el fichero ya bajado)")
    url = f"https://nap.transportes.gob.es/api/Fichero/download/{FICHERO}"
    pet = urllib.request.Request(url, headers={"ApiKey": key, "User-Agent": "transport-bcn-build/1.0"})
    return zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(pet, timeout=900).read()))


def lee(z, nombre):
    return csv.DictReader(io.TextIOWrapper(z.open(nombre), "utf-8-sig"))


def simplifica(pts, tol):
    """Douglas-Peucker en grados, corrigiendo la latitud."""
    if len(pts) < 3:
        return pts
    def dist(p, a, b):
        kx = math.cos(math.radians(p[1]))
        ax, ay, bx, by, px, py = a[0] * kx, a[1], b[0] * kx, b[1], p[0] * kx, p[1]
        dx, dy = bx - ax, by - ay
        if dx == 0 and dy == 0:
            return math.hypot(px - ax, py - ay)
        t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        return math.hypot(px - (ax + t * dx), py - (ay + t * dy))
    # Iterativo: con 3.000 puntos la versión recursiva se pasa de pila.
    guarda = [False] * len(pts)
    guarda[0] = guarda[-1] = True
    pila = [(0, len(pts) - 1)]
    while pila:
        i, j = pila.pop()
        peor, idx = tol, -1
        for k in range(i + 1, j):
            d = dist(pts[k], pts[i], pts[j])
            if d > peor:
                peor, idx = d, k
        if idx > 0:
            guarda[idx] = True
            pila.append((i, idx))
            pila.append((idx, j))
    return [p for p, g in zip(pts, guarda) if g]


def main():
    z = baja()
    rutas = {}
    for r in lee(z, "routes.txt"):
        nom = (r.get("route_short_name") or r.get("route_long_name") or "").strip()
        if not nom:
            continue
        col = (r.get("route_color") or "").strip() or "FFAA00"
        rutas[r["route_id"]] = (nom.upper(), "#" + col.lstrip("#"))

    # El recorrido más largo de cada sentido: el que dibuja la línea entera y
    # no un servicio corto de hora punta.
    mejor = {}            # (línea, sentido) → (nº de puntos, shape_id)
    cuantos = {}
    for t in lee(z, "trips.txt"):
        r = rutas.get(t.get("route_id"))
        sh = t.get("shape_id")
        if not r or not sh:
            continue
        cuantos[sh] = cuantos.get(sh, 0)
        mejor.setdefault((r[0], t.get("direction_id") or "0"), (0, None))

    puntos = {}
    for s in lee(z, "shapes.txt"):
        sh = s["shape_id"]
        if sh not in cuantos:
            continue
        puntos.setdefault(sh, []).append(
            (int(float(s["shape_pt_sequence"])), float(s["shape_pt_lon"]), float(s["shape_pt_lat"])))

    for t in lee(z, "trips.txt"):
        r = rutas.get(t.get("route_id"))
        sh = t.get("shape_id")
        if not r or sh not in puntos:
            continue
        k = (r[0], t.get("direction_id") or "0")
        n = len(puntos[sh])
        if n > mejor.get(k, (0, None))[0]:
            mejor[k] = (n, sh)

    salida = {}
    for (linea, _sentido), (n, sh) in sorted(mejor.items()):
        if not sh or n < MIN_PTS:
            continue
        pts = [(x, y) for _, x, y in sorted(puntos[sh])]
        pts = simplifica(pts, TOL)
        color = next((c for rid, (nm, c) in rutas.items() if nm == linea), "#FFAA00")
        d = salida.setdefault(linea, {"red": "bus", "color": color, "c": 0, "g": []})
        d["g"].append([[round(x, 5), round(y, 5)] for x, y in pts])

    with open(SALIDA, "w", encoding="utf-8") as f:
        json.dump(salida, f, separators=(",", ":"), ensure_ascii=False)
    pts = sum(len(t) for v in salida.values() for t in v["g"])
    print(f"{SALIDA}: {len(salida)} líneas, {sum(len(v['g']) for v in salida.values())} tramos, "
          f"{pts} puntos, {os.path.getsize(SALIDA) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
