# Verificación del sonido y el balance

Fecha: 2/1/2027. Rama: `feature/sonido-y-balance`.

## Verificado

- `npm run check`: tipos, lint, formato, pruebas y build.
- Volumen de cada sonido, calculado en un navegador automatizado desde el lugar donde se escucha (LUFS momentáneo, ajustes de fábrica). Viento, cerca de -36; pasos, de -41 a -32; acciones, de -37 a -22; portón y golpe, de -22 a -20. El momento más cargado que se armó no satura.
- Todos los archivos de sonido que pide el juego existen, y no sobra ninguno: con una prueba.
- Las grabaciones se eligieron y mezclaron mirando espectrogramas, sin escucharlas.
- Curva del nombre, errores crecientes, panel y farol: con pruebas.
- Una partida guardada antes de estas reglas se abre.
- En un navegador automatizado, en Baja y Alta: cada lugar, generador, claves equivocadas, letras, pausa y cambio de calidad con sonido activo y sin errores. El mouse se simuló y entre lugares se saltó sin caminar.

## Pendiente

- Escucharlo. Los volúmenes están medidos, pero nadie juzgó cómo suena.
- Si los tiempos son buenos con gente. La simulación supone unos 16 minutos para una primera noche en media y 19 en difícil.
- Si las grabaciones elegidas quedan bien en cada lugar, sobre todo el portón.
- El costo del eco en una computadora vieja.
