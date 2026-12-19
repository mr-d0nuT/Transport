# Elegir un viaje y seguir la espera

Quien está en la calle debe poder comparar las rutas en una sola vista, calcular cuándo salir y seguir su vehículo hasta confirmar el embarque.

## Enfoque elegido

Integrar la decisión en las fichas actuales permite comparar y abrir los pasos sin perder el mapa. Una vista independiente daría más sitio a las cifras, pero obligaría a ir y volver. Limitarse a la espera dejaría sin resolver la elección inicial.

## Comportamiento

- Comparar llegada, distancia a pie y transbordos solo cuando las opciones difieran. Conservar la recomendación y el aviso de caminata voluntaria. Mostrar cuándo salir, descontando el acceso y dos minutos de margen.
- Durante la espera, dar prioridad a la parada, la cuenta atrás, la fuente del dato y la posición disponible. Mostrar la hora prevista de bajada y un servicio posterior solo si se verifica el recorrido hasta la bajada. Distinguir estimación, directo y horario.
- Mantener visibles parada y vehículo al girar. Respetar el control manual del mapa y la confirmación de embarque. Sin datos fiables, explicar qué falta.
- Reutilizar JavaScript, Leaflet, horarios y traducciones existentes. Sin servicios nuevos ni cambios automáticos de ruta.
