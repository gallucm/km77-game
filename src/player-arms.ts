import {
    BLEND_ADDITIVE,
    CULLFACE_NONE,
    Color,
    Entity,
    Layer,
    Mesh,
    MeshInstance,
    Quat,
    StandardMaterial,
    TONEMAP_NEUTRAL,
    Vec3
} from 'playcanvas';
import type { AppBase, ContainerResource, RenderComponent, Texture } from 'playcanvas';

const ARMS_FOV = 52;

const REST_HEIGHT = -0.01;
// Segundos del gesto completo. Primero baja la mano vacía y después sube la de la linterna.
const DURATION = 0.5;
const SWAP = 0.4;
const LIGHT_ON = 0.7;
// Cuánto bajan los brazos para quedar fuera de cuadro.
const HIDDEN_DROP = 0.36;
const GLOW_SEGMENTS = 24;
// Del codo (pivote de cada brazo libre) a la muñeca, como en scripts/generate-arms.mjs.
const FOREARM = 0.27;
// Radianes por segundo del braceo al correr. Caminando la cadencia crece con la velocidad.
const RUN_CADENCE = 11;

// Dónde queda una muñeca en la vista (x hacia afuera) y cómo se orienta su antebrazo, en grados:
// elevación, giro hacia el centro y vuelco del pulgar hacia adentro.
interface Reach {
    x: number;
    y: number;
    z: number;
    lift: number;
    turn: number;
    roll: number;
}

// Quieto los brazos cuelgan fuera de cuadro. Caminando asoma la mano que va adelante; corriendo los codos
// se flexionan y los puños suben y se cierran hacia el centro.
const IDLE: Reach = { x: 0.29, y: -0.5, z: -0.3, lift: -5, turn: 4, roll: 10 };
const WALK_BACK: Reach = { x: 0.3, y: -0.45, z: -0.3, lift: -4, turn: 2, roll: 6 };
const WALK_FRONT: Reach = { x: 0.235, y: -0.215, z: -0.5, lift: 24, turn: 13, roll: 18 };
const RUN_BACK: Reach = { x: 0.29, y: -0.37, z: -0.29, lift: 8, turn: 6, roll: 10 };
const RUN_FRONT: Reach = { x: 0.15, y: -0.14, z: -0.44, lift: 52, turn: 28, roll: 26 };

export interface ArmMaps {
    leather?: Texture;
    leatherNormal?: Texture;
    cloth?: Texture;
    clothNormal?: Texture;
    metal?: Texture;
}

// Por nombre de material del GLB. El color base es el de scripts/generate-arms.mjs: el color por vértice
// dividido por él conserva refuerzos, ranuras y pliegues sin volver a oscurecer la foto.
const SURFACES: {
    material: string;
    map: keyof ArmMaps;
    normal?: keyof ArmMaps;
    base: [number, number, number];
    gain: number;
}[] = [
    { material: 'Guante de cuero', map: 'leather', normal: 'leatherNormal', base: [0.21, 0.108, 0.04], gain: 0.85 },
    { material: 'Lona de la campera', map: 'cloth', normal: 'clothNormal', base: [0.105, 0.138, 0.123], gain: 1.8 },
    { material: 'Aluminio de la linterna', map: 'metal', base: [0.035, 0.038, 0.043], gain: 2.5 }
];

export interface Gaits {
    walk: number;
    run: number;
}

interface Sway {
    yaw: number;
    pitch: number;
}

function ease(value: number): number {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
}

function mix(from: Reach, to: Reach, t: number): Reach {
    const at = (key: keyof Reach) => from[key] + (to[key] - from[key]) * t;
    return { x: at('x'), y: at('y'), z: at('z'), lift: at('lift'), turn: at('turn'), roll: at('roll') };
}

// Sin la textura queda el color por vértice del modelo.
function dress(renders: RenderComponent[], maps: ArmMaps) {
    for (const meshInstance of renders.flatMap((render) => render.meshInstances)) {
        const material = meshInstance.material as StandardMaterial;
        const surface = SURFACES.find((entry) => entry.material === material.name);
        const map = surface && maps[surface.map];
        if (!surface || !map) continue;
        const [r, g, b] = surface.base;
        material.diffuseMap = map;
        // El tinte se declara en sRGB y el motor lo pasa a lineal.
        material.diffuse = new Color(surface.gain / r, surface.gain / g, surface.gain / b).gamma();
        const normal = surface.normal && maps[surface.normal];
        if (normal) material.normalMap = normal;
        material.update();
    }
}

