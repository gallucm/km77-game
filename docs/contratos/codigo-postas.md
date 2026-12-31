# Contrato: código del portón por postas

## Comportamiento

- Cada partida sortea un código de cuatro cifras distintas. Cada cifra está en una placa.
- El jugador deduce el orden con el registro. El croquis dice dónde está cada posta; ninguna pista da la secuencia resuelta.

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
- **Símbolos** (`src/posts.ts`): Entrada es un portón; Luz, un farol; Máquina, un engranaje; Agua, una gota. Son los mismos en placas, papeles, croquis y anotador.
- **Placas:** símbolo arriba y cifra sorteada abajo; se actualizan con «Nuevo juego». El texto al leerlas dice «Posta de guardia: n», qué símbolo tiene y qué hay al lado, sin el apodo.
- **Registro**, antes de la pista del generador y de la nota de las 23:47, que se conservan:
    - «Salgo de la Entrada antes de prender la Luz.»
    - «De la Luz voy derecho a la Máquina.»
    - «El Agua queda para el final.»
- **Croquis:** plano con las medidas del nivel y las cuatro postas marcadas con su símbolo. Al leerlo se ve en grande, con la orientación y la anotación «A cada posta la llamo por lo que tiene al lado.»
- **Papel tirado** (`round-note`): las cuatro palabras con su símbolo, en el orden mezclado de `posts`. Sin números ni flechas.
- **Anotador** (`src/notepad.ts`): en la mochila desde la primera pista leída y en el panel mientras pide el código. Muestra cada posta con su cifra, o «?» si no se leyó la placa. Las postas empiezan mezcladas y el jugador las cambia de lugar para probar el orden. Con el registro leído suma sus tres reglas. Nunca dice si el orden está bien. El orden armado vive en memoria: se pierde al recargar y se reinicia con cada partida.
- **Código equivocado:** «Código incorrecto. Revisá los números y el orden de la ronda.»

Las tres reglas tienen una sola solución: Entrada, Luz, Máquina, Agua.
