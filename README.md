# 🚍 Som-hi! Amb transport públic

**App web para consultar en tiempo real los próximos buses, metros, trams y trenes de la parada más cercana a tu ubicación en Barcelona y su área.**

### 👉 [mr-d0nut.github.io/Transport](https://mr-d0nut.github.io/Transport/)

Se abre en el navegador, detecta tu posición y muestra al instante qué llega y en cuántos minutos. Instalable como app (PWA) en móvil y escritorio.

---

## Qué hace

- **Línea de tiempo de llegadas.** Los próximos minutos dibujados: cada salida en su sitio, y la franja rayada de lo que tardas en llegar a la parada, para ver de un golpe cuáles no coges.
- **Cinta del viaje a escala.** Cada ruta se dibuja proporcional al tiempo, con las caminatas y las esperas marcadas: se ve la forma del trayecto sin leer un número.
- **Metro en vivo.** La línea entera dibujada con **los trenes moviéndose por ella**, reconstruidos cruzando las llegadas en tiempo real de cada estación con los tiempos entre paradas del horario oficial. Nadie publica dónde están los trenes: se deducen.
- **Sal a las 8:02.** Guarda también el trabajo (mantén pulsado el 🏠) y, cuando estés en casa o en la oficina, una sola línea te dice a qué hora salir, por dónde vas y a qué hora llegas, con el retraso real de cada tramo.
- **Vuelta a casa.** Un botón 🏠 junto a las pestañas: un toque te da la ruta a casa y mantenerlo pulsado la cambia. De noche, la app te dice hasta cuándo puedes quedarte: la última salida que te lleva a casa **sin NitBus**, con cuenta atrás en vivo. Si el metro ya ha cerrado, te dice la ruta nocturna y a qué hora vuelve a haber metro.
- **Funciona sin cobertura.** Los horarios oficiales de TMB van compilados en la app: bajo tierra, con las APIs caídas o en la L9 y la L10 —que no dan tiempo real— sigue diciendo a qué hora pasa el siguiente.
- **Paradas cercanas por GPS, sin tocar nada.** Al abrirla (y al volver a ella si te has movido) busca tu ubicación —una persona dentro del círculo azul—, marca en el mapa todas las paradas de alrededor y abre las llegadas de la más cercana con servicio, enmarcadas como «Parada seleccionada».
- **Un solo buscador.** «Parada o destino…»: un número es el código del poste de una parada; lo demás, un destino. Junto a él, el botón 🏠.
- **Llegadas en tiempo real**, refrescadas cada 20 segundos:
  - 🚌 **Bus TMB** (iBus)
  - 🚇 **Metro TMB** (iMetro)
  - 🚊 **TRAM** (T1–T6), y cuando el directo no llega, su horario oficial del día —compilado cada madrugada desde la API de AMB, que sabe de obras y servicios especiales—; si una parada está cortada, lo dice
  - 🚆 **Rodalies y Media Distancia de Renfe**, con el horario oficial de Renfe de toda Catalunya: el directo de Renfe no lo puede leer ninguna web (no manda CORS y su CDN bloquea los servidores en la nube), así que la estación nunca se queda en blanco
  - 🚞 **FGC**, tren a tren: su GTFS-RT dice la hora prevista de cada viaje y su vía, y el posicionamiento, lo lleno que viene cada coche. El horario oficial va compilado (`fgc-sched.json`), así que las rutas usan el viaje entero y no salen trenes fantasma
  - 🚏 **Bus metropolitano de AMB** (B, L, M, SB, EP… 138 líneas que TMB no conoce) y 🌙 **NitBus** (N0-N28), **en tiempo real** con la API oficial de AMB a través del [relé](relay/README.md) —el mismo dato que su app, con destino y minutos—, más las alteraciones del servicio (desvíos, obras) en cada línea. Sin relé, tira del GTFS-RT público y, si tampoco llega, del horario oficial compilado
  - 🚍 **Todo el bus de Catalunya** (197 operadores y más de 30.000 paradas del NAP, más el interurbano de la Generalitat en `catbus.json`, con horarios GTFS precompilados y troceados por zonas en `cat-bus/`)
