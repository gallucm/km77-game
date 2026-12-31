# Créditos de assets — Kilómetro 17: El Portón

Registro de origen y licencia de cada recurso usado por el juego.
Fuente de verdad para FASE 3 y para la limpieza del bundle previa al lanzamiento.

## Convención de registro

Cada entrada debe incluir, como mínimo:

- **ID**: identificador estable (`K17-<TIPO>-<NNN>`).
- **Archivo**: ruta relativa al repositorio.
- **Formato**: contenedor, tamaño.
- **Origen**: quién lo creó o de dónde se obtuvo.
- **Licencia**: texto de la licencia o "propio del proyecto".
- **Fecha de incorporación**: fecha y fase.
- **Uso**: dónde se usa.
- **Estado**: `verificado`, `pendiente de verificar`, `retirado`.
- **Notas**: observaciones relevantes (compresión, decoder, etc.).

Cuando un asset se reemplaza, la entrada anterior se marca `retirado` con fecha y se agrega la nueva. No borrar historial.

Fuentes seguras para iniciar (sección 7.3 del plan): Poly Haven (CC0), ambientCG (CC0). Otros modelos, sonidos y música requieren revisión individual de licencia. Los recursos encontrados en buscadores no se reutilizan automáticamente.

## Entradas

### K17-GLB-001 — Cabaña de prueba (G0)

- **Archivo**: `public/assets/cabana-g0.glb`
- **Formato**: glTF 2.0 binario, 4.860 bytes.
- **Origen**: generado por el equipo del proyecto como placeholder geométrico (`generator: "Kilómetro 17 G0"`). 24 nodos, 6 meshes, 6 materiales.
- **Licencia**: propio del proyecto; pendiente de verificar si se sustituye por un asset externo.
- **Fecha de incorporación**: 10/11/2026 (G0).
- **Uso**: referencia de carga GLB y visualización de cabaña en G0, G1 y G2.
- **Estado**: retirado el 30/12/2026. Era un placeholder; el archivo y su carga se eliminaron (queda en el historial de Git).

### K17-MAT-001 — Grava fina

- **Archivo**: generado en cliente (`src/level-decoration.ts`, función `tile`).
- **Formato**: textura procedimental 64 × 64 px, RGBA8, mipmaps.
- **Origen**: propio del proyecto.
- **Licencia**: propio del proyecto.
- **Fecha de incorporación**: 10/11/2026 (G2).
- **Uso**: suelo y camino, solo como respaldo si no cargan K17-TEX-002 y K17-TEX-003 (desde el 30/12/2026).
- **Estado**: verificado.

### K17-MAT-002 — Tablones y veta

- **Archivo**: generado en cliente (`src/level-decoration.ts`).
- **Formato**: textura procedimental 64 × 64 px, RGBA8, mipmaps.
- **Origen**: propio del proyecto.
- **Licencia**: propio del proyecto.
- **Fecha de incorporación**: 10/11/2026 (G2).
- **Uso**: madera, porche, interior.
- **Estado**: verificado.

### K17-MAT-003 — Óxido sobre acero

- **Archivo**: generado en cliente (`src/level-decoration.ts`).
- **Formato**: textura procedimental 64 × 64 px, RGBA8, mipmaps.
- **Origen**: propio del proyecto.
- **Licencia**: propio del proyecto.
- **Fecha de incorporación**: 10/11/2026 (G2).
- **Uso**: portón y metal.
- **Estado**: verificado.

### K17-MAT-005 — Corteza de pino (procedural)

- **Archivo**: generado en cliente (`src/level-decoration.ts`, función `tile` / `normalTile`).
- **Formato**: textura procedimental 128 × 128 px RGBA8 (difusa + normal derivada), mipmaps.
- **Origen**: propio del proyecto (mejora visual FASE 3a, árboles semi-realistas).
- **Licencia**: propio del proyecto.
- **Fecha de incorporación**: 10/11/2026 (FASE 3a, árboles).
- **Uso**: Leña, soporte del pozo y bosque procedural de respaldo.
- **Estado**: verificado (typecheck, lint, build, unit, e2e G1+G2).
- **Notas**: Los GLB originales K17-GLB-002 y K17-GLB-003 son la ruta normal del bosque.

