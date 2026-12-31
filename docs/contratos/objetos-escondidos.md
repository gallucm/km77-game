# Contrato: objetos escondidos

## Tipos (`src/progress.ts`, `backencito`)

- `SpotId`: `shed-1..shed-4`, `basement-1..basement-4`, `yard-1..yard-4`. El prefijo es la zona.
- `Progress.spots: { fuse: SpotId; fuel: SpotId; crank: SpotId }`.
- `createProgress(random: () => number = Math.random)`: cada objeto va a una zona distinta (reparto al azar) y a uno de los 4 escondites de esa zona.
- Partidas sin `spots`: cargan con `{ fuse: 'shed-1', fuel: 'yard-1', crank: 'basement-1' }`, que son las posiciones actuales. No cambia `saveVersion`.

## Reglas (`backencito`)

- Recoger un objeto exige la puerta de su zona: `shed` la del cobertizo, `basement` la del sótano, `yard` ninguna.
- Checkpoint al recoger: `shed` → `shed`, `basement` → `basement`, `yard` → `woodpile`. `woodpile` ya no exige tener el bidón.

## Escondites (`src/levels/spots.ts`, `pantallita`)

- Módulo puro, sin PlayCanvas: `export const spots: Record<SpotId, { position: [number, number, number]; yaw: number }>`, con `position` en el centro del volumen de interacción.
- `shed-1`, `yard-1` y `basement-1` son las posiciones actuales de fusible, bidón y manivela.
- `position` es el centro para el objeto propio de la zona; para otro objeto, `placement(id, objeto)` ajusta la altura.
- El nivel coloca cada objeto según `progress.spots` cada vez que aplica el progreso (incluye «Nuevo juego»).
- Todo escondite se puede apuntar desde un punto caminable, con la linterna, sin atravesar paredes.

## Llaves

- `Progress.keySpots: { shed: KeySpotId; basement: KeySpotId }`, con `KeySpotId` = `house-1..house-6`, `outside-1`, `outside-2`. Se sortean juntas y nunca comparten lugar.
- Partidas sin `keySpots`: cargan con `{ shed: 'house-1', basement: 'house-2' }`, los dos muebles de siempre. No cambia `saveVersion`.
- Lugares en `src/levels/spots.ts` (`keySpots`): los dos muebles y las cuatro paredes de la casa, la pared del porche y el poste del farol de la leñera. Todos con una lámpara cerca y a la altura de las manos; nunca en el suelo ni en el pasto, ni detrás de una puerta con llave.
- Cada llave cuelga de una tablita clara que la acompaña y queda en el lugar al llevársela.
- Checkpoint al recoger: en la casa → `cabin`; afuera → `woodpile`.

## Textos

| Dónde                                                 | Texto                                                                                             | Dueño        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------ |
| Registro de guardia (reemplaza «Generador: revisar…») | La máquina del cobertizo anda caprichosa: con el tanque seco y el tablero incompleto no hay caso. | `pantallita` |
| Cartel del seguro (reemplaza «ACOPLE DE MANIVELA»)    | SI NO HAY LUZ, A PULSO                                                                            | `pantallita` |
| Generador, faltan las dos cosas                       | No arranca. El tanque suena hueco y en el tablero falta una pieza.                                | `backencito` |
| Generador, falta combustible                          | No arranca. El tanque suena hueco.                                                                | `backencito` |
| Generador, falta el fusible                           | No arranca. En el tablero falta una pieza.                                                        | `backencito` |
| Seguro sin manivela                                   | El seguro no cede con la mano. Hace falta algo para hacer palanca.                                | `backencito` |

El resto de las líneas del registro (orden del código) no cambia.
