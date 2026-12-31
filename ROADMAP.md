# ROADMAP — Kilómetro 17: El Portón

**Actualizado:** 31/12/2026 · **Base auditada:** `development` en `576ad8a` · **R0 y R1 cerrados; próximo hito: R2**

Este archivo dice **qué se hace, en qué orden y cómo se sabe que está terminado**.

| Documento                                                 | Para qué sirve                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `ROADMAP.md`                                              | Estado, orden y tareas. Si contradice las fases (sección 12) o los tickets (sección 13) del plan, vale este archivo. |
| [plan-km77-game.md](plan-km77-game.md)                    | Diseño del juego: historia, acertijos (5), eventos (6), arte y sonido (7), rendimiento (10), UX (11).                |
| [CLAUDE.md](CLAUDE.md)                                    | Reglas de trabajo y reparto de archivos por agente.                                                                  |
| [docs/decisions/](docs/decisions/) · [docs/qa/](docs/qa/) | Decisiones técnicas y resultados de pruebas.                                                                         |

## 1. Cómo trabajar con este roadmap

1. Tomar el primer hito sin cerrar. Los hitos van en orden y no se mezclan.
2. Dentro del hito, tomar una tarea cuyas dependencias estén cerradas. Cada tarea tiene un solo dueño.
3. Antes de implementar, volver a leer el código citado: las líneas pueden haberse movido.
4. Trabajar en una rama `feature/{descripcion}` creada desde `development`, con PR hacia `development`.
5. Marcar `[x]` solo cuando se cumple el criterio de «Terminado cuando», con el resultado de las pruebas en el PR. Sin capturas ni videos.
6. Un hito se cierra cuando se cumple su **gate**. Que compile no alcanza.

**Verificación de toda tarea:** `npm run typecheck`, `npm run lint`, `npm run build` y `npm run test:unit`.

**Quién prueba:** el juego lo prueba Cristian, a mano. No hay suite E2E ([ADR-005](docs/decisions/ADR-005-sin-e2e.md)). `pruebita` se usa solo cuando él lo indique.

**Navegadores automatizados:** nunca activar el pointer lock real, porque en Windows le bloquea el mouse al usuario. Inyectar el mock antes de cargar la página y cerrar siempre el navegador.

**Tamaños:** S = un cambio acotado · M = varios archivos o un módulo · L = varias sesiones de trabajo.

## 2. Dónde estamos

El juego **se puede terminar**: tres cadenas de acertijos, portón, escape y guardado funcionan. Falta corregir errores visibles, completar la narrativa y terminar el arte.

| Área               | Estado              | Detalle                                                                                                                                                                             |
| ------------------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reglas y acertijos | Sólido              | Los 176 estados alcanzables tienen camino hasta el escape                                                                                                                           |
| Guardado           | Sólido              | Versión 2: las partidas anteriores cargan y las ilegibles se avisan y se copian antes de pisarlas                                                                                   |
| Mapa y colisiones  | Corregido           | Agujero cerrado, sótano con rampa y compuerta, casa principal despejada                                                                                                             |
| Imagen             | Corregida           | Texturas y relieve arreglados                                                                                                                                                       |
| Arte               | Avanzado            | Texturas nuevas en construcciones, puertas, suelo y tableros; árboles, pasto, llaves, manivela, brazos y linterna. Sin revisar contra el gate de R5: pozo, vallas, muebles y placas |
| Audio              | Provisional         | Todo sintetizado, incluido el motor del generador con distancia. Sin control de volumen                                                                                             |
| Narrativa          | Casi toda pendiente | Intro en pizarra; sin viaje en auto ni final. De los eventos E01–E06, solo una versión parcial de E05                                                                               |
| Menús y opciones   | Básico              | Menú con Iniciar, Controles y Ajustes (calidad y sensibilidad, esta no se guarda); mochila con iconos. Faltan volumen, brillo, reducir efectos y subtítulos                         |
| Tests              | Parcial             | Unit tests de reglas, guardado, colisiones y escondites. La interfaz se prueba a mano                                                                                               |
| Herramientas       | Lista               | `npm run check` y CI en cada PR                                                                                                                                                     |

**Sobre los gates anteriores:** G0 y G1 siguen valiendo. **G2 queda reabierto en parte:** nunca se hicieron el playtest con personas ni la escucha del audio, los «lightmaps» son degradados generados en el cliente, y las métricas y la guía visual son anteriores a los modelos actuales. Eso se resuelve en R4 y R5.

## 3. Hitos

