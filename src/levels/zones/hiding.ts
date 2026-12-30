// Apoyos y estorbos visuales de los escondites. Están siempre, haya o no un objeto en ellos.
import type { Point } from '../common';
import type { LevelContext, LevelRefs } from '../types';

export function buildHidingProps(ctx: LevelContext): Pick<LevelRefs, 'underground'> {
    const { root, wood, furniture, bark, stone } = ctx;
    const prop = ctx.primitive;

    // shed-1 y yard-1: sobre su repisa y su cajón, sin colisión propia.
    prop(root, 'Caja de repuestos', furniture, [7.45, 1.206, -7.8], [0.39, 0.212, 0.22]);
    prop(root, 'Cajón de combustible', furniture, [12.75, 0.35, -4.5], [0.59, 0.7, 0.45]);
    // shed-4: un cajón junto a la puerta tapa el rincón.
    ctx.solid('Cajón vacío', furniture, [6.99, 0.23, -5.36], [0.42, 0.46, 0.44]);
    // basement-4: otro contra el fondo, delante del rincón.
    const basementCrate = ctx.solid('Cajón del rincón', wood, [1.82, -2.33, -19.65], [0.42, 0.54, 0.42]);

    // yard-2: tocón detrás del pozo.
    const stump: Point = [-8.35, 0.225, -13.45];
    const size: Point = [0.56, 0.45, 0.56];
    ctx.blockers.push({ center: stump, size, entity: prop(root, 'Tocón', bark, stump, size, 'cylinder') });
    // yard-3: leña suelta contra el fondo de la cabaña.
    ctx.solid('Leña suelta', bark, [3.45, 0.2, -15.34], [0.5, 0.4, 0.44]);
    // yard-4: bloques caídos al pie de la valla.
    ctx.solid('Bloque acostado', stone, [-3.85, 0.175, 7.62], [0.6, 0.35, 0.42]);
    ctx.solid('Bloque parado', stone, [-3.33, 0.31, 7.68], [0.3, 0.62, 0.3]);

    return { underground: [basementCrate.entity] };
}
