import {
    ADDRESS_CLAMP_TO_EDGE,
    AppBase,
    AppOptions,
    Asset,
    CameraComponentSystem,
    Color,
    ContainerHandler,
    DEVICETYPE_WEBGL2,
    DEVICETYPE_WEBGPU,
    Entity,
    FILLMODE_FILL_WINDOW,
    LightComponentSystem,
    Quat,
    RESOLUTION_AUTO,
    RenderComponentSystem,
    TextureHandler,
    TONEMAP_NEUTRAL,
    Vec3,
    createGraphicsDevice
} from 'playcanvas';
import type { ContainerResource, GraphicsDevice, Texture } from 'playcanvas';

import { createFlashlightCookie } from './flashlight-cookie';
import { CAMERA_HEIGHT, buildLevel, checkpoints, getZone } from './levels';
import type { DocumentTextures, DoorTextures, PhotoMaps, WallArt } from './levels';
import { createPlayerArms } from './player-arms';
import type { ArmMaps } from './player-arms';
import type { Checkpoint, Progress, TargetId } from './progress';

export type Quality = 'low' | 'medium' | 'high';

export interface Game {
    backend: string;
    setActive(active: boolean): void;
    getPose(): { x: number; y: number; z: number; yaw: number; pitch: number };
    setProgress(progress: Progress): void;
    getTarget(): TargetId | null;
    isCrankTurning(): boolean;
    /** Segundos de la carga de combustible en curso; `null` si no hay ninguna. */
    getRefuelSeconds(): number | null;
    isFuseSeating(): boolean;
    /** Posición en pantalla (píxeles CSS) de las marcas «E» sobre lo legible cercano. */
    getReadMarks(): { x: number; y: number }[];
    getZone(): 'gate' | 'exit' | null;
    setCheckpoint(id: Checkpoint): void;
    setSensitivity(value: number): void;
    setFlashlight(on: boolean): void;
    setQuality(quality: Quality): void;
    getDiagnostics(): { drawCalls: number; width: number; height: number };
}

const WALK_SPEED = 3.2;
const RUN_SPEED = 5;
const MOUSE_SENSITIVITY = 0.14;
const QUALITY_PIXEL_RATIO: Record<Quality, number> = { low: 0.62, medium: 0.82, high: 1.5 };
// Con la linterna en la mano el foco sale del lado de la lente, sin alejarse de la cámara (no atraviesa
// paredes), y converge a 5 m en el centro de la vista.
const BEAM_ORIGIN = new Vec3(0.14, -0.13, -0.12);
const BEAM_TARGET = new Vec3(0, 0, -5);
const BEAM_LAG = 0.35;
const MAX_BEAM_LAG = 4;
// Alrededor de la retícula no se dibujan marcas.
const RETICLE_CLEARANCE = 48;
const NIGHT_SKY = new Color(0.018, 0.028, 0.041);
const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

const SCENE_TEXTURE = 'textura-escena';

/** Nitidez de las texturas vistas de costado; en placas viejas o integradas cuesta caro. */
function setAnisotropy(app: AppBase, level: number): void {
    const value = Math.min(level, app.graphicsDevice.maxAnisotropy);
    for (const { resource } of app.assets.findByTag(SCENE_TEXTURE)) {
        if (resource) (resource as Texture).anisotropy = value;
    }
}

function loadModel(app: AppBase, path: string): Promise<ContainerResource> {
    const url = `${import.meta.env.BASE_URL}assets/${path}`;
    return new Promise<ContainerResource>((resolve, reject) => {
        app.assets.loadFromUrl(url, 'container', (error, asset) => {
            if (error || !asset?.resource) {
                reject(new Error(`No se pudo cargar ${path}.`, { cause: error }));
                return;
            }

            resolve(asset.resource as ContainerResource);
        });
    });
}

