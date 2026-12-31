# Contrato: código del portón por postas

## Comportamiento

- Cada partida sortea un código de cuatro cifras distintas. Cada cifra está en una placa.
- El jugador deduce el orden con el registro. Ninguna pista dice dónde están las postas ni da la secuencia resuelta.

| Nombre  | Placa (`TargetId`) | Lugar                   | Posición en el código |
| ------- | ------------------ | ----------------------- | --------------------- |
| Entrada | `entry-plate`      | Cartel del kilómetro    | 1ª                    |
| Luz     | `cabin-plate`      | Lámpara del porche      | 2ª                    |
| Máquina | `shed-plate`       | Cobertizo del generador | 3ª                    |
| Agua    | `well-plate`       | Pozo                    | 4ª                    |

## Reglas y guardado (`src/progress.ts`, dueño: `backencito`)

```ts
interface Progress {
    /** Cuatro cifras distintas, en el orden de la ronda. */
    code: string;
}
export type PlateId = 'entry-plate' | 'cabin-plate' | 'shed-plate' | 'well-plate';
/** La cifra (0 a 9) que muestra cada placa en esta partida. */
export function plateDigits(progress: Progress): Record<PlateId, number>;
```

- `createProgress(random)` sortea `code`. Funciona con cualquier `random` en `[0, 1)`.
- Un guardado sin `code` carga con `'2471'`. Un `code` que no sean cuatro cifras distintas invalida el guardado. Sigue la versión 1.
- El panel acepta solo `progress.code`. Se elimina el código fijo.
- Nueva pista `round-note` (el papel tirado): se registra en `clues` como las demás.
- Con el panel encendido y sin código ingresado, el mensaje es «Ingresá la clave de la ronda.»

## Textos y escena (dueña: `pantallita`)

- **Placa fija del panel:** «La clave son los números de las cuatro postas, en el orden de la ronda.»
- **Placas:** muestran la cifra sorteada y se actualizan con «Nuevo juego». Sin nombre de posta. El texto al leerlas dice «Posta de guardia: n» y qué hay al lado, sin usar los cuatro nombres. La mochila muestra la cifra de la partida.
- **Registro**, antes de la pista del generador y de la nota de las 23:47, que se conservan:
    - «La ronda nunca empieza por la Luz: a esa hora todavía se ve.»
    - «De la Luz voy derecho a la Máquina, sin desviarme.»
    - «Al Agua no me acerco hasta haber revisado la Máquina.»
- **Croquis:** conserva la orientación y quita la lista de nombres y lugares. Suma, como anotación del guardia: «A cada posta la llamo por lo que tiene al lado.»
- **Papel tirado** (`round-note`): una hoja visible en el suelo, legible con E, con las palabras `Agua · Máquina · Entrada · Luz`. El orden está mezclado a propósito. Sin números ni flechas.

Las tres reglas tienen una sola solución: Entrada, Luz, Máquina, Agua.
