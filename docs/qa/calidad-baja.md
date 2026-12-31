# Calidad Baja · Verificación

**Fecha:** 31/12/2026. Pedido de Cristian: que Baja aliviane de verdad y sea la calidad inicial.

Antes, Baja solo reducía la resolución (0,62) y apagaba la sombra de la linterna, igual que Media. Ahora además:

- dibuja el 40 % de las matas de pasto y la mitad de los árboles detrás de la valla;
- apaga el antialiasing (4x en Media y Alta) y el filtrado anisotrópico.

Colisiones, objetos, luces y pistas no cambian. Una calidad ya elegida en Ajustes se respeta.

## Medido

Chrome headless, ventana de 1920 × 1080, linterna encendida, **render por software (SwiftShader)**. Los milisegundos solo sirven para comparar entre sí: no predicen FPS en una placa real (ADR-004).

| Vista           | Baja antes | Baja ahora | Media ahora | Alta ahora | Triángulos (Baja) |
| --------------- | ---------: | ---------: | ----------: | ---------: | ----------------: |
| Camino          |     412 ms |     263 ms |      656 ms |     935 ms |       217k → 156k |
| Bosque          |     479 ms |     303 ms |      756 ms |   1.053 ms |       255k → 185k |
| Interior cabaña |     529 ms |     368 ms |      877 ms |   1.304 ms |        136k → 97k |

## Pendiente

- Medir en una máquina antigua o con gráficos integrados.
- `samples` del dispositivo se cambia en caliente con un detalle interno de PlayCanvas (`setAntialias` en `src/game.ts`): revisarlo al actualizar el motor.