// Las texturas de color van en sRGB y los mapas normales en lineal; sin ellas queda el respaldo.
function loadTexture(app: AppBase, path: string, srgb = true): Promise<Texture | undefined> {
    const url = `${import.meta.env.BASE_URL}assets/${path}`;
    return new Promise((resolve) => {
        const asset = new Asset(path, 'texture', { url }, { srgb });
        asset.tags.add(SCENE_TEXTURE);
        asset.once('load', () => {
            const texture = asset.resource as Texture;
            resolve(texture);
        });
        asset.once('error', (error: unknown) => {
            console.warn(`Se usará la textura de respaldo en lugar de ${path}.`, error);
            resolve(undefined);
        });
        app.assets.add(asset);
        app.assets.load(asset);
    });
}

async function loadPhotoMaps(app: AppBase): Promise<PhotoMaps> {
    const [forestFloor, road, siding, roof, trim, stone, floor, fence] = await Promise.all(
        [
            'ground/suelo-bosque',
            'ground/suelo-camino',
            'surfaces/pared-tablas',
            'surfaces/techo-chapa',
            'surfaces/madera-marcos',
            'surfaces/piedra',
            'surfaces/piso-tablas',
            'surfaces/valla-tablones'
        ].map((name) => loadTexture(app, `${name}.webp`))
    );
    return { forestFloor, road, siding, roof, trim, stone, floor, fence };
}

async function loadArmMaps(app: AppBase): Promise<ArmMaps> {
    const [leather, leatherNormal, cloth, clothNormal, metal] = await Promise.all(
        ['cuero-guante', 'cuero-guante-normal', 'tela-campera', 'tela-campera-normal', 'metal-linterna'].map((name) =>
            loadTexture(app, `player/${name}.webp`, !name.endsWith('-normal'))
        )
    );
    return { leather, leatherNormal, cloth, clothNormal, metal };
}

// Imágenes de una sola pieza: sin repetición, para que los bordes no tomen el lado opuesto.
async function loadCutout(app: AppBase, path: string): Promise<Texture | undefined> {
    const texture = await loadTexture(app, path);
    if (texture) {
        texture.addressU = ADDRESS_CLAMP_TO_EDGE;
        texture.addressV = ADDRESS_CLAMP_TO_EDGE;
    }
    return texture;
}

// Los genera scripts/generate-documents.mjs; sin ellos quedan hojas lisas.
async function loadDocumentTextures(app: AppBase): Promise<DocumentTextures> {
    const [map, log] = await Promise.all(
        ['croquis', 'registro'].map((name) => loadCutout(app, `documents/${name}.webp`))
    );
    return { map, log };
}

// Los genera scripts/generate-props.mjs; sin ellos quedan las piezas lisas.
async function loadWallArt(app: AppBase): Promise<WallArt> {
    const [window, windowGlow, poster, plate] = await Promise.all(
        ['cabin/ventana', 'cabin/ventana-luz', 'cabin/mapa-pared', 'signs/chapa-posta'].map((name) =>
            loadCutout(app, `${name}.webp`)
        )
    );
    return { window, windowGlow, poster, plate };
}

async function loadDoorTextures(app: AppBase): Promise<DoorTextures> {
    const [cabin, shed, interior] = await Promise.all(
        ['cabana', 'cobertizo', 'interior'].map((name) => loadCutout(app, `doors/puerta-${name}.webp`))
    );
    return { cabin, shed, interior };
}

