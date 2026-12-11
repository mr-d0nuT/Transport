# Relé de Som-hi!

Un Cloudflare Worker que hace las cosas que la app, al ser una web estática, no puede hacer sola:

1. **Tiempo real del bus de AMB.** La API de AMB (`/v1/stops/{parada}/realtimes`) da los próximos buses con destino y segundos hasta la llegada —el mismo dato que su app oficial—, pero tiene mal configurado el CORS: el preflight lo permite y la respuesta no lleva la cabecera, así que un navegador la bloquea. Además necesita una clave, que en una web pública quedaría a la vista de todos. El relé la guarda como **secreto** (`AMB_API_KEY`) y nunca la envía al móvil.
2. **Pasarela autenticada opcional para TMB (`/tmb/v1/…`).** Permite guardar `TMB_APP_ID` y `TMB_APP_KEY` como secretos del Worker y compartir caché en memoria (15 s en tiempo real, 30 s en el planificador y 1 h en geometría estática).
3. **Pasarela para lo que no tiene CORS**: los ficheros GTFS-RT de AMB, el open data del TRAM, la flota en vivo y los horarios de Renfe (con límite de cuerpo en `POST` y rechazo temprano `403` ante orígenes externos no autorizados).
4. **GTFS-RT del NAP decodificado (`/nap/rt/<conjunto>`)**: los 36 conjuntos del Punto de Acceso Nacional que publican tiempo real (Bilbobus, Metro Bilbao, EMT Madrid/Málaga, Lurraldebus…), bajados con el secreto `NAP_API_KEY`, decodificados con un lector protobuf propio sin dependencias y servidos como JSON compacto con caché de 20 s. Solo los conjuntos de la tabla generada `nap-rt.json`; detalle e inventario en [`docs/nap-rt.md`](../docs/nap-rt.md).

Solo acepta peticiones desde `mr-d0nut.github.io` (y `localhost` para desarrollar) y solo reenvía a los hosts que usa la app: no es un proxy abierto. Guarda en caché 15 s cada parada, así que por mucha gente que mire la misma parada AMB recibe una petición cada 15 s.

Plan gratuito de Cloudflare: 100.000 peticiones al día. Una persona con la app abierta hace unas 3 por minuto.

## Desplegarlo (5 minutos, una sola vez)

### Opción A — desde el navegador, sin instalar nada

1. Entra en [dash.cloudflare.com](https://dash.cloudflare.com) (la cuenta gratuita basta).
2. **Workers & Pages → Create → Create Worker**. Nombre: `transport-bcn-relay`. **Deploy**.
3. **Edit code**: borra lo que hay, pega el contenido de [`worker.js`](worker.js) y **Deploy**.
4. En el worker: **Settings → Variables and Secrets → Add** → tipo **Secret**, nombre `AMB_API_KEY`, valor: tu clave de la API de AMB. **Deploy**.
5. Copia la URL del worker (algo como `https://transport-bcn-relay.TU-USUARIO.workers.dev`) y ponla en `index.html`:

   ```js
   const RELAY = … return 'https://transport-bcn-relay.TU-USUARIO.workers.dev';
   ```

### Opción B — automático, desde GitHub (la recomendada)

Ya no hace falta entrar a Cloudflare a mano cada vez.
[`.github/workflows/relay.yml`](../.github/workflows/relay.yml) despliega el
worker solo: en cada push que toque `relay/**`, o cuando se lance a mano desde
la pestaña Actions. Al terminar comprueba que el worker responde `"clave": true`
y falla si no.

Para que funcione hay que darle acceso **una sola vez**:

1. Cloudflare → **My Profile → API Tokens → Create Token** → plantilla
   **Edit Cloudflare Workers**.
2. En el repo: **Settings → Secrets and variables → Actions → New repository
   secret**, nombre `CLOUDFLARE_API_TOKEN`, valor: el token.
3. Solo si tu token ve más de una cuenta, añade también
   `CLOUDFLARE_ACCOUNT_ID`.

Las claves de AMB y del NAP ya están en el repo como secretos `AMB_API_KEY`
y `NAP_API_KEY` y el workflow se las pasa al worker. **Nunca** van en el
código ni en la página: el worker las tiene como secretos suyos y la app
solo habla con el worker. La del NAP, además, solo viaja a
`nap.transportes.gob.es`: el enlace al feed del operador se pide sin ella.

### Opción C — desde tu terminal

```bash
cd relay
npx wrangler login
npx wrangler deploy
npx wrangler secret put AMB_API_KEY
```

## Comprobar que funciona

Abre en el navegador `https://…workers.dev/` → debe decir `"clave": true` y
`"nap": true`. Y `https://…workers.dev/nap/rt/1259` → los buses de Bilbobus
en JSON (o `errores`/`fuentes` diciendo qué fichero no responde).

`https://…workers.dev/amb/stops/108741/realtimes` → los próximos buses del Hospital Esperit Sant (B2, B5, B14, B24, B81, M30).

## Probar la app contra un relé sin tocar el código

En la consola del navegador, sobre la app:

```js
localStorage.setItem('busbcn_relay', 'https://…workers.dev'); location.reload();
```

`localStorage.removeItem('busbcn_relay')` lo deshace.
