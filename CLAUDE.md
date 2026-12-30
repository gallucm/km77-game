# CLAUDE.md — Kilómetro 17

- Leer `ROADMAP.md` (estado, orden y tareas) y trabajar solo en el hito solicitado. `plan-km77-game.md` es la referencia de diseño; si se contradicen en orden o estado, vale el roadmap.
- TypeScript estricto. Mantener reglas y progreso independientes del renderer y la UI.
- PlayCanvas standalone como único motor 3D. WebGL2 es la base. WebGPU es una prueba optativa.
- El MVP es estático y guarda en el navegador. Mantener secretos y credenciales fuera del cliente.
- Verificar API y tipos instalados. Consultar las skills de PlayCanvas en `.claude/skills/` al trabajar con escenas, modelos y pruebas visuales.
- Usar placeholders explícitos mientras falten assets finales. Registrar origen y licencia de assets externos.
- Verificar con `npm run typecheck`, `npm run lint`, `npm run build` y `npm run test:unit`. El resultado de las pruebas unitarias o de regresión alcanza como evidencia.
- `pruebita` y las pruebas en navegador (`npm test`, E2E) solo cuando Cristian lo indique. La prueba manual del juego la hace él.
- No adjuntar ni guardar capturas, videos ni carpetas de evidencia en el repo, en `docs/` ni en PRs.
- En navegadores automatizados, nunca activar el pointer lock real: en Windows bloquea el mouse del usuario. Antes de cargar la página, inyectar un mock con `page.addInitScript` (`evaluateOnNewDocument` en Puppeteer). Cerrar siempre el navegador al terminar, incluso si el test falla (`try/finally`).
- Explicar cualquier comprobación pendiente. Cerrar un hito cuando cumpla su gate observable.
- Registrar decisiones en `docs/decisions/` y verificaciones o pendientes en `docs/qa/`.

## Equipo

Sin backend ni React: el proyecto es TypeScript y PlayCanvas en el navegador. El reparto es:

| Agente       | Alcance en este repo                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `architect`  | Plan, límites entre capas, ADR y contratos en `docs/`.                                                            |
| `pantallita` | Todo `src/` salvo `progress.ts` (render, niveles, audio, UI), `index.html` y CSS. Las reglas de React no aplican. |
| `backencito` | `src/progress.ts` (reglas, estado y guardado) y `tests-unit/`.                                                    |
| `pruebita`   | `tests/`, `playwright.config.ts`, verificación en `docs/qa/`. Solo cuando Cristian lo pida.                       |

## Commits, ramas y PRs

Anteponer `feature/{descripcion-de-la-feature}` en ramas, mensajes de commit y títulos de PR, también en correcciones y tareas de mantenimiento. Ejemplo: `feature/fix-grass-load: corregir la carga del pasto`. Esta regla reemplaza a los commits convencionales.
