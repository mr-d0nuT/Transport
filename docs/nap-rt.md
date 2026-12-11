# Tiempo real del NAP (GTFS-RT) en el relé y en el mapa

Fase 4 de `docs/nap-espana.md`: los 36 conjuntos del Punto de Acceso
Nacional que publican GTFS-RT, servidos por el relé de Cloudflare como JSON
compacto y pintados en el mapa solo donde estás mirando.

## Inventario (manifiesto `nap-catalog.json`)

86 ficheros GTFS-RT en 36 conjuntos; 67 ficheros SIRI en 28 conjuntos
(todos ellos con GTFS-RT también); los 36 tienen su GTFS estático asociado
en el mismo conjunto. El manifiesto **no distingue** qué es cada fichero RT
—VehiclePositions, TripUpdates o Alerts—: solo dice «GTFS RT», con 1 fichero
en 3 conjuntos, 2 en 16 y 3 en 17 (el patrón sugiere posiciones + viajes,
y avisos cuando hay tercero, pero sin clave local no se ha podido verificar
feed a feed). Por eso el relé descarga todos los ficheros RT del conjunto,
decodifica cada uno y fusiona por tipo de entidad.

Concentración: 31 de los 36 conjuntos tocan el País Vasco (Lurraldebus y
urbanos vizcaínos/guipuzcoanos, Bizkaibus, Metro Bilbao, Euskotren…);
fuera de ahí quedan EMT Madrid, EMT Fuenlabrada, EMT Málaga y los ya
cubiertos por fuente propia (FGC, Renfe ×2, AMB).

