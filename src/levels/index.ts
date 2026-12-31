import { Color, Entity, MeshInstance, Vec2, Vec3 } from 'playcanvas';
import type { AppBase, ContainerResource, Mesh, StandardMaterial, Texture } from 'playcanvas';

import {
    SURFACE_METERS,
    bakeBasementLightmap,
    bakeInteriorLightmap,
    metricMesh,
    paintMaterials,
    photoNormal
} from '../level-decoration';
import type { SurfaceOptions } from '../level-decoration';
import { postOf } from '../posts';
import { hasTriggered, plateDigits } from '../progress';
import type { PlateId, Progress, TargetId } from '../progress';

import {
    AXES,
    GATE_Z,
    INTERACTION_RANGE,
    canWalk,
    floorAt,
    isInCabin,
    material,
    placeBox,
    stepOffDoor,
    stepOffHatch
} from './common';
import type { Box, Point } from './common';
import { placement } from './spots';
import type { HiddenObject } from './spots';
import type { DocumentTextures, LevelContext, LevelRefs, WallArt } from './types';
import { buildBasement } from './zones/basement';
import { buildCabin } from './zones/cabin';
import type { CabinKeyModels } from './zones/cabin';
import { hangCutout } from './zones/cutout';
import type { DoorHandle, DoorTextures } from './zones/doors';
import { buildFuseHolder } from './zones/fuse-holder';
import { buildGate } from './zones/gate';
import { buildHidingProps } from './zones/hiding';
import { buildLighting } from './zones/lighting';
import { buildMotor } from './zones/motor';
import { buildPerimeter } from './zones/perimeter';
import { symbolTexture } from './zones/post-symbol';
import { buildRefuel } from './zones/refuel';
import { ROUND_NOTE_MARK, buildRoundNote } from './zones/round-note';
import { buildShed } from './zones/shed';
import { buildTrees } from './zones/trees';
import { buildWell } from './zones/well';

export * from './common';

const READ_RANGE = 3;
// Lo que se lee, hacia dónde mira cada cara y, si no va encima del volumen, dónde va la marca «E».
const READABLE: [TargetId, Point, Point?][] = [
    ['map', [1, 0, 0]],
    ['log', [-1, 0, 0]],
    ['entry-plate', [0, 0, -1]],
    ['cabin-plate', [0, 0, 1]],
    ['shed-plate', [0, 0, 1]],
    ['well-plate', [0, 0, 1]],
    ['round-note', [0, 1, 0], ROUND_NOTE_MARK]
];
export type { DocumentTextures, LevelContext, LevelRefs, WallArt } from './types';
export type { DoorTextures } from './zones/doors';

export interface LevelHandle {
    canWalkAt(x: number, z: number, feet: number): boolean;
    floorHeight(x: number, z: number, feet: number): number;
    /** Dibuja el subsuelo si se puede ver (dentro o con la compuerta abierta) y lo ilumina dentro. */
    setViewer(x: number, z: number, feet: number): void;
    getTarget(camera: Entity): TargetId | null;
    /** Puntos sobre los documentos y placas que se ven de cerca, sin paredes en el medio. */
    getReadMarks(camera: Entity): Point[];
    setProgress(progress: Progress): void;
    /** Calidad Baja: menos pasto y menos árboles fuera del predio. */
    setSimplified(simplified: boolean): void;
    /** Lugar libre para quien estorba a lo que abrió el último `setProgress`; `null` si no estorba. */
    stepAside(x: number, z: number, feet: number): { x: number; z: number } | null;
    /** Con `playing` en falso, el giro de la manivela, la carga de combustible, el encastre del fusible y el motor quedan detenidos. */
    update(dt: number, playing?: boolean): void;
    /** La manivela todavía está girando; el portón espera a que termine. */
    crankTurning(): boolean;
    /** Segundos de la carga de combustible en curso; `null` si no hay ninguna. */
    refuelSeconds(): number | null;
    /** El fusible todavía está entrando en el portafusible. */
    fuseSeating(): boolean;
    settle(): void;
    basementAccessible(): boolean;
}

