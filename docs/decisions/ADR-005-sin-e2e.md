# ADR-005: sin suite E2E

**Estado:** aceptada (30/12/2026)

## Decisión

Se quitan las pruebas de navegador con Playwright. CI corre typecheck, lint, formato, tests unitarios y build. El juego se prueba a mano.

## Por qué

Los specs eran de las primeras fases, capturaban el mouse real y había que rehacerlos. Cristian prueba cada cambio jugando.

## Consecuencias

Nada automático detecta errores de interfaz, entrada o render, como el del teclado del portón. Si vuelven a aparecer seguido, conviene reintroducir pocos E2E con pointer lock simulado.
