// Compuerta del sótano: marco a ras del piso y dos hojas de tablas que giran sobre su borde exterior.
import { Entity } from 'playcanvas';

import { HATCH, RAMP } from '../floor';
import type { LevelContext, LevelRefs } from '../types';

// Un poco pasada de la vertical, para que las hojas abiertas hagan de baranda.
const OPEN_DEGREES = 100;
const RAIL_HEIGHT = 0.75;
// Las colisiones arrancan sobre el piso: quien baja por la rampa pasa la cabeza por debajo.
const BARRIER_BOTTOM = 0.3;
const BARRIER_TOP = 0.8;

export function buildHatch(ctx: LevelContext): Pick<LevelRefs, 'basementDoor' | 'poseHatch' | 'hatchBarrier'> {
    const { root, wood, dark, metal, trim } = ctx;
    const width = RAMP.halfWidth;
    const length = RAMP.top - HATCH.end;
    const middle = RAMP.top - length / 2;

    // Marco bajo, sin colisión: se camina por encima.
    for (const x of [-width - 0.04, width + 0.04]) {
        ctx.primitive(root, 'Marco de la compuerta', trim, [x, 0.028, middle], [0.08, 0.02, length + 0.16]);
    }
    for (const z of [RAMP.top + 0.04, HATCH.end - 0.04]) {
        ctx.primitive(root, 'Marco de la compuerta', trim, [0, 0.028, z], [width * 2, 0.02, 0.08], 'box', {
            uvTurns: 1
        });
    }

    const leaves = [-1, 1].map((side) => {
        const pivot = new Entity('Hoja de la compuerta');
        pivot.setLocalPosition(side * width, 0.035, middle);
        root.addChild(pivot);
        // Las piezas van desde la bisagra hacia el centro del hueco.
        const inward = (distance: number) => -side * distance;
        ctx.primitive(pivot, 'Fondo de la hoja', dark, [inward(width / 2), -0.012, 0], [width, 0.026, length]);
        const plank = width / 4;
        for (let index = 0; index < 4; index += 1) {
            const x = inward(plank * (index + 0.5));
            // Veta a lo largo de cada tabla.
            ctx.primitive(pivot, 'Tabla de la compuerta', wood, [x, 0.011, 0], [plank - 0.012, 0.02, length], 'box', {
                uvTurns: 1
            });
        }
        for (const z of [-length * 0.32, length * 0.32]) {
            ctx.primitive(pivot, 'Herraje', metal, [inward(width / 2 - 0.04), 0.025, z], [width - 0.1, 0.008, 0.07]);
        }
        ctx.primitive(pivot, 'Tirador', metal, [inward(width - 0.11), 0.035, 0], [0.05, 0.03, 0.2]);
        return { pivot, side };
    });

    // El travesaño cierra el extremo profundo; las hojas abiertas, los costados.
    const barrier = new Entity('Travesaño de la compuerta');
    const railZ = HATCH.end - HATCH.rail / 2;
    barrier.setLocalPosition(0, 0, railZ);
    root.addChild(barrier);
    for (const x of [-width - 0.04, width + 0.04]) {
        ctx.primitive(barrier, 'Poste', dark, [x, RAIL_HEIGHT / 2, 0], [0.08, RAIL_HEIGHT, 0.08]);
    }
    ctx.primitive(barrier, 'Travesaño', wood, [0, RAIL_HEIGHT, 0], [width * 2 + 0.16, 0.09, 0.07]);

    const height = BARRIER_TOP - BARRIER_BOTTOM;
    const y = BARRIER_BOTTOM + height / 2;
    ctx.blockers.push({
        center: [0, y, railZ],
        size: [(width + HATCH.leaf) * 2, height, HATCH.rail],
        entity: barrier
    });
    for (const side of [-1, 1]) {
        ctx.blockers.push({
            center: [side * (width + HATCH.leaf / 2), y, middle],
            size: [HATCH.leaf, height, length],
            entity: barrier
        });
    }

    // Volumen de interacción invisible sobre las hojas cerradas.
    const basementDoor = ctx.target('basement-door', dark, [0, 0.05, middle], [width * 2, 0.1, length]);
    basementDoor.entity.render!.enabled = false;

    return {
        basementDoor,
        hatchBarrier: barrier,
        poseHatch(motion) {
            for (const { pivot, side } of leaves) pivot.setLocalEulerAngles(0, 0, -side * motion * OPEN_DEGREES);
            // El travesaño se levanta junto con las hojas.
            barrier.setLocalScale(1, Math.max(0.01, motion), 1);
        }
    };
}