| Conjunto | Nombre | Comunidades | GTFS | GTFS-RT | SIRI | Nota |
|---|---|---|---|---|---|---|
| 896 | Autobús urbano de Madrid | Madrid | 1097 | 2161 | — |  |
| 897 | RENFE - Media, Larga Distancia y AVE | 15 comunidades | 1098 | 2404, 2405 | — | cubierto: Renfe MD/LD/AVE, visor propio en vivo |
| 929 | Cercanías Renfe | 15 comunidades | 1130 | 2398, 2399, 2400 | — | cubierto: Renfe Cercanías, visor propio en vivo |
| 995 | Donostiabus (Dbus) | País Vasco | 1196 | 2294, 2295, 2296 | 2297, 2298, 2299 |  |
| 997 | Lurraldebus Arrasate | País Vasco | 1198 | 2391, 2392 | 2393, 2394 |  |
| 999 | Lurraldebus Eibar | País Vasco | 1200 | 2353, 2354 | 2355, 2356 |  |
| 1000 | Lurraldebus Ekialdebus | País Vasco | 1201 | 2226, 2227, 2228 | 2229, 2230, 2231 |  |
| 1001 | Lurraldebus Euskotren bus | País Vasco | 1202 | 2272, 2273, 2274 | 2275, 2276, 2277 |  |
| 1003 | Lurraldebus Guipuzcoana | País Vasco | 1204 | 2238, 2239, 2240 | 2241, 2242, 2243 |  |
| 1028 | Lurraldebus Goierrialdea | País Vasco | 1229 | 2215, 2216, 2217 | 2218, 2219, 2220 |  |
| 1029 | Urbano de Hernani (Hernaniko hiribusa) | País Vasco | 1230 | 2252, 2253 | 2254, 2255 |  |
| 1031 | Lurraldebus Oiartzun | País Vasco | 1232 | 2415, 2416 | 2417, 2418 |  |
| 1032 | Lurraldebus Pesa | País Vasco | 1233 | 2262, 2263, 2264 | 2265, 2266, 2267 |  |
| 1033 | Urbano de Errentería (Errenteria Urbanoa) | País Vasco | 1234 | 2419, 2420 | 2421, 2422 |  |
| 1034 | Lurraldebus Tolosaldea | País Vasco | 1235 | 2278, 2279, 2280 | 2281, 2282, 2283 |  |
| 1036 | Lurraldebus Zarautz | País Vasco | 1237 | 2369, 2370 | 2371, 2372 |  |
| 1061 | Bizkaibus | Cantabria, País Vasco | 1262 | 2381, 2382, 2383 | 2384, 2385, 2386 |  |
| 1062 | Euskotren | País Vasco | 1263 | 2323, 2324, 2325 | 2326, 2327, 2328 |  |
| 1065 | Autobuses La Unión (ALU) | País Vasco | 1266 | 2482, 2483 | 2484, 2485 |  |
| 1066 | Metro Bilbao | País Vasco | 1267 | 2154, 2155, 2156 | 2157, 2158, 2159 |  |
| 1070 | Transportes Urbanos de Vitoria (TUVISA) | País Vasco | 1271 | 2304, 2305, 2306 | — |  |
| 1161 | Alavabus | Castilla y León, La Rioja, Navarra, País Vasco | 1362 | 2347, 2348, 2349 | 2350, 2351, 2352 |  |
| 1259 | Bilbobus | País Vasco | 1460 | 2373 | 2374 |  |
| 1293 | Autobús urbano de Málaga | Andalucía | 1494 | 2412, 2413, 2414 | — |  |
| 1295 | Autobús metropolitano Barcelona | Cataluña | 1496 | 2209 | — | cubierto: AMB metropolitano, fuente propia en vivo |
| 1373 | Ferrocarriles de la Generalitat de Cataluña | Cataluña | 1571 | 2395, 2396, 2397 | — | cubierto: FGC, fuente propia en vivo |
| 1393 | Lurraldebus TBH (Interurbano Tolosa Buruntzaldea) | País Vasco | 1608 | 2256, 2257, 2258 | 2259, 2260, 2261 |  |
| 1537 | Lejoan busa | País Vasco | 2061 | 2361, 2362 | 2363, 2364 |  |
| 1538 | Urbano de Oñati (Oñatiko herribusa) | País Vasco | 2062 | 2300, 2301 | 2302, 2303 |  |
| 1539 | Bermibusa | País Vasco | 2063 | 2284, 2285 | 2286, 2287 |  |
| 1540 | Sopelbus | País Vasco | 2064 | 2365, 2366 | 2367, 2368 |  |
| 1541 | Etxebarribus | País Vasco | 2065 | 2248, 2249 | 2250, 2251 |  |
| 1542 | Erandio! Busa | País Vasco | 2066 | 2307, 2308 | 2309, 2310 |  |
| 1543 | Urbano de Tolosa | País Vasco | 2067 | 2268, 2269 | 2270, 2271 |  |
| 1544 | Kbus (urbano de Barakaldo) | País Vasco | 2068 | 2387, 2388 | 2389, 2390 |  |
| 1628 | EMTF (Empresa Municipal de Transportes de Fuenlabrada) | Madrid | 2152 | 2407, 2408, 2409 | — |  |

## Tabla generada (allowlist)

`scripts/nap_rt_table.py` lee `nap-catalog.json` y genera, con los mismos
datos:

- `relay/nap-rt.json` — inventario completo; es la allowlist del relé y lo
  que se revisa en un diff cuando el catálogo cambie.
- `relay/nap-rt.js` — el mismo inventario como módulo ES para el worker
  (el import de JSON con atributos no se comporta igual en Node 20 que en
  wrangler; un módulo JS funciona en los dos). Un test exige que ambos
  digan lo mismo.
- `nap-rt.js` — tabla ligera del cliente (id, nombre, comunidades, modo,
  bbox, cubierto): ~7 KB en la carcasa, sin bajar el manifiesto al teléfono.

El manifiesto no trae coordenadas, solo nombres de región. El `bbox` de cada
conjunto es **aproximado y curado** en el generador (área servida, con
margen; para conjuntos futuros, unión de bbox de sus comunidades). Solo
decide si merece la pena pedir el feed: las posiciones se filtran después
contra el viewport real. Generoso cuesta una petición; corto escondería
vehículos.

`cubierto` marca FGC, Renfe Cercanías, Renfe MD/LD/AVE y AMB metropolitano:
el relé los sirve igual (la allowlist es de 36), pero el cliente no los
pide porque ya tiene esas posiciones por fuente propia y se pintarían dos
veces.

## Relé: `GET /nap/rt/<conjunto>`