- **¿Cabeza o cola?** En cada tramo de metro te dice en qué parte del tren colocarte para bajar justo delante del transbordo o de la salida que te toca — y te nombra la salida ("al bajar en Espanya, la salida Exposició / Gran Via queda por ahí"). Sale de la geometría de los andenes, los accesos y las escaleras de OpenStreetMap, cruzada con el sentido de la marcha.
- **El último kilómetro, en transporte.** Si una ruta acaba con más de 450 m a pie, la app busca el bus o el metro que te acerca desde donde bajas y, si lo hay, ya no te propone ir andando: de Passeig de Gràcia a Diagonal 335, el L4 hasta Verdaguer o el H10, el 47 y el 39 desde Roger de Llúria. En trayectos cortos por la ciudad compone también esos saltos directos de una sola línea, que el planner oficial ignora. Nada es inventado: el recorrido y los minutos entre paradas salen del GTFS de TMB, la hora de paso del horario oficial y, si pasa en menos de media hora, del tiempo real de iBus/iMetro; sin datos, la opción no se enseña. Si la línea que te acerca es la misma en la que ya ibas, te dice que sigas en ella.
- **Sin escaleras.** Un interruptor en el menú de la cabecera: la app evita las estaciones sin ascensor (TMB publica la accesibilidad y los accesos de las 165 estaciones, y se consultan en vivo), avisa si el ascensor está averiado hoy, dice por qué acceso entrar («Ascensor: acceso Lisboa») y calcula las caminatas rodeando los escalones.
- **A tu paso.** La app mide con el GPS a qué velocidad andas en tus trayectos y calcula con eso todas las caminatas y los avisos de «no llegas» (el paso de manual, 4,5 km/h, no vale para todo el mundo). Se ve y se puede olvidar desde el menú.
- **Hasta la puerta.** Si el destino es un edificio o un recinto, la ruta lleva a su entrada real según OpenStreetMap, no al centro del polígono: en el Hospital de Sant Pau son 500 m de diferencia.
- **Caminatas medidas por la calle.** Cada tramo a pie de las rutas compuestas se mide con el enrutador a pie de OpenStreetMap (Valhalla de FOSSGIS, una sola petición por búsqueda) y las horas de la ruta se rehacen con esa medida: de Passeig de Gràcia a Diagonal 335 son 993 m, no los 749 m de la línea recta. Si el servidor no contesta, la caminata sale marcada con «≈».
- **Lo que hoy no funciona.** La app lee los avisos oficiales de TMB, parada a parada y estación a estación: si una parada está anulada (obras, fiesta mayor, manifestación) sale apagada en el mapa, la ficha lo dice con un botón a la parada alternativa oficial, sus horarios dejan de mostrarse y ninguna ruta te manda allí. Igual con los enlaces de metro cerrados entre líneas, y los accesos, ascensores y escaleras fuera de servicio.
- **Si tu bus no va a llegar, te lo dice.** Yendo en el bus, la app mira lo que TMB prevé en tu parada de bajada: si allí espera otras líneas pero de la tuya ninguna, es que el tuyo va desviado (obras, una manifestación) y sale el aviso con el botón de recalcular. Solo lo dice si la parada habla de otras líneas, si bajas en menos de 25 minutos y si se repite en dos comprobaciones: no se deduce nada de un silencio.
- **Tus paradas, avisadas al abrir.** Si hoy no hay servicio en una parada de tus favoritas o de las que más usas, una línea arriba lo dice con las líneas afectadas y un botón para verla, en vez de enterarte cuando ya estás plantado allí. En el mapa esas paradas salen apagadas, y ahora también las del bus metropolitano.
- **Marquesina o poste.** La ficha dice si en esa parada se espera sentado y a cubierto o de pie: TMB lo publica abierto y AMB solo con clave, así que las 6.190 paradas metropolitanas llegan por el relé.
- **Y lo mismo en el bus metropolitano.** Los avisos de AMB traen las paradas afectadas y, en el texto oficial, el código de las alternativas: la ficha dice qué líneas se quedan sin esa parada, ofrece la alternativa más cercana con su nombre y a cuántos metros está (aunque sea de TMB: el aviso la escribe con ceros delante) y enlaza al plano del desvío. Hoy son 86 avisos activos sobre 221 paradas. El texto llega traducido gracias a la clave de AMB en el relé; sin relé se ve en catalán, que es como lo publica el feed abierto.
- **El itinerario accesible de verdad.** Con «Sin escaleras» puesto, cada tramo de FGC muestra su itinerario oficial de accesibilidad: por qué acceso entrar, en qué coche subir —«sube en el último coche», que en Valldoreix es lo que te deja frente al ascensor— y por dónde salir. Son las 2.762 combinaciones origen-destino que publica FGC, consultadas en vivo.
- **Tu tren de FGC avisa.** Sus alertas no van por línea sino por tren: «enlace en autobús con destino Igualada» (ese tren no llega en tren) o «los tres primeros coches» (el tren se parte). Salen en la tarjeta de esa salida concreta y en el detalle de la ruta, emparejadas por el identificador del viaje.
- **Un tren, una tarjeta.** Renfe publica el mismo tren en el horario de Rodalies y en el de Media Distancia (a veces dos veces): la app lo enseña una sola vez y con el nombre de las pantallas de la estación (R16, no REG.EXP.).
- **Sin caminatas absurdas.** Ninguna ruta con un tramo a pie de más de 12 minutos: si todas lo tienen, la app avisa y solo las enseña si dices que sí. El listón se mide sobre la ruta más rápida y nunca castiga una caminata que ninguna alternativa evita (la estación queda a 1,3 km y punto).
- **Las dos redes de FGC.** Para ir a la línea Llobregat-Anoia (Santa Coloma de Cervelló, Sant Boi, Martorell, Igualada, Manresa) desde el centro, la app busca la estación que de verdad enlaza —Pl. Espanya— aunque las más cercanas sean las del Vallès.
- **Correspondencias en cada parada.** Al desplegar el recorrido de una línea, cada parada muestra a la derecha con qué otras líneas enlaza ahí (metro, tram, Rodalies, FGC y bus), con sus colores oficiales. Pulsando el "+N" se despliegan las que faltan, y pulsando una línea se abre su recorrido entero.
- **Cuenta atrás y retrasos.** Cada tramo de la ruta dice cuánto falta para que salga ("sale en 6 min", actualizado solo) y, cuando la parada tiene tiempo real, si va con retraso, en hora o adelantado.
- **Margen de transbordo.** Cada enlace muestra los minutos que quedan entre bajarte del anterior y salir el siguiente, en ámbar si va justo.
- **Planificador de trayectos.** Escribe un destino (buscador sobre toda Cataluña vía Photon/OSM) y propone rutas combinando bus, metro, tram, tren, FGC y tramos a pie, ordenadas por hora de llegada pero con cada metro a pie por encima de 400 m pesando: la primera tarjeta dice si es la que llega antes o la que menos te hace andar. Las rutas aparecen en cuanto hay alguna («Buscando más opciones…») y la lista se completa sola cuando contesta el planner de TMB, que tarda de 3 a 5 s; las respuestas del planner se reutilizan durante un minuto. Todo va enmarcado como «Destino seleccionado», y solo hay una tarjeta desplegada a la vez. Cada ruta se dibuja sobre el mapa con el recorrido real, no en línea recta.
- **Te aviso yo.** En el bus o el metro, el panel dice cuántas paradas quedan y, en la penúltima, avisa con vibración y voz: «la próxima es la tuya, pulsa el timbre». Mientras caminas a la parada, la cuenta atrás de tu vehículo en directo; si te plantas en la parada del sentido contrario, te lo dice. La pantalla no se apaga durante el trayecto.
- **Modo navegación.** Sigue el trayecto en vivo con el GPS, avisa del siguiente paso y de la bajada, y permite replanificar sin salir de la ruta. El panel del viaje va arriba, pegado a la cabecera y siempre a mano, con el mapa justo debajo.
- **Botón rojo "Alternativa".** En pleno viaje busca rutas más rápidas bajándote no solo en la próxima parada sino en los **intercambiadores que quedan por el camino** —en un regional de Altafulla a Pg. de Gràcia, bajarse en Sants y coger el metro—, con la hora exacta de paso por cada parada y el retraso que lleve tu tren. Solo propone lo que ahorra de verdad (2 min o más) y un toque cambia la ruta.
- **Modo túnel.** Bajo tierra no hay GPS, así que el trayecto sigue por tu propio vehículo: al subir se apunta cuál es (el tren por su número de servicio, el bus por su identificador, el de FGC por su viaje) y se le pregunta a la parada de bajada a qué hora llega. El panel sigue avanzando.
- **Comparte tu llegada.** Un enlace que sigue a tu vehículo: quien lo abre ve a qué hora llegas, actualizado solo. Sin servidor: el enlace lleva el identificador del vehículo y la parada.
- **Modo realidad aumentada.** Con la cámara y la brújula del móvil, superpone las paradas cercanas sobre lo que estás viendo, con sus próximas salidas.
- **Los botones de operador que sirven ahí**: el raíl de la izquierda enseña solo los que llegan a lo que estás mirando. En Lleida no sale Bicing, por Girona no sale el Tram y en Mataró no sale el bus de TMB, porque esos operadores no pasan por ahí. Sale de las paradas reales compiladas (`cobertura.json`), no de cajas a ojo, y esconder un botón nunca apaga su capa.
- **Favoritos**, guardados en el navegador (`localStorage`), sin cuenta ni servidor.
- **Compartir parada** con enlace directo: `#p=bus:<código>`, `#p=metro:<id>`, `#p=tram:<ida>:<vuelta>`, `#p=train:<código>`, `#p=fgc:<código>`, `#p=hbus:<código>`.
- **Catalán, castellano e inglés**, con selector de banderas en la cabecera: cambia la interfaz al vuelo, sin recargar. Los nombres de paradas y estaciones se quedan como los publica cada operador.
- **Tema claro/oscuro** automático y funcionamiento offline de la interfaz gracias al service worker (los datos en tiempo real nunca se cachean).

