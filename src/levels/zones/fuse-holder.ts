import { Color, Entity } from 'playcanvas';
import type { ContainerResource } from 'playcanvas';

import { FUSE_SECONDS, generatorPosition, material } from '../common';
import type { Point } from '../common';
import type { LevelContext } from '../types';

// Cara del tablero medida desde el centro del generador; sin modelo, la cara de la caja de respaldo.
const FACE = { model: 0.484, fallback: 0.52 };
// Zona libre abajo del tablero, entre las perillas y el tornillo derecho.
const CENTER = { x: 0.15, y: 0.16 };
// Profundidad del eje del fusible encastrado, y desde cuánto más afuera entra.
const SEAT = 0.046;
const TRAVEL = 0.2;

export interface FuseHolder {
    entity: Entity;
    /** Con `animate`, un fusible recién instalado entra hasta hacer tope; si no, ya está puesto. */
    set(installed: boolean, animate: boolean): void;
    update(dt: number): void;
    /** El fusible todavía está entrando. */
    seating(): boolean;
}

export function buildFuseHolder(ctx: LevelContext, generatorModel: boolean, fuseModel?: ContainerResource): FuseHolder {
    const holder = new Entity('Portafusible');
    holder.setLocalPosition(
        generatorPosition.x + CENTER.x,
        generatorPosition.y + CENTER.y,
        generatorPosition.z + (generatorModel ? FACE.model : FACE.fallback)
    );
    ctx.root.addChild(holder);

    // Brillo propio en el marco y los contactos: el hueco se tiene que leer de noche.
    const ceramic = material('Cerámica del portafusible', new Color(0.62, 0.58, 0.47), 0.22);
    const copper = material('Contactos de cobre', new Color(0.85, 0.47, 0.2), 0.35);
    const cavity = material('Hueco del portafusible', new Color(0.012, 0.012, 0.012));
    const part = (name: string, surface: typeof cavity, position: Point, size: Point) =>
        ctx.primitive(holder, name, surface, position, size);

    part('Fondo del hueco', cavity, [0, 0, -0.0015], [0.36, 0.146, 0.015]);
    for (const side of [-1, 1]) {
        part('Marco horizontal', ceramic, [0, side * 0.0605, 0.025], [0.36, 0.025, 0.05]);
        part('Marco lateral', ceramic, [side * 0.1675, 0, 0.025], [0.025, 0.096, 0.05]);
        // Mordaza en U que abraza el casquillo del fusible.
        const x = side * 0.113;
        part('Base del contacto', copper, [x, 0, 0.008], [0.036, 0.078, 0.004]);
        for (const lip of [-1, 1]) part('Mordaza', copper, [x, lip * 0.043, 0.028], [0.036, 0.008, 0.044]);
    }

    const fuse = new Entity('Fusible instalado');
    fuse.enabled = false;
    holder.addChild(fuse);
    if (fuseModel) fuse.addChild(fuseModel.instantiateRenderEntity());
    else {
        const body = ctx.primitive(
            fuse,
            'Fusible de respaldo',
            ctx.marker,
            [0, 0, 0],
            [0.076, 0.284, 0.076],
            'cylinder'
        );
        body.setLocalEulerAngles(0, 0, 90);
    }

    let installed = false;
    let elapsed = FUSE_SECONDS;

    function pose(): void {
        // Acelera y frena de golpe: el tope del encastre.
        const k = Math.min(1, elapsed / FUSE_SECONDS);
        fuse.setLocalPosition(0, 0, SEAT + TRAVEL * (1 - k * k));
    }

    return {
        entity: holder,
        set(next, animate) {
            if (next === installed) return;
            installed = next;
            fuse.enabled = next;
            elapsed = next && animate ? 0 : FUSE_SECONDS;
            pose();
        },
        update(dt) {
            if (elapsed >= FUSE_SECONDS) return;
            elapsed += dt;
            pose();
        },
        seating: () => elapsed < FUSE_SECONDS
    };
}
