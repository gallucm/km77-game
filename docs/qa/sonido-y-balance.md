# Verificación del sonido y el balance

Fecha: 2/1/2027. Rama: `feature/sonido-y-balance`.

## Verificado

- `npm run check`: tipos, lint, formato, pruebas y build.
- Volumen de cada sonido, calculado en un navegador automatizado desde el lugar donde se escucha (LUFS momentáneo, ajustes de fábrica):

| Sonido                          | Antes | Ahora |
| ------------------------------- | ----- | ----- |
| Viento afuera                   | -31   | -36   |
| Paso en tierra                  | -57   | -35   |
| Paso en madera                  | -47   | -35   |
| Agarrar algo                    | -53   | -30   |
| Dedo en el vidrio, desde portón | -59   | -32   |
| Generador que se ahoga, ídem    | -48   | -22   |
| Golpe, en parlantes chicos      | -58   | -33   |

- El momento más cargado que se armó, con portón, golpe, vidrio y motor juntos, no satura: pico de -1 dB.
- Curva del nombre, errores crecientes, panel y farol: con pruebas.
- Una partida guardada antes de estas reglas se abre.
- En un navegador automatizado, en Baja y Alta: cada lugar, generador, claves equivocadas, letras, pausa y cambio de calidad con sonido activo y sin errores. El mouse se simuló y entre lugares se saltó sin caminar.

## Pendiente

- Escucharlo. Los volúmenes están medidos, pero nadie juzgó cómo suena.
- Si los tiempos son buenos con gente. La simulación supone unos 16 minutos para una primera noche en media y 19 en difícil.
- El costo del eco en una computadora vieja.
