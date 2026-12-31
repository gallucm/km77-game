# Contrato: usar objetos desde la mochila

## Comportamiento

- E sobre algo que necesita un objeto muestra qué falta y, si se lleva algún objeto, abre la mochila. El objeto se usa con doble clic o con Enter.
- E ya no consume objetos solo. Encender el generador y girar la manivela siguen siendo con E.

| `TargetId`      | Objetos que necesita |
| --------------- | -------------------- |
| `shed-door`     | `shedKey`            |
| `basement-door` | `basementKey`        |
| `generator`     | `fuse`, `fuelCan`    |
| `gate-crank`    | `gateCrank`          |

La puerta de la cabaña no usa objetos.

## Reglas (`src/progress.ts`, dueño: `backencito`)

```ts
export type ItemId = keyof Progress['items'];
/** Lo que a `target` todavía le falta, se lleve o no. Vacío si no necesita nada ahora. */
export function requiredItems(progress: Progress, target: TargetId): ItemId[];
/** Usa un objeto sobre `target`. Sin cambios y `used: false` si no se lleva, no sirve ahí o ya se usó. */
export function useItem(
    progress: Progress,
    target: TargetId,
    item: ItemId
): { progress: Progress; message: string; used: boolean };
```

- `requiredItems` devuelve vacío para el generador con el cobertizo cerrado, para lo ya hecho y con la partida ganada.
- `act` no consume objetos: con algo pendiente devuelve el progreso sin cambios y el mensaje de lo que falta, se lleve el objeto o no.
    - Puertas: «El cobertizo está cerrado con llave.» y «El sótano está cerrado con llave.»
    - Generador y seguro: los mensajes de «No arranca…» y «El seguro no cede con la mano…» que ya existen.
- `useItem` con éxito devuelve los mensajes actuales de cada paso («Abriste el cobertizo.», «Instalaste el fusible.», etc.) y el mismo checkpoint que hoy.
- `useItem` sin éxito devuelve «Eso no sirve acá.»
- El generador se puede cargar en cualquier orden. No cambia el formato del guardado.

## UI (dueña: `pantallita`)

- La mochila abierta desde un objetivo muestra el mensaje de lo que falta y la leyenda «Doble clic en un objeto para usarlo».
- Al usarlo bien se cierra, vuelve al juego y la acción se ve y se oye completa (animación y sonido) con el control devuelto.
- Si no sirve, queda abierta con «Eso no sirve acá.»
- Abierta con Tab funciona como hasta ahora: el doble clic no usa nada.
- Carteles sin revelar el objeto: «Revisar generador» mientras falte algo y «Usar seguro manual» antes de colocar la manivela. «Encender generador», «Girar manivela» y los estados terminados no cambian.
