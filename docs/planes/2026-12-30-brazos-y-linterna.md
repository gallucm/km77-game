# Brazos en primera persona y linterna en mano

**Objetivo:** brazos con mejor aspecto y una linterna visible en la mano al encenderla con F, de la que se vea salir la luz.

**Fuera de alcance:** haz volumétrico largo, batería, guardar el estado de la linterna, gestos al interactuar (opcional, más adelante).

**Decisiones:** brazos generados por script en Node, con guantes de trabajo (los dedos actuales no pueden agarrar nada y la piel no admite texturas). Mano izquierda abajo, fuera de cuadro, con la linterna encendida. Se mantienen alcance y ángulos de la luz.

| Fase | Contenido                                                             | Imágenes                                         | Estado |
| ---- | --------------------------------------------------------------------- | ------------------------------------------------ | ------ |
| 1    | Linterna, mano de agarre, animación de F, sonido, lente y halo        | Ninguna                                          | Hecha  |
| 2    | Brazos nuevos con guantes y mangas, menos triángulos, UV              | Ninguna                                          | Hecha  |
| 3    | Texturas, mancha de luz (cookie), luz y tone mapping sobre los brazos | `tela-campera`, `cuero-guante`, `metal-linterna` | Hecha  |

Las imágenes van en `assets/source/player/`.

**Verificación:** `npm run typecheck`, `npm run lint`, `npm run build`. La prueba manual la hace Cristian.