// Anillos unidos de atrás hacia adelante, con el brillo de cada uno en el color de vértice.
function glowMesh(app: AppBase, rings: { radius: number; z: number; strength: number }[]): Mesh {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (const { radius, z, strength } of rings) {
        for (let j = 0; j <= GLOW_SEGMENTS; j++) {
            const angle = (j / GLOW_SEGMENTS) * Math.PI * 2;
            positions.push(radius * Math.cos(angle), radius * Math.sin(angle), z);
            colors.push(strength, strength * 0.88, strength * 0.66, 1);
        }
    }
    const stride = GLOW_SEGMENTS + 1;
    for (let i = 0; i < rings.length - 1; i++) {
        for (let j = 0; j < GLOW_SEGMENTS; j++) {
            const a = i * stride + j;
            indices.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
        }
    }
    const mesh = new Mesh(app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setColors(colors);
    mesh.setIndices(indices);
    mesh.update();
    return mesh;
}

// Halo alrededor del cabezal, cono corto hacia el centro de la vista y luz cálida sobre la mano.
function createGlow(app: AppBase, layer: Layer, lensInView: Vec3): Entity {
    const material = new StandardMaterial();
    material.useLighting = false;
    material.useFog = false;
    material.useTonemap = false;
    material.useSkybox = false;
    material.diffuse = new Color(0, 0, 0);
    material.emissive = new Color(1, 1, 1);
    material.emissiveVertexColor = true;
    material.blendType = BLEND_ADDITIVE;
    material.depthWrite = false;
    material.cull = CULLFACE_NONE;
    material.update();

    const shape = (name: string, rings: Parameters<typeof glowMesh>[1]) => {
        const entity = new Entity(name);
        entity.addComponent('render', {
            meshInstances: [new MeshInstance(glowMesh(app, rings), material)],
            layers: [layer.id],
            castShadows: false
        });
        return entity;
    };

    const glow = new Entity('Brillo de la linterna');
    // El cabezal tapa el centro: desde atrás solo asoma el borde del halo.
    glow.addChild(
        shape('Halo', [
            { radius: 0, z: -0.004, strength: 0.12 },
            { radius: 0.028, z: -0.004, strength: 0.018 },
            { radius: 0.058, z: -0.004, strength: 0 }
        ])
    );
    const beam = shape('Haz corto', [
        { radius: 0.022, z: 0, strength: 0.018 },
        { radius: 0.04, z: -0.15, strength: 0.008 },
        { radius: 0.075, z: -0.4, strength: 0 }
    ]);
    const towardCenter = new Vec3(0, 0, -5).sub(lensInView).normalize();
    beam.setLocalRotation(new Quat().setFromDirections(Vec3.FORWARD, towardCenter));
    glow.addChild(beam);

    const spill = new Entity('Luz sobre la mano');
    spill.addComponent('light', {
        type: 'omni',
        layers: [layer.id],
        color: new Color(1, 0.84, 0.6),
        intensity: 0.9,
        range: 0.34
    });
    spill.setLocalPosition(-0.02, 0.04, 0.05);
    glow.addChild(spill);
    return glow;
}

export function createPlayerArms(
    app: AppBase,
    camera: Entity,
    model: ContainerResource,
    gaits: Gaits,
    torchModel?: ContainerResource,
    maps: ArmMaps = {}
) {
    const layer = new Layer({ name: 'Brazos FPS' });
    app.scene.layers.push(layer);

    const view = new Entity('Cámara de brazos');
    view.addComponent('camera', {
        layers: [layer.id],
        priority: 1,
        clearColorBuffer: false,
        clearDepthBuffer: true,
        fov: ARMS_FOV,
        nearClip: 0.04,
        farClip: 3,
        toneMapping: TONEMAP_NEUTRAL
    });
    camera.addChild(view);

    const light = new Entity('Luz suave de brazos');
    light.addComponent('light', {
        type: 'directional',
        layers: [layer.id],
        // Luz de luna tenue, para que en lo oscuro los brazos no resalten sobre el escenario.
        color: new Color(0.7, 0.77, 0.92),
        intensity: 1.1
    });
    light.setLocalEulerAngles(-38, -25, 0);
    view.addChild(light);

    const rig = new Entity('Brazos del jugador');
    view.addChild(rig);
    view.enabled = false;

    const instantiate = (resource: ContainerResource) => {
        const entity = resource.instantiateRenderEntity();
        const renders = entity.findComponents('render') as RenderComponent[];
        for (const render of renders) {
            render.layers = [layer.id];
            render.castShadows = false;
        }
        dress(renders, maps);
        rig.addChild(entity);
        return entity;
    };

    const arm = (visual: Entity, name: string) => {
        const node = visual.findByName(name) as Entity | null;
        return node && { node, position: node.getLocalPosition().clone(), rotation: node.getLocalRotation().clone() };
    };
    const visual = instantiate(model);
    const left = visual.findByName('brazo_izquierdo') as Entity | null;
    const right = visual.findByName('brazo_derecho') as Entity | null;

    // Sin el modelo de la linterna los brazos no cambian y la luz responde al instante.
    const createTorch = (resource: ContainerResource) => {
        const entity = instantiate(resource);
        const hand = arm(entity, 'mano_linterna');
        const lens = entity.findByName('lente') as Entity | null;
        const material = (lens?.render?.meshInstances[0]?.material ?? null) as StandardMaterial | null;
        if (!hand || !lens || !material) {
            console.warn('El modelo de la linterna está incompleto.');
            entity.destroy();
            return undefined;
        }
        const lensInView = new Vec3().add2(hand.position, lens.getLocalPosition());
        lensInView.y += REST_HEIGHT;
        const glow = createGlow(app, layer, lensInView);
        lens.addChild(glow);
        material.emissive = new Color(1, 0.92, 0.75);
        return { hand, glow, material };
    };
    const torch = torchModel && createTorch(torchModel);

    let phase = 0;
    let blend = 0;
    let running = 0;
    let time = 0;
    let wanted = false;
    let raise = 0;
    let glowing: boolean | undefined;

    const isLit = () => wanted && (!torch || raise >= LIGHT_ON);

    const syncGlow = () => {
        const lit = isLit();
        if (!torch || lit === glowing) return;
        glowing = lit;
        torch.glow.enabled = lit;
        torch.material.emissiveIntensity = lit ? 1 : 0;
        torch.material.update();
    };

    const turn = new Quat();
    const axis = new Quat();
    const forearm = new Vec3();

    // side: -1 izquierdo, 1 derecho. cycle va de -1 (brazo atrás) a 1 (adelante).
    const placeArm = (node: Entity, side: number, cycle: number, down: number) => {
        const t = (cycle + 1) / 2;
        const stride = mix(mix(WALK_BACK, WALK_FRONT, t), mix(RUN_BACK, RUN_FRONT, t), running);
        const reach = mix(IDLE, stride, blend);
        turn.setFromAxisAngle(Vec3.UP, side * reach.turn);
        turn.mul(axis.setFromAxisAngle(Vec3.RIGHT, reach.lift));
        turn.mul(axis.setFromAxisAngle(Vec3.BACK, side * reach.roll));
        turn.transformVector(forearm.set(0, 0, -FOREARM), forearm);
        node.setLocalPosition(
            side * reach.x - forearm.x,
            reach.y - forearm.y - HIDDEN_DROP * down,
            reach.z - forearm.z
        );
        node.setLocalRotation(turn);
    };

    const pose = (sway: Sway) => {
        const cycle = Math.sin(phase);
        const lower = 1 - 0.4 * raise;
        const swing = cycle * blend * lower;
        const breath = Math.sin(time * 1.7) * 0.0025 * (1 - Math.min(blend, 1));
        // Al correr el cuerpo rebota dos veces por ciclo, una en cada apoyo.
        const bounce = (Math.abs(cycle) - 0.6) * 0.022 * running * blend * lower;
        const step = bounce - Math.abs(swing) * 0.012 * (1 - running);
        rig.setLocalPosition(swing * 0.008, REST_HEIGHT + breath + step, 0);
        rig.setLocalEulerAngles(sway.pitch * 0.4, sway.yaw * 0.4, swing * 0.75);

        // Con la linterna en la mano el brazo izquierdo sale de cuadro y deja de dibujarse.
        if (left) {
            placeArm(left, -1, cycle, ease(raise));
            left.enabled = raise < 1;
        }
        if (right) placeArm(right, 1, -cycle, ease(raise / SWAP));

        if (!torch) return;
        const held = raise >= SWAP;
        if (right) right.enabled = !held;
        const { node, position, rotation } = torch.hand;
        node.enabled = held;
        const missing = 1 - ease((raise - SWAP) / (1 - SWAP));
        // Bombeo moderado al correr; la lente y el halo cuelgan de la mano.
        const pump = -cycle * running * blend;
        node.setLocalPosition(
            position.x + 0.03 * missing,
            position.y - 0.24 * missing + 0.014 * pump,
            position.z + 0.02 * missing - 0.022 * pump
        );
        node.setLocalRotation(rotation);
        node.rotateLocal(-25 * missing + 3 * pump, 0, 0);
    };

    const still: Sway = { yaw: 0, pitch: 0 };
    pose(still);
    syncGlow();

    return {
        setActive(active: boolean) {
            view.enabled = active;
            if (!active) {
                phase = 0;
                blend = 0;
                running = 0;
            }
        },
        setFlashlight(on: boolean) {
            wanted = on;
            // Apagada fuera de juego (partida nueva): los brazos vuelven sin animación.
            if (!on && !view.enabled && torch) {
                raise = 0;
                pose(still);
            }
            syncGlow();
        },
        isLit,
        update(dt: number, speed: number, sway: Sway) {
            const smoothing = 1 - Math.exp(-dt * 10);
            const sprint = Math.max(0, Math.min(1, (speed - gaits.walk) / (gaits.run - gaits.walk)));
            blend += (Math.min(speed / gaits.walk, 1) - blend) * smoothing;
            running += (sprint - running) * smoothing;
            // La fase se acumula: cambiar de marcha no hace saltar el ciclo.
            const stroll = 5.8 + 0.6 * Math.min(speed, gaits.walk);
            phase += dt * (stroll + (RUN_CADENCE - stroll) * running);
            time += dt;
            if (torch) {
                const step = Math.min(dt, 0.05) / DURATION;
                raise = Math.max(0, Math.min(1, raise + (wanted ? step : -step)));
            }
            pose(sway);
            syncGlow();
        }
    };
}