export interface PhotoMaps {
    forestFloor?: Texture;
    road?: Texture;
    siding?: Texture;
    roof?: Texture;
    trim?: Texture;
    stone?: Texture;
    floor?: Texture;
    fence?: Texture;
}

// Metros de las placas de postas; con la chapa, el ancho sale de la proporción de la imagen.
const PLATE_WIDTH = 0.54;
const PLATE_HEIGHT = 0.65;
const SYMBOL_METERS = 0.19;
const SYMBOL_Y = 0.19;
const DIGIT_Y = -0.095;
const DIGIT_SCALE = 0.56;

// Segundos del giro y ángulo final: tres cuartos de vuelta, horario para quien la mira.
const CRANK_SECONDS = 1;
const CRANK_ANGLE = 270;

// Segmentos encendidos de cada cifra: 0 arriba, 1 y 2 a la derecha, 3 abajo, 4 y 5 a la izquierda, 6 medio.
const DIGIT_SEGMENTS: readonly (readonly number[])[] = [
    [0, 1, 2, 3, 4, 5],
    [1, 2],
    [0, 1, 6, 4, 3],
    [0, 1, 6, 2, 3],
    [5, 6, 1, 2],
    [0, 5, 6, 2, 3],
    [0, 5, 4, 3, 2, 6],
    [0, 1, 2],
    [0, 1, 2, 3, 4, 5, 6],
    [0, 1, 2, 3, 5, 6]
];

// Con foto el tinte solo atenúa para la noche; el color lo aporta la textura. Sin ella el
// material conserva su color y su relieve.
const PHOTO_TINT = new Color(0.72, 0.72, 0.7);
// La madera de marcos ya es oscura en la foto.
const TRIM_TINT = new Color(0.98, 0.96, 0.93);

/** El relieve procedural no coincide con las juntas de la foto: se reemplaza o se quita. */
function applyPhoto(
    surface: StandardMaterial,
    photo: Texture | undefined,
    tint = PHOTO_TINT,
    normal: Texture | null = null
): void {
    if (!photo) return;
    surface.diffuseMap = photo;
    surface.diffuse = tint.clone();
    surface.normalMap = normal;
    surface.update();
}

