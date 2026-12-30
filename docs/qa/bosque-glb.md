# Bosque GLB · Verificación

**Actualizado:** 30/12/2026. Pinos texturizados a partir de imágenes generadas con Google Gemini (fuentes en `assets/source/trees/`, generador en `scripts/generate-pines.mjs`).

Los dos pinos se cargan en paralelo y se instancian por variante y sector. Las 39 posiciones y alturas del bosque se conservan. Los 14 troncos transitables conservan sus cajas de colisión. Si falla la carga de un GLB, se usa el bosque procedural.

Tronco y ramas principales tienen geometría con textura de corteza; el follaje son tarjetas de doble cara con recorte alfa (`MASK`). Pivote al suelo y altura normalizada a una unidad.

| Modelo         | Triángulos | Ancho de copa |   Bytes |
| -------------- | ---------: | ------------: | ------: |
| `pino-alto`    |      4.680 |          0,51 | 503.420 |
| `pino-abierto` |      3.130 |          0,67 | 438.320 |

## Comparación con los pinos anteriores

Medido por `pantallita` en Chrome headless con pointer lock simulado, 1920 × 1080, sin vsync, mediana de tres corridas, sobre una RX 7800 XT. Triángulos y draw calls son de la escena completa. La medición es previa al último ajuste de las ramitas secas, que no cambió triángulos ni peso.

| Vista                   |  Triángulos | Draw calls |    FPS Alto |    FPS Bajo |
| ----------------------- | ----------: | ---------: | ----------: | ----------: |
| Llegada                 | 663k → 450k |        159 |   809 → 980 |   962 → 808 |
| Camino                  | 590k → 378k |        132 |  910 → 1257 | 1032 → 1206 |
| Árbol a media distancia | 393k → 181k |         41 | 1072 → 1594 | 1291 → 1344 |
| Junto al tronco         | 570k → 401k |        133 |  802 → 1258 |  1015 → 971 |
| Esquina del bosque      | 714k → 502k |        187 |   937 → 975 | 1002 → 1095 |

El FPS varía hasta un 30 % entre corridas iguales. No se ve una regresión clara. Los dos modelos pasan de 679.992 a 941.740 bytes.

**Aprobación visual:** Cristian, 30/12/2026.

## Pendiente

- Sin linterna, las copas se ven como siluetas casi negras. Depende de la iluminación (R1-07).
- Sin medir en gráficos integrados. La medición anterior en Intel UHD 630 era de los modelos viejos.
- `npm test` no se corrió con los modelos nuevos (R0-01).
- Cada GLB lleva su copia del atlas y de la corteza, así que las texturas se cargan dos veces.
- Revisar los términos de uso de las imágenes de Gemini antes de publicar.
