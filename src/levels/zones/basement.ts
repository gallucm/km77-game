import { Entity } from 'playcanvas';
import type { ContainerResource } from 'playcanvas';

import { BASEMENT_DEPTH, BASEMENT_ROOM, RAMP } from '../floor';
import type { LevelContext, LevelRefs } from '../types';

import { createCrank } from './crank';

// Cara inferior del suelo exterior: paredes y techo de la sala quedan por debajo.
const WALL_TOP = -0.35;
const WALL_BOTTOM = -BASEMENT_DEPTH - 0.2;

export function buildBasement(
    ctx: LevelContext,
    crankModel?: ContainerResource
): Pick<LevelRefs, 'crank' | 'underground'> {
    const { root, wood, metal, stone, marker } = ctx;
    const underground: Entity[] = [];
    const solid = (...args: Parameters<LevelContext['solid']>) => underground.push(ctx.solid(...args).entity);

    // Paredes de la rampa, enteras por debajo del piso de la cabaña.
    const shaftTop = -0.012;
    const shaftLength = RAMP.top - BASEMENT_ROOM.front;
    const shaftX = RAMP.halfWidth + RAMP.wall / 2;
    for (const x of [-shaftX, shaftX]) {
        solid(
            'Contención de la rampa',
            wood,
            [x, (shaftTop + WALL_BOTTOM) / 2, RAMP.top - shaftLength / 2],
            [RAMP.wall, shaftTop - WALL_BOTTOM, shaftLength]
        );
    }

    // Rampa (a reemplazar por escaleras): la altura que se pisa la define floorAt.
    const run = RAMP.top - RAMP.bottom;
    const slope = Math.atan2(BASEMENT_DEPTH, run);
    const ramp = ctx.primitive(
        root,
        'Rampa del sótano',
        stone,
        [0, -BASEMENT_DEPTH / 2 - 0.08 / Math.cos(slope), RAMP.top - run / 2],
        [RAMP.halfWidth * 2, 0.16, Math.hypot(run, BASEMENT_DEPTH)]
    );
    ramp.setLocalEulerAngles(-slope * (180 / Math.PI), 0, 0);

    const floorLength = RAMP.bottom - BASEMENT_ROOM.back;
    const floor = ctx.primitive(
        root,
        'Piso del sótano',
        ctx.basementFloor,
        [0, -BASEMENT_DEPTH - 0.1, RAMP.bottom - floorLength / 2],
        [BASEMENT_ROOM.halfWidth * 2, 0.2, floorLength]
    );
    underground.push(ramp, floor);

    const wallHeight = WALL_TOP - WALL_BOTTOM;
    const wallY = WALL_BOTTOM + wallHeight / 2;
    const length = BASEMENT_ROOM.front - BASEMENT_ROOM.back;
    const middle = BASEMENT_ROOM.front - length / 2;
    const sideX = BASEMENT_ROOM.halfWidth + 0.09;
    const frontWidth = sideX + 0.09 - RAMP.halfWidth;
    for (const side of [-1, 1]) {
        solid('Contención sótano lateral', wood, [side * sideX, wallY, middle], [0.18, wallHeight, length + 0.18]);
        solid(
            'Contención sótano frente',
            wood,
            [side * (RAMP.halfWidth + frontWidth / 2), wallY, BASEMENT_ROOM.front],
            [frontWidth, wallHeight, 0.18]
        );
    }
    solid('Fondo del sótano', wood, [0, wallY, BASEMENT_ROOM.back - 0.09], [sideX * 2 + 0.18, wallHeight, 0.18]);
    underground.push(
        ctx.primitive(root, 'Techo del sótano', ctx.ceiling, [0, -0.38, middle], [sideX * 2, 0.1, length])
    );

    solid('Cajón de repuestos', wood, [0, -2.02, -19.4], [1.1, 1.16, 0.8]);
    const crank = ctx.target('crank', marker, [0, -1.29, -19.4], [0.44, 0.3, 0.18]);
    solid('Estantería sótano oeste', wood, [-2.0, -1.85, -17.8], [0.5, 1.5, 2.4]);
    solid('Estantería sótano este', wood, [2.0, -1.85, -17.8], [0.5, 1.5, 2.4]);
    if (crankModel) {
        // El volumen de interacción conserva la escala de la caja original.
        const pivot = new Entity('Modelo de manivela');
        pivot.setLocalScale(1 / crank.size[0], 1 / crank.size[1], 1 / crank.size[2]);
        crank.entity.addChild(pivot);
        crank.entity.render!.enabled = false;
        // Acostada sobre el cajón: el cubo apoya en la tapa y el conjunto queda centrado.
        const model = createCrank(crankModel, 'Manivela recogible');
        model.setLocalPosition(-0.096, -crank.size[1] / 2 + 0.0193, 0.005);
        pivot.addChild(model);
        underground.push(...model.findComponents('render').map((render) => render.entity));
    } else {
        underground.push(crank.entity);
    }
    underground.push(ctx.primitive(root, 'Tablero eléctrico', metal, [0, -1.35, -20.34], [1.1, 1.0, 0.12]));

    return { crank, underground };
}
