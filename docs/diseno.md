# Diseño del MVP

## Historia

Son las 23:47. Un conductor te deja adentro de una propiedad forestal, se va y el portón baja. El registro del guardia cuenta que no es la primera vez. Cuando salís caminando, el registro escribe tu hora.

## Partida

El portón tiene tres trabas que se resuelven en cualquier orden:

1. **Corriente.** Poner el fusible y el combustible en el generador del cobertizo.
2. **Seguro manual.** Poner la manivela en la caja del pilar y girarla.
3. **Clave.** Los números de las cuatro postas, en el orden de la ronda.

La cabaña está abierta. El cobertizo y el sótano se abren con llaves. Equivocarse de objeto no cuesta nada. Un error en la clave apaga el panel 4 segundos, y cada error suma 4 más, hasta 20; en difícil, apaga el generador.

Se corre manteniendo Shift, unos 7 segundos de corrido. El aire vuelve de a poco al dejar de correr. Sin aire, hay que recuperar un tercio para volver a correr.

## Sorteo

Cada noche sale de un código de seis letras y números. El mismo código da la misma noche.

- Cuatro cifras distintas, una por posta.
- Un orden de ronda y tres reglas que lo describen. Las tres hacen falta y dan una sola solución.
- Dos llaves en dos de ocho lugares, siempre sin nada cerrado en el medio.
- Fusible, bidón y manivela: uno en el cobertizo, uno en el sótano y uno en el patio.

Las reglas impiden que una noche quede sin solución, y las pruebas lo verifican con miles de partidas al azar.

## El bosque aprende tu nombre

Al empezar se pide un nombre, opcional. Sin nombre, el bosque escribe NADIE. Se usa el primer nombre, en mayúsculas, sin acentos y hasta 12 letras. Queda solo en el navegador.

El bosque lo aprende con el tiempo jugado y con cada clave equivocada. Cada letra nueva se escucha en un vidrio de la cabaña y queda escrita en las tres ventanas. Desde la mitad del nombre hay una figura en una ventana, que cambia de lugar con cada letra y se va si te acercás. Con el nombre completo hay una en cada ventana.

|                                | Media                | Difícil              |
| ------------------------------ | -------------------- | -------------------- |
| Mitad del nombre               | 15 minutos           | 12 minutos y medio   |
| Nombre completo sin errores    | 45 minutos           | 25 minutos           |
| Primera clave equivocada       | 1/20 del nombre      | 1/8 del nombre       |
| Las siguientes                 | el doble, el triple… | el doble, el triple… |
| Errores que lo completan solos | 6                    | 4                    |

En media la primera mitad va más rápido que la segunda: la amenaza se nota en una noche normal y quien se pierde tiene aire. El porqué está en el [ADR-006](decisions/006-curva-de-dificultad.md).

Nunca cierra el camino: el portón se abre y se cruza igual. Con el portón abierto deja de aprender.

- **Final de siempre:** «HH:MM. Salió caminando.»
- **Si completó el nombre:** el registro escribe lo mismo, lo tacha y pone «NOMBRE se quedó.» La partida siguiente lo recuerda.

## Dificultad

Media es el juego de siempre, con el bosque lento. La misma noche esconde lo mismo en las dos. En difícil cambia esto:

- El guardia anota cuatro reglas indirectas: qué no va primero, qué no va último, qué va antes y qué no va seguido. Nunca da un lugar exacto. Las cuatro hacen falta y dan una sola solución.
- El anotador no resume las reglas: hay que volver al registro, que se relee desde la mochila.
- Una clave equivocada ahoga el generador. Hay que volver al cobertizo a arrancarlo.
- El farol que ayuda no titila.

## Ranking

Hay dos tablas: la de todos, online, y la de este navegador. Cada una tiene una lista por dificultad.

En la de este navegador, cada nombre ocupa un lugar, con su mejor tiempo y la noche en que lo hizo.

- Tienen puesto quienes salieron caminando.
- Si el bosque completó el nombre, figura en «Se quedaron», sin puesto. Sale de ahí al salir caminando.
- Quedarse no borra un tiempo ya logrado.
- La pausa no cuenta. Leer, sí.

