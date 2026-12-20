"""Un AVE con una única parada catalana conserva el destino, número y tiempos."""
import io
import sys
import zipfile
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_renfemd as renfe

datos = io.BytesIO()
with zipfile.ZipFile(datos, 'w') as z:
    z.writestr('agency.txt', 'agency_id,agency_name\na,Renfe')
    z.writestr('routes.txt', 'route_id,route_short_name,route_long_name\nr,AVE,Barcelona Madrid')
    z.writestr('trips.txt', 'route_id,service_id,trip_id,trip_short_name\nr,s,t,03102')
    z.writestr('calendar_dates.txt', 'service_id,date,exception_type\ns,20261220,1')
    z.writestr('stops.txt', 'stop_id,stop_name,stop_lat,stop_lon\n71801,Sants,41.38,2.14\n'
               'x,Técnica,41.39,1.9\nz,Zaragoza,41.65,-0.91\nm,Madrid,40.4,-3.69')
    z.writestr('stop_times.txt', 'trip_id,stop_sequence,stop_id,arrival_time,departure_time,pickup_type,drop_off_type\n'
               't,1,71801,09:56:00,09:56:00,0,1\nt,2,x,10:12:00,10:12:00,1,1\n'
               't,3,z,11:41:00,11:44:00,0,0\nt,4,m,13:45:00,13:45:00,1,0')
acc = renfe.base.Acumulador()
with zipfile.ZipFile(datos) as z:
    renfe.base.compilar(z, dict(tag='RNF', operador='Renfe', bbox=renfe.BBOX,
                              recorridos_completos=renfe.recorrido_completo,
                              numero_tren=lambda t: t['trip_short_name']), acc, {date(2026, 12, 20)})
assert [s[1] for s in acc.stops] == ['Sants', 'Zaragoza', 'Madrid']
assert not renfe.recorrido_completo('R2', [(1, '71801')])
assert not renfe.recorrido_completo('AVE', [(1, 'm')])
patron, = acc.patrones
out = {'pats': [[*patron, list(acc.patrones[patron][0])]]}
renfe.completa_trenes(out, acc)
assert out['trenes'] == [['03102']]
assert out['estancias'][0][0] == (0, 3, 0)
print('Alta velocidad verificada')
