import { Vec2 } from 'playcanvas';
import type { ContainerResource, StandardMaterial } from 'playcanvas';

import type { LevelContext, LevelRefs } from '../types';

import { buildGrass } from './grass';
import type { GroundStrip } from './grass';

const floors: GroundStrip[] = [
    { name: 'Suelo sur', x: 0, z: 4.7, width: 42, depth: 28.6 },
    { name: 'Suelo oeste', x: -10.96, z: -12.35, width: 20.08, depth: 5.5 },
    { name: 'Suelo este', x: 10.96, z: -12.35, width: 20.08, depth: 5.5 },
    { name: 'Suelo norte', x: 0, z: -26.55, width: 42, depth: 22.9 }
];

const roads: GroundStrip[] = [
    { name: 'Camino al portón', x: 0, z: 3.3, width: 3.9, depth: 18.4 },
    { name: 'Desvío al cobertizo', x: 5.9, z: -3.5, width: 8.2, depth: 2.2 },
    { name: 'Desvío al pozo', x: -6, z: -7.8, width: 5.5, depth: 2 }
];

// Metros que cubre cada repetición de las texturas de suelo y camino.
const TEXTURE_METERS = 2;

// Copia del material con la textura anclada a coordenadas del mundo: misma escala en piezas
// de distinto tamaño y sin saltos entre piezas vecinas (UV de la cara superior de la caja).
export function worldTiled(
    surface: StandardMaterial,
    { x, z, width, depth }: Omit<GroundStrip, 'name'>
): StandardMaterial {
    const tiled = surface.clone();
    const wrap = (value: number) => value - Math.floor(value);
    tiled.diffuseMapTiling = new Vec2(width / TEXTURE_METERS, depth / TEXTURE_METERS);
    tiled.diffuseMapOffset = new Vec2(wrap((x - width / 2) / TEXTURE_METERS), wrap(-(z + depth / 2) / TEXTURE_METERS));
    tiled.update();
    return tiled;
}

export function buildPerimeter(ctx: LevelContext, grass?: ContainerResource): Partial<LevelRefs> {
    const { root, ground, path, fence } = ctx;

    // Cuatro sectores dejan libre solo el hueco de la rampa, dentro de la cabaña.
    for (const piece of floors) {
        const { name, x, z, width, depth } = piece;
        ctx.primitive(root, name, worldTiled(ground, piece), [x, -0.16, z], [width, 0.3, depth]);
    }
    for (const piece of roads) {
        const { name, x, z, width, depth } = piece;
        ctx.primitive(root, name, worldTiled(path, piece), [x, -0.006, z], [width, 0.02, depth]);
    }
    if (grass) buildGrass(ctx, grass, roads);

    ctx.solid('Valla oeste', fence, [-16, 0.75, -9], [0.18, 1.5, 34]);
    ctx.solid('Valla este', fence, [16, 0.75, -9], [0.18, 1.5, 34]);
    ctx.solid('Valla norte', fence, [0, 0.75, -26], [32, 1.5, 0.18]);
    ctx.solid('Valla del portón oeste', fence, [-9.2, 0.75, 8], [13.6, 1.5, 0.18]);
    ctx.solid('Valla del portón este', fence, [9.2, 0.75, 8], [13.6, 1.5, 0.18]);
    ctx.solid('Corredor de salida oeste', fence, [-2.35, 0.7, 10.5], [0.18, 1.4, 5]);
    ctx.solid('Corredor de salida este', fence, [2.35, 0.7, 10.5], [0.18, 1.4, 5]);

    return {};
}