## Cómo funciona

Es una **app web estática sin paso de build ni dependencias que instalar**, servida directamente desde GitHub Pages y organizada en módulos ligeros junto con horarios GTFS precompilados y un relé en Cloudflare Workers:

| Archivo / Carpeta | Para qué sirve |
|---|---|
| `index.html` + `styles.css` | Carcasa HTML, hoja inferior, panel de navegación, overlay AR y sistema de diseño claro/oscuro |
| `app.js` | Núcleo de la app: i18n (`ca`/`es`/`en`), llegadas multimodales, avisos, lector Protobuf GTFS-RT, planificador, modo navegación/túnel y AR |
| `network.js` + `capas.js` | Plano esquemático sobre MapLibre GL (OpenFreeMap), carriles paralelos sin pliegues y selector de capas/líneas |
| `paradas.js` + `logos.js` | Paradas por nivel de zoom, bocas de metro a pie de calle, deduplicación entre redes y marcas oficiales |
| `vehicles.js` + `estimados.js` | Trenes con GPS real (FGC y Renfe) y buses/metros interpolados sobre la vía a partir de tiempos de paso |
| `bottom_sheet.js` + `encuadre.js` + `timeline.js` | Hoja inferior con físicas táctiles, encuadre dinámico de fichas y línea de tiempo con *pinch-to-zoom* |
| `db.js` + `sw.js` + `manifest.webmanifest` | Caché en IndexedDB para índices grandes, Service Worker offline (sin cachear APIs en vivo) e instalación PWA |
| `relay/` | Relé en Cloudflare Workers: tiempo real y avisos de AMB (`AMB_API_KEY`), pasarela opcional de TMB, flota de Renfe y pasarela CORS con observabilidad activa. [Cómo desplegarlo](relay/README.md) |
| `cat-bus/` + `catbus.json` | Red completa de bus de Catalunya del NAP (197 operadores, troceada por zonas) e índice interurbano/urbano para rutas |
| `amb-bus/` + `amb-lines.json` | Horarios troceados y trazados del bus metropolitano de AMB y NitBus |
| `tmb-sched/` | Horarios troceados de metro y bus de TMB para uso sin cobertura y líneas L9/L10 |
| `fgc-sched.json` + `renfe-md.json` + `rail-lines.json` | Horarios compilados de FGC y Renfe (Rodalies + Media Distancia) y geometría ferroviaria por carriles |
| `rail-lines-es.json` | Trazado de Cercanías de los 14 núcleos del resto de España, con su color oficial; se baja solo al mirar fuera de Catalunya |
| `tram-sched.json` | Horario del TRAM del día compilado cada madrugada desde la API de AMB (`todayService`) |
| `cobertura.json` | Dónde tiene paradas de verdad cada operador, en rejilla de 0,02°: el raíl de la izquierda solo enseña los botones que sirven donde estás mirando |
| `correspondencias.json` + `andenes-metro.json` | Enlaces entre líneas por parada y geometría de andenes/accesos de OpenStreetMap (cálculo de vagón óptimo) |
| `scripts/` + `.github/workflows/` | Compiladores GTFS/Overpass (`gtfs_shards.py`, `build_*.py`) y flujos automáticos diarios/semanales con validación antes de publicar |