### K17-MAT-004 — Luz horneada del porche

- **Archivo**: generado en cliente (`src/level-decoration.ts`).
- **Formato**: textura procedimental 64 × 64 px, RGBA8, mipmaps.
- **Origen**: propio del proyecto.
- **Licencia**: propio del proyecto.
- **Fecha de incorporación**: 10/11/2026 (G2).
- **Uso**: lightmap del porche (canal UV 0).
- **Estado**: verificado.

### K17-GLB-002 y K17-GLB-003 — Pino alto y pino abierto (versión procedural, retirada)

- **Formato**: glTF 2.0 binario, 339.996 bytes y 9.368 triángulos por variante, con color por vértice.
- **Origen y licencia**: propios del proyecto, generados por Mr. Design con `scripts/generate-pines.py` (script eliminado; queda en el historial de Git).
- **Fecha de incorporación**: 10/11/2026 (FASE 3).
- **Estado**: retirado el 30/12/2026, reemplazado por la versión texturizada.

### K17-GLB-002 y K17-GLB-003 — Pino alto y pino abierto (texturizados)

- **Archivos**: `public/assets/trees/pino-alto.glb` y `public/assets/trees/pino-abierto.glb`.
- **Formato**: glTF 2.0 binario. Alto: 503.420 bytes y 4.680 triángulos. Abierto: 438.320 bytes y 3.130 triángulos. Atlas de ramas PNG 1024 px (MASK, doble cara) y corteza JPEG 512 px incrustados.
- **Origen**: geometría propia generada con `scripts/generate-pines.mjs`. Texturas derivadas de `assets/source/trees/pino-ramas.jpeg` y `pino-corteza.jpeg`, imágenes generadas con Google Gemini por el usuario para este juego. La imagen usada como guía de silueta (`pino-referencia.jpeg`) se quitó del repositorio; queda en el historial de Git.
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: árboles del camino y bosque perimetral, instanciados por sector.
- **Estado**: verificado en Chrome headless con WebGL2. Sin decodificador.

### K17-GLB-010 y K17-GLB-011 — Llaves antiguas

- **Archivos**: `public/assets/keys/cobertizo.glb` y `public/assets/keys/sotano.glb`.
- **Formato**: GLB 2.0, 222.672 y 260.568 bytes (optimizados). Silueta extruida con bisel, caña torneada y textura JPEG de 512 × 256 px incrustada.
- **Origen**: geometría y textura derivadas con `scripts/generate-keys.mjs` de imágenes generadas con Google Gemini por el usuario (`assets/source/keys/`). La del sótano se tiñe a acero azulado.
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: llaves recogibles en la cocina y la oficina de la cabaña.
- **Estado**: revisadas con un render propio; pendiente de verificar en el juego.

### K17-GLB-018 — Manivela del portón

- **Archivo**: `public/assets/crank/manivela.glb`.
- **Formato**: GLB 2.0, 144.484 bytes (optimizado), 4.176 triángulos. Cubo, eje y mango torneados, punta cuadrada, brazo extruido y textura JPEG de 512 × 512 px incrustada.
- **Origen**: geometría y textura derivadas con `scripts/generate-crank.mjs` de una imagen generada con Google Gemini por el usuario (`assets/source/crank/`).
- **Licencia**: no hay una licencia declarada para la imagen fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: manivela recogible del sótano e instalada en el seguro del portón.
- **Estado**: revisada con un render propio; pendiente de verificar en el juego.

### K17-GLB-012 — Pasto del bosque (color por vértice, retirado)

- **Formato**: GLB 2.0, 52.500 bytes. Matas de 418, 550 y 628 triángulos.
- **Origen y licencia**: original del proyecto, generado con `scripts/generate-grass.py` (script eliminado; queda en el historial de Git).
- **Fecha de incorporación**: 10/11/2026 (FASE 3).
- **Estado**: retirado el 30/12/2026, reemplazado por la versión con tarjetas texturizadas.

### K17-GLB-012 — Pasto del bosque (texturizado)

