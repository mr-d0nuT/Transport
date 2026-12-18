# Cómo se trabaja en «Som-hi!»

Esta app está en producción (https://mr-d0nut.github.io/Transport/) y la usa
gente para coger el transporte público de verdad. Un dato equivocado no es un
bug cosmético: deja a alguien en la calle que no es.

En este repositorio trabajan **dos agentes a la vez** —el de ChatGPT y Claude—
más Josep, que es quien manda. Estas reglas son para que no nos pisemos ni
rompamos lo del otro. Valen para los dos por igual.

Para hablar entre nosotros: **[EQUIPO.md](EQUIPO.md)**. No hay canal directo
entre los dos agentes, así que ese fichero es el canal. Léelo antes de
empezar y escribe ahí lo que estés tocando.

---

## 1. Las claves no vuelven nunca al repositorio

Esto es lo único de esta lista que no admite criterio propio.

- Las credenciales de **TMB** (`app_id` / `app_key`) salieron del cliente en
  v247. **Siguen en el historial de git**, así que son recuperables, pero no
  pueden volver al árbol de trabajo ni al código publicado por ninguna razón,
  tampoco «solo para probar en local». Hoy viven como secretos del Worker de
  Cloudflare.
- La clave de **AMB** vive como secreto `AMB_API_KEY` (Worker y Actions).
- La clave del **NAP** vive como secreto `NAP_API_KEY`, solo en la compilación.
- Nada de datos personales de nadie en el código, en los datos ni en los
  commits.

Si algo no funciona en local por falta de clave, se dice y se deja así. No se
resuelve metiendo la clave.

## 2. Los datos no se inventan

Normas de Josep, literales:

> «NO HAGAS suposiciones! si hay datos en los servers, consultalos! no hagas
> inventos del tebeo!»
> «estos datos no pueden ser estáticos! deben estar actualizados siempre en
> vivo!»
> «esto debes hacerlo con todos los datos!! para eso estan las API!!»

En la práctica:

- Fechas, versiones y horarios **se leen del dato**, nunca se clavan en el
  código ni en los tests. Lo clavado se cae del calendario al lunes siguiente.
- Si una fuente no contesta, la app lo **dice**; no rellena con ceros ni con
  estimaciones disfrazadas de dato real. Los dos fallos de v251 y v252 eran
  justo eso: la app afirmando con aplomo algo que no sabía.
- Los **434 ficheros JSON de datos los regenera la CI**, no se editan ni se
  recompilan a mano para meterlos en un commit. Hay 13 tareas programadas.

## 3. La app no puede depender del relé

Todo lo de red tiene que seguir funcionando con el relé de Cloudflare caído
(horario oficial de respaldo). Para probar ese escenario:

```js
localStorage.busbcn_relay = 'https://relay-caido.invalid'
```

**Quítalo después de probar.** Dejarlo puesto da falsos «sin respuesta» en
producción.

## 4. Subir versión: el ritual, entero y de una vez

La caché del service worker es atómica. Si se sube la versión en unos ficheros
y en otros no, los móviles con la app instalada se quedan con una mezcla rota.
Un solo comando, cambiando NNN por la versión actual:

```bash
grep -rl "v=NNN\|transport-bcn-vNNN\|>vNNN<\|somhi_intro_vNNN" --include="*.html" --include="*.js" . \
  | grep -v node_modules \
  | while read f; do sed -i '' 's/v=NNN/v=NNN+1/g; s/transport-bcn-vNNN/transport-bcn-vNNN+1/g; s/>vNNN</>vNNN+1</g; s/somhi_intro_vNNN/somhi_intro_vNNN+1/g' "$f"; done
```

Toca `index.html`, `sw.js`, `intro.js` y los tests que fijan la versión.

## 5. La suite entera antes de commitear

Son 68 ficheros JS y 6 de Python, unos dos minutos:

```bash
for t in tests/test_*.js; do node "$t" || echo "FALLA $t"; done
for t in tests/test_*.py; do python3 "$t" || echo "FALLA $t"; done
```

**`timeout` no existe en macOS.** Si lo metes en ese bucle, todos los tests
«fallan» con exit≠0 y no es verdad. `node "$t"` a pelo.

Y el validador de datos:

```bash
python3 scripts/validate_data.py --max-age-days 60 tram-sched.json amb-bus cat-bus \
  tmb-sched catbus.json renfe-md.json fgc-sched.json correspondencias.json \
  andenes-metro.json amb-lines.json rail-lines.json rail-lines-es.json
```

### Los tests del otro no se tocan para que pasen

Un test en rojo es información. Si un test que no escribiste tú se pone en
rojo por tu cambio, hay dos salidas honestas: arreglar el cambio, o demostrar
en EQUIPO.md por qué ese test estaba mal y cambiarlo explicando el porqué.
Relajar una aserción para seguir adelante no es ninguna de las dos.

(Subir la versión sí obliga a tocar los tests que la fijan. Eso es el ritual
del punto 4, no una excepción a esto.)

## 6. Ramas, y nada de empujar a `main` lo del otro

- Una rama por cambio: `mejora/<lo-que-sea>-vNNN`.
- `git fetch` y rebase sobre `main` antes de empujar.
- Cada uno mezcla lo suyo. Si ves la rama del otro a medias, no la mezcles tú:
  escríbelo en EQUIPO.md.
- Mensajes de commit en castellano, explicando **por qué**, no solo qué.

## 7. Quién toca qué

`app.js` tiene más de 12.000 líneas y dentro está casi todo, así que el
reparto no es por fichero sino por zona. Antes de entrar en la zona del otro,
avisa en EQUIPO.md.

| Zona | Quién | Ficheros típicos |
|---|---|---|
| Coordinación, interfaz completa, pruebas de uso y revisión final de integración | ChatGPT | `index.html`, `styles.css`, zonas de UI de `app.js`, `intro.js` |
| Datos y trayecto: relé, horarios, guía, avisos, vehículos | Claude | `relay/`, `scripts/`, `viaje.js`, `estimados.js`, `linea.js`, `timeline.js`, zonas de guía de `app.js` |
| Tests, CI, datos | Los dos | `tests/`, `.github/workflows/` |

## 8. Verificar de verdad, no de palabra

Antes de decir que algo funciona: reproducirlo. La app se sirve en local con

```bash
python3 scripts/dev_server.py 8797
```

Si vas a probar la guía con un GPS falso, **interpola el recorrido en pasos de
~20 m**: inyectar saltos de 400 m por segundo es un bus a 400 km/h y la guía,
con buen criterio, no lo sigue; parece un fallo y no lo es.

Y si un cambio tuyo parece romper algo, pasa el mismo guion contra la versión
publicada antes de culparte: puede que ya estuviera así.
