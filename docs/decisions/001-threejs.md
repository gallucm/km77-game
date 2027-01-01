# ADR-001: Three.js en lugar de PlayCanvas

**Estado:** aceptada el 1/1/2027 por Cristian.

El juego se rehace en la web, sin instalar, con imagen destacable y una calidad Baja para computadoras viejas. Se compararon Three.js, Godot 4 y PlayCanvas.

Se usa Three.js con `WebGLRenderer` y TypeScript. Permite escribir la niebla, el haz de la linterna y el resplandor a medida, y apagarlos por completo en Baja. `WebGPURenderer` sigue siendo experimental.

**Costo:** hace falta WebGL 2. Las placas con DirectX 10.0, comunes hacia 2008, pueden no tenerlo en el navegador. Cristian aceptó ese riesgo.
