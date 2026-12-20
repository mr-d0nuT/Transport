# Servidor de Som-hi!

Ambos adaptadores usan la misma lógica de relay/worker.js. Solo el servidor
recibe los secretos. Nunca se incluyen en el sitio de GitHub Pages.

Para probar en local con Node 24, ejecuta `node servidor/somhi.mjs`.
Escucha en 127.0.0.1:8787 salvo que configures HOST o PORT.
En la web local, `localStorage.busbcn_relay = 'http://127.0.0.1:8787'`
permite cambiar de servidor al recargar. Borra esa preferencia después.

Para Vercel, ejecuta `sh servidor/preparar.sh` y despliega solo el directorio
temporal indicado como proyecto sin framework. Repite el montaje al actualizar
la lógica del servidor. Configura TMB_APP_ID y TMB_APP_KEY en el entorno de
producción, además de AMB_API_KEY y NAP_API_KEY para sus redes.

Antes de cambiar la web, verifica los indicadores del endpoint raíz, las
respuestas de /tmb/vivo con códigos de parada reales y los otros operadores.
La variable de repositorio BACKUP_URL activa el respaldo en Pages.
El origen principal sigue siendo Cloudflare. Si Vercel carece de credenciales
de un operador, intenta consultar ese mismo Worker desde su propia red.
En ese caso cubre un fallo de acceso del cliente, pero sigue dependiendo del
Worker para ese operador. Elimina BACKUP_URL y vuelve a publicar para desactivarlo.
RELAY_URL queda reservada para cambiar el servidor principal.
La variable solo cambia la web. Las tareas de compilación siguen usando sus
fuentes actuales y sus propias credenciales.
