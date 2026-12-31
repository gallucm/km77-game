import { Entity } from 'playcanvas';
import type { ContainerResource } from 'playcanvas';

import { gable } from '../../level-decoration';
import type { KeySpotId } from '../../progress';
import { placeBox } from '../common';
import { HATCH, RAMP } from '../floor';
import { keySpots } from '../spots';
import type { LevelContext, LevelRefs } from '../types';

import { hangCutout } from './cutout';
import { buildDoor, doorMaterial } from './doors';
import { buildHatch } from './hatch';

export interface CabinKeyModels {
    shed: ContainerResource;
    basement: ContainerResource;
}

// Alto fijo; el ancho sale de la proporción de cada imagen, sin deformarla.
const BOARD_HEIGHT = 0.7;
// El respaldo sin imagen.
const PLAIN_BOARD_WIDTH = 0.56;

/** Un tablero pegado a la pared: la imagen recortada o, sin ella, una tabla con una hoja. */
function buildBoard(ctx: LevelContext, id: 'map' | 'log', side: -1 | 1, width: number): void {
    const { app, root, trim, clue } = ctx;
    const texture = ctx.documentTextures[id];
    if (!texture) {
        ctx.primitive(root, 'Tablero', trim, [side * 3.89, 1.5, -9], [0.04, BOARD_HEIGHT, width]);
        ctx.primitive(root, 'Hoja del documento', clue, [side * 3.865, 1.5, -9], [0.02, 0.56, 0.44]);
        return;
    }
    // Apenas se distingue sin linterna.
    hangCutout(app, root, {
        name: `Tablero · ${id}`,
        texture,
        position: [side * 3.895, 1.5, -9],
        yaw: -side * 90,
        width,
        height: BOARD_HEIGHT,
        tint: 0.92,
        glow: 0.12
    });
}

/** La ventana encendida del porche: guía al llegar. Sin imagen queda la caja ámbar con su cruz. */
function buildPorchWindow(ctx: LevelContext): void {
    const { app, root, trim, amber } = ctx;
    const { window: texture, windowGlow } = ctx.wallArt;
    if (texture && windowGlow) {
        const height = 1.12;
        hangCutout(app, root, {
            name: 'Ventana del porche',
            texture,
            position: [2.45, 1.65, -5.885],
            yaw: 0,
            width: (height * texture.width) / texture.height,
            height,
            tint: 0.45,
            glow: 1,
            glowMap: windowGlow
        });
        return;
    }
    ctx.primitive(root, 'Ventana del porche', amber, [2.45, 1.7, -5.87], [1.28, 0.83, 0.05]);
    ctx.primitive(root, 'Marco ventana horizontal', trim, [2.45, 1.7, -5.833], [1.29, 0.065, 0.06], 'box', {
        uvTurns: 1
    });
    ctx.primitive(root, 'Marco ventana vertical', trim, [2.45, 1.7, -5.832], [0.07, 0.83, 0.065]);
    ctx.primitive(root, 'Alféizar', trim, [2.45, 1.24, -5.81], [1.38, 0.11, 0.15], 'box', { uvTurns: 1 });
}

/** La lámina de pinos de la pared este: decorativa, no se lee. */
function buildPoster(ctx: LevelContext): void {
    const { app, root, plaster, trim } = ctx;
    const texture = ctx.wallArt.poster;
    if (texture) {
        const height = 0.95;
        hangCutout(app, root, {
            name: 'Mapa en pared',
            texture,
            position: [3.895, 1.55, -11.2],
            yaw: -90,
            width: (height * texture.width) / texture.height,
            height,
            tint: 0.75,
            glow: 0.05
        });
        return;
    }
    ctx.primitive(root, 'Mapa en pared', plaster, [3.9, 1.55, -11.2], [0.04, 0.95, 1.35]);
    for (const side of [-1, 1]) {
        ctx.primitive(root, 'Marco del mapa', trim, [3.88, 1.55 + side * 0.5, -11.2], [0.06, 0.05, 1.45], 'box', {
            uvTurns: 1
        });
        ctx.primitive(root, 'Marco del mapa', trim, [3.88, 1.55, -11.2 + side * 0.7], [0.06, 0.95, 0.05]);
    }
}

