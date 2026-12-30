# QA: objetos escondidos y tableros de pistas

## Verificado

- `npm run typecheck`, `npm run lint` y `npm run build`: sin errores. El build mantiene el aviso de chunk mayor a 500 kB.
- `npm run test:unit`: 108/108.

## Pendiente de prueba manual (Cristian)

- Recorrer los 12 escondites: cada objeto se ve y se puede recoger desde una posición natural.
- Reaparición en el checkpoint de cada zona, incluida la leñera.
- Tableros del croquis y del registro: legibilidad y marca «E» flotante.
- Carga de una partida guardada antes de este cambio.

## Observaciones

- Las marcas rojas del croquis son decorativas: no señalan escondites.
- La luz de la leñera queda encendida aunque el bidón esté en otro lugar.
- Licencia de las imágenes generadas con Gemini sin declarar.
- No se corrió E2E ni se midió performance.

## Test retirado

`tests-unit/progress.test.ts` se eliminó: asumía posiciones fijas y con el sorteo fallaba de forma intermitente. Las reglas de progreso las cubren `rules.test.ts` y `escape.test.ts`.
