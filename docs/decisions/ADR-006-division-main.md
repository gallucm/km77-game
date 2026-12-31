# ADR-006: `main.ts` solo conecta piezas

**Estado:** aceptada (31/12/2026). Adelanta la división de R2-03, a pedido de Cristian, sin tocar las reglas ni el guardado.

## Decisión

| Archivo                    | Se ocupa de                                                                     |
| -------------------------- | ------------------------------------------------------------------------------- |
| `src/main.ts`              | Crear cada pieza y conectarlas. Sin reglas.                                     |
| `src/session.ts`           | La partida en curso: progreso, reloj y guardado. Sin DOM ni escena, con tests.  |
| `src/play.ts`              | Lo que pasa al jugar: aplica `progress.ts` y lo muestra en escena, audio y HUD. |
| `src/sound.ts`             | Despertar el audio en el primer clic o tecla.                                   |
| `src/ui/control.ts`        | Quién tiene el control: juego, modal, espera o menú. Captura del mouse y Esc.   |
| `src/ui/game-keys.ts`      | Teclas E, F y Tab.                                                              |
| `src/ui/menu.ts`           | Menú principal, sus modales y la confirmación de «Nuevo juego».                 |
| `src/ui/inspection.ts`     | Modal de notas, mochila y teclado del portón. `documents.ts` arma su contenido. |
| `src/ui/hud.ts`            | Objetivo, cartel de la mira, avisos y linterna.                                 |
| `src/ui/settings-panel.ts` | Calidad y sensibilidad.                                                         |
| `src/ui/diagnostics.ts`    | Datos de `?diagnostics=1`.                                                      |

Las piezas de `src/ui/` no cambian el progreso: avisan con funciones que les pasa `main.ts`.

## Pendiente

`play.ts` todavía compara el progreso anterior con el nuevo para saber qué sonido o aviso corresponde, y decide cuándo mostrar el teclado. Eso se reemplaza con los eventos y funciones de R2-02. El aviso de partida ilegible espera a R2-01.