export function buildLevel(
    app: AppBase,
    sky = new Color(0.055, 0.103, 0.132),
    forest?: ContainerResource[],
    keys?: CabinKeyModels,
    grass?: ContainerResource,
    fuel?: ContainerResource,
    equipment?: { generator?: ContainerResource; fuse?: ContainerResource; crank?: ContainerResource },
    photos: PhotoMaps = {},
    doorTextures: DoorTextures = {},
    documentTextures: DocumentTextures = {},
    wallArt: WallArt = {}
): LevelHandle {
    const root = app.root;
    const blockers: Box[] = [];
    const targets = new Map<TargetId, Box>();

    const ground = material('Tierra fría', grass ? new Color(0.19, 0.23, 0.16) : new Color(0.23, 0.29, 0.27));
    const path = material('Camino', new Color(0.39, 0.35, 0.31));
    const wood = material('Tablas envejecidas', new Color(0.56, 0.42, 0.32));
    const dark = material('Madera oscura', new Color(0.29, 0.25, 0.22));
    const plaster = material('Yeso desgastado', new Color(0.72, 0.7, 0.66));
    const ceiling = material('Madera oscura techo', new Color(0.24, 0.2, 0.17));
    const metal = material('Acero', new Color(0.46, 0.5, 0.52));
    const stone = material('Piedra', new Color(0.35, 0.38, 0.36));
    const bark = material('Tronco', new Color(0.2, 0.16, 0.13));
    const needles = material('Pino', new Color(0.18, 0.28, 0.25));
    const fir = material('Abeto', new Color(0.14, 0.22, 0.22));
    const roof = material('Chapa azul', new Color(0.2, 0.26, 0.3));
    const trim = material('Marcos de roble', new Color(0.47, 0.33, 0.25));
    const clue = material('Papel', new Color(0.85, 0.69, 0.42), 0.22);
    const digits = material('Cifras', new Color(0.88, 0.82, 0.67), 0.24);
    const marker = material('Herramientas', new Color(0.92, 0.48, 0.18), 0.2);
    const red = material('Sin alimentación', new Color(0.25, 0.19, 0.17));
    const green = material('Energía restaurada', new Color(0.25, 0.79, 0.44), 0.48);
    const amber = material('Baliza', new Color(0.96, 0.55, 0.25), 0.48);
    // Pintura mate casi negra: sin brillos que la aclaren con la linterna.
    const ink = material('Cifras sobre esmalte', new Color(0.03, 0.06, 0.04));
    ink.useMetalness = false;
    ink.gloss = 0;
    ink.update();
    // Hierro pintado de las lámparas y vidrio encendido.
    const ironwork = material('Hierro de farol', new Color(0.09, 0.1, 0.09));
    const lampGlass = material('Vidrio encendido', new Color(1, 0.76, 0.43), 1);

    const porchLightmap = paintMaterials(app, {
        ground,
        path,
        wood,
        metal,
        stone,
        plaster,
        ceiling,
        roof,
        trim,
        dark,
        bark
    });
    applyPhoto(ground, photos.forestFloor, new Color(0.74, 0.76, 0.72));
    applyPhoto(path, photos.road, new Color(0.7, 0.69, 0.68));
    // Paredes y muebles se separan de la madera común, que sigue en puertas, compuerta y sótano.
    const siding = wood.clone();
    siding.name = 'Tablas de pared';
    const furniture = wood.clone();
    furniture.name = 'Muebles';
    // Vallas y corredor: tablones verticales, con las tres hileras de clavos dentro de su altura.
    const fence = dark.clone();
    fence.name = 'Vallas';
    fence.diffuseMapOffset = new Vec2(0, 0.625);
    // Los pisos se clonan ya pintados y guardan la luz horneada en UV1 (0..1 por cara).
    const porchFloor = wood.clone();
    porchFloor.name = 'Porche con luz horneada';
    porchFloor.lightMap = porchLightmap;
    porchFloor.lightMapUv = 1;
    porchFloor.update();

    const interiorLightmap = bakeInteriorLightmap(app);
    const basementLightmap = bakeBasementLightmap(app);
    const cabinFloor = wood.clone();
    cabinFloor.name = 'Tarima interior con luz horneada';
    cabinFloor.lightMap = interiorLightmap;
    cabinFloor.lightMapUv = 1;
    cabinFloor.update();
    const basementFloor = stone.clone();
    basementFloor.name = 'Piso del sótano con luz horneada';
    basementFloor.lightMap = basementLightmap;
    basementFloor.lightMapUv = 1;
    basementFloor.update();

    // Van después de clonar el piso del sótano, que conserva la piedra procedural.
    const normalFrom = (name: string, photo: Texture | undefined, strength: number) =>
        (photo && photoNormal(app, name, photo, strength)) ?? null;
    applyPhoto(siding, photos.siding, new Color(0.85, 0.84, 0.82), normalFrom('Normal pared', photos.siding, 2));
    applyPhoto(furniture, photos.trim, TRIM_TINT);
    applyPhoto(trim, photos.trim, TRIM_TINT);
    applyPhoto(fence, photos.fence);
    applyPhoto(roof, photos.roof, new Color(0.68, 0.72, 0.76));
    applyPhoto(stone, photos.stone, PHOTO_TINT, normalFrom('Normal mampostería', photos.stone, 2.5));
    const floorNormal = normalFrom('Normal piso', photos.floor, 2);
    for (const surface of [porchFloor, cabinFloor]) {
        applyPhoto(surface, photos.floor, new Color(0.85, 0.84, 0.82), floorNormal);
    }

    // Materiales con textura a escala física. El suelo y el camino se anclan aparte (perimeter.ts).
    const metricSurfaces = new Map<StandardMaterial, number>([
        [wood, SURFACE_METERS.wood],
        [siding, SURFACE_METERS.wood],
        [furniture, SURFACE_METERS.wood],
        [porchFloor, SURFACE_METERS.wood],
        [cabinFloor, SURFACE_METERS.wood],
        [stone, SURFACE_METERS.stone],
        [basementFloor, SURFACE_METERS.stone],
        [plaster, SURFACE_METERS.plaster],
        [ceiling, SURFACE_METERS.ceiling],
        [roof, SURFACE_METERS.roof],
        [trim, SURFACE_METERS.trim],
        [dark, SURFACE_METERS.dark],
        [fence, SURFACE_METERS.dark],
        [metal, SURFACE_METERS.metal],
        [bark, SURFACE_METERS.bark]
    ]);
    // Mallas compartidas entre piezas iguales. El motor las libera al destruir sus entidades.
    const meshes = new Map<string, Mesh>();

    function primitive(
        parent: Entity,
        name: string,
        surface: StandardMaterial,
        position: Point,
        size: Point,
        type: 'box' | 'cone' | 'cylinder' = 'box',
        options: SurfaceOptions = {}
    ): Entity {
        const entity = new Entity(name);
        const meters = metricSurfaces.get(surface);
        if (meters && type !== 'cone') {
            // Las UV son del mundo: dos piezas comparten malla solo si su posición cae en el
            // mismo punto de la repetición. Los tramos de un piso tienen además lightmap propio.
            const base = parent.getPosition();
            const origin: Point = [base.x + position[0], base.y + position[1], base.z + position[2]];
            const phase = origin.map((value) => (value - Math.floor(value / meters) * meters).toFixed(3));
            const { floorArea, uvTurns = 0 } = options;
            const key = `${type} ${size.join()} ${phase.join()} ${meters} ${uvTurns} ${floorArea ? name : ''}`;
            const mesh = meshes.get(key) ?? metricMesh(app, type, size, origin, meters, options);
            meshes.set(key, mesh);
            entity.addComponent('render', { meshInstances: [new MeshInstance(mesh, surface)] });
        } else {
            entity.addComponent('render', { type, material: surface });
        }
        entity.setLocalPosition(...position);
        entity.setLocalScale(...size);
        parent.addChild(entity);
        return entity;
    }

    function solid(name: string, surface: StandardMaterial, center: Point, size: Point, options?: SurfaceOptions): Box {
        const box = { center, size, entity: primitive(root, name, surface, center, size, 'box', options) };
        blockers.push(box);
        return box;
    }

    function target(id: TargetId, surface: StandardMaterial, center: Point, size: Point, blocks = false): Box {
        const box = blocks
            ? solid(id, surface, center, size)
            : { center, size, entity: primitive(root, id, surface, center, size) };
        targets.set(id, box);
        return box;
    }

    function pointLight(name: string, color: Color, position: Point, intensity: number, range: number): Entity {
        const light = new Entity(name);
        light.addComponent('light', { type: 'omni', color, intensity, range });
        light.setPosition(...position);
        root.addChild(light);
        return light;
    }

    // Los siete segmentos de cada placa; la cifra de la partida decide cuáles se ven.
    const plates = new Map<PlateId, Entity[]>();

    function numberPlate(id: PlateId, x: number, y: number, z: number, facing = 1): void {
        const chapa = wallArt.plate;
        const width = chapa ? (PLATE_HEIGHT * chapa.width) / chapa.height : PLATE_WIDTH;
        target(id, dark, [x, y, z], [width, PLATE_HEIGHT, 0.1]);
        if (chapa) {
            hangCutout(app, root, {
                name: `${id} chapa`,
                texture: chapa,
                position: [x, y, z + 0.052 * facing],
                yaw: facing > 0 ? 0 : 180,
                width,
                height: PLATE_HEIGHT,
                tint: 0.6,
                // El esmalte claro se distingue sin linterna y la cifra oscura resalta encima.
                glow: 0.3
            });
        }
        // El símbolo de la posta va arriba y la cifra, más chica, abajo.
        const symbol = symbolTexture(app, postOf(id), chapa ? '#1b1712' : '#e0d1ab');
        if (symbol) {
            hangCutout(app, root, {
                name: `${id} símbolo`,
                texture: symbol,
                position: [x, y + SYMBOL_Y, z + 0.056 * facing],
                yaw: facing > 0 ? 0 : 180,
                width: SYMBOL_METERS,
                height: SYMBOL_METERS,
                tint: 0.8,
                glow: chapa ? 0 : 0.3
            });
        }
        const scale = DIGIT_SCALE;
        const stroke = chapa ? 1.25 : 1;
        const segments: [number, number, number, number][] = [
            [0, 0.24, 0.26, 0.042],
            [0.13, 0.12, 0.042, 0.21],
            [0.13, -0.12, 0.042, 0.21],
            [0, -0.24, 0.26, 0.042],
            [-0.13, -0.12, 0.042, 0.21],
            [-0.13, 0.12, 0.042, 0.21],
            [0, 0, 0.26, 0.042]
        ];
        plates.set(
            id,
            segments.map(([dx, dy, w, h]) =>
                primitive(
                    root,
                    `${id} cifra`,
                    chapa ? ink : digits,
                    [x + dx * scale * facing, y + DIGIT_Y + dy * scale, z + 0.06 * facing],
                    [w > h ? w * scale : w * stroke, w > h ? h * stroke : h * scale, 0.02]
                )
            )
        );
    }

    function showDigits(progress: Progress): void {
        const shown = plateDigits(progress);
        for (const [id, segments] of plates) {
            const lit = DIGIT_SEGMENTS[shown[id]];
            for (const [index, segment] of segments.entries()) segment.enabled = lit.includes(index);
        }
    }

    const thinned: { instance: MeshInstance; full: number; simple: number }[] = [];

    function thinOut(instance: MeshInstance, simpleCount: number): void {
        thinned.push({ instance, full: instance.instancingCount, simple: simpleCount });
    }

    /** Solo cambia la vegetación que se dibuja: las colisiones y los objetos son los mismos. */
    function setSimplified(simplified: boolean): void {
        for (const { instance, full, simple } of thinned) {
            instance.instancingCount = simplified ? simple : full;
            // Sin instancias, el motor igual emitiría la llamada de dibujo.
            instance.visible = instance.instancingCount > 0;
        }
    }

    const ctx: LevelContext = {
        app,
        root,
        sky,
        doorTextures,
        documentTextures,
        wallArt,
        blockers,
        targets,
        ground,
        path,
        wood,
        siding,
        furniture,
        dark,
        fence,
        plaster,
        ceiling,
        metal,
        stone,
        bark,
        needles,
        fir,
        roof,
        trim,
        clue,
        digits,
        marker,
        red,
        green,
        amber,
        ironwork,
        lampGlass,
        porchFloor,
        cabinFloor,
        basementFloor,
        primitive,
        solid,
        target,
        thinOut,
        pointLight,
        numberPlate
    };

    const refs: Partial<LevelRefs> = {};
    Object.assign(refs, buildPerimeter(ctx, grass));
    Object.assign(refs, buildCabin(ctx, keys));
    Object.assign(refs, buildBasement(ctx, equipment?.crank));
    Object.assign(refs, buildShed(ctx, fuel, equipment));
    Object.assign(refs, buildWell(ctx));
    buildRoundNote(ctx);
    Object.assign(refs, buildGate(ctx, equipment?.crank));
    Object.assign(refs, buildTrees(ctx, forest));
    Object.assign(refs, buildLighting(ctx));
    const hiding = buildHidingProps(ctx);
    const refuel = buildRefuel(ctx, fuel);
    const fuseHolder = buildFuseHolder(ctx, Boolean(equipment?.generator), equipment?.fuse);
    const shaken = [refs.generator!.entity, fuseHolder.entity, refs.generatorLamp!];
    const motor = buildMotor(ctx, shaken, Boolean(equipment?.generator));

    const r = refs as LevelRefs;
    r.underground.push(...hiding.underground);

    let generatorRunning = false;
    let gateOpen = false;
    let gateMotion = 0;
    let lockReleased = false;
    let crankMotion = 0;
    let fuelAdded = false;
    // Dónde está quien juega: el bidón se vuelca de costado a su vista.
    let viewer = { x: 0, z: 0 };
    let hatchOpen = false;
    let hatchMotion = 0;
    let tensionSeen = false;
    let tensionTime = 0;
    let hasProgress = false;
    let openedDoors: DoorHandle[] = [];
    let openedHatch = false;

    function rayDistance(box: Box, origin: Vec3, direction: Vec3, range = INTERACTION_RANGE): number {
        let near = 0;
        let far = range;
        for (let index = 0; index < AXES.length; index += 1) {
            const axis = AXES[index];
            const min = box.center[index] - box.size[index] / 2;
            const max = box.center[index] + box.size[index] / 2;
            if (Math.abs(direction[axis]) < 1e-6) {
                if (origin[axis] < min || origin[axis] > max) return Infinity;
            } else {
                const a = (min - origin[axis]) / direction[axis];
                const b = (max - origin[axis]) / direction[axis];
                near = Math.max(near, Math.min(a, b));
                far = Math.min(far, Math.max(a, b));
                if (near > far) return Infinity;
            }
        }
        return near;
    }

    function poseCrank(): void {
        const eased = crankMotion * crankMotion * (3 - 2 * crankMotion);
        r.crankIndicator.setLocalEulerAngles(0, 0, eased * CRANK_ANGLE);
    }

    const crankTurning = (): boolean => lockReleased && crankMotion < 1;

    function update(dt: number, playing = true): void {
        if (playing) {
            refuel.update(dt);
            fuseHolder.update(dt);
            motor.update(dt);
        }
        if (playing && crankTurning()) {
            crankMotion = Math.min(1, crankMotion + dt / CRANK_SECONDS);
            poseCrank();
        }
        if (gateOpen && !crankTurning() && gateMotion < 1) {
            gateMotion = Math.min(1, gateMotion + dt * 0.85);
            r.gate.entity.setLocalPosition(0, 1.23 + gateMotion * 3, GATE_Z);
            r.gate.center[1] = 1.23 + gateMotion * 3;
        }
        if (hatchOpen && hatchMotion < 1) {
            hatchMotion = Math.min(1, hatchMotion + dt * 1.4);
            r.poseHatch(hatchMotion);
        }
        r.cabinDoor.update(dt);
        r.shedDoor.update(dt);
        if (tensionTime > 0) tensionTime = Math.max(0, tensionTime - dt);
        if (r.gateLight.light) {
            const pulse = tensionTime > 0 ? Math.sin((tensionTime / 1.35) * Math.PI) * 0.85 : 0;
            r.gateLight.light.intensity = (generatorRunning ? 1.14 : 0.23) + pulse;
        }
    }

    function place(box: Box, object: HiddenObject, progress: Progress): void {
        const { position, yaw } = placement(progress.spots[object], object);
        placeBox(box, position, yaw);
    }

    function setProgress(progress: Progress): void {
        showDigits(progress);
        place(r.fuse, 'fuse', progress);
        place(r.fuel, 'fuel', progress);
        place(r.crank, 'crank', progress);
        r.placeKeys(progress.keySpots);
        openedDoors = [];
        for (const [door, open] of [
            [r.cabinDoor, progress.doors.cabin],
            [r.shedDoor, progress.doors.shed]
        ] as const) {
            if (open && !door.open) openedDoors.push(door);
            door.set(open, hasProgress);
        }
        openedHatch = progress.doors.basement && !hatchOpen;
        r.basementDoor.entity.enabled = !progress.doors.basement;
        hatchOpen = progress.doors.basement;
        r.hatchBarrier.enabled = hatchOpen;
        if (!hatchOpen || !hasProgress) {
            hatchMotion = hatchOpen ? 1 : 0;
            r.poseHatch(hatchMotion);
        }
        r.shedKey.entity.enabled = !progress.items.shedKey;
        r.basementKey.entity.enabled = !progress.items.basementKey;
        r.fuse.entity.enabled = !progress.items.fuse;
        r.fuel.entity.enabled = !progress.items.fuelCan;
        r.crank.entity.enabled = !progress.items.gateCrank;
        r.crankIndicator.enabled = progress.gate.crankInstalled;
        const released = progress.gate.mechanicalLockReleased;
        // Solo gira cuando se libera jugando: al cargar o reiniciar queda directamente en su posición.
        if (released !== lockReleased) crankMotion = released && !hasProgress ? 1 : 0;
        lockReleased = released;
        poseCrank();
        // Como la manivela: el encastre y la carga solo se animan si ocurren jugando.
        fuseHolder.set(progress.generator.fuseInstalled, hasProgress);
        if (!progress.generator.fuelAdded) refuel.stop();
        else if (!fuelAdded && hasProgress) refuel.start(viewer.x, viewer.z);
        fuelAdded = progress.generator.fuelAdded;
        generatorRunning = progress.generator.running;
        r.generatorLamp.render!.material = generatorRunning ? green : red;
        r.gateLamp.render!.material = generatorRunning ? green : red;
        motor.set(generatorRunning);
        const seen = hasTriggered(progress, 'E05');
        if (hasProgress && seen && !tensionSeen) tensionTime = 1.35;
        tensionSeen = seen;
        gateOpen = progress.gate.open;
        if (!gateOpen || !hasProgress) {
            gateMotion = gateOpen ? 1 : 0;
            r.gate.center[1] = 1.23 + gateMotion * 3;
            r.gate.entity.setLocalPosition(0, r.gate.center[1], GATE_Z);
        }
        hasProgress = true;
        update(0);
    }

    function stepAside(x: number, z: number, feet: number): { x: number; z: number } | null {
        if (openedHatch) {
            const free = stepOffHatch(x, z, feet);
            if (free) return free;
        }
        for (const door of openedDoors) {
            const free = stepOffDoor(x, z, feet, door);
            if (free) return free;
        }
        return null;
    }

    let viewerInCabin = true;
    let undergroundDrawn = true;

    function setViewer(x: number, z: number, feet: number): void {
        viewer = { x, z };
        motor.face(x, z);
        const inside = isInCabin(x, z, feet);
        if (inside !== viewerInCabin) {
            viewerInCabin = inside;
            r.basementLight.enabled = inside;
        }
        // Con la compuerta abierta el hueco también se ve desde la puerta de entrada.
        const drawn = inside || hatchOpen;
        if (drawn === undergroundDrawn) return;
        undergroundDrawn = drawn;
        // Solo el dibujo: las colisiones y los objetivos siguen activos.
        for (const entity of r.underground) entity.render!.enabled = drawn;
    }

    function getTarget(camera: Entity): TargetId | null {
        const origin = camera.getPosition();
        const direction = camera.forward;
        let best = INTERACTION_RANGE;
        for (const box of blockers) {
            if (box.entity.enabled) best = Math.min(best, rayDistance(box, origin, direction));
        }

        let id: TargetId | null = null;
        for (const [candidate, box] of targets) {
            if (!box.entity.enabled) continue;
            const hit = rayDistance(box, origin, direction);
            if (hit <= best) {
                best = hit;
                id = candidate;
            }
        }
        return id;
    }

    function getReadMarks(camera: Entity): Point[] {
        const origin = camera.getPosition();
        return READABLE.flatMap(([id, normal, mark]): Point[] => {
            const box = targets.get(id)!;
            const [x, y, z] = box.center;
            const toCenter = new Vec3(x, y, z).sub(origin);
            const distance = toCenter.length();
            if (distance >= READ_RANGE || toCenter.dot(new Vec3(...normal)) >= 0) return [];
            const direction = toCenter.normalize();
            const hidden = blockers.some(
                (blocker) =>
                    blocker.entity.enabled && rayDistance(blocker, origin, direction, distance) < distance - 0.15
            );
            return hidden ? [] : [mark ?? [x + normal[0] * 0.08, y + box.size[1] / 2 + 0.1, z + normal[2] * 0.08]];
        });
    }

    return {
        canWalkAt: (x, z, feet) => canWalk(blockers, x, z, feet, hatchOpen),
        floorHeight: (x, z, feet) => floorAt(x, z, feet, hatchOpen),
        setViewer,
        getTarget,
        getReadMarks,
        setProgress,
        setSimplified,
        stepAside,
        update,
        crankTurning,
        refuelSeconds: refuel.seconds,
        fuseSeating: fuseHolder.seating,
        settle() {
            tensionTime = 0;
            update(2);
        },
        basementAccessible: () => !r.basementDoor.entity.enabled
    };
}
