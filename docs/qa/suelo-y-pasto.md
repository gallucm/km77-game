# Suelo, camino, pasto y peso de assets · Verificación

**Fecha:** 30/12/2026. Texturas y matas a partir de imágenes generadas con Google Gemini (fuentes en `assets/source/ground/`).

- `npm run typecheck`, `lint`, `build` y `test:unit` (8/8) pasan.
- **Aprobación visual en el juego:** Cristian, 30/12/2026.
- `assets/source/` bajó de 21 MB a 2,3 MB. `public/assets/` pasó de 2,5 MB a 2,8 MB por las texturas nuevas. Originales sin recomprimir en `D:\code\projects\km77-assets-originales\`, fuera del repo.

## Pendiente

- Rendimiento del pasto y el suelo nuevos sin medir.
- `npm test` no se corrió con estos cambios (R0-01).
- Si un generador `.py` reescribe brazos, props o llaves, volver a correr `node scripts/optimize-glb.mjs`.
- Regenerar los pinos con las fuentes recomprimidas daría un resultado distinto: usar los originales.
- Revisar los términos de uso de las imágenes de Gemini antes de publicar.
