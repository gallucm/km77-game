# Diseño del MVP

## Historia

Son las 23:47. Un conductor te deja adentro de una propiedad forestal, se va y el portón baja. El registro del guardia cuenta que no es la primera vez. Cuando salís caminando, el registro escribe tu hora.

## Partida

El portón tiene tres trabas que se resuelven en cualquier orden:

1. **Corriente.** Poner el fusible y el combustible en el generador del cobertizo.
2. **Seguro manual.** Poner la manivela en la caja del pilar y girarla.
3. **Clave.** Los números de las cuatro postas, en el orden de la ronda.

La cabaña está abierta. El cobertizo y el sótano se abren con llaves. Equivocarse de objeto no cuesta nada. Un error en la clave apaga el panel 6 segundos.

Se corre manteniendo Shift, unos 7 segundos de corrido. El aire vuelve de a poco al dejar de correr. Sin aire, hay que recuperar un tercio para volver a correr.

## Sorteo

Cada noche sale de un código de seis letras y números. El mismo código da la misma noche.

- Cuatro cifras distintas, una por posta.
- Un orden de ronda y tres reglas que lo describen. Las tres hacen falta y dan una sola solución.
- Dos llaves en dos de ocho lugares, siempre sin nada cerrado en el medio.
- Fusible, bidón y manivela: uno en el cobertizo, uno en el sótano y uno en el patio.

Las reglas impiden que una noche quede sin solución, y las pruebas lo verifican con miles de partidas al azar.

## Tensión

No hay enemigo ni forma de perder.

- Al encender el generador aparecen huellas ajenas y los faroles que dejás atrás se apagan.
- Al volver al portón, los insectos se callan y suena un golpe a tu izquierda. Pasa una sola vez.
- Si pasan 4 minutos sin avances, titila un farol cerca de lo que falta. Se apaga desde Ajustes.

La hora del final es 23:47 más lo que duró la partida. El registro de la partida siguiente recuerda esa hora.

## Calidades

|                                 | Baja    | Media                | Alta                    |
| ------------------------------- | ------- | -------------------- | ----------------------- |
| Materiales                      | simples | con relieve y brillo | con relieve y brillo    |
| Faroles con luz propia a la vez | 3       | 5                    | 7                       |
| Sombras de faroles              | no      | 1                    | 3                       |
| Niebla iluminada y resplandor   | no      | sí                   | sí, con haz de linterna |
| Oclusión ambiental              | no      | no                   | sí                      |

La luz fija (cielo y un rebote de los faroles) viene precalculada en las tres. El juego empieza en Baja y sugiere subir si la placa responde rápido.

## Textos nuevos para revisar

Estos textos no estaban en el plan aprobado:

- «Anoche, HH:MM. Salió caminando.» y «… en el portón. La misma persona.», en el registro de la segunda partida.
- «El generador arranca. Afuera, algo cambió.»
- Subtítulos: «El auto se aleja. El portón baja.», «Un farol se apaga detrás de vos.», «Los insectos se callan.», «El portón sube.»
- Las descripciones cortas de los objetos en la mochila.

También son nuevos los faroles a querosén, que explican por qué hay luz antes de encender el generador, y la rejilla del sótano por donde entra la luna.