- **Archivo**: `public/assets/grass/pasto-del-bosque.glb`.
- **Formato**: GLB 2.0, 226.576 bytes. Matas rastrera, mixta y espigada de 48 triángulos cada una (6 tarjetas, ambas caras). Atlas PNG 1024 px (MASK) incrustado.
- **Origen**: geometría propia generada con `scripts/generate-grass.mjs`. Textura derivada de `assets/source/ground/pasto-matas.jpeg`, imagen generada con Google Gemini por el usuario.
- **Licencia**: no hay una licencia declarada para la imagen fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: suelo exterior del predio, instanciado por sector y variedad.
- **Estado**: geometría inspeccionada; pendiente de verificar en el juego.

### K17-TEX-002 y K17-TEX-003 — Suelo de bosque y camino

- **Archivos**: `public/assets/ground/suelo-bosque.webp` y `public/assets/ground/suelo-camino.webp`.
- **Formato**: WebP 1024 px, 358.466 y 301.890 bytes. Cada repetición cubre 2 x 2 m.
- **Origen**: derivadas con `scripts/generate-ground.mjs` de imágenes generadas con Google Gemini por el usuario (`assets/source/ground/`).
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: suelo exterior y caminos.
- **Estado**: pendiente de verificar en el juego.

### K17-GLB-013 — Bidón FUEL

- **Archivo**: `public/assets/props/bidon-fuel.glb`.
- **Formato**: GLB 2.0, 180.844 bytes, 5.236 triángulos y seis materiales. Letras modeladas en ambos lados.
- **Origen y licencia**: original del proyecto, generado por Mr. Design con `scripts/generate-fuel-can.py`.
- **Fecha de incorporación**: 10/11/2026 (FASE 3).
- **Uso**: combustible recogible junto a la leña del cobertizo.
- **Estado**: geometría y dimensiones verificadas con el inspector de GLB.

### K17-GLB-014 y K17-GLB-015 — Generador portátil y fusible cerámico

- **Archivos**: `public/assets/props/generador.glb` y `public/assets/props/fusible.glb`.
- **Formato**: GLB 2.0, 209.292 bytes y 5.804 triángulos para el generador, 57.040 bytes y 1.484 triángulos para el fusible.
- **Origen y licencia**: originales del proyecto, generados por Mr. Design con `scripts/generate-generator-kit.py`.
- **Fecha de incorporación**: 10/11/2026 (FASE 3).
- **Uso**: generador interactivo del cobertizo y fusible de repuesto recogible.
- **Estado**: geometría, dimensiones y apoyos verificados con el inspector de GLB. Sin texturas externas ni decodificadores.

### K17-GLB-016 — Brazos del jugador

- **Archivo**: `public/assets/player/brazos.glb`.
- **Formato**: GLB 2.0, 286.832 bytes y 10.752 triángulos, con color por vértice y UV a escala real.
- **Origen y licencia**: original del proyecto, generado con `scripts/generate-arms.mjs` (y optimizado con `scripts/optimize-glb.mjs`).
- **Uso**: vista en primera persona, puños con guantes de trabajo y mangas de campera. Los brazos cuelgan fuera de cuadro en reposo, braceando al caminar y bombeando al correr (animación procedural).
- **Estado**: geometría revisada con un render propio; pendiente de verificar en el juego.

### K17-GLB-017 — Mano enguantada con linterna

- **Archivo**: `public/assets/player/linterna.glb`.
- **Formato**: GLB 2.0, 221.656 bytes y 7.940 triángulos, con color por vértice y UV a escala real.
- **Origen y licencia**: original del proyecto, generado con `scripts/generate-arms.mjs` (y optimizado con `scripts/optimize-glb.mjs`).
- **Uso**: mano derecha con la linterna encendida (tecla F). Sin él, la linterna funciona sin modelo en la mano.
- **Estado**: geometría y jerarquía inspeccionadas; pendiente de verificar en el juego.

### K17-TEX-012 a K17-TEX-014 — Brazos y linterna

