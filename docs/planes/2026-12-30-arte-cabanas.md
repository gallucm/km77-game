# Arte de cabañas y construcciones

**Objetivo:** que las construcciones dejen de verse como cajas lisas, al nivel de los árboles, el suelo y las puertas.

**Fuera de alcance:** puertas y portón (aprobados), mapas de sombras nuevos, cambios de recorrido.

**Supuestos:** el arte de la cáscara se adelanta respecto del orden del roadmap (R5) porque casi no tiene riesgo de retrabajo. Texturas con Gemini; CC0 como alternativa si alguna no repite bien.

| Tanda | Contenido                                                                                                                                      | Imágenes                                                                   | Estado                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------- |
| 0     | Arreglos de geometría, UV en mundo, rotación de UV por pieza, reinicio de tintes con foto, piso del cobertizo y del umbral, quitar `cabana-g0` | Ninguna                                                                    | Hecha                           |
| 1     | Exterior y pisos                                                                                                                               | `pared-tablas`, `techo-chapa`, `madera-marcos`, `piedra`, `piso-tablas`    | Integrada                       |
| 2     | Interior y cobertizo                                                                                                                           | `pared-interior`, `cielorraso`, `pared-cobertizo`, `ventana`, `mapa-pared` | Pendiente                       |
| 3     | Sótano, muebles y props (GLB por script)                                                                                                       | `pared-sotano`, `piso-sotano`, `lena-testa`                                | Pendiente, después del playtest |

Las tileables van en `assets/source/surfaces/`; las que no repiten, en `assets/source/details/`.

**Verificación:** `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:unit`. La prueba manual la hace Cristian.
