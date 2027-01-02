# ADR-006: los errores pesan cada vez más

Estado: propuesta, a la espera de que Cristian la pruebe. Fecha: 2/1/2027.

Cada error costaba lo mismo, un octavo o un cuarto del nombre. Así, un solo descuido en difícil pesaba tanto como probar al azar. En media, 40 minutos parejos mostraban pocas letras en una noche normal y castigaban a quien se perdía.

- El costo del error crece: 1/20, 2/20, 3/20… en media, y 1/8, 2/8, 3/8… en difícil. Equivocarse una vez se perdona; probar claves al azar lo completa con 6 errores en media (eran 8) y con 4 en difícil, igual que antes.
- El nombre se aprende por mitades: 15 y 30 minutos en media; 12 y medio y 12 y medio en difícil, que sigue en 25.
- El farol que ayuda distingue a quien busca (3 minutos) de quien piensa (5).
- Pistas, sorteos y escondites no cambian. El mismo código sigue dando la misma noche, y los tiempos del ranking siguen valiendo.

Los números salen de una simulación con supuestos propios, no de gente jugando. Están juntos en `src/rules/forest.ts` y `src/rules/game.ts` para ajustarlos.
