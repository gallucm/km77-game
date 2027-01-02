# Kilómetro 77: El Portón

Juego de suspenso en primera persona, en el navegador y sin instalar nada. A las 23:47 un conductor te deja adentro de una propiedad forestal y el portón se cierra. Hay que encontrar la forma de abrirlo.

## Correrlo

Hace falta Node 22.23.2 o posterior.

```
npm ci
npm run dev      # juego en http://localhost:5173
npm run check    # tipos, lint, formato, pruebas y build: lo mismo que corre CI
npm run build    # versión para publicar, en dist/
npm run build:vista  # la misma versión con los modelos juntos, para la vista privada
npm run bake     # recalcula la luz fija; correr si cambia el escenario
```

`scripts/texturas.py` (Python con Pillow y NumPy) rehace los relieves de `public/assets/relieve/` a partir de las texturas.

## Dónde está cada cosa

- `src/rules/`: reglas, sorteos, textos y guardado. No conoce la imagen ni la interfaz.
- `src/world/`: medidas del predio, choques, puntería y malla del escenario.
- `src/render/`: imagen con Three.js y las tres calidades.
- `src/audio/`: sonido. Las grabaciones de `public/assets/sonidos/` se arman con `scripts/sonidos.py` (Python y ffmpeg).
- `api/` y `server/`: la función de Vercel del ranking online. Decisión y claves: [ADR-007](docs/decisions/007-ranking-online.md).
- `src/ui/`: menú, papeles, mochila, panel, pizarra y final.
- `docs/`: [diseño](docs/diseno.md), [decisiones](docs/decisions/), [verificación](docs/qa/mvp.md) y [créditos de assets](docs/creditos.md).

El estado y el orden de trabajo están en [ROADMAP.md](ROADMAP.md).
