# ADR-007: ranking online con una función de Vercel y Redis

**Estado:** vigente desde el 2/1/2027.

El juego sigue siendo estático. `/api/ranking` es una sola función de Vercel que lee y guarda tiempos en la base Redis de Upstash conectada al proyecto. Sin dependencias nuevas: usa `fetch` contra la API REST.

- **Única tabla.** Por pedido de Cristian reemplaza a la tabla local. Los tiempos locales viejos no se suben, porque nadie aceptó publicarlos; quedan sin usar en el navegador.
- **Base compartida.** El plan gratis da una sola base y la usa también otro juego. Todas las claves empiezan con `km77:` y se guardan como mucho 500 tiempos por dificultad.
- **Pruebas aparte.** Fuera de producción las claves empiezan con `km77:prueba:`, así que probar una rama no ensucia la tabla del sitio.
- **Variables.** `KV_REST_API_URL` y `KV_REST_API_TOKEN` (o `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`). Las pone Vercel; tienen que estar en Production y Preview. No van en el repositorio ni llegan al navegador.
- **Identidad.** No hay cuentas. Cada navegador tiene un código al azar que nunca se muestra, y separa a dos personas con el mismo nombre. Borrar los datos del navegador da otro código.
- **Consentimiento.** No se publica nada hasta que se empieza una noche con la casilla a la vista.
- **Validación.** La función comprueba nombre, dificultad, noche y que el tiempo esté entre 45 segundos y 24 horas. Acepta 20 envíos cada 10 minutos por conexión, que identifica con un hash que vence.

## Límite conocido

La partida corre en el navegador, así que alguien con conocimientos puede inventar un tiempo creíble. Evitarlo pediría grabar la partida y repetirla en el servidor: demasiado para este juego. Un tiempo falso se borra a mano desde Upstash, en `km77:tiempos:media` o `km77:tiempos:dificil`.

`tsconfig.json` usa `rewriteRelativeImportExtensions` porque Vercel compila la función archivo por archivo: sin eso, los `import` a `.ts` fallan al ejecutarse.