| Hito                                | Resultado                                                | Depende de |
| ----------------------------------- | -------------------------------------------------------- | ---------- |
| **R0 · Base confiable** (cerrado)   | Los chequeos corren solos y no molestan al usuario       | —          |
| **R1 · Errores visibles** (cerrado) | Nadie se cae del mapa ni pelea con el teclado del portón | —          |
| **R2 · Cimientos**                  | Se puede sumar contenido sin romper partidas             | R1         |
| **R3 · Juego completo**             | Intro, eventos, opciones y final, con arte provisional   | R2         |
| **R4 · Prueba con personas**        | Se sabe qué no se entiende, antes de invertir en arte    | R3         |
| **R5 · Arte y sonido finales**      | No quedan cajas grises ni audio provisional              | R4         |
| **R6 · Lanzamiento**                | Beta pública medida y probada                            | R5         |

**Cambio respecto del plan original:** la narrativa y la UX van **antes** que el arte final. Si el playtest obliga a mover una puerta o una pista, es barato con cajas y caro con modelos terminados.

---

### R0 · Base confiable

- [x] **R0-03 · Formato y fin de línea** — `backencito` · S
    - Archivos: `.gitattributes` nuevo, más los que corrija Prettier.
    - Problema: `npm run fmt` falla en 50 archivos por CRLF; solo 5 tienen formato incorrecto.
    - Terminado cuando: `npm run fmt` pasa en un clon limpio de Windows. Va en un PR propio, sin otros cambios.
- [x] **R0-04 · Dependencias de desarrollo** — `backencito` · S · después de R0-03
    - Archivos: `package.json`, `package-lock.json`.
    - Problema: 8 vulnerabilidades, todas de desarrollo; producción tiene 0.
    - Terminado cuando: `npm audit` no informa críticas ni altas, sin saltos de versión mayor.
- [x] **R0-05 · Comando único y CI** — `backencito` · S · después de R0-04
    - Archivos: `package.json`, `.github/workflows/`, `README.md`.
    - Terminado cuando: `npm run check` corre typecheck, lint, fmt, unit y build; GitHub lo ejecuta en cada PR; el README enlaza este roadmap.

**Gate R0 (cumplido el 30/12):** un PR muestra todos los chequeos en verde en GitHub.

---

### R1 · Errores visibles

- [x] **R1-01 · Agujero detrás de la cabaña** — `pantallita` · S · **el más grave**
    - Archivos: `src/levels/index.ts`, `src/levels/common.ts`, `src/levels/zones/basement.ts`, `src/levels/zones/perimeter.ts`.
    - Problema: hasta abrir el sótano, sus muros y su piso están deshabilitados. Rodeando la cabaña, el jugador se hunde bajo tierra (confirmado en navegador). Si abre el sótano desde ahí, los muros aparecen alrededor y puede quedar trabado (visto en simulación).
    - Terminado cuando: la colisión del sótano está siempre activa; no se puede entrar desde afuera ni con la puerta cerrada ni abierta; «Nuevo juego» deja el mapa igual que una carga limpia; la manivela no se ve ni se puede apuntar con el sótano cerrado.
- [x] **R1-02 · Teclado del portón** — `pantallita` · S
    - Archivos: `src/main.ts`.
    - Problema: al abrir el panel con E se escribe una «e». Tipear `2471` deja `e247` y el código se rechaza (confirmado en navegador).
    - Terminado cuando: el campo abre vacío y tipear `2471` con teclas reales funciona a la primera.
- [x] **R1-03 · Quitar la cabaña de prueba** — `pantallita` · S
    - Archivos: `src/game.ts`, `public/assets/cabana-g0.glb`, `assets/manifest.json`, `assets/ASSET_CREDITS.md`.
    - Problema: el modelo de la fase 0 sigue cargándose y viéndose fuera de la valla. Si falla su descarga, el juego no arranca (confirmado en navegador).
    - Terminado cuando: no se descarga ni se ve, y ningún modelo faltante impide jugar.
- [x] **R1-04 · Cerrar notas sin parpadeo ni bloqueo** — `pantallita` · S · después de R1-02
    - Archivos: `src/main.ts`, `index.html`.
    - Problema: al cerrar con Esc, el navegador puede negarse a recapturar el mouse; el menú aparece un instante; el lector de pantalla no lee el texto de la nota.
    - Terminado cuando: si la captura falla queda «Reanudar» enfocado, el menú no parpadea y el diálogo tiene `aria-describedby`. La captura real la prueba Cristian (sección 5).
