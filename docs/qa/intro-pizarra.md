# QA: intro en pizarra con tiza y sangre

## Verificado (31/12/2026)

- `npm run check`: pasa.
- Navegador headless con pointer lock simulado: la intro abre en la primera partida y con «Nuevo juego», no al continuar; un clic completa la tanda y otro pasa a la siguiente; un clic suelto en la pizarra no entra al juego; «Entrar al bosque» y «Saltar intro» empiezan la partida; Esc vuelve al menú.
- Con movimiento reducido el texto aparece completo, sin animación ni parpadeo.
- Se lee en 1366 × 768, 900 × 420 y 390 × 780.

## Pendiente de prueba manual (Cristian)

- Volumen y carácter del raspado de la tiza y de la sangre: no se escucharon.
- Ritmo de la escritura.
- Captura del mouse real al tocar «Entrar al bosque».
