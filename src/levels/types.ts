import type { AppBase, Color, Entity, MeshInstance, StandardMaterial, Texture } from 'playcanvas';

import type { SurfaceOptions } from '../level-decoration';
import type { PlateId, Progress, TargetId } from '../progress';

import type { Box, Point } from './common';
import type { DoorHandle, DoorTextures } from './zones/doors';

export interface DocumentTextures {
    map?: Texture;
    log?: Texture;
}

export interface WallArt {
    window?: Texture;
    /** Lo que brilla de la ventana. */
    windowGlow?: Texture;
    poster?: Texture;
    /** Fondo esmaltado de las placas de postas. */
    plate?: Texture;
}

export interface LevelContext {
    app: AppBase;
    root: Entity;
    sky: Color;
    doorTextures: DoorTextures;
    documentTextures: DocumentTextures;
    wallArt: WallArt;
    blockers: Box[];
    targets: Map<TargetId, Box>;
    ground: StandardMaterial;
    path: StandardMaterial;
    wood: StandardMaterial;
    siding: StandardMaterial;
    furniture: StandardMaterial;
    dark: StandardMaterial;
    fence: StandardMaterial;
    plaster: StandardMaterial;
    ceiling: StandardMaterial;
    metal: StandardMaterial;
    stone: StandardMaterial;
    bark: StandardMaterial;
    needles: StandardMaterial;
    fir: StandardMaterial;
    roof: StandardMaterial;
    trim: StandardMaterial;
    clue: StandardMaterial;
    digits: StandardMaterial;
    marker: StandardMaterial;
    red: StandardMaterial;
    green: StandardMaterial;
    amber: StandardMaterial;
    ironwork: StandardMaterial;
    lampGlass: StandardMaterial;
    porchFloor: StandardMaterial;
    cabinFloor: StandardMaterial;
    basementFloor: StandardMaterial;
    primitive: (
        parent: Entity,
        name: string,
        surface: StandardMaterial,
        position: Point,
        size: Point,
        type?: 'box' | 'cone' | 'cylinder',
        options?: SurfaceOptions
    ) => Entity;
    solid: (name: string, surface: StandardMaterial, center: Point, size: Point, options?: SurfaceOptions) => Box;
    target: (id: TargetId, surface: StandardMaterial, center: Point, size: Point, blocks?: boolean) => Box;
    /** Registra qué instancias se dibujan en calidad Baja; en las demás se dibujan todas. */
    thinOut: (instance: MeshInstance, simpleCount: number) => void;
    pointLight: (name: string, color: Color, position: Point, intensity: number, range: number) => Entity;
    numberPlate: (id: PlateId, x: number, y: number, z: number, facing?: number) => void;
}

export interface LevelRefs {
    cabinDoor: DoorHandle;
    shedDoor: DoorHandle;
    basementDoor: Box;
    shedKey: Box;
    basementKey: Box;
    /** Lleva cada llave, con su soporte, al lugar que le tocó. */
    placeKeys: (keySpots: Progress['keySpots']) => void;
    fuse: Box;
    fuel: Box;
    crank: Box;
    crankIndicator: Entity;
    generator: Box;
    generatorLamp: Entity;
    gateLamp: Entity;
    gate: Box;
    gateLight: Entity;
    basementLight: Entity;
    underground: Entity[];
    /** Coloca la compuerta: 0 cerrada, 1 abierta del todo. */
    poseHatch: (motion: number) => void;
    /** Travesaño y colisiones de las hojas; habilitado solo con el sótano abierto. */
    hatchBarrier: Entity;
}