function constrain(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

// El motor fija el antialiasing al crear el dispositivo, pero rehace el buffer de pantalla con `samples`
// cada vez que cambia la resolución. Hay que asignarlo antes de `resizeCanvas`.
function setAntialias(device: GraphicsDevice, on: boolean): void {
    if (device.deviceType !== DEVICETYPE_WEBGL2) return;
    (device as { samples: number }).samples = on ? device.maxSamples : 1;
    device.backBufferSize.set(-1, -1);
}

export async function createGame(canvas: HTMLCanvasElement, preferWebGPU: boolean): Promise<Game> {
    const device = await createGraphicsDevice(canvas, {
        deviceTypes: preferWebGPU ? [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2] : [DEVICETYPE_WEBGL2],
        antialias: true
    });
    device.maxPixelRatio = QUALITY_PIXEL_RATIO.low;

    const options = new AppOptions();
    options.graphicsDevice = device;
    options.componentSystems = [RenderComponentSystem, CameraComponentSystem, LightComponentSystem];
    options.resourceHandlers = [TextureHandler, ContainerHandler];

    const app = new AppBase(canvas);
    app.init(options);
    app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(RESOLUTION_AUTO);

    const camera = new Entity('Cámara FPS');
    camera.addComponent('camera', {
        clearColor: NIGHT_SKY,
        farClip: 46,
        toneMapping: TONEMAP_NEUTRAL
    });
    camera.setPosition(checkpoints.spawn.x, CAMERA_HEIGHT, checkpoints.spawn.z);
    camera.setEulerAngles(0, checkpoints.spawn.yaw, 0);
    app.root.addChild(camera);

    const flashlight = new Entity('Linterna');
    flashlight.addComponent('light', {
        type: 'spot',
        color: new Color(1, 0.92, 0.77),
        // Compensa lo que atenúan los anillos de la mancha.
        intensity: 2,
        range: 10,
        innerConeAngle: 13,
        outerConeAngle: 23,
        shadowResolution: 512,
        normalOffsetBias: 0.035
    });
    flashlight.setLocalPosition(0.18, -0.16, -0.11);
    // Los focos de PlayCanvas apuntan a -Y. La cámara mira a -Z.
    flashlight.setLocalEulerAngles(90, 0, 0);
    flashlight.enabled = false;
    camera.addChild(flashlight);
    // Con iluminación agrupada (la del motor por defecto) las cookies hay que habilitarlas.
    app.scene.lighting.cookiesEnabled = true;
    app.scene.lighting.cookieAtlasResolution = 512;
    if (flashlight.light) flashlight.light.cookie = createFlashlightCookie(device);

    const trees = Promise.all([loadModel(app, 'trees/pino-alto.glb'), loadModel(app, 'trees/pino-abierto.glb')]).catch(
        (error: unknown) => {
            console.warn('Se usará el bosque procedural de respaldo.', error);
            return undefined;
        }
    );
    const keyAssets = Promise.all([loadModel(app, 'keys/cobertizo.glb'), loadModel(app, 'keys/sotano.glb')])
        .then(([shed, basement]) => ({ shed, basement }))
        .catch((error: unknown) => {
            console.warn('Se usarán los indicadores de llave de respaldo.', error);
            return undefined;
        });
    const grassAsset = loadModel(app, 'grass/pasto-del-bosque.glb').catch((error: unknown) => {
        console.warn('Se usará el suelo exterior sin pasto 3D.', error);
        return undefined;
    });
    const photoMaps = loadPhotoMaps(app);
    const armMaps = loadArmMaps(app);
    const doorMaps = loadDoorTextures(app);
    const documentMaps = loadDocumentTextures(app);
    const wallArtMaps = loadWallArt(app);
    const fuelAsset = loadModel(app, 'props/bidon-fuel.glb').catch((error: unknown) => {
        console.warn('Se usará el indicador de combustible de respaldo.', error);
        return undefined;
    });
    const equipmentAssets = Promise.allSettled([
        loadModel(app, 'props/generador.glb'),
        loadModel(app, 'props/fusible.glb'),
        loadModel(app, 'crank/manivela.glb')
    ]).then(([generator, fuse, crank]) => ({
        generator: generator.status === 'fulfilled' ? generator.value : undefined,
        fuse: fuse.status === 'fulfilled' ? fuse.value : undefined,
        crank: crank.status === 'fulfilled' ? crank.value : undefined
    }));
    const armsAsset = loadModel(app, 'player/brazos.glb').catch((error: unknown) => {
        console.warn('No se pudieron cargar los brazos del jugador.', error);
        return undefined;
    });
    const torchAsset = loadModel(app, 'player/linterna.glb').catch((error: unknown) => {
        console.warn('La linterna se usará sin modelo en la mano.', error);
        return undefined;
    });
    let arms: ReturnType<typeof createPlayerArms> | undefined;
    let level: ReturnType<typeof buildLevel>;
    let beamRest: Quat | undefined;
    try {
        const [forest, keyModels, grass, fuel, equipment, armsModel, torchModel, skins, photos, doors, documents, art] =
            await Promise.all([
                trees,
                keyAssets,
                grassAsset,
                fuelAsset,
                equipmentAssets,
                armsAsset,
                torchAsset,
                armMaps,
                photoMaps,
                doorMaps,
                documentMaps,
                wallArtMaps
            ]);
        level = buildLevel(app, NIGHT_SKY, forest, keyModels, grass, fuel, equipment, photos, doors, documents, art);
        if (armsModel) {
            const gaits = { walk: WALK_SPEED, run: RUN_SPEED };
            arms = createPlayerArms(app, camera, armsModel, gaits, torchModel, skins);
        }
        if (armsModel && torchModel) {
            flashlight.setLocalPosition(BEAM_ORIGIN);
            const aim = new Vec3().sub2(BEAM_TARGET, BEAM_ORIGIN).normalize();
            beamRest = new Quat().setFromDirections(Vec3.DOWN, aim);
            flashlight.setLocalRotation(beamRest);
        }
    } catch (error) {
        app.destroy();
        throw error;
    }

    let active = false;
    let yaw = checkpoints.spawn.yaw;
    let pitch = 0;
    let sensitivity = 1;
    const keys = new Set<string>();
    let flashlightOn = false;
    const sway = { yaw: 0, pitch: 0 };
    let previousYaw = yaw;
    let previousPitch = pitch;
    const beamTurn = new Quat();

    // Con brazos, la luz espera a que la linterna esté arriba.
    const syncFlashlight = (): void => {
        flashlight.enabled = arms ? arms.isLit() : flashlightOn;
    };

    // El haz y la mano quedan apenas rezagados al girar la vista.
    const updateSway = (dt: number): void => {
        const decay = Math.exp(-dt * 10);
        const turned = ((previousYaw - yaw + 540) % 360) - 180;
        sway.yaw = constrain((sway.yaw + turned * BEAM_LAG) * decay, -MAX_BEAM_LAG, MAX_BEAM_LAG);
        sway.pitch = constrain((sway.pitch + (previousPitch - pitch) * BEAM_LAG) * decay, -MAX_BEAM_LAG, MAX_BEAM_LAG);
        previousYaw = yaw;
        previousPitch = pitch;
        if (!beamRest) return;
        beamTurn.setFromEulerAngles(sway.pitch, sway.yaw, 0).mul(beamRest);
        flashlight.setLocalRotation(beamTurn);
    };

    const animateArms = (dt: number, speed: number): void => {
        updateSway(dt);
        arms?.update(dt, speed, sway);
        syncFlashlight();
    };

    const onKeyDown = (event: KeyboardEvent): void => {
        if (active && MOVEMENT_KEYS.has(event.code)) keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent): void => {
        keys.delete(event.code);
    };
    const onMouseMove = (event: MouseEvent): void => {
        if (!active || document.pointerLockElement !== canvas) return;

        yaw = (yaw - event.movementX * MOUSE_SENSITIVITY * sensitivity) % 360;
        pitch = constrain(pitch - event.movementY * MOUSE_SENSITIVITY * sensitivity, -85, 85);
        camera.setEulerAngles(pitch, yaw, 0);
    };
    const resize = (): void => {
        app.resizeCanvas();
    };

    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);

    app.on('destroy', () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        document.removeEventListener('mousemove', onMouseMove);
    });

    app.on('update', (dt: number) => {
        level.update(dt, active);
        const { x, y, z } = camera.getPosition();
        const feet = y - CAMERA_HEIGHT;
        level.setViewer(x, z, feet);
        if (!active || document.pointerLockElement !== canvas) return;
        if (keys.size === 0) {
            animateArms(dt, 0);
            return;
        }

        const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
        const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN_SPEED : WALK_SPEED;
        const distance = (speed * Math.min(dt, 0.05)) / Math.max(1, Math.hypot(side, forward));
        const angle = (yaw * Math.PI) / 180;
        const nextX = x + (side * Math.cos(angle) - forward * Math.sin(angle)) * distance;
        const nextZ = z - (side * Math.sin(angle) + forward * Math.cos(angle)) * distance;
        const resolvedX = level.canWalkAt(nextX, z, feet) ? nextX : x;
        const resolvedZ = level.canWalkAt(resolvedX, nextZ, feet) ? nextZ : z;

        // El avance se limita por cuadro; la velocidad de los brazos se mide con el mismo tope.
        animateArms(dt, Math.hypot(resolvedX - x, resolvedZ - z) / Math.max(Math.min(dt, 0.05), 0.001));
        camera.setPosition(resolvedX, level.floorHeight(resolvedX, resolvedZ, feet) + CAMERA_HEIGHT, resolvedZ);
    });

    app.start();

    return {
        backend: device.deviceType === DEVICETYPE_WEBGPU ? 'WebGPU' : 'WebGL2',
        setActive(value) {
            active = value;
            arms?.setActive(value);
            if (!active) keys.clear();
        },
        getPose() {
            const { x, y, z } = camera.getPosition();
            return { x, y, z, yaw, pitch };
        },
        setProgress(progress) {
            level.setProgress(progress);
            // Quien estorba a una puerta o a la compuerta que se abre se hace a un lado.
            const { x, y, z } = camera.getPosition();
            const free = level.stepAside(x, z, y - CAMERA_HEIGHT);
            if (free) camera.setPosition(free.x, y, free.z);
        },
        getTarget() {
            return active ? level.getTarget(camera) : null;
        },
        isCrankTurning() {
            return level.crankTurning();
        },
        getRefuelSeconds() {
            return level.refuelSeconds();
        },
        isFuseSeating() {
            return level.fuseSeating();
        },
        getReadMarks() {
            const lens = camera.camera!;
            const eye = camera.getPosition();
            const { width, height } = device.clientRect;
            const screen = new Vec3();
            return level.getReadMarks(camera).flatMap((point) => {
                const world = new Vec3(...point);
                if (new Vec3().sub2(world, eye).dot(camera.forward) <= 0) return [];
                const { x, y } = lens.worldToScreen(world, screen);
                if (Math.hypot(x - width / 2, y - height / 2) < RETICLE_CLEARANCE) return [];
                return [{ x, y }];
            });
        },
        getZone() {
            const { x, z } = camera.getPosition();
            return getZone(x, z);
        },
        setCheckpoint(id) {
            level.settle();
            const checkpoint = checkpoints[id === 'basement' && !level.basementAccessible() ? 'cabin' : id];
            yaw = checkpoint.yaw;
            pitch = 0;
            keys.clear();
            camera.setPosition(checkpoint.x, checkpoint.feet + CAMERA_HEIGHT, checkpoint.z);
            camera.setEulerAngles(pitch, yaw, 0);
        },
        setSensitivity(value) {
            if (Number.isFinite(value)) sensitivity = constrain(value, 0.25, 3);
        },
        setFlashlight(on) {
            flashlightOn = on;
            arms?.setFlashlight(on);
            syncFlashlight();
        },
        setQuality(quality) {
            device.maxPixelRatio = QUALITY_PIXEL_RATIO[quality];
            flashlight.light!.castShadows = quality === 'high';
            setAntialias(device, quality !== 'low');
            setAnisotropy(app, quality === 'low' ? 1 : 4);
            level.setSimplified(quality === 'low');
            app.resizeCanvas();
        },
        getDiagnostics() {
            return { drawCalls: app.stats.drawCalls.total, width: device.width, height: device.height };
        }
    };
}
