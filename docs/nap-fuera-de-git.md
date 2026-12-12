# NAP fuera de git, gratis y sin método de pago (v196)

Orden de Josep (2026-12-12): que funcione gratis siempre, sin problemas y
sin poner método de pago (Cloudflare R2 lo exigía aunque el uso entrara
en el nivel gratuito: descartado).

## La opción elegida

**GitHub Pages por Actions + asset versionado en una GitHub Release.**

- `nap.yml` (semanal) compila y valida igual que antes —umbrales
  intactos, `validate_nap.py` manda— y, solo si valida, empaqueta
  `nap/` + catálogo con `scripts/nap_release.py` (tar.gz determinista,
  SHA-256) y lo sube a la Release **`nap-data`** como asset inmutable
  `nap-data-<versión>-<hash8>.tar.gz` con su manifiesto `.json` y el
  puntero `nap-data-current.json`. Se conservan las **4 últimas
  versiones**; también queda artefacto de Actions de respaldo (90 días).
  Ya no hay commit de `nap/` ni del catálogo a `main`: el historial deja
  de engordar cada semana.
- `pages.yml` (push a `main`, manual, y disparado por `nap.yml` tras
  publicar datos) descarga el puntero y el asset, **verifica SHA-256,
  tamaño, nº de ficheros y versión** contra el manifiesto, desempaqueta
  `nap/` en `_site/` junto al resto del repo, comprueba paradas/líneas/
  celdas y tamaño total (<950 MB; límite de Pages: sitio ≤1 GB) y
  despliega con `upload-pages-artifact` + `deploy-pages`.
- La app no cambia de origen: sigue pidiendo `./nap/celdas.json` y solo
  las celdas del viewport, con la misma caché IndexedDB versionada.

Por qué es la más fiable de las gratuitas: sin terceros (nada de CDN
ajeno ni rama de datos servida por raw/jsDelivr), sin caducidad (los
assets de Release no expiran como los artefactos de Actions, 90 días),
sin credenciales nuevas (el `GITHUB_TOKEN` del workflow basta) y con
rollback trivial. En repo público, Actions y Pages son gratuitos; los
límites a vigilar son los de Pages: sitio ≤1 GB (hoy ~286 MB) y ancho
de banda blando de 100 GB/mes. «Gratis siempre» es eso: mientras GitHub
mantenga esas condiciones para repos públicos y no superemos los
límites; ningún servicio promete eternidad por escrito.

## Transición (pasos exactos, en este orden)

1. **Cambiar la fuente de Pages**: repo → **Settings → Pages** →
   *Build and deployment* → *Source*: **GitHub Actions**. (Hasta este
   cambio, `pages.yml` no puede desplegar; la web sigue sirviéndose
   desde la rama como hasta ahora, sin tocar nada.)
2. **Mergear v196 a `main`** (incluye `pages.yml`, `nap.yml` nuevo y
   v196 de la app; `nap/` sigue en el repo). El push dispara
   `pages.yml`: como aún no existe la Release, publica el `nap/` del
   repo con aviso en el log —fallback de transición— y la web queda
   igual que antes, ya servida por Actions. Verificar en el navegador
   que carga, que hay vehículos y que una parada NAP (Cuenca/Zaragoza/
   Madrid/Bilbao) abre su ficha.
3. **Ejecutar `nap.yml` a mano** (*Actions → Actualiza España entera
   desde el NAP → Run workflow*). Crea la Release `nap-data`, sube el
   asset verificado y dispara `pages.yml`, que ya descarga de la
   Release. Verificar: Release con asset + `nap-data-current.json`,
   despliegue verde y la web con las mismas paradas (la versión del
   manifiesto `nap/celdas.json` debe ser la nueva).
4. **Retirar `nap/` y el catálogo del repo** (solo tras el paso 3
   verificado): `git rm -r --cached nap nap-catalog.json
   nap-catalog-summary.json` y commit. `.gitignore` ya los cubre
   (`/nap/`, `/nap-catalog*.json`), así que el build local no los
   resucita. El siguiente push republica desde la Release: verificar
   otra vez la web. El historial pasado no se reescribe (eso sería
   `git filter-repo`, otra decisión: rompe clones y forks).

Si el paso 3 falla, no se hace el 4: la web sigue con el `nap/` del
repo y nada se ha roto.

## Rollback

- **Datos malos**: en la Release `nap-data`, sustituir
  `nap-data-current.json` por el manifiesto de la versión anterior
  (están las 4 últimas) y ejecutar `pages.yml` a mano. La app invalida
  su caché por versión del manifiesto.
- **Despliegue malo**: volver *Settings → Pages → Source* a la rama
  `main` mientras `nap/` siga en el repo (pasos 1–3); tras el paso 4,
  revertir el commit de retirada restaura `nap/` y con él esa vía.

## Qué puede fallar y qué pasa entonces

- `nap.yml` no valida → no se empaqueta ni se publica nada; la web
  sigue con la última versión buena de la Release.
- Asset corrupto o manifiesto que no cuadra → `pages.yml` falla antes
  de publicar; la web anterior sigue en pie. Sin fallback silencioso.
- Release borrada a mano → tras el paso 4, `pages.yml` falla con error
  explícito (no publica una web sin España); se regenera ejecutando
  `nap.yml`. No borrar la Release `nap-data`.
- El catálogo ya no se commitea: viaja dentro del asset (carpeta
  `catalog/`, no se publica en el sitio) y como artefacto en la
  auditoría manual. Para regenerar la tabla RT en local, descargar
  `nap-catalog.json` del asset vigente.
