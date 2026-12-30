# QA: objetos escondidos y tableros de pistas

## Verificado

- `npm run typecheck`, `npm run lint` y `npm run build`: sin errores. El build mantiene el aviso de chunk mayor a 500 kB.
- `npm run test:unit`: 108/108.

## Prueba manual

Dada por hecha por Cristian el 30/12/2026.

## Observaciones

- Las marcas rojas del croquis son decorativas: no señalan escondites.
- La luz de la leñera queda encendida aunque el bidón esté en otro lugar.
- Licencia de las imágenes generadas con Gemini sin declarar.
- No se corrió E2E ni se midió performance.

## Test retirado

`tests-unit/progress.test.ts` se eliminó: asumía posiciones fijas y con el sorteo fallaba de forma intermitente. Las reglas de progreso las cubren `rules.test.ts` y `escape.test.ts`.