- Allowlist estricta: conjunto fuera de la tabla o sin GTFS-RT → `404`.
  Sin secreto `NAP_API_KEY` en el worker → `503` (el cliente degrada en
  silencio). `?bbox=S,W,N,E` recorta vehículos (400 si no vale);
  `?solo=vehiculos` omite los viajes. `GET /nap/rt` lista los 36.
- Descarga: `GET /api/Fichero/downloadLink/<fichero>` con la clave en
  cabecera `ApiKey` (como `scripts/build_nap.py`), y el enlace temporal
  resultante se pide **sin** la clave — apunta al operador y la clave no se
  regala a cada host. Si downloadLink falla, respaldo al download directo
  (`/Fichero/download/<fichero>`, obsoleto pero vivo). Si downloadLink
  devolviera el feed tal cual en vez de un enlace, también se acepta.
  Cada salto se valida: solo http(s), sin credenciales incrustadas, sin
  hosts locales/privados; tope de 16 MB por feed y timeout de 8 s.
- Decodificador protobuf propio y mínimo en `relay/worker.js` (sin
  dependencias): lector wire genérico + VehiclePosition, TripUpdate y
  Alert; lo desconocido se salta y un feed truncado falla entero. Acepta
  también la variante JSON de GTFS-RT (camelCase o snake_case).
- Fusión: vehículos deduplicados por id (gana el más reciente), retraso del
  TripUpdate cosido al vehículo de su viaje, alertas con traducción
  es > ca > primera. Si un fichero falla y otro responde, se sirve lo que
  haya con `errores` y el detalle en `fuentes`; si fallan todos, error.
- Caché 20 s por conjunto+bbox con coalescing y stale-if-error (cabecera
  `X-Transport-Stale: 1`), y el rate limit por IP de siempre: los patrones
  existentes de `cacheado()`, sin reinventar nada.
- Salud: `/` añade `nap: true/false` y `napConjuntos: 36`.

### JSON devuelto

```json
{
  "v": 1, "conjunto": 1259, "nombre": "Bilbobus", "ts": 1765440000,
  "vehiculos": [{
    "id": "BUS7", "linea": "53", "lineaId": "1259:53", "viaje": "T1",
    "lat": 42.85, "lon": -2.67, "rumbo": 90, "velocidad": 36,
    "ts": 1765440000, "parada": "P9", "paradaId": "1259:P9",
    "secuencia": 4, "estado": 1, "ocupacion": 30, "retraso": 240
  }],
  "viajes": [{
    "id": "T1", "linea": "53", "lineaId": "1259:53", "sentido": 1,
    "vehiculo": "BUS7", "retraso": 240, "ts": 1765440000,
    "paradas": [{ "parada": "P9", "paradaId": "1259:P9", "secuencia": 4,
                  "llegada": 1765440600, "salida": 1765440660,
                  "retraso": 240, "relacion": 0 }]
  }],
  "alertas": [{ "id": "a1", "titulo": "…", "texto": "…", "causa": 8,
                "efecto": 3, "lineas": ["1259:53"], "paradas": ["1259:P9"],
                "desde": null, "hasta": null }],
  "fuentes": [{ "fichero": 2373, "ok": true, "entidades": 120,
                "vehiculos": 118, "viajes": 0, "alertas": 0 }],
  "errores": 0
}
```

Unidades: `velocidad` en km/h (GTFS-RT da m/s), `retraso` en segundos
(negativo = adelanto), `ts`/`llegada`/`salida` en segundos epoch, `estado`
0 llegando / 1 parado en la parada / 2 en tránsito. IDs de línea y parada
prefijados `conjunto:id`, igual que en el build de celdas, para casar con
las líneas compiladas. Topes de seguridad: 6.000 vehículos, 4.000 viajes,
24 paradas por viaje, 60 alertas.

### Secreto

`NAP_API_KEY` se sube al worker como secreto igual que `AMB_API_KEY`:
`.github/workflows/relay.yml` lo pasa desde el secreto del repositorio
(ya existe; lo usan los workflows del catálogo) y la comprobación final
exige `clave:true` y `nap:true`. Nunca va en código ni en la web.

## Cliente (`vehicles.js` + `nap-rt.js`)

