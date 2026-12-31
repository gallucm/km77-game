// Las lámparas de donde salen las luces cálidas. Solo dibujo: sin colisión ni puntería.
import type { Entity } from 'playcanvas';

import type { Point } from '../common';
import type { LevelContext } from '../types';

// Alto de la pantalla de las colgantes y distancia de la luz a su boca.
const SHADE_HEIGHT = 0.18;
const BULB_DROP = 0.05;

/** Lámpara colgante: florón, cable, pantalla cónica y bombilla a la altura de la luz `light`. */
export function hangingLamp(ctx: LevelContext, [x, y, z]: Point, ceilingY: number, width: number): void {
    const { root, ironwork, lampGlass, primitive } = ctx;
    const mouth = y + BULB_DROP;
    const top = mouth + SHADE_HEIGHT;
    primitive(root, 'Florón', ironwork, [x, ceilingY - 0.012, z], [0.13, 0.024, 0.13], 'cylinder');
    primitive(root, 'Cable', ironwork, [x, (ceilingY + top) / 2, z], [0.016, ceilingY - top, 0.016]);
    primitive(root, 'Pantalla', ironwork, [x, mouth + SHADE_HEIGHT / 2, z], [width, SHADE_HEIGHT, width], 'cone');
    // La cara de abajo de la pantalla refleja la bombilla.
    primitive(root, 'Reflector', lampGlass, [x, mouth - 0.004, z], [width * 0.62, 0.008, width * 0.62], 'cylinder');
    primitive(root, 'Bombilla', lampGlass, [x, mouth - 0.052, z], [0.1, 0.09, 0.1], 'cylinder');
}

/** Caja de farol centrada en la luz: vidrios encendidos, cuatro esquineros, base y tapa. */
function lanternBody(ctx: LevelContext, parent: Entity, [x, y, z]: Point): void {
    const { ironwork, lampGlass, primitive } = ctx;
    primitive(parent, 'Vidrios del farol', lampGlass, [x, y, z], [0.14, 0.2, 0.14]);
    for (const dx of [-0.074, 0.074]) {
        for (const dz of [-0.074, 0.074]) {
            primitive(parent, 'Esquinero', ironwork, [x + dx, y, z + dz], [0.016, 0.22, 0.016]);
        }
    }
    primitive(parent, 'Base del farol', ironwork, [x, y - 0.115, z], [0.18, 0.026, 0.18]);
    primitive(parent, 'Tapa del farol', ironwork, [x, y + 0.155, z], [0.27, 0.09, 0.27], 'cone');
}

/** Farol de pared: `wallZ` es la cara de la pared, que mira hacia +z. */
export function wallLantern(ctx: LevelContext, position: Point, wallZ: number): void {
    const { root, ironwork, primitive } = ctx;
    const [x, y, z] = position;
    primitive(root, 'Placa del soporte', ironwork, [x, y + 0.04, wallZ + 0.011], [0.12, 0.3, 0.022]);
    primitive(root, 'Brazo del soporte', ironwork, [x, y + 0.2, (wallZ + z) / 2], [0.03, 0.03, z - wallZ]);
    lanternBody(ctx, root, position);
}

/**
 * Farol colgado de un poste con brazo. El poste sale de `footing`, dentro de algo que ya es sólido,
 * y el brazo corre hacia +z, por encima de la cabeza.
 */
export function postLantern(ctx: LevelContext, position: Point, footing: Point): void {
    const { root, ironwork, trim, primitive } = ctx;
    const [x, y, z] = position;
    const [, footY, footZ] = footing;
    const armY = y + 0.3;
    primitive(root, 'Poste del farol', trim, [x, (footY + armY) / 2, footZ], [0.08, armY - footY + 0.08, 0.08]);
    primitive(root, 'Brazo del farol', ironwork, [x, armY, (footZ + z) / 2], [0.04, 0.04, z - footZ + 0.08]);
    primitive(root, 'Gancho del farol', ironwork, [x, armY - 0.06, z], [0.016, 0.1, 0.016]);
    lanternBody(ctx, root, position);
}

/** Baliza de pared con rejilla, mirando hacia +z desde `wallZ`. */
export function beacon(ctx: LevelContext, [x, y]: [number, number], wallZ: number): void {
    const { root, ironwork, amber, metal, primitive } = ctx;
    const disc = (name: string, surface: typeof metal, depth: number, offset: number, width: number) => {
        const part = primitive(root, name, surface, [x, y, wallZ + offset], [width, depth, width], 'cylinder');
        part.setLocalEulerAngles(90, 0, 0);
    };
    disc('Base de la baliza', metal, 0.03, 0.015, 0.28);
    disc('Lente de la baliza', amber, 0.08, 0.07, 0.2);
    disc('Domo de la baliza', amber, 0.03, 0.125, 0.13);
    for (const offset of [-0.052, 0.052]) {
        primitive(root, 'Rejilla vertical', ironwork, [x + offset, y, wallZ + 0.145], [0.014, 0.23, 0.012]);
        primitive(root, 'Rejilla horizontal', ironwork, [x, y + offset, wallZ + 0.145], [0.23, 0.014, 0.012]);
    }
    primitive(root, 'Visera de la baliza', ironwork, [x, y + 0.15, wallZ + 0.08], [0.32, 0.025, 0.16]);
}
