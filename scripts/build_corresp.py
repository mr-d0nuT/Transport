#!/usr/bin/env python3
"""Genera correspondencias.json: qué líneas enlazan en cada parada de bus.

La API de TMB lo publica de golpe (transit/parades/corresp, ~6,5 MB), pero eso
es demasiado para pedirlo desde el móvil cada vez: aquí se queda en lo justo
para pintar los distintivos junto a cada parada del recorrido.

Formato:
{
  "v": "YYYY-MM-DD",
  "s": {
    "839": [41.39557, 2.16694, [["L5","005A97","M"], ["47","DA291C","B"], ...]],
    ...
  }
}

El tercer campo de cada línea es el tipo: M metro, T tram, F FGC, R Rodalies,
B bus. La app lo usa para ordenar y para el icono.
"""
import json, os, re, sys, urllib.parse, urllib.request
from datetime import date

BASE = "https://api.tmb.cat/v1/transit"
OUT = "correspondencias.json"

# Familias de la API → tipo compacto. Las que no salen aquí (BusTuristic,
# Llançadores…) no se publican: no son enlaces útiles de transporte regular.
FAMILY_KIND = {
    "Metro": "M", "Metro-Funicular": "M",
    "TRAM": "T",
    "FGC": "F",
    "Rodalies-BCN": "R", "Rodalies-Regionals": "R",
    "Convencionals": "B", "Proximitat": "B", "Verticals": "B",
    "Horitzontals": "B", "Diagonals": "B", "XPRESBus": "B",
}


RELAY = os.environ.get(
    "RELAY_URL", "https://transport-bcn-relay.mr-d0nut.workers.dev").rstrip("/")


def fuente():
    """De dónde se piden las líneas y paradas de TMB.

    Lo normal y lo mejor: los secretos TMB_APP_ID / TMB_APP_KEY, directo a
    api.tmb.cat. Si faltan —v247 retiró la clave del cliente y esos secretos
    nunca se crearon en el repositorio, así que este script llevaba desde el
    16/12 sin correr—, se pide por el relé propio: /tmb/v1/transit/ ya es una
    ruta que sirve a la web, con la clave guardada como secreto del Worker,
    así que no abre nada nuevo.
    """
    app_id = os.environ.get("TMB_APP_ID", "").strip()
    app_key = os.environ.get("TMB_APP_KEY", "").strip()
    if app_id and app_key:
        return BASE, urllib.parse.urlencode({"app_id": app_id, "app_key": app_key})
    print("[build_corresp] sin secretos de TMB: se pide por el relé propio",
          file=sys.stderr)
    return f"{RELAY}/tmb/v1/transit", ""


def get(base, path, auth):
    url = f"{base}/{path}?{auth}" if auth else f"{base}/{path}"
    req = urllib.request.Request(url, headers={"User-Agent": "transport-bcn-build/1.0"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def main():
    base, auth = fuente()

    print("Descargando paradas…", file=sys.stderr)
    coords = {}
    for f in get(base, "parades", auth)["features"]:
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"][:2]
        coords[int(p["CODI_PARADA"])] = [round(lat, 5), round(lon, 5)]
    print(f"  {len(coords)} paradas", file=sys.stderr)

    print("Descargando correspondencias…", file=sys.stderr)
    raw = get(base, "parades/corresp", auth)["features"]
    print(f"  {len(raw)} enlaces", file=sys.stderr)

    by_stop = {}
    for f in raw:
        p = f["properties"]
        kind = FAMILY_KIND.get(p.get("NOM_FAMILIA"))
        if not kind:
            continue
        code = int(p["CODI_PARADA"])
        name = (p.get("NOM_LINIA") or "").strip()
        if not name:
            continue
        color = (p.get("COLOR_LINIA") or "DA291C").strip().upper()
        by_stop.setdefault(code, {})[name] = [name, color, kind]

    # Metro y tren primero, luego tranvía y bus; dentro de cada grupo, por nombre
    order = {"M": 0, "F": 1, "R": 2, "T": 3, "B": 4}
    def line_sort(l):
        n = l[0]
        num = int(re.sub(r"\D", "", n) or 0)
        return (order[l[2]], num, n)

    out = {}
    for code, lines in by_stop.items():
        if code not in coords:
            continue        # correspondencia de una parada que ya no existe
        out[str(code)] = coords[code] + [sorted(lines.values(), key=line_sort)]

    data = {"v": date.today().isoformat(), "s": out}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    total = sum(len(v[2]) for v in out.values())
    print(f"{OUT}: {len(text)} bytes · {len(out)} paradas con enlaces · {total} enlaces",
          file=sys.stderr)


if __name__ == "__main__":
    main()
