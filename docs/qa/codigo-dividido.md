# Código dividido · Verificación

**Fecha:** 31/12/2026. División de `src/main.ts` (ADR-006), sin cambios visibles buscados.

- `npm run check`: pasa. Se suman 8 tests de `src/session.ts`.
- Comparación con la versión anterior en Chrome headless, con escena y audio simulados y el mouse simulado: 85 pasos de una partida completa (menú, ajustes, intro, notas, mochila, objetos, código, manivela, escape, ranking, partida nueva, mouse negado, guardado que falla). Los mismos textos, foco, sonidos, guardado y órdenes a la escena. Solo difiere el sorteo de la última partida nueva, porque la intro usa azar en cada cuadro.

## Pendiente

- Prueba a mano de Cristian con la escena, el audio y el mouse reales.
