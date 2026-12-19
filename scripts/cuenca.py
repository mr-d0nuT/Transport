"""Genera cuenca.js a partir de las relaciones de bus urbano de OpenStreetMap.
© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
Ejecutar desde la raíz con python3 scripts/cuenca.py.
"""
import json
from pathlib import Path
from urllib.request import Request, urlopen


def osm(path):
    req = Request('https://api.openstreetmap.org/api/0.6/' + path,
                  headers={'User-Agent': 'Som-hi/1 (+https://github.com/mr-d0nuT/Transport)'})
    with urlopen(req, timeout=30) as data:
        return json.load(data)['elements']


def generar():
    centro = osm('map.json?bbox=-2.141,40.063,-2.131,40.073')
    rutas = [r for r in centro if r['type'] == 'relation'
             and r['tags'].get('route') == 'bus'
             and r['tags'].get('ref') in ('1', '2', '5', '6', '10')]
    ids = sorted({str(m['ref']) for r in rutas for m in r['members'] if m['type'] == 'node'})
    nodos = {n['id']: n for n in osm('nodes.json?nodes=' + ','.join(ids))}
    paradas, lineas = {}, []
    for r in sorted(rutas, key=lambda x: (int(x['tags']['ref']), x['id'])):
        secuencia = []
        for m in r['members']:
            if m['type'] != 'node' or m['role'] not in ('platform', 'stop'):
                continue
            n = nodos[m['ref']]
            nombre = n.get('tags', {}).get('name')
            if not nombre:
                continue
            if secuencia and secuencia[-1][1] == nombre:
                if m['role'] == 'stop':
                    continue
                secuencia.pop()
            secuencia.append((n['id'], nombre, n['lat'], n['lon']))
        for codigo, *datos in secuencia:
            paradas[codigo] = datos
        if len(secuencia) < 2:
            raise ValueError(r['id'])
        lineas.append([r['tags']['ref'], r['id'], [s[0] for s in secuencia]])
    if len(lineas) != 10:
        raise ValueError('Revisar las relaciones de Cuenca antes de actualizar')
    data = json.dumps(dict(paradas=paradas, lineas=lineas), ensure_ascii=False, separators=(',', ':'))
    Path('cuenca.js').write_text('// scripts/cuenca.py · © OpenStreetMap contributors · ODbL 1.0\n'
        '// https://www.openstreetmap.org/copyright\nwindow.BusCuenca = ' + data + ';\n')


if __name__ == '__main__':
    generar()