### Datos y servicios usados

- [API de TMB](https://developer.tmb.cat/) — bus (`iTransit`/`iBus`), metro (`iMetro`), paradas, accesos y planificador
- [Open Data TRAM](https://opendata.tram.cat/) y horario diario vía API de AMB
- API y GTFS/GTFS-RT de [AMB](https://www.amb.cat/es/web/area-metropolitana/dades-obertes) — bus metropolitano y NitBus
- Flota en tiempo real y horarios de Rodalies / Media Distancia de [Renfe](https://horarios.renfe.com/)
- [Dades obertes FGC](https://dadesobertes.fgc.cat/) — posicionamiento GPS, ocupación por coche, itinerarios accesibles y GTFS
- Punto de Acceso Nacional de Transporte ([NAP](https://nap.transportes.gob.es/)) y [Generalitat de Catalunya](https://analisi.transparenciacatalunya.cat/) — red completa de autobuses de Catalunya
- [OpenStreetMap](https://www.openstreetmap.org/copyright) vía Overpass, rutas a pie con Valhalla ([FOSSGIS](https://valhalla.openstreetmap.de/)), geocodificación con [Photon](https://photon.komoot.io/) y mapas vectoriales con [Leaflet](https://leafletjs.com/), [MapLibre GL](https://maplibre.org/) y [OpenFreeMap](https://openfreemap.org/)

Las fuentes sin cabeceras CORS (AMB, Renfe, TRAM) pasan primero por el relé propio en Cloudflare Workers (`relay/`) y, si no está disponible, usan proxies públicos en carrera con respaldo automático a los horarios compilados.

## Uso en local

No hace falta compilar nada, solo servir la carpeta por HTTP (la geolocalización y el service worker no funcionan con `file://`):

```bash
python3 scripts/dev_server.py
```

Y abrir `http://localhost:8797`. Usa este y no `python3 -m http.server`: los
datos del NAP (`nap/`, 246 MB) no están en git —viven en la Release
`nap-data` y los monta el despliegue—, así que con un servidor normal media
España sale sin transporte. Este reenvía lo que falte de `/nap/` al sitio
publicado, y además no cachea nada. Para la cámara del modo AR hace falta HTTPS o `localhost`.

Para comprobar la sintaxis de todos los módulos y el relé:

```bash
node tests/test_syntax.js
```

Y la suite entera (los mismos 57 ficheros que ejecuta CI, unos dos
minutos; no uses `timeout`, que en macOS no existe y los da por fallidos):

```bash
for t in tests/test_*.js; do node "$t" || echo "FALLA $t"; done
```

Para regenerar a mano los datos precompilados:

```bash
python3 scripts/build_railes.py
python3 scripts/build_ambbus.py
python3 scripts/build_tmb.py
python3 scripts/build_catbus.py
NAP_API_KEY=... PYTHONPATH=scripts python3 scripts/build_catgtfs.py
AMB_API_KEY=... python3 scripts/build_tram.py
python3 scripts/build_corresp.py
python3 scripts/build_andenes.py
```

## Cómo se calcula el vagón

No hay ninguna fuente que publique "el vagón óptimo": se deduce de la geometría.
De OpenStreetMap salen el contorno de cada andén, sus accesos a la calle y sus
escaleras; del itinerario, el sentido en el que llega el tren (la parada anterior
manda). Proyectando el sitio al que vas —el andén de la línea del transbordo, o
el acceso más cercano a tu destino— sobre el eje del andén, sale si te conviene
cabeza, centro o cola. Cuando el tren entra casi perpendicular al andén o faltan
datos de esa estación, la app no dice nada en vez de arriesgarse.

Es una estimación a partir de datos abiertos, no un plano oficial de TMB: acierta
el extremo, no el número exacto de vagón. Los detalles están en
[docs/superpowers/specs](docs/superpowers/specs/2026-08-22-vagon-optimo-y-margen-de-transbordo.md).

## Aviso

Proyecto personal, sin relación oficial con TMB, TRAM, Renfe, FGC ni Hispano Igualadina. Los horarios en tiempo real son los que publican esos servicios; úsalos como orientación.

### Límites del indicador de comunidad

`assets/ccaa-limites.json`: **Obra derivada de BDLJE CC-BY 4.0 ign.es**,
a partir de [es-atlas 0.6.0](https://github.com/martgnz/es-atlas).
Conserva los polígonos de las 17 comunidades y las dos ciudades autónomas,
con las coordenadas WGS84 redondeadas a 4 decimales. El indicador utiliza
el polígono del centro visible o del destino elegido; no usa estos límites
para calcular rutas ni para filtrar los ficheros de transporte.
