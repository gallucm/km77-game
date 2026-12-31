import { FOG_LINEAR, StandardMaterial } from 'playcanvas';
import type { AppBase, Color, Entity, Vec3 } from 'playcanvas';

import type { Progress, TargetId } from '../progress';

export type Point = [x: number, y: number, z: number];

export interface Box {
    center: Point;
    size: Point;
    entity: Entity;
}

/** Lleva un volumen de puntería y su entidad a otro lugar, girado de a cuartos de vuelta. */
export function placeBox(box: Box, position: Point, yaw: number): void {
    // La escala de la entidad es el tamaño sin girar; el volumen sigue al giro.
    const { x, y, z } = box.entity.getLocalScale();
    box.center = position;
    box.size = yaw % 180 ? [z, y, x] : [x, y, z];
    box.entity.setLocalPosition(...position);
    box.entity.setLocalEulerAngles(0, yaw, 0);
}

export * from './floor';

export const GATE_Z = 8;
export const INTERACTION_RANGE = 2.5;
export const AXES = ['x', 'y', 'z'] as const;

export const generatorPosition = { x: 10.5, y: 0.72, z: -8.5 };

/** Momentos de la carga de combustible, en segundos: el volcado y su sonido van de `pourStart` a `pourEnd`. */
export const REFUEL = { approach: 0.5, pourStart: 0.9, pourEnd: 2.8, untilted: 3.1, total: 3.4 };

/** Segundos que tarda el fusible en encastrarse. */
export const FUSE_SECONDS = 0.28;

export function material(name: string, color: Color, glow = 0): StandardMaterial {
    const result = new StandardMaterial();
    result.name = name;
    result.diffuse.copy(color);
    if (glow) {
        result.emissive.copy(color);
        result.emissiveIntensity = glow;
    }
    result.update();
    return result;
}

export { FOG_LINEAR };
export type { AppBase, Vec3 };
export type { TargetId, Progress };
