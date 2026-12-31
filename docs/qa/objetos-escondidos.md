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

## Lugares de las llaves (31/12/2026)

- Unit tests: los 8 lugares con cualquiera de las dos llaves se ven y se apuntan, con la compuerta del sótano abierta o cerrada, y la partida se puede terminar recargando en cualquier estado.
- Revisado en navegador con la linterna apagada: las llaves se distinguen de cerca y de lejos en los 8 lugares.
- Pendiente: prueba manual de Cristian.
- Con la luz general más baja y la linterna más fuerte (31/12/2026), las llaves se siguen distinguiendo de lejos y sin linterna en los 8 lugares.