/** Las dos llaves y sus soportes. El sorteo de la partida las ubica, dentro de la casa o afuera. */
function buildKeys(
    ctx: LevelContext,
    models?: CabinKeyModels
): Pick<LevelRefs, 'shedKey' | 'basementKey' | 'placeKeys'> {
    const { root, trim, plaster, marker } = ctx;
    const build = (id: 'shed-key' | 'basement-key', model?: ContainerResource) => {
        const pickup = ctx.target(id, marker, [0, 1.4, 0], [0.3, 0.27, 0.15]);
        // Queda en su lugar al llevarse la llave.
        const holder = new Entity('Soporte de llave');
        root.addChild(holder);
        const stand = ctx.primitive(holder, 'Soporte parado', trim, [0, -0.2, -0.045], [0.21, 0.2, 0.04]);
        // Clara, para que la llave se recorte contra la madera oscura desde la otra punta del cuarto.
        ctx.primitive(holder, 'Tablita clara', plaster, [0, 0, -0.045], [0.38, 0.22, 0.04]);
        if (model) {
            // El volumen de interacción conserva la escala de la caja original.
            const pivot = new Entity('Modelo de llave');
            pivot.setLocalScale(1 / pickup.size[0], 1 / pickup.size[1], 1 / pickup.size[2]);
            pivot.addChild(model.instantiateRenderEntity());
            pickup.entity.addChild(pivot);
            pickup.entity.render!.enabled = false;
        }
        const place = (spot: KeySpotId) => {
            const { position, yaw, support } = keySpots[spot];
            placeBox(pickup, position, yaw);
            holder.setLocalPosition(...position);
            holder.setLocalEulerAngles(0, yaw, 0);
            stand.enabled = support === 'stand';
        };
        return { pickup, place };
    };
    const shed = build('shed-key', models?.shed);
    const basement = build('basement-key', models?.basement);
    return {
        shedKey: shed.pickup,
        basementKey: basement.pickup,
        placeKeys(drawn) {
            shed.place(drawn.shed);
            basement.place(drawn.basement);
        }
    };
}

