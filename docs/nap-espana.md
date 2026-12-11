# España entera desde el NAP: diseño

Orden de Josep (2026-12-11): usar todos los datos disponibles del Punto de
Acceso Nacional para hacer la app lo más completa posible, sin sobrecargar el
teléfono. Lo profesional: **el mapa manda** (carga por zonas visibles) y un
**selector de región opcional** para fijar/precargar una comunidad. Nada de
pantalla obligatoria al iniciar.

## Lo que hay (auditoría 2026-12-11)

`scripts/nap_catalog.py` + workflow `nap-catalog.yml` dejan el manifiesto en
`nap-catalog.json`. Cifras del catálogo:

- 170 conjuntos, 2 obsoletos, 372 ficheros.
- 168 GTFS-ZIP activos: 211.865 paradas y 24.334 rutas sumadas **con
  solapes** (el mismo operador puede venir en el conjunto de su comunidad,
  en el nacional de su empresa y en el urbano de su ciudad; 182 de 552
  operadores aparecen en más de un conjunto).
- 86 ficheros GTFS-RT en 36 conjuntos, 67 SIRI, 30 NetEx, 18 PDF.
- 558 operadores.

Hoy la app consume un solo fichero: el GTFS completo de Catalunya
(`scripts/build_catgtfs.py`, fichero 2060).

## Principios

1. **Nunca bajar España entera al teléfono.** Ni el índice: 200.000 paradas
   en un JSON son decenas de MB y un parseo que mata un móvil modesto.
2. **La zona visible decide.** La app pide solo las celdas geográficas que
   intersectan el viewport (más un margen), igual que hoy pide el trozo de
   horarios de la parada que tocas, pero un nivel antes.
3. **Región opcional, no obligatoria.** Selector en capas/ajustes para fijar
   una comunidad autónoma: precarga sus celdas para uso offline y acota la
   búsqueda. Por defecto, «automática»: la del centro del mapa o la
   ubicación. Quien no toque nada no nota ningún paso extra.
4. **Deduplicar en CI, no en el cliente.** El teléfono recibe la red ya
   limpia; la lógica de solapes vive en el build, con tests.
5. **Lo que ya tiene fuente propia y en vivo manda.** TMB, FGC, Renfe
   Cercanías, TRAM y AMB se quedan como están; del NAP se excluyen sus
   duplicados, como ya hace `build_catgtfs.py` con Catalunya.

## Ingesta (CI semanal)

`scripts/build_nap.py` (nuevo), con `NAP_API_KEY` del repo:

1. Lee el manifiesto (`nap-catalog.json`, regenerado en la misma tirada).
2. Descarga los GTFS-ZIP activos (vía `downloadLink`, enlace temporal).
3. Descarta: conjuntos obsoletos, la versión simplificada de Catalunya
   (duplicada de la completa) y los operadores ya cubiertos con datos
   propios.
4. **Prioridad de fuente** cuando un operador/ruta viene repetido:
   urbano local > autonómico > nacional de empresa. La misma ruta se
   reconoce por operador normalizado + nombre corto + extremos; la misma
   parada por proximidad (<30 m) + nombre normalizado.
5. Compila con el troceado existente (`scripts/gtfs_shards.py`) pero
   generalizado: en vez de un `stops.json` nacional, **índice por celdas**.

### Formato publicado (`nap/`)

- `nap/celdas.json` — manifiesto ligero: versión, tamaño de celda y qué
  celdas existen (con nº de paradas y comunidades que tocan). Es lo único
  que se baja siempre; debe pesar decenas de KB.
- `nap/<celda>.json` — paradas de la celda (código global, nombre, lat,
  lon, líneas, operador, modo) en el mismo espíritu compacto que
  `cat-bus/stops.json`.
- `nap/h/<celda>.json` — horarios de la celda, formato de trozo actual
  (`lines`, `heads`, `dates`, `stops`), reutilizando el lector de la app.
- `nap/lineas.json` — recorridos para pintar la red al tocar una línea,
  troceado igual si pesa demasiado.

Celda propuesta: 0,2° × 0,2° (~20 km), subdividida si un fichero pasa de
400 KB, como ya hace `gtfs_shards.py`. En Madrid o Barcelona una celda
densa se parte; en Cuenca provincia, una celda es casi toda la red local.

## Cliente

- Al mover el mapa (con debounce y token de generación, como `paradas.js`),
  calcula las celdas del viewport + margen, pide las que falten y pinta
  solo lo visible con el tope justo por operador ya existente.
- Caché en IndexedDB con versión y poda LRU por tamaño: volver a una zona
  no re-descarga; una versión nueva del manifiesto invalida.
- Prefetch de celdas vecinas en idle, solo con conexión no medida si el
  navegador lo dice (`navigator.connection.saveData`).
- Selector de región: lista de comunidades del manifiesto; fijar una
  precarga sus celdas (con progreso y tamaño antes de bajar) y la recuerda.
  «Automática» vuelve al comportamiento por viewport.
- Buscador: sobre las celdas cargadas + la región fijada; sin prometer
  buscar en toda España sin bajarla.

## Tiempo real