- [x] **R1-05 · Checkpoint del bidón** — `backencito` · S
    - Archivos: `src/progress.ts`, `tests-unit/`.
    - Problema: el bidón está junto al cobertizo, pero al recargar se reaparece en la cabaña.
    - Terminado cuando: se reaparece cerca del cobertizo y **afuera**, aunque la puerta siga cerrada. El checkpoint `shed` actual exige la puerta abierta: revisar `isConsistent`.
- [x] **R1-06 · Tests que detecten errores de verdad** — `backencito` · M · después de R1-01 y R1-05
    - Archivos: `tests-unit/`.
    - Terminado cuando: hay una tabla con los 8 casos del portón, un caso por regla de `isConsistent`, un recorrido de todos los estados que verifica que siempre se puede escapar, y tests de `canWalkAt` que fallan si vuelve el agujero.
- [x] **R1-07 · Texturas rotas y oscuridad** — `pantallita` · M · después de R1-01
    - Archivos: `src/level-decoration.ts`, `src/levels/zones/lighting.ts`.
    - Problema: paredes, muebles y pisos se ven como bandas negras (visto en Windows con una RX 7800 XT). En G2 se veían bien. Sin linterna, el exterior queda casi negro.
    - Causa probable, sin confirmar: `normalTile` crea los mapas de normales con formato de color `PIXELFORMAT_SRGBA8`; deberían ser lineales.
    - Terminado cuando: la madera se ve como tablones, y desde la llegada se distinguen el portón, el camino y la cabaña sin linterna. Corregir las texturas antes de tocar las luces.
- [x] **R1-08 · Pino dentro del sótano** — `pantallita` · S · después de R1-01
    - Archivos: `src/levels/zones/trees.ts`.
    - Problema: la copa de un árbol atraviesa la pared del sótano (probablemente el de x -4,1; z -23,5).
    - Terminado cuando: no se ve follaje dentro de ningún ambiente.
- [x] **R1-09 · La mochila abre desde arriba** — `pantallita` · S · después de R1-04
    - Archivos: `src/main.ts`, `src/style.css`.
    - Problema: con las seis pistas, abre desplazada al final y no se ven los objetos.
    - Terminado cuando: siempre abre mostrando el título y los objetos.

**Gate R1 (cumplido el 30/12):** partida completa sin salirse del mapa, con materiales reconocibles y con el código tipeado a mano. Verificado a mano por Cristian.

---

### R2 · Cimientos

Antes de empezar, `architect` escribe el contrato en `docs/contratos/dominio-v2.md` y Cristian lo aprueba.

- [x] **R2-01 · Guardado versión 2** — `backencito` · M
    - Archivos: `src/progress.ts`, `tests-unit/`.
    - Qué: un único salto de versión que suma `introCompleted` y `triggeredEvents`. Al migrar, `tensionSeen` pasa a ser el evento `E05` e `introCompleted` queda en `true`.
    - Terminado cuando: una partida v1 real se carga sin perder nada; `loadProgress` distingue «no hay», «válida», «corrupta» e «incompatible»; una partida ilegible se respalda antes de pisarla.
    - Hecho el 31/12, junto con el aviso en el menú (parte de R2-03). Falta la prueba manual de Cristian ([QA](docs/qa/guardado-v2.md)).
- [ ] **R2-02 · Reglas fuera de la UI** — `backencito` · M · después de R2-01
    - Archivos: `src/progress.ts`, `tests-unit/`.
    - Qué: `act` y `visitZone` devuelven los eventos ocurridos; funciones puras para objetivo, inventario y si corresponde mostrar el teclado.
    - Terminado cuando: el objetivo depende de lo que el jugador descubrió, y todo tiene tests.
- [ ] **R2-03 · Dividir `main.ts`** — `pantallita` · M · después de R2-02
    - Archivos: `src/main.ts`, `src/ui/` nuevo.
    - Qué: separar menú, diálogo, HUD y sesión de juego; consumir los eventos de R2-02 en vez de comparar estados; avisar cuando una partida no se pudo leer.
    - Terminado cuando: `main.ts` solo conecta piezas y no decide reglas, sin cambios visibles salvo el aviso.
    - Avance al 31/12: `main.ts` dividido (ADR-006), adelantado a pedido de Cristian. El aviso de partida ilegible entró con R2-01. Faltan los eventos de R2-02.