- **Archivos**: `public/assets/player/cuero-guante.webp`, `tela-campera.webp` y `metal-linterna.webp`, más `cuero-guante-normal.webp` y `tela-campera-normal.webp`.
- **Formato**: WebP opaco de 512 × 512 px, tileable (cuero 12 cm, tela 15 cm, metal 10 cm); color 61.272, 32.698, 6.442 bytes; normales 119.718 y 122.650 bytes.
- **Origen**: derivadas con `scripts/generate-arm-textures.mjs` de imágenes generadas con Google Gemini por el usuario (`assets/source/player/`). El script atenúa la iluminación pintada, funde las costuras y deriva los normales.
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: guantes, mangas, puños y cuerpo de la linterna. Sin ellas queda el color por vértice.
- **Estado**: pendiente de verificar en el juego.

### K17-TEX-004 a K17-TEX-006 — Puertas de la cabaña y del cobertizo

- **Archivos**: `public/assets/doors/puerta-cabana.webp`, `puerta-cobertizo.webp` y `puerta-interior.webp`.
- **Formato**: WebP opaco, 87.718, 146.286 y 110.114 bytes.
- **Origen**: derivadas con `scripts/generate-doors.mjs` de imágenes generadas con Google Gemini por el usuario (`assets/source/doors/`). En la del cobertizo el candado se separa en un parche y en la interior se borra el pasador pintado.
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: puertas de dos hojas de la cabaña y del cobertizo. Sin ellas quedan hojas lisas de madera.
- **Estado**: pendiente de verificar en el juego.

### K17-TEX-007 a K17-TEX-011 — Superficies de las construcciones

- **Archivos**: `public/assets/surfaces/pared-tablas.webp`, `techo-chapa.webp`, `madera-marcos.webp`, `piedra.webp` y `piso-tablas.webp`.
- **Formato**: WebP opaco de 1024 × 1024 px (2 × 2 m, tileable); 184.246, 183.870, 156.268, 221.530 y 186.272 bytes.
- **Origen**: derivadas con `scripts/generate-surfaces.mjs` de imágenes generadas con Google Gemini por el usuario (`assets/source/surfaces/`). El script funde las costuras entre bordes opuestos.
- **Licencia**: no hay una licencia declarada para las imágenes fuente. Pendiente revisar los términos de Google Gemini antes del lanzamiento.
- **Fecha de incorporación**: 30/12/2026.
- **Uso**: tanda 1, integradas el 30/12/2026. `pared-tablas` en paredes y hastiales de la cabaña y el cobertizo; `techo-chapa` en faldones, cumbrera, remate y techo del cobertizo; `madera-marcos` en marcos, pilares, alero y muebles; `piedra` en chimenea, estufa, mesada, pozo y rampa; `piso-tablas` en porche y tarima. Sin ellas queda el material anterior.
- **Estado**: pendiente de verificar en el juego.

## Optimización de peso (30/12/2026)

Brazos, props, llaves y manivela se procesan con `scripts/optimize-glb.mjs`: vértices soldados y normales en 8 bits (`KHR_mesh_quantization`, sin decodificador). Hay que volver a correrlo si un generador reescribe esos archivos. Las imágenes de `assets/source/` están reducidas; los originales se guardan fuera del repositorio.

### K17-TEX-001 — Tableros del croquis y del registro

- **Archivos**: `public/assets/documents/croquis.webp` (801 × 640 px) y `registro.webp` (758 × 640 px), 152230 bytes en total.
- **Origen**: imágenes generadas con Gemini (`assets/source/documents/`, reducidas a 1536 × 1152; original fuera del repositorio). `scripts/generate-documents.mjs` quita el fondo magenta y recorta al tablero. Desde el 31/12/2026 el script tapa el dibujo del croquis y traza el plano real de la finca con las cuatro postas. Desde el 31/12/2026 el del registro parte de `tablero-hoja.jpeg` (Google Gemini, reducida a 1023 × 1280): el script lo ensancha con `surfaces/madera-marcos.jpeg` y le dibuja trazos manuscritos que no forman palabras. La imagen anterior, `registro.jpeg`, se quitó del repositorio; queda en el historial de Git.
- **Licencia**: sin declarar.
- **Uso**: tableros de las paredes laterales de la cabaña, de 0,70 m de alto y ancho según la imagen. Sin ellos queda una tabla con una hoja lisa.
- **Estado**: pendiente de verificar en el juego.

### K17-TEX-015 a K17-TEX-018 — Vallas, ventana, lámina y chapa de postas

