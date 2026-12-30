# QA: modal de victoria y ranking local

## Verificado

- `npm run check`: pasa, 124/124 tests unitarios.
- Prueba de humo en navegador headless con pointer lock simulado: escape con apertura del modal, teclas apretadas al escapar, cierre sin guardar y recarga, errores de guardado y «Nuevo juego» sin borrar el ranking.

## Pendiente de prueba manual (Cristian)

- Escapar con el mouse real y anotar el tiempo.
- Que el tiempo no avance en pausa.
- Ver el ranking con dos nombres distintos.

## Sin probar

- Escapar con una partida guardada antes de este cambio (modal sin tiempo).

## Observaciones

- «Nuevo juego» desde una partida ganada descarta sin confirmar un tiempo no anotado.
- El ranking es local y editable desde el navegador. Al pasar a base de datos, el tiempo no se puede validar en el cliente.

## Manivela en dos pasos

`pantallita` probó en navegador headless, con el código ya aceptado: carteles, giro, E repetido, pausa a mitad de giro, apertura posterior del portón y recarga.

Pendiente de prueba manual (Cristian): el sonido del giro y la traba, y el orden seguro antes que código.
