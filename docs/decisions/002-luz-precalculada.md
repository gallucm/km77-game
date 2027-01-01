# ADR-002: luz precalculada con un script propio

**Estado:** aceptada el 1/1/2027. Cambia un punto del roadmap, que preveía Blender.

El escenario se define con datos en `src/world/layout.ts`. `npm run bake` calcula por vértice cuánta luz llega del cielo y de un rebote de cada farol, y la guarda en `public/assets/luz.bin`.

Así la imagen, los choques y la luz salen de la misma fuente, y cualquiera puede rehacer el cálculo en segundos sin instalar Blender. Cada farol se guarda por separado: cuando se apaga, también se apaga su rebote.

**Costo:** el detalle depende de la cantidad de vértices. Las sombras finas las dan las luces en tiempo real. Una prueba falla si el escenario cambió y no se recalculó la luz.
