# Créditos de assets

Origen y licencia de cada recurso. El detalle histórico del juego anterior queda en el historial de Git.

| Recurso                                                                                                     | Origen                                                   | Licencia                                                     |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| `assets/source/**` (25 JPEG)                                                                                | Generadas con IA (Google Gemini, app web) por Cristian   | Términos de la app de Gemini; Google no reclama la propiedad |
| `public/assets/{cabin,doors,ground,signs,surfaces}/*.webp`, `documents/*.webp`                              | Recortes y versiones sin costuras de esas imágenes       | La misma                                                     |
| `public/assets/player/*.webp`                                                                               | La misma fuente, con relieve calculado                   | La misma                                                     |
| `public/assets/relieve/*.webp`, `surfaces/corteza.webp`                                                     | Calculados con `scripts/texturas.py` desde esas texturas | La misma                                                     |
| `trees/*.glb`, `grass/*.glb`                                                                                | Modelos propios con texturas de Gemini                   | Propio; texturas como arriba                                 |
| `keys/*.glb`, `crank/manivela.glb`, `props/generador.glb`, `player/linterna.glb`                            | Modelos propios del proyecto                             | Propio                                                       |
| `public/assets/luz.bin`                                                                                     | Calculado con `npm run bake`                             | Propio                                                       |
| `fonts/tiza.woff2` (Covered By Your Grace)                                                                  | Google Fonts                                             | SIL OFL 1.1                                                  |
| `fonts/sangre.woff2` (Rock Salt)                                                                            | Google Fonts                                             | Apache 2.0                                                   |
| `fonts/barlow*.woff2` (Barlow y Barlow Condensed)                                                           | Paquetes de Fontsource                                   | SIL OFL 1.1                                                  |
| Fusible, bidón, auto, faroles, construcciones, ventanas, puertas, muebles, vajilla, herramientas y carteles | Modelados por código en `src/`                           | Propio                                                       |
| Sonido                                                                                                      | Generado por código en `src/audio/sound.ts`              | Propio                                                       |
| Three.js                                                                                                    | npm                                                      | MIT                                                          |