- [ ] **R2-04 · Ajustes y canales de audio** — `pantallita` · M · después de R2-03
    - Archivos: `src/settings.ts` nuevo, `src/ambience.ts`.
    - Qué: volumen general, ambiente y efectos; sensibilidad, brillo, calidad, subtítulos y `reducedEffects`, en la clave `km77-game.settings`, separada de la partida.
    - Problema actual: puerta, objetos y botones suenan por fuera del volumen general, y en pausa el audio se silencia pero sigue procesando.
    - Terminado cuando: todo sonido pasa por un canal, los ajustes sobreviven a la recarga y se conserva la calidad ya guardada.
    - Avance al 30/12: existe el modal de Ajustes (calidad y sensibilidad). No hay volumen, `settings.ts` ni persistencia de la sensibilidad.
- [ ] **R2-05 · Zonas del nivel independientes** — `pantallita` · M · después de R2-02
    - Archivos: `src/levels/`.
    - Qué: cada zona devuelve sus referencias tipadas y aplica su parte del progreso; colisión y raycast pasan a funciones puras. Borrar `src/level.ts` y el código sin uso.
    - Terminado cuando: no queda `refs as LevelRefs`, y olvidarse una referencia no compila.
    - Avance al 30/12: `src/level.ts` borrado.
- [ ] **R2-06 · Pantalla de carga** — `pantallita` · M · después de R2-03 y R2-05
    - Archivos: `src/assets.ts` nuevo, `src/game.ts`, `src/ui/`.
    - Terminado cuando: hay progreso real, botón para reintentar, y el mensaje distingue «falló la descarga» de «no hay WebGL2». Incluye aviso si se pierde el contexto gráfico.
- [ ] **R2-07 · Verificación** — `pruebita` · S · al final
    - Terminado cuando: continuar una partida v1, una corrupta y una de versión futura da el resultado esperado, en unit tests y en una prueba manual de Cristian.

**En paralelo:** R2-03 y R2-05 no comparten archivos si `src/game.ts` queda para R2-06.

**Gate R2:** una partida guardada con la versión anterior continúa y se termina en la nueva.

**No hacer en R2:** sistema de componentes, motor de física, librería de estados, framework de traducción ni descarga de sectores. Para 2,2 MB de modelos no se justifican.

---

### R3 · Juego completo con arte provisional

- [ ] **R3-01 · Condiciones de eventos** — `backencito` · M
    - Archivos: `src/progress.ts`, `tests-unit/`.
    - Qué: condiciones de E01–E06 (sección 6 del plan), cada uno una sola vez y persistente. La puerta que se cierra en E03 es un estado visual: `doors.basement` significa «desbloqueada» y no cambia.
    - Terminado cuando: cada evento tiene tests de disparo, de no repetición y de recarga.
- [ ] **R3-02 · Puesta en escena de eventos** — `pantallita` · L · después de R3-01
    - Archivos: `src/levels/`, `src/ambience.ts`, `src/ui/`.
    - Terminado cuando: los seis se ven u oyen, tienen subtítulo, no interrumpen notas y con `reducedEffects` no hay destellos.
- [ ] **R3-03 · Menú, pausa y opciones** — `pantallita` · M
    - Qué: opciones de R2-04, volver al último checkpoint, salir al menú y créditos. Quitar la etiqueta «WebGL2» de la vista normal y avisar en móviles que es una experiencia de escritorio.
    - Terminado cuando: todo se maneja con teclado y «volver al checkpoint» no borra progreso.
    - Avance al 30/12: menú principal con modales de Controles y Ajustes. Faltan volver al checkpoint, salir al menú y créditos.
- [ ] **R3-04 · Mochila y diario** — `pantallita` · M · después de R3-03
    - Terminado cuando: muestra objetos, pistas y objetivo actual; Tab abre y cierra.
    - Avance al 30/12: la mochila muestra objetos con iconos y pistas, y abre con Tab. Faltan el objetivo actual y cerrar con Tab.
- [ ] **R3-05 · Puertas y rótulos** — `pantallita` · M
    - Qué: las puertas se abren en vez de desaparecer; el portón tiene sonido propio; carteles `SIN ALIMENTACIÓN`, `SEGURO ACTIVADO`, `DESBLOQUEO MANUAL OBLIGATORIO` y `REPUESTOS PORTÓN`.
    - Terminado cuando: ninguna puerta puede atrapar al jugador y las tres trabas del portón se entienden mirándolo.
    - Avance al 30/12: las puertas tienen hojas y animación de apertura. Faltan el sonido del portón y los cuatro carteles.
