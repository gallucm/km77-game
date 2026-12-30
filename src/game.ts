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
    RESOLUTION_AUTO,
    RenderComponentSystem,
    TextureHandler,
    TONEMAP_NEUTRAL,
    createGraphicsDevice
} from 'playcanvas';
import type { ContainerResource, Texture } from 'playcanvas';

import { CAMERA_HEIGHT, buildLevel, checkpoints, getZone } from './levels';
import type { DoorTextures, PhotoMaps } from './levels';
import { createPlayerArms } from './player-arms';
import type { Checkpoint, Progress, TargetId } from './progress';

export type Quality = 'low' | 'medium' | 'high';

export interface Game {
    backend: string;
    setActive(active: boolean): void;
    getPose(): { x: number; y: number; z: number; yaw: number; pitch: number };
    setProgress(progress: Progress): void;
    getTarget(): TargetId | null;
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
const NIGHT_SKY = new Color(0.018, 0.028, 0.041);
const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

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

// Las texturas de color van en sRGB; sin ellas cada superficie usa su respaldo.
function loadTexture(app: AppBase, path: string): Promise<Texture | undefined> {
    const url = `${import.meta.env.BASE_URL}assets/${path}`;
    return new Promise((resolve) => {
        const asset = new Asset(path, 'texture', { url }, { srgb: true });
        asset.once('load', () => {
            const texture = asset.resource as Texture;
            texture.anisotropy = Math.min(4, app.graphicsDevice.maxAnisotropy);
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
    const [forestFloor, road, siding, roof, trim, stone, floor] = await Promise.all(
        [
            'ground/suelo-bosque',
            'ground/suelo-camino',
            'surfaces/pared-tablas',
            'surfaces/techo-chapa',
            'surfaces/madera-marcos',
            'surfaces/piedra',
            'surfaces/piso-tablas'
        ].map((name) => loadTexture(app, `${name}.webp`))
    );
    return { forestFloor, road, siding, roof, trim, stone, floor };
}

// Recortes de una misma imagen: sin repetición, para que los bordes no tomen el lado opuesto.
async function loadDoorTextures(app: AppBase): Promise<DoorTextures> {
    const [cabin, shed, interior] = await Promise.all(
        ['cabana', 'cobertizo', 'interior'].map(async (name) => {
            const texture = await loadTexture(app, `doors/puerta-${name}.webp`);
            if (texture) {
                texture.addressU = ADDRESS_CLAMP_TO_EDGE;
                texture.addressV = ADDRESS_CLAMP_TO_EDGE;
            }
            return texture;
        })
    );
    return { cabin, shed, interior };
}

function constrain(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

export async function createGame(canvas: HTMLCanvasElement, preferWebGPU: boolean): Promise<Game> {
    const device = await createGraphicsDevice(canvas, {
        deviceTypes: preferWebGPU ? [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2] : [DEVICETYPE_WEBGL2],
        antialias: true
    });
    device.maxPixelRatio = QUALITY_PIXEL_RATIO.medium;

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
        intensity: 1.15,
        range: 8,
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
    const doorMaps = loadDoorTextures(app);
    const fuelAsset = loadModel(app, 'props/bidon-fuel.glb').catch((error: unknown) => {
        console.warn('Se usará el indicador de combustible de respaldo.', error);
        return undefined;
    });
    const equipmentAssets = Promise.allSettled([
        loadModel(app, 'props/generador.glb'),
        loadModel(app, 'props/fusible.glb')
    ]).then(([generator, fuse]) => ({
        generator: generator.status === 'fulfilled' ? generator.value : undefined,
        fuse: fuse.status === 'fulfilled' ? fuse.value : undefined
    }));
    const armsAsset = loadModel(app, 'player/brazos.glb').catch((error: unknown) => {
        console.warn('No se pudieron cargar los brazos del jugador.', error);
        return undefined;
    });
    let arms: ReturnType<typeof createPlayerArms> | undefined;
    let level: ReturnType<typeof buildLevel>;
    try {
        const [forest, keyModels, grass, fuel, equipment, armsModel, photos, doors] = await Promise.all([
            trees,
            keyAssets,
            grassAsset,
            fuelAsset,
            equipmentAssets,
            armsAsset,
            photoMaps,
            doorMaps
        ]);
        level = buildLevel(app, NIGHT_SKY, forest, keyModels, grass, fuel, equipment, photos, doors);
        if (armsModel) arms = createPlayerArms(app, camera, armsModel);
    } catch (error) {
        app.destroy();
        throw error;
    }

    let active = false;
    let yaw = checkpoints.spawn.yaw;
    let pitch = 0;
    let sensitivity = 1;
    const keys = new Set<string>();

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
        level.update(dt);
        const { x, y, z } = camera.getPosition();
        const feet = y - CAMERA_HEIGHT;
        level.setViewer(x, z, feet);
        if (!active || document.pointerLockElement !== canvas) return;
        if (keys.size === 0) {
            arms?.update(dt, 0);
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

        arms?.update(dt, Math.hypot(resolvedX - x, resolvedZ - z) / Math.max(dt, 0.001));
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
            flashlight.enabled = on;
        },
        setQuality(quality) {
            device.maxPixelRatio = QUALITY_PIXEL_RATIO[quality];
            flashlight.light!.castShadows = quality === 'high';
            app.resizeCanvas();
        },
        getDiagnostics() {
            return { drawCalls: app.stats.drawCalls.total, width: device.width, height: device.height };
        }
    };
}
