# Contrato: final de partida y ranking local

## Comportamiento

- Al escapar se abre un modal de felicitación con el tiempo, un campo de nombre y el guardado en el ranking.
- El menú principal suma el botón **Ranking**, que abre un modal con los tiempos de menor a mayor.
- El ranking es local (`localStorage`). Más adelante pasará a una base de datos, así que la UI solo usa la interfaz asíncrona de abajo.

## Qué cuenta como tiempo

Corre mientras se juega, incluso con una nota, la mochila o el teclado del portón abiertos. No corre en el menú, en pausa ni con la pestaña oculta.

## Guardado de la partida (`src/progress.ts`, dueño: `backencito`)

```ts
interface Progress {
    // Milisegundos jugados. null: no se puede rankear (guardado anterior) o ya se anotó.
    playMs: number | null;
}
/** Suma tiempo. Devuelve el mismo objeto si playMs es null, escaped es true o ms no es un número finito mayor que 0. */
export function addPlayTime(progress: Progress, ms: number): Progress;
/** Toma el tiempo de una partida ganada una sola vez. null si no escapó o no hay tiempo. */
export function claimPlayTime(progress: Progress): { progress: Progress; timeMs: number } | null;
```

- `createProgress` arranca en `0`. Un guardado sin `playMs` carga con `null`.
- `playMs` es `null` o un entero finito mayor o igual a 0. Sigue la versión 1 del guardado.

## Ranking (`src/ranking.ts`, nuevo, dueño: `backencito`)

```ts
export interface RankingEntry {
    name: string;
    timeMs: number;
}
export interface Ranking {
    /** De menor a mayor tiempo; a igual tiempo, primero el que llegó antes. */
    list(): Promise<RankingEntry[]>;
    /** false si el nombre o el tiempo no son válidos o no se pudo guardar. */
    submit(name: string, timeMs: number): Promise<boolean>;
}
export const maxNameLength = 16;
export function createLocalRanking(storage: Storage | null): Ranking;
/** mm:ss, o h:mm:ss desde una hora. Trunca los milisegundos. */
export function formatTime(ms: number): string;
```

- Clave `km77-game.ranking`, con versión. Es independiente de la partida: «Nuevo juego» no la borra.
- El nombre se recorta, colapsa espacios y no puede quedar vacío ni superar `maxNameLength`.
- Una fila por nombre, sin distinguir mayúsculas: queda el mejor tiempo. `submit` devuelve `true` aunque el tiempo nuevo no mejore el anterior.
- Máximo 50 filas. Datos corruptos o ilegibles equivalen a ranking vacío, sin lanzar.

## UI (dueña: `pantallita`)

- Acumula el tiempo con `addPlayTime` y lo persiste en pausa, al cerrar la pestaña y cada pocos segundos, sin reaplicar el progreso a la escena.
- El nombre se pide en el modal de victoria, precargado con el último usado (clave `km77-game.player`).
- `claimPlayTime` se llama recién cuando `submit` devolvió `true`.
- Si el modal se cierra sin guardar, el menú ofrece **Anotar mi tiempo** mientras la partida ganada siga guardada, también tras recargar.
- Con `playMs: null` el modal felicita sin tiempo ni formulario.
