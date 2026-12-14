#!/usr/bin/env python3
"""Dónde trabaja de verdad cada operador — cobertura.json

El raíl de la izquierda enseñaba los diez botones en todas partes. En Lleida
no hay Bicing, en Girona no pasa el Tram y el bus de TMB no sale de la
conurbación de Barcelona: tener ahí su botón no es una opción, es una
promesa falsa. Aquí se compila dónde tiene paradas cada operador, para que
el botón solo aparezca donde se puede usar.

NADA DE CAJAS A OJO. La cobertura sale de las paradas reales que ya tiene la
app compiladas (las mismas que pinta en el mapa), rejilla de 0,02° (unos
2,2 km de alto por 1,7 de ancho a esta latitud). Una celda entra si tiene al
menos una parada de ese operador.

    renfe   RENFE_STATIONS, dentro de app.js (203 estaciones)
    fgc     fgc-sched.json  ·  metro   andenes-metro.json
    bus     tmb-sched/stops.json       ·  amb     amb-bus/stops.json
    tram    tram-sched.json            ·  altres  cat-bus/stops.json
    taxi    taxi-parades.json
    bicing  su propio GBFS, en vivo al compilar

`altres` sale marcado como de ámbito estatal: dentro de Catalunya usa su
fichero y fuera tira del NAP (nap.js), que cubre toda España, así que su
botón no se esconde nunca aunque la rejilla solo tenga las celdas catalanas.
"""

import json
import math
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CELDA = 0.02
SALIDA = os.path.join(RAIZ, 'cobertura.json')

# Bicing no tiene fichero en el repo: sus estaciones se piden a su GBFS al
# compilar. Es el mismo sitio del que las pide la app (bicing.js).
BICING_GBFS = 'https://barcelona.publicbikesystem.net/customer/gbfs/v3.0/gbfs.json'


def ruta(*p):
    return os.path.join(RAIZ, *p)


def carga(nombre):
    with open(ruta(nombre), encoding='utf-8') as f:
        return json.load(f)


def puntos_renfe():
    """RENFE_STATIONS vive dentro de app.js, en una sola línea de JSON puro."""
    with open(ruta('app.js'), encoding='utf-8') as f:
        src = f.read()
    m = re.search(r'const RENFE_STATIONS = (\[.*?\]);\s*\n', src, re.S)
    if not m:
        raise SystemExit('No encuentro RENFE_STATIONS en app.js')
    for e in json.loads(m.group(1)):
        yield e[2], e[3]


def puntos_lista(nombre, clave='s', ilat=2, ilon=3):
    for e in carga(nombre)[clave]:
        yield e[ilat], e[ilon]


def puntos_metro():
    for e in carga('andenes-metro.json')['s']:
        c = e.get('c')
        if c:
            yield c[0], c[1]


def puntos_tram():
    d = carga('tram-sched.json')
    vistos = set()
    for dia in ('hoy', 'ayer'):
        for e in (d.get(dia) or {}).get('s') or []:
            vistos.add((e[0], e[1]))
    return vistos


def puntos_taxi():
    for e in carga('taxi-parades.json')['p']:
        yield e[1], e[2]


def puntos_bicing():
    """Las estaciones de Bicing, de su GBFS. Si no contesta, se avisa y se
    conserva lo que hubiera compilado antes: media cobertura es peor que la
    de ayer."""
    def pide(url):
        req = urllib.request.Request(url, headers={'User-Agent': 'somhi-build/1'})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.URLError as e:
            # El Python de macOS no trae certificados y eso no es motivo para
            # no poder compilar en el Mac: curl sí usa los del sistema.
            if 'CERTIFICATE' not in str(e.reason).upper():
                raise
            salida = subprocess.run(
                ['curl', '-sS', '--max-time', '30', '-A', 'somhi-build/1', url],
                capture_output=True, check=True).stdout
            return json.loads(salida)

    d = pide(BICING_GBFS)
    datos = d.get('data') or {}
    # GBFS v3 cuelga los feeds de data.feeds; v2 los cuelga de data.<idioma>.feeds
    feeds = datos.get('feeds')
    if feeds is None:
        for v in datos.values():
            if isinstance(v, dict) and v.get('feeds'):
                feeds = v['feeds']
                break
    url = None
    for f in feeds or []:
        if f.get('name') in ('station_information', 'station_information.json'):
            url = f.get('url')
    if not url:
        raise RuntimeError('el GBFS de Bicing no publica station_information')
    est = pide(url).get('data', {}).get('stations') or []
    if len(est) < 300:
        raise RuntimeError(f'solo {len(est)} estaciones de Bicing: no me lo creo')
    return [(e['lat'], e['lon']) for e in est if e.get('lat') and e.get('lon')]


FUENTES = {
    'renfe':  puntos_renfe,
    'fgc':    lambda: puntos_lista('fgc-sched.json', 'stops', 2, 3),
    'metro':  puntos_metro,
    'bus':    lambda: puntos_lista('tmb-sched/stops.json'),
    'amb':    lambda: puntos_lista('amb-bus/stops.json'),
    'tram':   puntos_tram,
    'altres': lambda: puntos_lista('cat-bus/stops.json'),
    'taxi':   puntos_taxi,
    'bicing': puntos_bicing,
}

# De ámbito estatal: su botón no se esconde nunca. `altres` tira del NAP
# fuera de Catalunya, así que hay bus interurbano en toda España.
ESTATALES = ['altres']


def rejilla(puntos):
    celdas = {}
    n = 0
    for lat, lon in puntos:
        if lat is None or lon is None:
            continue
        lat = float(lat)
        lon = float(lon)
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        if lat == 0 and lon == 0:
            continue          # el punto nulo del Golfo de Guinea no es una parada
        n += 1
        y = math.floor(lat / CELDA)
        x = math.floor(lon / CELDA)
        celdas.setdefault(y, set()).add(x)
    return celdas, n


def main():
    previo = {}
    if os.path.exists(SALIDA):
        try:
            previo = carga('cobertura.json').get('modos') or {}
        except Exception:
            previo = {}

    modos = {}
    for modo, fuente in FUENTES.items():
        try:
            celdas, n = rejilla(fuente())
        except Exception as e:                      # noqa: BLE001
            if modo in previo:
                print(f'  {modo:7} FALLA ({e}) — se conserva la cobertura anterior')
                modos[modo] = previo[modo]
                continue
            raise SystemExit(f'{modo}: {e}')
        if not celdas:
            raise SystemExit(f'{modo}: ni una parada, no se escribe nada')
        modos[modo] = {str(y): sorted(xs) for y, xs in sorted(celdas.items())}
        total = sum(len(v) for v in celdas.values())
        print(f'  {modo:7} {n:6} paradas  →  {total:5} celdas')

    salida = {
        'v': 1,
        'celda': CELDA,
        'estatales': ESTATALES,
        'modos': modos,
    }
    txt = json.dumps(salida, separators=(',', ':'), sort_keys=True)
    with open(SALIDA, 'w', encoding='utf-8') as f:
        f.write(txt + '\n')
    print(f'cobertura.json: {len(txt) / 1024:.1f} KB')


if __name__ == '__main__':
    sys.exit(main())