- **Archivos**: `public/assets/surfaces/valla-tablones.webp` (1024 px, 185902 bytes), `cabin/ventana.webp` y `cabin/ventana-luz.webp` (510 × 512 px, 55486 bytes entre las dos), `cabin/mapa-pared.webp` (710 × 512 px, 76644 bytes) y `signs/chapa-posta.webp` (384 × 512 px, 13064 bytes).
- **Origen**: imágenes generadas con Google Gemini por el usuario para este juego (`assets/source/surfaces/`, `cabin/` y `signs/`, reducidas; originales fuera del repositorio), procesadas con `scripts/generate-surfaces.mjs` y `scripts/generate-props.mjs`.
- **Licencia**: sin declarar.
- **Fecha de incorporación**: 31/12/2026.
- **Uso**: vallas y corredor de salida, ventana del porche, lámina de la cabaña y fondo de las cuatro placas de postas. Sin ellas quedan las piezas lisas anteriores.
- **Estado**: pendiente de verificar en el juego.

## Iconos de la mochila (30/12/2026)

`public/assets/icons/`: cinco WebP de 192 px (26774 bytes en total) renderizados desde los GLB de llaves, fusible, bidón y manivela con `scripts/generate-icons.mjs`. Heredan el origen y la licencia de cada modelo. Hay que regenerarlos si cambia alguno.

## Letras de la intro (31/12/2026)

Se usan solo en la pizarra de la intro (`src/chalkboard.ts`). Archivos «latin» sin modificar, tomados de los paquetes `@fontsource` 6.0.0.

| ID           | Archivo                            | Fuente y autoría                           | Licencia   | Uso             |
| ------------ | ---------------------------------- | ------------------------------------------ | ---------- | --------------- |
| K17-FONT-001 | `public/assets/fonts/tiza.woff2`   | Covered By Your Grace, de Kimberly Geswein | OFL 1.1    | Texto en tiza   |
| K17-FONT-002 | `public/assets/fonts/sangre.woff2` | Rock Salt, de Sideshow                     | Apache 2.0 | Texto en sangre |

La pizarra, el grano de la tiza, la sangre y los sonidos de escritura se generan en el cliente y son propios del proyecto.

## Pendientes

- Registrar cada GLB, imagen, audio o fuente externa que se incorpore en FASE 3 con su licencia individual.
- Validar compresión (meshopt, KTX2/Basis) y registrar decoders necesarios antes de adoptarlos.

## Assets pendientes (FASE 3)

Tabla de recursos futuros referenciados en `manifest.json`. Fuentes sugeridas según sección 7.3 del plan: Poly Haven (CC0) y ambientCG (CC0). Otros requieren revisión individual.

| ID          | Descripción                                  | Fuente sugerida                 | Licencia esperada | Estado    |
| ----------- | -------------------------------------------- | ------------------------------- | ----------------- | --------- |
| K17-GLB-004 | Árbol variante 3 (bosque perimetral)         | Poly Haven / propio             | CC0 o propio      | pendiente |
| K17-GLB-005 | Interior de cabaña (cocina, oficina, sótano) | Poly Haven / propio             | CC0 o propio      | pendiente |
| K17-GLB-006 | Cobertizo                                    | Poly Haven / propio             | CC0 o propio      | pendiente |
| K17-GLB-007 | Pozo                                         | Poly Haven / propio             | CC0 o propio      | pendiente |
| K17-GLB-008 | Camino de tierra                             | Poly Haven / ambientCG / propio | CC0 o propio      | pendiente |
| K17-GLB-009 | Portón de hierro                             | Poly Haven / propio             | CC0 o propio      | pendiente |
| K17-AUD-001 | Sonidos 3D y ambientación                    | revisión individual             | por definir       | pendiente |

## Compresión y decoders (pendiente)

- Pipeline de compresión con **glTF Transform** (inspección, reducción de dimensiones, eliminación de nodos innecesarios) pendiente de validar cuando se incorporen assets de mayor tamaño.
- Compresión **meshopt** y texturas **KTX2/Basis** solo se adoptarán tras verificar carga en WebGL2 (y WebGPU si está en alcance) y registrar los decoders necesarios.
