# ADR-008: el modo Locura puede perderse

Estado: aceptada. Fecha: 2/1/2027.

Cristian pidió una tercera dificultad con guion propio. Rompe tres reglas del juego: no se pierde, no hay límite de tiempo y la linterna no se gasta. Las tres dejan de valer **solo en Locura**; media y difícil no cambian.

- **El nombre es el reloj.** No hay un contador aparte: el bosque atrapa cuando completa el nombre. Sin errores son 15 minutos, `CAUGHT_AFTER` en `src/rules/forest.ts`. La primera clave equivocada adelanta un minuto, la segunda dos, y así. Con el portón abierto deja de aprender, como siempre.
- **Pistas claras.** El guardia escribe como en media. Con 15 minutos y a oscuras, las reglas indirectas de difícil dejaban una noche casi imposible. Un error sí ahoga el generador.
- **El cuerpo sale del tiempo jugado.** Se arrastra 40 segundos, corre desde los 2 minutos y medio y está entero a los 3. No se guarda nada más.
- **Sin faroles.** Estallan todos al llegar. La luz fija está precalculada con ellos, así que el material se queda con la parte del cielo (`uDark`): no hace falta otro cálculo. El generador prende los focos eléctricos, que no estallan.
- **La captura pasa siempre donde dejó el auto.** Es un claro sin techo ni pinos encima; adentro de la cabaña una cámara de arriba no vería nada.
- **Las derrotas van aparte en la base**, en `km77:derrotas:locura`. Se guardan en negativo para usar la misma cuenta: aguantar más queda primero. Entran hasta 500, con la mejor de cada persona.

La misma noche esconde lo mismo que en media y difícil. Las pilas salen de un sorteo propio, para no mover el resto.