export function buildCabin(ctx: LevelContext, keys?: CabinKeyModels): Partial<LevelRefs> {
    const { app, root, siding, furniture, ceiling, stone, trim, clue, roof, porchFloor } = ctx;

    // Los laterales van entre el frente y el fondo, que cubren las esquinas.
    ctx.solid('Cabaña lateral oeste', siding, [-4, 1.5, -10.5], [0.18, 3, 8.8]);
    ctx.solid('Cabaña lateral este', siding, [4, 1.5, -10.5], [0.18, 3, 8.8]);
    for (const x of [-2.595, 2.595]) {
        ctx.solid('Cabaña frente', siding, [x, 1.5, -6], [2.99, 3, 0.2]);
    }
    ctx.solid('Dintel del porche', siding, [0, 2.67, -6], [2.2, 0.66, 0.2]);
    // La casa termina acá; el borde inferior cierra por dentro el hueco de la rampa.
    ctx.solid('Cabaña fondo', siding, [0, 1.285, -15], [8.18, 3.43, 0.2]);
    // Más angosto que las paredes: no asoma sobre la chapa ni comparte plano con ellas.
    ctx.solid('Techo cabaña', ceiling, [0, 3.05, -10.5], [8.16, 0.2, 9.4]);
    buildPorchWindow(ctx);
    ctx.primitive(root, 'Alero del porche', trim, [0, 2.66, -5.26], [5.2, 0.15, 1.6], 'box', { uvTurns: 1 });
    for (const side of [-1, 1]) {
        // La onda baja con la pendiente y el óxido chorrea hacia el alero.
        const sheet = ctx.primitive(
            root,
            'Chapa del tejado',
            roof,
            [side * 2.12, 3.63, -10.5],
            [4.53, 0.16, 9.86],
            'box',
            { uvTurns: side < 0 ? 1 : 3 }
        );
        sheet.setLocalEulerAngles(0, 0, side * -15.9);
        ctx.primitive(root, 'Jamba del porche', trim, [side * 1.12, 1.24, -5.81], [0.18, 2.48, 0.17]);
        ctx.primitive(root, 'Pilar del alero', trim, [side * 2.16, 1.2925, -4.55], [0.17, 2.585, 0.17]);
    }
    for (const z of [-5.96, -15.04]) {
        const front = new Entity('Testero triangular de la cabaña');
        front.setPosition(0, 3.04, z);
        gable(app, front, siding);
    }
    ctx.primitive(root, 'Viga de cumbrera', roof, [0, 4.29, -10.5], [0.21, 0.14, 9.9], 'box', { uvTurns: 1 });
    ctx.primitive(root, 'Chimenea', stone, [-1.75, 4.34, -12.3], [0.52, 1.36, 0.57]);
    ctx.primitive(root, 'Remate de chimenea', roof, [-1.75, 5.04, -12.3], [0.64, 0.14, 0.69]);
    ctx.primitive(root, 'Piso de porche', porchFloor, [0, 0.009, -5.15], [4.48, 0.02, 1.54]);
    // Tarima en cuatro tramos alrededor del hueco de la compuerta. Llega a las paredes laterales
    // y, por debajo de la puerta, hasta el piso del porche.
    const floor = { x: 0, z: -10.41, width: 7.82, depth: 8.98 };
    const front = floor.z + floor.depth / 2;
    const back = floor.z - floor.depth / 2;
    const sideWidth = floor.width / 2 - RAMP.halfWidth;
    const holeLength = RAMP.top - HATCH.end;
    for (const [name, x, z, width, depth] of [
        ['Tarima interior frente', 0, (front + RAMP.top) / 2, floor.width, front - RAMP.top],
        ['Tarima interior fondo', 0, (HATCH.end + back) / 2, floor.width, HATCH.end - back],
        ['Tarima interior oeste', -RAMP.halfWidth - sideWidth / 2, RAMP.top - holeLength / 2, sideWidth, holeLength],
        ['Tarima interior este', RAMP.halfWidth + sideWidth / 2, RAMP.top - holeLength / 2, sideWidth, holeLength]
    ] as const) {
        ctx.primitive(root, name, ctx.cabinFloor, [x, 0.008, z], [width, 0.02, depth], 'box', { floorArea: floor });
    }
    ctx.primitive(root, 'Dintel del marco exterior', trim, [0, 2.38, -5.81], [2.42, 0.16, 0.16], 'box', {
        uvTurns: 1
    });
    const { cabin, interior } = ctx.doorTextures;
    // Cara exterior apenas delante de las jambas: las bisagras apoyan sobre ellas.
    const cabinDoor = buildDoor(
        ctx,
        { id: 'cabin-door', x: 0, z: -5.722, width: 2.05, bottom: 0.02, top: 2.3, opening: 2.2, art: 'cabin' },
        cabin && doorMaterial('Puerta de la cabaña', cabin),
        interior && doorMaterial('Interior de la puerta de la cabaña', interior)
    );
    ctx.numberPlate('cabin-plate', -2.5, 1.55, -5.85);
    // Documentos colgados en las paredes laterales: el croquis al oeste y el registro al este.
    for (const [id, side] of [
        ['map', -1],
        ['log', 1]
    ] as const) {
        const texture = ctx.documentTextures[id];
        const width = texture ? (BOARD_HEIGHT * texture.width) / texture.height : PLAIN_BOARD_WIDTH;
        const note = ctx.target(id, clue, [side * 3.83, 1.5, -9], [0.18, BOARD_HEIGHT, width]);
        note.entity.render!.enabled = false;
        buildBoard(ctx, id, side, width);
    }
    // Los únicos muebles: a veces sostienen las llaves.
    ctx.solid('Estante de cocina', furniture, [-2.5, 0.55, -12], [1.12, 1.1, 0.58]);
    ctx.solid('Cajonera de oficina', furniture, [2.5, 0.55, -12], [1.12, 1.1, 0.58]);

    buildPoster(ctx);
    return { cabinDoor, ...buildKeys(ctx, keys), ...buildHatch(ctx) };
}
