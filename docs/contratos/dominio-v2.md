# Contrato: guardado versión 2

Escrito e implementado el 31/12/2026 a pedido de Cristian, que lo revisa con la vista jugable. Cubre R2-01; los eventos y funciones de R2-02 se suman acá.

## Datos (`src/progress.ts`)

- `introCompleted: boolean`. Se guarda al salir de la intro, entera o salteada. Desde ahí el menú dice «Continuar».
- `triggeredEvents: EventId[]`, de `E01` a `E06` (sección 6 del plan), sin repetir. Reemplaza a `tensionSeen`, que era `E05`. Hoy solo se dispara `E05`; los otros ya son válidos, así agregarlos no exige otra versión.
- La versión 2 es estricta: no completa campos faltantes. Un campo nuevo pide otra versión y su migración.

## Partidas anteriores

- La versión 1 se convierte al leerla y se escribe como versión 2 en el primer guardado. No se pierde nada.
- `tensionSeen: true` pasa a `['E05']`. `introCompleted` queda en `true`: quien ya venía jugando no vuelve a ver la intro.
- Los campos que les falten a las v1 más viejas (`doors.cabin`, `spots`, `keySpots`, `code`, `playMs`) toman los valores de siempre.
- Una versión anterior del juego no puede leer una partida v2.

## Lectura

`loadProgress` devuelve `valid` con el progreso, o uno de estos estados:

| Estado         | Cuándo                                                                        |
| -------------- | ----------------------------------------------------------------------------- |
| `none`         | No hay nada guardado, o el navegador no deja leer                             |
| `corrupt`      | JSON roto, versión inválida, datos de más o de menos, o una partida imposible |
| `incompatible` | La escribió una versión más nueva del juego                                   |

## Partida ilegible

- Al abrir el juego se copia tal cual en `km77-game.progress.backup` y el menú avisa. La original no se toca hasta que se empieza otra partida.
- Si no se pudo copiar, la original no se pisa ni se borra: se puede jugar, pero sin guardar, y el menú lo dice. Se reintenta en cada guardado.
- Hay una sola copia, la última. El juego nunca la borra y todavía no ofrece recuperarla.
