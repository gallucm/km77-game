# Cierre de R1, llaves y sonido del generador (2026-12-30)

## Verificado

- `npm run typecheck`, `npm run lint`, `npm run build` y `npm run test:unit` pasan sobre el conjunto.
- R1-05 y R1-06: tests nuevos en `tests-unit/` (reglas, guardado, colisiones y escape).
- R1-08: sin cruces entre los pinos y los ambientes interiores (comprobación geométrica).

## Probado a mano por Cristian (conforme)

- R1-04: cerrar notas con Esc y con el botón.
- R1-09: la mochila con las seis pistas abre mostrando título y objetos.
- R1-07: desde la llegada, sin linterna, se distinguen portón, camino y cabaña.
- Llaves: brillo y tamaño dentro del juego.
- Generador: arranque, volumen y alcance del motor.

## Notas

- Una partida que ya tenía el bidón reaparece en la cabaña hasta el próximo punto de control.
- R1-10 (navegador) sin hacer. R0 sin empezar.
- Licencia de las imágenes de Gemini sin declarar.

## Sumado después

- Manivela nueva, menú con «Controles» y «Ajustes», teclado del portón que se cierra al acertar y mochila con íconos.
- Verificado con `typecheck`, `lint`, `build` y 50 tests. El test anterior (`tests-unit/progress.test.ts`, todavía en el repo) pasa 9 de 9.
- Sin confirmación de prueba manual: menú y Ajustes, cierre del teclado y mochila.
- La sensibilidad del mouse no se guarda (ya pasaba; R2-04).