36 conjuntos publican GTFS-RT y 67 SIRI. Eso no va al cliente tal cual
(protobuf, claves, CORS): va al relé.

- El worker gana rutas `/nap/rt/<conjunto>` que descargan el feed con la
  clave del NAP (secreto del worker), decodifican VehiclePositions y
  TripUpdates y devuelven JSON compacto con la misma caché
  stale-if-error y rate limit del resto del relé.
- La app pide solo los feeds cuya región intersecta el viewport, según el
  manifiesto ligero, y pinta posiciones reales con el mismo lenguaje
  visual que FGC/Renfe (GPS sólido) frente a estimados (≈ discontinuo).
- Donde no haya RT, la posición se estima desde el horario compilado,
  como hoy con AMB/TMB, y se marca estimada. Sin inventar: si no hay
  fuente, no hay icono.

## Cuenca, el caso que lo destapó (diagnóstico 2026-12-11)

Primera compilación real en CI: 109.496 paradas, 16.656 líneas, 1.388
celdas… y la celda de Cuenca (`200_-11`) con **1 parada** (Ouigo). La
parada más cercana fuera de ella estaba a 28 km. Comparando manifiesto y
compilado conjunto a conjunto:

- **Cuenca/CLM es un agujero de la fuente, no del build.** No hay conjunto
  urbano de Cuenca ni de Albacete, ni interurbano autonómico de
  Castilla-La Mancha: los únicos conjuntos monocomunidad son Unauto
  (Toledo) y AISA (Ciudad Real), compilados al 99 %. Los feeds que tocan
  Cuenca están vivos (ALSA 1.731/1.763 líneas, Samar 134/134, Empresa
  Ruiz 7/7) pero ninguno trae la ciudad; ALSA tiene 0 paradas en la
  provincia. Igual Zamora, Ceuta y Melilla: sin conjunto urbano en el NAP.
  La app lo dice en el selector de región; la fuente habrá que buscarla
  fuera del NAP (operador/ayuntamiento).
- **La deduplicación sí colapsaba líneas distintas.** La clave
  operador+corto+largo, con el nombre largo vacío, hacía colisionar el
  «1» de Zaragoza con el «1» de otra ciudad del mismo operador y todos
  los «AVE» de Renfe entre sí: Renfe MD quedó en 7 líneas vivas de 682
  (39/1.006 paradas) y el bus urbano de Zaragoza en 1 de 53 (el tranvía).
  Ahora solo se deduplica con corto+largo+extremos reales iguales.
- **El calendario borraba ciudades.** Servicios que empiezan después del
  horizonte de 10 días o feeds caducados hace meses (Segovia 2025-12,
  Santander 2026-06, Terrassa 2026-05) desaparecían enteros. Ahora se
  compilan con sus fechas reales (próximas si vienen, última si caducó
  hace <400 días) y la ficha dice «próximo servicio…» / «horario
  caducado el…». Si el feed entero caducó hace más (Ourense
  2023..2024 con centinela 9999, Baleària solo con `calendar_dates`
  pasadas pese a vigencia del manifiesto hasta 2029), compila igual con
  su fecha real más cercana como **presente caducado declarado**: el
  informe lleva `estado_calendario` y rango real, la validación avisa
  sin bloquear y nunca lo cuenta como vigente; desaparecer en silencio
  es lo único prohibido. Las fechas centinela (año ≥9000) no son
  servicio real y no se rescatan.
- **Cercanías fuera de Catalunya estaba excluido** por conjunto y por
  agencia, pero la fuente propia solo cubre Rodalies: Madrid, València o
  Sevilla se quedaban sin cercanías. Entra; en Catalunya manda la propia.
- **Validación que no deja pasar otro agujero**: `scripts/validate_nap.py`
  (en `nap.yml`) comprueba capitales de provincia, comunidades y conjunto
  a conjunto contra el manifiesto usando `nap/informe.json`. Los agujeros
  conocidos de la fuente van en lista explícita con motivo: avisan, no
  bloquean, y si se llenan pide retirar la excepción.

## Fases

1. ✅ Auditoría y manifiesto del catálogo.
2. ✅ Build `build_nap.py` + workflow `nap.yml`; primera ejecución real en
   CI verde (109.496 paradas) pero con los agujeros diagnosticados arriba,
   corregidos en la misma rama con validación por conjunto/comunidad/
   capital. Pendiente re-ejecutar en CI y leer el informe: si algún
   conjunto vigente sigue a cero (p. ej. urbano de Ourense), la validación
   lo señalará por nombre.
3. ✅ Cliente (`nap.js`): carga por celdas del viewport con caché
   IndexedDB versionada y poda, paradas con tope justo en `paradas.js`
   (la fuente propia manda donde solapa), ficha con horarios de `nap/h/`
   y avisos de servicio futuro/caducado, búsqueda acotada a celdas
   cargadas/región, y selector de región en capas con precarga y tamaño
   previo. Tests: `tests/test_nap_cliente.js`. Pendiente verificar en
   navegador real con el `nap/` recompilado.
4. Relé GTFS-RT/SIRI por conjuntos y pintado en vivo.
5. Cobertura honesta en la app: qué hay en la zona que miras y qué falta.
