# ADR-004: piezas modeladas en lugar de imágenes pegadas

Estado: aceptada. Fecha: 1/1/2027.

Ventanas, puertas, candado, cuadros y panel eran imágenes sobre planos o cajas. De cerca se notaba, y las ventanas no dejaban ver nada.

- Se modelan por código. Las imágenes originales quedan como textura o como referencia: la madera de la puerta de la cabaña, los papeles y las chapas.
- El hueco y el marco de las ventanas son parte de la malla fija, con luz precalculada. El vidrio y las cortinas van en `src/render/windows.ts`.
- La cabaña se ve desde afuera a menos de 10 m. En Media y Alta su farol ocupa una luz con sombra, para no atravesar las paredes; otra lámpara se la cede.
- Los detalles quietos se funden en una malla por material.
