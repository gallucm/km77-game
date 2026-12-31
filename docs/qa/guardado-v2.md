# QA: guardado versión 2

## Verificado

- `npm run check`: pasa, 190/190 tests unitarios. Incluyen una partida v1 real que carga y se termina, una dañada, una de versión futura y la copia fallida.

## Prueba manual pendiente (Cristian)

- [ ] Una partida empezada antes de este cambio aparece como «Continuar», no repite la intro y se puede terminar.
- [ ] Con una partida dañada, el menú avisa y «Iniciar» empieza otra.
- [ ] Con una partida de una versión más nueva, el menú pide recargar.
- [ ] Después de la intro, recargar enseguida muestra «Continuar».
