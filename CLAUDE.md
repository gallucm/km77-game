# CLAUDE.md — Kilómetro 77

- Leer `ROADMAP.md` (estado, orden y tareas) y trabajar solo en el hito solicitado. `docs/diseno.md` es la referencia de diseño; si se contradicen en orden o estado, vale el roadmap.
- TypeScript estricto. Mantener reglas y progreso independientes del renderer y la UI.
- Three.js con `WebGLRenderer` como único motor 3D, sobre WebGL 2. El juego tiene que andar en Baja, Media y Alta (`src/render/quality.ts`): todo efecto nuevo se decide para las tres.
- La luz fija del escenario se precalcula. Después de cambiar `src/world/layout.ts` o `geometry.ts`, correr `npm run bake`; una prueba falla si falta.
- El juego es estático y guarda en el navegador. Lo único que corre en un servidor es el ranking online (`api/` y `server/`, ADR-007), y el juego tiene que andar igual sin él. Mantener secretos y credenciales fuera del cliente.
- Verificar API y tipos instalados antes de usar Three.js.
- Usar placeholders explícitos mientras falten assets finales. Registrar origen y licencia de assets externos.
- Verificar con `npm run check` (typecheck, lint, formato, tests unitarios y build). Es lo mismo que corre CI y alcanza como evidencia.
- No hay suite E2E (ADR-003). El juego lo prueba Cristian a mano; `pruebita` solo cuando él lo indique.
- No adjuntar ni guardar capturas, videos ni carpetas de evidencia en el repo, en `docs/` ni en PRs.
- En navegadores automatizados, nunca activar el pointer lock real: en Windows bloquea el mouse del usuario. Antes de cargar la página, inyectar un mock con `page.addInitScript` (`evaluateOnNewDocument` en Puppeteer). Cerrar siempre el navegador al terminar, incluso si el test falla (`try/finally`).
- Explicar cualquier comprobación pendiente. Cerrar un hito cuando cumpla su gate observable.
- Registrar decisiones en `docs/decisions/` y verificaciones o pendientes en `docs/qa/`.

## Equipo

Sin React: el proyecto es TypeScript y Three.js en el navegador, más una función de Vercel para el ranking online. El reparto es:

| Agente       | Alcance en este repo                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| `architect`  | Plan, límites entre capas, ADR y contratos en `docs/`.                                                         |
| `pantallita` | Todo `src/` salvo `rules/` (render, escenario, audio, UI), `index.html` y CSS. Las reglas de React no aplican. |
| `backencito` | `src/rules/` (reglas, sorteos, estado y guardado) y `tests-unit/`.                                             |
| `pruebita`   | Verificación en `docs/qa/`. Solo cuando Cristian lo pida.                                                      |

## Commits, ramas y PRs

Anteponer `feature/{descripcion-de-la-feature}` en ramas, mensajes de commit y títulos de PR, también en correcciones y tareas de mantenimiento. Ejemplo: `feature/fix-grass-load: corregir la carga del pasto`. Esta regla reemplaza a los commits convencionales.

Cada pedido de Cristian sigue siempre este camino:

1. Rama nueva desde `development`, con el nombre `feature/descripcion-de-la-feature`.
2. Un commit por ajuste, ni muy chico ni muy grande: tiene que tener sentido por sí solo.
3. Al terminar todo el pedido, avisarle y darle una vista privada (`npm run build:vista`) para que lo pruebe. Sin PR todavía.
4. Cuando diga «Subilo!»: PR de la rama a `development` y merge; después PR de `development` a `main` y merge.
