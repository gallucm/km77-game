import { Color, Entity } from 'playcanvas';
import type { ContainerResource, StandardMaterial } from 'playcanvas';

import { generatorPosition } from '../common';
import type { LevelContext } from '../types';

import { DOOR_ART, buildDoor, doorMaterial, facePanel } from './doors';
import type { DoorHandle } from './doors';
import { worldTiled } from './perimeter';

const DOOR = { x: 9, z: -4.87, width: 1.59, bottom: 0.008, top: 2.245, opening: 1.6 };

// Candado y portacandado: contornos en píxeles de la imagen fuente del cobertizo.
const LOCK_OUTLINES: [number, number][][] = [
    [
        [366, 785],
        [505, 785],
        [515, 778],
        [515, 753],
        [505, 745],
        [366, 745]
    ],
    [
        [466, 793],
        [506, 793],
        [505, 777],
        [499, 768],
        [490, 763],
        [478, 764],
        [470, 768],
        [466, 776]
    ],
    [
        [475, 838],
        [498, 838],
        [508, 830],
        [512, 820],
        [511, 793],
        [462, 793],
        [462, 820],
        [466, 830]
    ]
];
// Piezas macizas detrás de los contornos; sin textura hacen de candado.
const LOCK_BODIES = [
    [368, 747, 504, 783],
    [466, 797, 508, 832]
];

/** El candado va aparte de las hojas: desaparece al abrir. */
function buildLock(ctx: LevelContext, surface?: StandardMaterial): Entity {
    const lock = new Entity('Candado del cobertizo');
    ctx.root.addChild(lock);
    // La hoja ocupa las columnas 62..802 y las filas 253..1284 de la imagen fuente.
    const worldX = (px: number) => DOOR.x + DOOR.width * ((px - 62) / 740 - 0.5);
    const worldY = (py: number) => DOOR.top - (DOOR.top - DOOR.bottom) * ((py - 253) / 1031);
    for (const [left, top, right, bottom] of LOCK_BODIES) {
        ctx.primitive(
            lock,
            'Herraje del candado',
            ctx.metal,
            [(worldX(left) + worldX(right)) / 2, (worldY(top) + worldY(bottom)) / 2, DOOR.z + 0.009],
            [worldX(right) - worldX(left), worldY(top) - worldY(bottom), 0.018]
        );
    }
    if (!surface) return lock;
    for (const outline of LOCK_OUTLINES) {
        facePanel(
            ctx.app,
            lock,
            surface,
            DOOR.z + 0.02,
            1,
            // En la textura el parche del candado empieza en (818, 0) y sale de (363, 742).
            outline.map(([px, py]) => [worldX(px), worldY(py), px - 363 + 818, py - 742]),
            DOOR_ART.shed.exterior.size
        );
    }
    return lock;
}

function replaceModel(target: ReturnType<LevelContext['target']>, asset: ContainerResource, name: string): void {
    const visual = new Entity(name);
    visual.setLocalScale(1 / target.size[0], 1 / target.size[1], 1 / target.size[2]);
    visual.addChild(asset.instantiateRenderEntity());
    target.entity.addChild(visual);
    target.entity.render!.enabled = false;
}