- [ ] **R3-06 · Intro del auto** — `pantallita` · M · después de R3-03
    - Terminado cuando: dura 30–45 s, se puede omitir y no se repite al continuar. Diseño en la sección 2.1 del plan.
    - Avance al 31/12: intro en pizarra con tiza y sangre al empezar una partida nueva, en tres tandas y con «Saltar intro». `introCompleted` se guarda desde R2-01. Falta el viaje en auto.
- [ ] **R3-07 · Final** — `pantallita` · M · después de R3-02
    - Terminado cuando: cruzar el portón dispara E06, fundido a negro, «Kilómetro 17 — 00:18», créditos y vuelta al menú.
    - Avance al 30/12: modal de victoria con tiempo y ranking. Faltan E06, el fundido y los créditos.
- [ ] **R3-08 · Verificación completa** — `pruebita` · M · al final
    - Terminado cuando: la matriz de la sección 15 del plan está ejecutada, con resultados en `docs/qa/`.

`pantallita` hace sus tareas de a una: comparten archivos.

**Gate R3:** iniciar, ver la intro, restaurar la energía, aceptar el código, cerrar la pestaña, continuar, liberar el seguro, escapar y ver el final.

---

### R4 · Prueba con personas

- [ ] **R4-01 · Guion y planilla** — `pruebita` · S
    - Archivos: `docs/qa/`. Base: [guion existente](docs/design/fase-1-graybox.md).
- [ ] **R4-02 · Sesiones** — **Cristian** · 2 o 3 personas que no conozcan la solución, con auriculares.
    - Registrar: tiempo hasta entender el portón, atascos, pistas ignoradas, duración total y si la vuelta al portón genera tensión.
- [ ] **R4-03 · Ajustes** — `architect` convierte lo observado en tareas; las hace el dueño de cada archivo.

**Gate R4:** los atascos repetidos están corregidos y el mapa queda **congelado** para arte.

---

### R5 · Arte y sonido finales

Requiere resueltas D1 y D2 (sección 4). Cada zona se entrega completa, en su propio PR.

- [ ] **R5-01 · Guía visual y métricas al día** — `pantallita` · S. La niebla, el ambiente y la luna de la guía no coinciden con el código, y las cifras de `docs/qa/fase-2.md` son anteriores a los modelos actuales.
- [ ] **R5-02 · Cabaña:** exterior, sala, cocina y oficina — `pantallita` · L
    - Avance al 30/12: texturas nuevas de pared, techo, marcos y puertas. Falta revisarlo contra el gate.
- [ ] **R5-03 · Sótano y manivela** — `pantallita` · M
    - Avance al 30/12: sótano con rampa y compuerta; manivela nueva.
- [ ] **R5-04 · Cobertizo y pozo** — `pantallita` · M
- [ ] **R5-05 · Camino, vallas y bordes** — `pantallita` · M
- [ ] **R5-06 · Notas, placas y carteles** — `pantallita` · S. Deben leerse también con la linterna apagada.
    - Avance al 30/12: tableros nuevos para croquis y registro, con marca «E». Falta comprobar la lectura sin linterna.
- [ ] **R5-07 · Sonido final** — `pantallita` · M
    - Avance al 30/12: sonido de motor del generador, sintetizado.
- [ ] **R5-08 · Inventario de assets** — `pantallita` · S. `manifest.json` y `ASSET_CREDITS.md` coinciden con lo que se publica: hoy hay entradas a archivos inexistentes, zonas mal descritas y texturas sin registrar.
- [ ] **R5-09 · Rendimiento** — `pruebita` mide, `pantallita` corrige · M. Tres pasadas por perfil en los cinco puntos de la sección 10.5 del plan. Simplificar árboles lejanos (39 árboles de 3.130 a 4.680 triángulos) o comprimir modelos **solo si la medición lo pide**.

**Gate R5:** ninguna caja gris en el recorrido, todas las pistas legibles y presupuesto de la sección 10 cumplido o corregido por escrito.

---

### R6 · Lanzamiento

- [ ] **R6-01 · Hosting estático con HTTPS y caché** — `backencito` · S · requiere D3
- [ ] **R6-02 · Navegadores:** Chrome, Edge, Firefox y Safari de escritorio — `pruebita` y Cristian · M
- [ ] **R6-03 · Segunda ronda con 3 personas** — Cristian · M
- [ ] **R6-04 · README, controles, compatibilidad y licencias** — `architect` y `pantallita` · S
- [ ] **R6-05 · Beta en incógnito y etiqueta `v0.1.0`** — `pruebita` · S

