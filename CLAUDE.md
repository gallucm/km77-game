# CLAUDE.md — Kilómetro 17

- Leer `plan-km77-game.md` y trabajar solo en el hito solicitado.
- TypeScript estricto. Mantener reglas y progreso independientes del renderer y la UI.
- PlayCanvas standalone como único motor 3D. WebGL2 es la base. WebGPU es una prueba optativa.
- El MVP es estático y guarda en el navegador. Mantener secretos y credenciales fuera del cliente.
- Verificar API y tipos instalados. Consultar las skills de PlayCanvas en `.claude/skills/` al trabajar con escenas, modelos y pruebas visuales.
- Usar placeholders explícitos mientras falten assets finales. Registrar origen y licencia de assets externos.
- Ejecutar `npm run typecheck`, `npm run lint`, `npm run build` y `npm test`. Si cambia gameplay o render, probar en un navegador y registrar evidencia. Medir cambios de rendimiento y carga.
- Explicar cualquier comprobación pendiente. Cerrar un hito cuando cumpla su gate observable.
- Registrar decisiones en `docs/decisions/` y verificaciones o pendientes en `docs/qa/`.

## Equipo

Sin backend ni React: el proyecto es TypeScript y PlayCanvas en el navegador. El reparto es:

| Agente | Alcance en este repo |
|---|---|
| `architect` | Plan, límites entre capas, ADR y contratos en `docs/`. |
| `pantallita` | Todo `src/` salvo `progress.ts` (render, niveles, audio, UI), `index.html` y CSS. Las reglas de React no aplican. |
| `backencito` | `src/progress.ts` (reglas, estado y guardado) y `tests-unit/`. |
| `pruebita` | `tests/`, `playwright.config.ts`, verificación y evidencia en `docs/qa/`. |

## Commits, ramas y PRs

Anteponer `feature/{descripcion-de-la-feature}` en ramas, mensajes de commit y títulos de PR, también en correcciones y tareas de mantenimiento. Ejemplo: `feature/fix-grass-load: corregir la carga del pasto`. Esta regla reemplaza a los commits convencionales.