export function buildShed(
    ctx: LevelContext,
    fuelModel?: ContainerResource,
    equipment?: { generator?: ContainerResource; fuse?: ContainerResource }
): {
    shedDoor: DoorHandle;
    fuse: ReturnType<LevelContext['target']>;
    fuel: ReturnType<LevelContext['target']>;
    generatorLamp: ReturnType<LevelContext['primitive']>;
} {
    const { root, siding, furniture, metal, marker, amber, trim, roof } = ctx;

    // Los laterales van entre el frente y el fondo, que cubren las esquinas.
    ctx.solid('Cobertizo oeste', siding, [6, 1.4, -7.5], [0.18, 2.8, 4.82]);
    ctx.solid('Cobertizo este', siding, [12, 1.4, -7.5], [0.18, 2.8, 4.82]);
    ctx.solid('Cobertizo fondo', siding, [9, 1.4, -10], [6.18, 2.8, 0.18]);
    for (const x of [7.055, 10.945]) {
        ctx.solid('Cobertizo frente', siding, [x, 1.4, -5], [2.29, 2.8, 0.18]);
    }
    // Piso de tierra: llega hasta el umbral, con los bordes ocultos dentro de las paredes.
    const floor = { x: 9, z: -7.46, width: 6, depth: 5.08 };
    ctx.primitive(
        root,
        'Piso del cobertizo',
        worldTiled(ctx.path, floor),
        [floor.x, -0.005, floor.z],
        [floor.width, 0.02, floor.depth]
    );
    ctx.solid('Dintel del cobertizo', siding, [9, 2.52, -5], [DOOR.opening, 0.55, 0.18]);
    // Marco apenas detrás de la cara de la puerta: las bisagras apoyan sobre él.
    for (const side of [-1, 1]) {
        const x = DOOR.x + side * (DOOR.opening / 2 + 0.07);
        ctx.primitive(root, 'Jamba del cobertizo', trim, [x, 1.16, DOOR.z - 0.032], [0.14, 2.32, 0.06]);
    }
    ctx.primitive(
        root,
        'Marco superior del cobertizo',
        trim,
        [DOOR.x, 2.305, DOOR.z - 0.032],
        [1.88, 0.12, 0.06],
        'box',
        {
            uvTurns: 1
        }
    );
    ctx.solid('Techo cobertizo', roof, [9, 2.85, -7.5], [6.5, 0.16, 5.5]);
    ctx.primitive(root, 'Baliza del cobertizo', amber, [9, 2.48, -4.86], [0.36, 0.27, 0.14]);
    ctx.numberPlate('shed-plate', 11, 1.55, -4.86, 7);
    const { shed, interior } = ctx.doorTextures;
    const front = shed && doorMaterial('Puerta del cobertizo', shed);
    const leaves = buildDoor(
        ctx,
        { id: 'shed-door', art: 'shed', ...DOOR },
        front,
        interior && doorMaterial('Interior de la puerta del cobertizo', interior)
    );
    const lock = buildLock(ctx, front);
    const shedDoor: DoorHandle = {
        ...leaves,
        get open() {
            return leaves.open;
        },
        set(open, animate) {
            lock.enabled = !open;
            leaves.set(open, animate);
        }
    };
    ctx.solid('Estante de fusibles', furniture, [7.45, 0.55, -7.8], [0.95, 1.1, 0.58]);
    ctx.solid('Estante de herramientas', furniture, [10.55, 0.6, -9.2], [1.1, 1.2, 0.55]);
    ctx.primitive(root, 'Herramientas colgadas', metal, [10.55, 1.5, -9.87], [0.9, 0.45, 0.08]);
    const fuse = ctx.target('fuse', marker, [7.45, 1.35, -7.8], [0.29, 0.23, 0.17]);
    const generator = ctx.target(
        'generator',
        metal,
        [generatorPosition.x, generatorPosition.y, generatorPosition.z],
        [1.3, 1.44, 1.04],
        true
    );
    const generatorLamp = ctx.primitive(
        root,
        'Indicador del generador',
        ctx.red,
        equipment?.generator ? [10.5, 1.1, -8] : [10.5, 1.15, -7.95],
        equipment?.generator ? [0.07, 0.05, 0.034] : [0.25, 0.19, 0.04]
    );
    ctx.solid('Leña apilada', ctx.bark, [13.15, 0.32, -5.38], [1.25, 0.64, 0.68]);
    const fuel = ctx.target('fuel', marker, [12.75, 1.0, -4.5], [0.43, 0.59, 0.3]);

    if (equipment?.generator) replaceModel(generator, equipment.generator, 'Generador portátil');
    if (equipment?.fuse) {
        replaceModel(fuse, equipment.fuse, 'Fusible cerámico');
        ctx.primitive(root, 'Caja de repuestos', furniture, [7.45, 1.206, -7.8], [0.39, 0.212, 0.22]);
    }

    if (fuelModel) {
        replaceModel(fuel, fuelModel, 'Modelo del bidón FUEL');
        ctx.pointLight('Luz exterior de la leñera', new Color(1, 0.78, 0.56), [12.55, 2.05, -3.95], 1.6, 3.1);
        ctx.primitive(root, 'Cajón de combustible', furniture, [12.75, 0.35, -4.5], [0.59, 0.7, 0.45]);
    }

    return { shedDoor, fuse, fuel, generatorLamp };
}