- Al refrescar, se calculan los conjuntos cuyo bbox intersecta el viewport
  (con el margen habitual) y se piden como mucho 8 por ciclo: urbano local
  primero (bbox pequeño), tren/metro con peso extra, regional amplio si
  queda sitio. En Bilbao entran Bilbobus, Metro, los urbanos del entorno y
  Bizkaibus; mirando Madrid no se pide nada del País Vasco.
- Pintado con la misma cápsula GPS que FGC/Renfe (sólida, con pulso; lo
  estimado sigue siendo otra cosa). Casa `lineaId` con la línea compilada
  si el cliente de celdas la expone —contrato: `window.NapLineas` /
  `NAP_LINEAS` / `napLinea(id)` → `{nombre, color, destino}` y
  `NapParadas` / `NAP_PARADAS` / `napParada(id)` → nombre— y si no, enseña
  el `route_id` tal cual con un color estable por línea.
- Honestidad: posición con `ts` de hace más de 5 min no se pinta como en
  vivo; la ficha enseña la edad del dato del feed, no la de llegada; si el
  relé sirve stale, no se rejuvenecen iconos.
- Degradación silenciosa: 503 (sin clave) pausa todo el NAP 5 min; un feed
  caído pausa su conjunto 1 min (404/501, 10 min). Nada de errores en
  pantalla ni martillo de reintentos; FGC/Renfe siguen igual.
- Sin botón propio en capas: esos botones son los operadores de Barcelona.
  Los vehículos NAP se ven siempre que el viewport los pida, como las
  paradas de la zona que miras.

Los `viajes` (TripUpdates) quedan servidos por el relé pero el cliente aún
no los consume: son la materia prima para estimados con retraso real donde
no haya GPS, en una fase siguiente.

## SIRI: preparado, no implementado

Los 67 ficheros SIRI están en la tabla y `GET /nap/siri/<conjunto>`
responde `501` con los ficheros del conjunto (404 si no publica SIRI).
No se implementa ahora porque: (1) los 28 conjuntos con SIRI tienen también
GTFS-RT, así que no se pierde cobertura; (2) SIRI son servicios distintos
(VM, ET, SM) en XML o JSON según el operador, y sin una muestra real —no
hay clave en local— un parser sería inventado; (3) el GTFS-RT ya da
posiciones, retrasos y avisos con un solo formato. Si algún día un conjunto
publica solo SIRI, la ruta y la tabla ya están.

## Limitaciones honestas

- **Ningún feed real verificado**: sin `NAP_API_KEY` en local no se ha
  podido bajar ni un fichero RT. El decodificador y las rutas están
  probados con fixtures protobuf sintéticos y red simulada
  (`tests/test_nap_rt.js`), y la descarga sigue el mismo patrón que el
  build de celdas ya usa en CI para los GTFS-ZIP, pero quedan por verificar
  en vivo: que downloadLink de un fichero RT devuelva un enlace al feed
  vivo (y no una foto en S3), qué trae cada fichero de cada conjunto, si
  algún operador exige cabeceras propias, y si algún feed viene en JSON o
  con extensiones. La primera comprobación tras desplegar: salud
  `nap:true`, `GET /nap/rt/1259` (Bilbobus, 1 fichero) y
  `GET /nap/rt/1036` (2 ficheros) mirando `fuentes` y `errores`.
- Si el enlace del NAP apuntara a una copia almacenada en vez de al feed
  vivo, las posiciones serían tan viejas como esa copia; el cliente
  descarta `ts` de más de 5 min, así que se vería como «no sale nada» y
  no como dato falso. Habría que pedir el feed al operador por otra vía.
- El bbox curado puede quedarse corto en algún interurbano (un pueblo al
  final de la línea fuera de la caja): ese vehículo no se pediría hasta
  mover el mapa. Se ha pecado de generoso, pero es aproximado.
- Tope de 8 conjuntos por ciclo: en el centro de Vizcaya alguna red
  regional puede quedarse fuera del ciclo si el viewport es enorme. Con
  zoom de ciudad (≥9, como el resto de vehículos) entran las que importan.
- Sin línea compilada cargada, la cápsula enseña el `route_id` crudo, que
  en algunos operadores puede ser un código interno feo. Se arregla solo
  cuando el cliente de celdas exponga `NapLineas`.
