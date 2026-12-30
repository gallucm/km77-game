# Brazos en primera persona y linterna en mano (2026-12-30)

## Verificado

- `npm run typecheck`, `npm run lint` y `npm run build` pasan. El build avisa que un chunk supera los 500 kB.
- Comprobación numérica con el código real, en 16:9 y 4:3: con la linterna encendida el brazo izquierdo no entra en cuadro; la retícula queda libre y no se ve el extremo de las mangas.
- Prueba manual de Cristian: conforme con la linterna, el braceo al caminar y correr y el brazo izquierdo oculto.

## Pendiente

- Sin tests automáticos para estos cambios: `tests/` y `tests-unit/` no están en la copia local.
- Rendimiento sin medir. La mancha del foco habilita las cookies de la iluminación agrupada.
- WebGPU sin probar.
- La luz sobre los brazos es fija: no cambia según la zona.
- Licencia de las imágenes de Gemini sin declarar.