En la online:

- Se elige al empezar una noche, con una casilla marcada de entrada. Se publican nombre, tiempo y noche.
- Solo entra quien salió caminando y dijo un nombre. Muestra los 50 mejores.
- Dos personas con el mismo nombre ocupan lugares distintos.
- Sin conexión, el tiempo queda anotado y se manda la próxima vez que se abra el juego.

## Tensión

No hay enemigo ni forma de quedar trabado.

- Al encender el generador aparecen huellas ajenas y los faroles que dejás atrás se apagan.
- Al volver al portón, los insectos se callan y suena un golpe a tu izquierda. Pasa una sola vez.
- Si pasan 3 minutos sin avances y falta encontrar algo, titila un farol cerca. Si solo falta deducir la clave, espera 5. Solo en media. Se apaga desde Ajustes.

La hora del final es 23:47 más lo que duró la partida. El registro de la partida siguiente recuerda esa hora.

## Sonido

Son grabaciones reales, mezcladas con `scripts/sonidos.py`. Nada se sintetiza: los tonos y golpes metálicos de la primera versión se sacaron porque sonaban artificiales. Orden de volumen, de menor a mayor: interiores, viento, pasos, acciones, avisos y golpes.

- **Ambiente por lugar.** Afuera, viento y grillos; cabaña y cobertizo, viento apagado y madera que se acomoda; sótano, gotas. Cada tanto, un búho, hojas o una rama. No son pistas.
- **Eco por lugar.** Bosque, madera y piedra. En Baja es corto y de un canal; en Media y Alta, largo y estéreo.
- **El bosque que aprende.** Cuanto más sabe del nombre, menos grillos y más cerca las hojas y las ramas. El búho se calla en la mitad.
- **Paredes.** Lo que suena en otro ambiente llega apagado. El dedo en el vidrio y el generador que se ahoga se oyen desde cualquier lado, porque avisan algo.
- **Portón.** Al bajar, el roce crece hasta el golpe contra el piso, rebota y queda trabado. Al subir, se destraba, corre y frena arriba.
- **Corriente.** El motor se oye desde afuera y tiembla apenas en la cabaña.
- **Pasos.** Pasto, tierra, madera y piedra.

## Calidades

|                                 | Baja    | Media                | Alta                    |
| ------------------------------- | ------- | -------------------- | ----------------------- |
| Materiales                      | simples | con relieve y brillo | con relieve y brillo    |
| Faroles con luz propia a la vez | 3       | 5                    | 7                       |
| Sombras de faroles              | no      | 1                    | 3                       |
| Niebla iluminada y resplandor   | no      | sí                   | sí, con haz de linterna |
| Oclusión ambiental              | no      | no                   | sí                      |
| Eco                             | corto   | largo, estéreo       | largo, estéreo          |

La luz fija (cielo y un rebote de los faroles) viene precalculada en las tres. El juego empieza en Baja y sugiere subir si la placa responde rápido.

## Textos nuevos para revisar

Estos textos no estaban en el plan aprobado:

- «Anoche, HH:MM. Salió caminando.» y «… en el portón. La misma persona.», en el registro de la segunda partida.
- «El generador arranca. Afuera, algo cambió.»
- Subtítulos: «El auto se aleja. El portón baja.», «Un farol se apaga detrás de vos.», «Los insectos se callan.», «El portón sube.»
- Las descripciones cortas de los objetos en la mochila.
- «Algo chirría contra un vidrio de la cabaña.», «Un dedo chirría contra un vidrio.», «El bosque aprendió tu nombre.» y «NOMBRE se quedó.»
- «Código incorrecto. El generador se ahogó y todo se apagó.» y «El generador vuelve a arrancar.»
- En difícil: «Nunca arranco por…», «Nunca termino en…» y «Entre… y… siempre paso por otra posta.»

También son nuevos los faroles a querosén, que explican por qué hay luz antes de encender el generador, y la rejilla del sótano por donde entra la luna.
