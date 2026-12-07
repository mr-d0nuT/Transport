# Compila la geometría de la red ferroviaria en un solo fichero.
# Se compila, no se pide en vivo, porque una vía no se mueve: lo que cambia
# cada minuto (trenes, horas, avisos) sí va por API.
#   Rodalies/regionales -> lineas.geojson del visor oficial de Renfe/Adif
#   FGC                 -> GTFS de dadesobertes.fgc.cat (shapes + trips + routes)
import json, math

def simplifica(pts, tol):
    """Douglas-Peucker en grados, con corrección de latitud."""
    if len(pts) < 3: return pts
    def dist(p, a, b):
        kx = math.cos(math.radians(p[1])) 
        ax, ay, bx, by, px, py = a[0]*kx, a[1], b[0]*kx, b[1], p[0]*kx, p[1]
        dx, dy = bx-ax, by-ay
        if dx == 0 and dy == 0: return math.hypot(px-ax, py-ay)
        t = max(0, min(1, ((px-ax)*dx + (py-ay)*dy) / (dx*dx + dy*dy)))
        return math.hypot(px-(ax+t*dx), py-(ay+t*dy))
    peor, idx = 0, 0
    for i in range(1, len(pts)-1):
        d = dist(pts[i], pts[0], pts[-1])
        if d > peor: peor, idx = d, i
    if peor > tol:
        return simplifica(pts[:idx+1], tol)[:-1] + simplifica(pts[idx:], tol)
    return [pts[0], pts[-1]]

TOL = 0.00012   # ~11 m: a zoom de calle la via sigue pegada al trazado real
salida = {}

# --- Rodalies / regionales de Catalunya -----------------------------------
d = json.load(open('lineas.json'))
for f in d['features']:
    p = f['properties']
    if p.get('IDNUCLEO') != 50: continue
    co = f['geometry']['coordinates']
    tramos = co if f['geometry']['type'] == 'MultiLineString' else [co]
    salida[p['CODIGO']] = {
        'red': 'renfe', 'color': p.get('COLOR') or '#EC0000',
        'g': [[[round(x, 5), round(y, 5)] for x, y in simplifica([tuple(c[:2]) for c in t], TOL)] for t in tramos]
    }

# --- FGC -------------------------------------------------------------------
shapes = json.load(open('fgc_shapes.json'))
trips = json.load(open('fgc_trips.json'))
rutas = json.load(open('fgc_routes.json'))['results']
color = {r['route_id']: '#' + (r.get('route_color') or 'F07D00') for r in rutas}

porShape = {}
for s in shapes:
    porShape.setdefault(s['shape_id'], []).append((s['shape_pt_sequence'], s['shape_pt_lon'], s['shape_pt_lat']))

# Por cada línea, el recorrido más largo de todos sus viajes: es el que dibuja
# la línea entera y no un servicio corto.
mejor = {}
for t in trips:
    r, sh = t.get('route_id'), t.get('shape_id')
    if not r or sh not in porShape: continue
    n = len(porShape[sh])
    if n > mejor.get(r, (0, None))[0]: mejor[r] = (n, sh)

for r, (_, sh) in mejor.items():
    pts = [(x, y) for _, x, y in sorted(porShape[sh])]
    salida[r] = {'red': 'fgc', 'color': color.get(r, '#F07D00'),
                 'g': [[[round(x, 5), round(y, 5)] for x, y in simplifica(pts, TOL)]]}

# Fuera lo que no es vía o repite trazado:
#   R50/R53/R60/R63 y RL2 van por los mismos rieles que R5/R6/RL1 (son el
#   servicio directo o el que para en todas), BusBV y BusLA son autobuses que
#   sustituyen a un tramo, no una línea de tren.
for k in ('R50', 'R53', 'R60', 'R63', 'RL2', 'BusBV', 'BusLA'):
    salida.pop(k, None)

# Negro y gris no se ven sobre un mapa oscuro: a esas líneas se les pone el
# color con el que FGC las señaliza.
ARREGLA = {'L1': '#51B848', 'MM': '#9E6B3F', 'R6': '#9B4F96', 'FV': '#0A57A3'}
for k, c in ARREGLA.items():
    if k in salida: salida[k]['color'] = c

json.dump(salida, open('rail-lines.json', 'w'), separators=(',', ':'), ensure_ascii=False)
import os
print('líneas:', len(salida), '| tamaño:', os.path.getsize('rail-lines.json')//1024, 'KB')
for k, v in sorted(salida.items()):
    print(' ', k, v['red'], v['color'], sum(len(g) for g in v['g']), 'puntos')

# --- separar las que van juntas -------------------------------------------
# Por un mismo corredor pasan varias líneas y encima del mapa se tapan unas a
# otras. A cada línea se le da aquí un carril: se mira qué líneas comparten
# trazado (misma celda de ~70 m, tres veces o más) y se colorean como un grafo,
# de modo que dos líneas que van juntas nunca caen en el mismo carril. El mapa
# las dibuja desplazadas ese carril y se leen separadas aunque vayan paralelas.
import collections
celdas = {}
for k, v in salida.items():
    c = set()
    for tramo in v['g']:
        for x, y in tramo:
            c.add((round(y / 0.0006), round(x / 0.0008)))
    celdas[k] = c

choca = collections.defaultdict(set)
claves = sorted(salida)
for i, a in enumerate(claves):
    for b in claves[i + 1:]:
        if len(celdas[a] & celdas[b]) >= 3:
            choca[a].add(b); choca[b].add(a)

# Primero las que más compañía tienen: así las de corredores cargados cogen
# carril antes y a las sueltas les sobra sitio.
orden = sorted(claves, key=lambda k: -len(choca[k]))
carril = {}
for k in orden:
    usados = {carril[o] for o in choca[k] if o in carril}
    c = 0
    while c in usados: c += 1
    carril[k] = c
for k in salida:
    salida[k]['c'] = carril[k]

json.dump(salida, open('rail-lines.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('carriles:', max(carril.values()) + 1, '| líneas por carril:',
      dict(collections.Counter(carril.values())))