**Gate R6:** checklist de la sección 18 del plan completo, sin errores críticos conocidos.

## Hecho fuera de los hitos

- [x] Esc cierra solo lo que está abierto y también sale de la pausa. Probado a mano: [docs/qa/escape-modales.md](docs/qa/escape-modales.md).
- [x] Objetos que se usan desde la mochila con doble clic ([contrato](docs/contratos/usar-objetos.md)). Probado a mano: [docs/qa/usabilidad-y-objetos.md](docs/qa/usabilidad-y-objetos.md).
- [x] Mochila que abre y cierra con Tab, con objetivo y sin objetos ya usados; sensibilidad guardada y confirmación antes de perder un tiempo sin anotar.
- [x] Lámparas visibles en porche, leñera, cobertizo y comedor, y generador en marcha con vibración, humo y medidor. Probado a mano: [docs/qa/lamparas-y-motor.md](docs/qa/lamparas-y-motor.md).
- [x] Arte, tanda 1: vallas, ventana, lámina, placas y registro con imágenes de Gemini. Probado a mano: [docs/qa/arte-tanda-1.md](docs/qa/arte-tanda-1.md).
- [x] Fusible visible con su portafusible y sonido, y carga de combustible animada con sonido de líquido. Probado a mano: [docs/qa/generador.md](docs/qa/generador.md).
- [x] Modal de victoria y ranking local de tiempos ([contrato](docs/contratos/ranking.md)). Falta la prueba manual: [docs/qa/victoria-y-ranking.md](docs/qa/victoria-y-ranking.md).
- [x] Manivela del portón en dos pasos visibles, con animación de giro. Falta la prueba manual del sonido.
- [x] Código del portón sorteado en cada partida y acertijo de las postas ([contrato](docs/contratos/codigo-postas.md)). Probado a mano por Cristian.
- [x] Llaves en 8 lugares iluminados sorteados en cada partida, dentro de la casa y afuera ([contrato](docs/contratos/objetos-escondidos.md#llaves)). Falta la prueba manual: [docs/qa/objetos-escondidos.md](docs/qa/objetos-escondidos.md).
- [x] Fusible, bidón y manivela en 12 escondites sorteados en cada partida, con pistas menos precisas (PR #7).
- [x] Brazos con guantes y linterna en mano (PR #5).
- [x] Sótano subterráneo con rampa y compuerta, y casa principal despejada (ya en `development`).

## 4. Decisiones pendientes de Cristian

Ninguna frena R0, R1 ni R2.

| ID  | Decisión                                                 | Antes de | Recomendación                                                                           |
| --- | -------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| D1  | ¿Modelos propios generados por script o assets externos? | R5       | En uso: modelos por script con texturas generadas en Gemini. Falta declarar su licencia |
| D2  | ¿Audio sintetizado o clips con licencia?                 | R5       | Clips CC0 para puertas, pasos y bosque; viento y generador pueden seguir sintetizados   |
| D3  | ¿Dónde se publica?                                       | R6       | Cualquier hosting estático; no condiciona el código                                     |
| D4  | ¿Qué voz se usa en E06, «Tu voz»?                        | R3-07    | Una grabación propia corta, con subtítulo                                               |

## 5. Sin comprobar

Nadie lo verificó todavía: no darlo por bueno.

| Qué                                                                                                                                                                          | Quién                 | Cuándo |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------ |
| Calidad y volumen del audio con auriculares                                                                                                                                  | Cristian              | R4     |
| Recuperación al perder el contexto gráfico                                                                                                                                   | `pruebita`            | R2-06  |
| Rendimiento en equipos modestos. En una RX 7800 XT da 75 FPS estables (tope del monitor), hasta 211 draw calls y 2,56 MB de descarga; no dice nada sobre gráficos integrados | `pruebita`            | R5-09  |
| Safari y macOS                                                                                                                                                               | Con equipo disponible | R6-02  |

Este diagnóstico sale de tres auditorías del 30/12/2026: presentación, dominio y QA en navegador. La partida completa se probó en Chrome, de inicio a escape, con recarga a mitad.

## 6. Fuera de alcance

Combate, enemigos, mundo abierto, conducción, multijugador, cuentas, backend, varios finales, soporte táctil y React. Lista completa en la sección 17 del plan.

**Si hay que recortar,** sacar en este orden: variantes de vegetación, detalles decorativos, efectos visuales y duración de la intro. No se recortan el guardado, la accesibilidad básica, las pistas legibles ni una salida que funcione.
