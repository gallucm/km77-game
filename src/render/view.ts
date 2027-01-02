// La imagen del predio. Recibe el estado de la partida y lo muestra; no decide nada.
import {
    ACESFilmicToneMapping,
    BoxGeometry,
    Color,
    DirectionalLight,
    DoubleSide,
    FogExp2,
    Group,
    InstancedMesh,
    LinearToneMapping,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    OrthographicCamera,
    PCFShadowMap,
    PerspectiveCamera,
    PlaneGeometry,
    Scene,
    SphereGeometry,
    SpotLight,
    Vector3,
    WebGLRenderTarget,
    WebGLRenderer,
    type BufferGeometry,
    type Material,
    type Texture
} from 'three';
import type { CellId, ItemId } from '../rules/draw.ts';
import { ITEMS } from '../rules/draw.ts';
import { PLATES, gateOpen, letters, type Game } from '../rules/game.ts';
import { rngFrom } from '../rules/rng.ts';
import type { PostId } from '../rules/round.ts';
import { applyBake, buildStatic, hill, type MeshId } from '../world/geometry.ts';
import * as L from '../world/layout.ts';
import type { Assets } from './assets.ts';
import * as C from './canvases.ts';
import { buildCar } from './car.ts';
import { Capture } from './capture.ts';
import { Footprints, MOON, Mist, Motes, Smoke, Sparks, ringPoint, sky, treeLine } from './effects.ts';
import { Details, paper, tiled } from './details.ts';
import { Doors } from './doors.ts';
import { Forest } from './forest.ts';
import { LampRig } from './lamps.ts';
import { Materials, ZONE_LIGHT, shared, type Look } from './materials.ts';
import { Post } from './post.ts';
import { Props, merge } from './props.ts';
import { windows } from './windows.ts';
import { PRESETS, type Preset, type Quality } from './quality.ts';

const GATE_RISE = 2.45;
const GATE_H = 2.95;
/** La luz cae menos que en la realidad: alcanza lejos sin quemar lo que está cerca. */
const FLASH = { power: 21, decay: 0.85, near: 2.6, floor: 0.2 };

interface Hinge {
    o: Object3D;
    axis: 'x' | 'y' | 'z';
    open: number;
    now: number;
    goal: number;
    speed: number;
}
export interface Pose {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    bob: number;
    roll?: number;
    /** Altura del ojo sobre el piso, si no está de pie. */
    tall?: number;
    /** Metros libres delante de los ojos: la mano se recoge contra una pared y el haz baja. */
    clear?: number;
}

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
    const r = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    return r;
}

export class View {
    readonly scene = new Scene();
    readonly camera = new PerspectiveCamera(70, 1, 0.05, 160);
    readonly preset: Preset;
    readonly lamps: LampRig;
    private readonly post: Post | null;
    private readonly mats: Materials;
    private readonly props: Props;
    private readonly details: Details;
    private readonly fixed = new Group();
    private readonly forestSigns: Forest;
    private readonly prints: Footprints;
    private readonly mist: Mist;
    private readonly motes: Motes;
    private readonly smoke: Smoke;
    private readonly sparks: Sparks;
    private capture: Capture | null = null;
    private captureLight = 0;
    private readonly sun = new DirectionalLight(0x9fc0ff, 1.15);
    private readonly flash = new SpotLight(0xfff0d2, 0, 26, 0.5, 0.55, FLASH.decay);
    private readonly flashRig = new Group();
    private readonly hand: Group;
    private readonly heaven;
    private readonly hinges: Record<'cabana' | 'cobertizo' | 'sotano', Hinge[]> = { cabana: [], cobertizo: [], sotano: [] };
    private readonly padlock: Object3D;
    private readonly gate = new Group();
    private gateY = 0;
    private gateGoal = 0;
    private gateSpeed = 0.55;
    private readonly items = new Map<ItemId, Object3D>();
    private readonly cells = new Map<CellId, Object3D>();
    private readonly hooks = new Map<ItemId, Object3D>();
    private readonly plates = new Map<PostId, Mesh>();
    private readonly note: Mesh;
    private readonly lights: MeshBasicMaterial[] = [];
    private readonly crank: Object3D;
    private crankTurn = 0;
    private crankGoal = 0;
    private readonly fuse: Object3D;
    private readonly engine: Object3D;
    private readonly car: Group;
    private readonly carLight;
    private readonly carBeam;
    private drawn = '';
    private flashLevel = 0;
    flashOn = false;
    /** Lo que da la pila, de 0 a 1. */
    flashPower = 1;
    private darkGoal = 0;
    private time = 0;
    private width = 1;
    private height = 1;
    power = false;
    brightness = 1;
    bakeOk = false;

    constructor(
        private readonly renderer: WebGLRenderer,
        private readonly assets: Assets,
        readonly quality: Quality
    ) {
        this.preset = PRESETS[quality];
        const p = this.preset;
        const max = renderer.capabilities.getMaxAnisotropy();
        for (const t of [...assets.images.values(), ...assets.reliefs.values()]) {
            const a = Math.min(max, p.anisotropy);
            if (t.anisotropy !== a) {
                t.anisotropy = a;
                t.needsUpdate = true;
            }
        }
        this.post = p.post ? new Post(p) : null;
        renderer.toneMapping = this.post ? LinearToneMapping : ACESFilmicToneMapping;
        this.mats = new Materials(assets, p);
        this.props = new Props(assets, this.mats);
        this.details = new Details(this.props);
        const fog = new Color(0.016, 0.026, 0.043);
        this.scene.fog = new FogExp2(fog, 0.042);
        this.heaven = sky(fog);
        this.scene.add(this.heaven);

        this.sun.position
            .copy(MOON)
            .multiplyScalar(40)
            .add(new Vector3(0, 0, -8));
        this.sun.target.position.set(0, 0, -8);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.setScalar(p.moonShadow);
        Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 20, bottom: -20, near: 5, far: 80 });
        this.sun.shadow.bias = -0.0012;
        this.sun.shadow.normalBias = 0.04;
        this.sun.shadow.radius = 2;
        this.sun.shadow.autoUpdate = false;
        this.scene.add(this.sun, this.sun.target);

        this.buildStatic();
        this.forest();
        this.grass();
        this.lamps = new LampRig(this.scene, p, this.props);
        this.carLight = this.lamps.addMoving('auto', 0xff1a0a, 4, 9);
        this.carBeam = this.lamps.addMoving('auto-faros', 0xffe3b4, 26, 15);
        this.prints = new Footprints(this.scene, this.mats, p);
        this.mist = new Mist(this.scene, p.mist);
        this.motes = new Motes(this.scene, p);
        this.smoke = new Smoke(this.scene, new Vector3(L.GENERATOR[0] + 0.5, 1.3, L.GENERATOR[2]), quality === 'baja' ? 4 : 9);

        this.sparks = new Sparks(this.scene, { baja: 14, media: 28, alta: 44 }[quality]);

        this.padlock = this.doors();
        this.buildGate();
        this.fixed.add(windows(this.props, !!this.post));
        this.forestSigns = new Forest(this.scene);
        this.note = this.sheets();
        this.engine = this.props.generator();
        this.engine.position.set(...L.GENERATOR);
        this.engine.rotation.y = Math.PI;
        this.fuse = this.props.item('fusible', 'cobertizo');
        this.fuse.position.set(L.GENERATOR[0] - 0.25, 1.24, L.GENERATOR[2] - 0.2);
        this.crank = new Group();
        const c = this.props.item('manivela', 'afuera');
        c.rotation.x = -Math.PI / 2;
        c.position.set(0, 0, -0.02);
        this.crank.add(c);
        this.crank.position.set(L.HANDWHEEL[0], L.HANDWHEEL[1], L.HANDWHEEL[2] - 0.12);
        this.scene.add(this.engine, this.fuse, this.crank);
        this.fixed.add(this.details.tools(), this.details.bed(), this.details.crockery(), this.details.jars());
        this.weld();
        this.engine.traverse((o) => (o.castShadow = o.receiveShadow = true));
        this.car = this.buildCar();

        // Linterna.
        this.flash.castShadow = true;
        this.flash.shadow.mapSize.setScalar(p.flashShadow);
        this.flash.shadow.camera.near = 0.2;
        this.flash.shadow.bias = -0.0008;
        this.flash.shadow.normalBias = 0.02;
        this.flash.shadow.radius = quality === 'alta' ? 3 : 1.6;
        this.flash.shadow.autoUpdate = false;
        this.flash.map = C.beamTexture();
        this.flash.position.set(0.168, -0.167, -0.63);
        this.flash.target.position.set(0.02, -0.02, -7);
        this.flashRig.add(this.flash, this.flash.target);
        this.hand = this.props.hand();
        this.hand.visible = false;
        this.flashRig.add(this.hand);
        this.scene.add(this.camera, this.flashRig);
    }

    private add(g: BufferGeometry, m: Material, shadow = true): Mesh {
        const mesh = new Mesh(g, m);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        return mesh;
    }

    private buildStatic() {
        const img = (id: Parameters<Assets['image']>[0]) => this.assets.image(id);
        const looks: Record<L.MatId, Look> = {
            pared: { map: img('pared'), relief: 'pared', roughness: 0.88, color: 0xd8d4cc },
            interior: { map: img('pared'), relief: 'pared', roughness: 0.8, color: 0xf2dcc2 },
            piso: { map: img('piso'), relief: 'piso', roughness: 0.66 },
            marco: { map: img('marco'), relief: 'marco', roughness: 0.82, color: 0xe6dccf },
            piedra: { map: img('piedra'), relief: 'piedra', roughness: 0.86, bump: 1.3 },
            chapa: { map: img('chapa'), relief: 'chapa', roughness: 0.5, metalness: 0.35, side: DoubleSide },
            valla: { map: img('valla'), relief: 'valla', roughness: 0.92, color: 0xcfcac0 },
            corteza: { map: img('corteza'), relief: 'corteza', roughness: 0.95 },
            cemento: { map: img('camino'), relief: 'camino', roughness: 0.9, color: 0xa9adb0 },
            hierro: { map: tiled(C.castIron()), roughness: 0.58, metalness: 0.35 },
            oxido: { map: this.rust, roughness: 0.68, metalness: 0.3 },
            tierra: { map: img('camino'), relief: 'camino', roughness: 0.96, color: 0x9a8672 },
            tela: { map: img('tela'), roughness: 1, color: 0xb9b3a0 },
            vidrio: { color: 0x111111 }
        };
        const meshes = buildStatic();
        this.bakeOk = applyBake(meshes, this.assets.light);
        for (const [id, g] of meshes) {
            const m = id === ('suelo' as MeshId) ? this.mats.ground() : this.mats.make(looks[id as L.MatId], { baked: true });
            this.add(g, m);
        }
        // Terreno de afuera: lomas que esconden el horizonte.
        const size = 150;
        const n = 60;
        const g = new PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
        const pos = g.getAttribute('position');
        const uv = g.getAttribute('uv');
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i) - 8;
            const inside = Math.abs(x) < 16.4 && z > -25.4 && z < 16.4;
            pos.setXYZ(i, x, inside ? -6 : hill(x, z) - 0.06, z);
            uv.setXY(i, x / 2, -z / 2);
        }
        g.computeVertexNormals();
        const outer = this.add(
            g,
            this.mats.make({ map: img('bosque'), color: 0x9fb0aa, roughness: 1 }, { ambient: ZONE_LIGHT.afuera }),
            false
        );
        outer.receiveShadow = false;
    }
    private rustMap: Texture | null = null;
    private get rust(): Texture {
        return (this.rustMap ??= tiled(C.rustTexture()));
    }

    private forest() {
        const kinds = (['pinoAlto', 'pinoAbierto'] as const).map((id) =>
            this.assets.meshes(id).map((m) => ({
                g: m.geometry,
                mat: this.mats.make(
                    {
                        map: m.map,
                        vertexColors: !!m.geometry.getAttribute('color'),
                        roughness: 0.95,
                        color: m.material.startsWith('Ac') ? 0xb4c4b4 : 0xffffff,
                        ...(m.material.startsWith('Ac') ? { alphaTest: 0.42, side: DoubleSide } : {})
                    },
                    { ambient: new Color(0.1, 0.145, 0.22) }
                )
            }))
        );
        L.YARD_TREES.forEach(([x, z, h, yaw], i) => {
            for (const part of kinds[i % 2]!) {
                const t = this.add(part.g, part.mat);
                t.position.set(x, -0.05, z);
                t.rotation.y = yaw;
                // Troncos más gruesos que los del modelo, para que se lean de noche.
                t.scale.set(h * 0.95, h, h * 0.95);
            }
        });
        const rng = rngFrom('pinar');
        const o = new Object3D();
        const count = this.preset.outerTrees;
        kinds.forEach((parts, k) => {
            const spots: Object3D['matrix'][] = [];
            for (let i = k; i < count; i += 2) {
                const [x, z] = ringPoint((i + rng() * 0.7) / count, 1.6 + rng() * 4.5);
                o.position.set(Math.abs(x) < 4.6 && z > 0 ? Math.sign(x || 1) * (4.8 + rng() * 2) : x, 0, z);
                o.position.y = hill(o.position.x, z) - 0.1;
                o.rotation.y = rng() * 6.28;
                const h = 9 + rng() * 5;
                o.scale.set(h, h, h);
                o.updateMatrix();
                spots.push(o.matrix.clone());
            }
            for (const part of parts) {
                const m = new InstancedMesh(part.g, part.mat, spots.length);
                spots.forEach((s, i) => m.setMatrixAt(i, s));
                this.scene.add(m);
            }
        });
        const line = this.impostor();
        if (line) treeLine(this.scene, line, this.quality === 'baja' ? 110 : 170);
    }

    /** Dibuja un pino una vez y lo usa como cartel para el bosque lejano. */
    private impostor(): Texture | null {
        const parts = this.assets.meshes('pinoAlto');
        if (!parts.length) return null;
        const s = new Scene();
        for (const m of parts) {
            s.add(
                new Mesh(
                    m.geometry,
                    new MeshBasicMaterial({ map: m.map, color: new Color(0.05, 0.075, 0.1), alphaTest: 0.35, side: DoubleSide })
                )
            );
        }
        const cam = new OrthographicCamera(-0.31, 0.31, 1, 0, 0, 4);
        cam.position.set(0, 0, 2);
        const rt = new WebGLRenderTarget(320, 512, { generateMipmaps: true });
        const r = this.renderer;
        const tone = r.toneMapping;
        r.setRenderTarget(rt);
        r.setClearColor(0x04070b, 0);
        r.clear();
        r.render(s, cam);
        r.setRenderTarget(null);
        r.setClearColor(0, 1);
        r.toneMapping = tone;
        return rt.texture;
    }

    private grass() {
        const kinds = this.assets.meshes('pasto');
        if (!kinds.length) return;
        const rng = rngFrom('pasto');
        const cells = new Map<string, { k: number; m: Object3D['matrix'][] }>();
        const o = new Object3D();
        let left = this.preset.grass;
        for (let tries = 0; left > 0 && tries < 60000; tries++) {
            const x = L.FENCE.x0 + 0.3 + rng() * 31.4;
            const z = L.FENCE.z0 + 0.3 + rng() * 33.4;
            const patchy = Math.sin(x * 0.8 + Math.sin(z * 0.6)) * Math.cos(z * 0.7) + rng() * 0.9;
            if (patchy < 0.1 || this.bare(x, z)) continue;
            o.position.set(x, -0.02, z);
            o.rotation.y = rng() * 6.28;
            o.scale.setScalar(0.65 + rng() * 0.75);
            o.updateMatrix();
            const k = Math.floor(rng() * kinds.length);
            const key = `${k}/${Math.floor((x + 16) / 8)}/${Math.floor((z + 25) / 8.5)}`;
            if (!cells.has(key)) cells.set(key, { k, m: [] });
            cells.get(key)!.m.push(o.matrix.clone());
            left--;
        }
        const mat = this.mats.make(
            { map: kinds[0]!.map, alphaTest: 0.4, side: DoubleSide, vertexColors: true, color: 0xaab8a0, roughness: 0.9 },
            { ambient: new Color(0.13, 0.18, 0.26), wind: 0.16 }
        );
        for (const { k, m } of cells.values()) {
            const mesh = new InstancedMesh(kinds[k]!.geometry, mat, m.length);
            m.forEach((x, i) => mesh.setMatrixAt(i, x));
            mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            this.scene.add(mesh);
        }
    }
    private bare(x: number, z: number): boolean {
        const inside = (x0: number, x1: number, z0: number, z1: number, m: number) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m;
        if (inside(-4.2, 4.2, -15.2, -4.4, 0.2) || inside(7, 13, -11, -5.5, 0.3) || inside(13, 14.2, -11, -5.8, 0.1)) return true;
        if (inside(0.5, 1.5, -18.5, -17.5, 0.1) || Math.hypot(x + 9.5, z + 9) < 1.4 || Math.hypot(x + 5.6, z + 3.35) < 0.5) return true;
        return L.onPath(x, z, -0.1);
    }

    private doors(): Object3D {
        const make = new Doors(this.props, this.assets);
        const hinge = (to: Hinge[], o: Object3D, axis: 'x' | 'y' | 'z', open: number, speed: number) => {
            to.push({ o, axis, open, now: 0, goal: 0, speed });
            this.scene.add(o);
        };
        for (const s of [1, -1] as const) {
            const cab = make.cabin(0.745, 2.02, s);
            cab.position.set(-0.75 * s, L.CABIN.floor, L.CABIN.z1 - 0.1);
            hinge(this.hinges.cabana, cab, 'y', s * 1.75, 1.5);
            const shed = make.shed(0.795, 2.17, s);
            shed.position.set(8.8 - 0.8 * s, 0.02, L.SHED.z1 - 0.08);
            hinge(this.hinges.cobertizo, shed, 'y', -s * 2.35, 1.1);
            const lid = make.hatch((L.HATCH.x1 - L.HATCH.x0) / 2 - 0.01, L.HATCH.z1 - L.HATCH.z0, s);
            const turn = new Group();
            lid.rotation.x = -Math.PI / 2;
            turn.add(lid);
            turn.position.set(s > 0 ? L.HATCH.x0 : L.HATCH.x1, L.CABIN.floor - 0.03, L.HATCH.z1);
            hinge(this.hinges.sotano, turn, 'z', s * 1.5, 0.9);
        }
        const lock = make.padlock();
        lock.position.set(8.8, 1.12, L.SHED.z1 - 0.062);
        this.scene.add(lock);
        return lock;
    }

    private buildGate() {
        const rust = this.props.mat('porton', 'afuera', { map: this.rust, roughness: 0.62, metalness: 0.35 });
        const W = L.GATE_HALF * 2 - 0.02;
        const put = (x: number, y: number, w: number, h: number, d: number, z = 0) => {
            const g = new BoxGeometry(w, h, d);
            const uv = g.getAttribute('uv');
            for (let i = 0; i < uv.count; i++)
                uv.setXY(i, uv.getX(i) * Math.max(0.1, w / 2) + x * 0.37, uv.getY(i) * Math.max(0.1, h / 2) + y * 0.41);
            const m = new Mesh(g, rust);
            m.position.set(x, y, z);
            m.castShadow = m.receiveShadow = true;
            this.gate.add(m);
        };
        for (const y of [0.06, 1.12, GATE_H - 0.06]) put(0, y, W, 0.12, 0.1);
        for (const x of [-W / 2 + 0.06, 0, W / 2 - 0.06]) put(x, GATE_H / 2, 0.12, GATE_H, 0.1);
        // Chapa abajo, barrotes arriba: se ve el camino del otro lado.
        put(0, 0.59, W - 0.2, 0.95, 0.035);
        for (let i = 1; i < 24; i++) {
            const x = -W / 2 + (W * i) / 24;
            if (Math.abs(x) > 0.1) put(x, 1.98, 0.035, 1.62, 0.035);
        }
        this.gate.position.set(0, 0, 9);
        this.scene.add(this.gate);

        // Panel, caja del seguro, carteles y testigos.
        const panel = this.details.panel(this.rust);
        panel.rotation.y = Math.PI;
        panel.position.set(L.PANEL[0], L.PANEL[1], 8.66);
        const box = this.details.lockBox(this.rust);
        box.rotation.y = Math.PI;
        box.position.set(L.HANDWHEEL[0], L.HANDWHEEL[1], 8.64);
        this.fixed.add(panel, box);
        const bar = this.add(new BoxGeometry(0.5, 0.07, 0.07), this.props.steel('afuera'));
        bar.position.set(L.HANDWHEEL[0] + 0.3, L.HANDWHEEL[1], 8.78);
        const sign = this.add(
            new BoxGeometry(1.75, 1.1, 0.05),
            this.props.mat('cartel-km', 'afuera', { map: C.signTexture(), roughness: 0.6 })
        );
        sign.position.set(5.5, 1.95, 7.33);
        sign.rotation.y = Math.PI;
        const signBolts = this.details.screws(1.72, 1.06, 'afuera');
        signBolts.position.set(5.5, 1.95, 7.303);
        signBolts.rotation.y = Math.PI;
        this.fixed.add(signBolts);
        const dot = new SphereGeometry(0.035, 12, 8);
        for (const [x, y, z] of [
            [L.PANEL[0] - 0.14, L.PANEL[1] + 0.355, 8.63],
            [1.9, 3.36, 8.7],
            [-1.9, 3.36, 8.7],
            [L.GENERATOR[0] + 0.28, 1.12, L.GENERATOR[2] - 0.36]
        ] as const) {
            const m = new MeshBasicMaterial({ color: 0xff2a14 });
            const s = new Mesh(dot, m);
            s.position.set(x, y, z);
            this.scene.add(s);
            this.lights.push(m);
        }
    }

    private sheets(): Mesh {
        const d = this.details;
        const img = (id: Parameters<Assets['image']>[0]) => this.assets.image(id);
        const look = (map: Texture | null, glow = 0): Look => ({
            // El papel y la chapa pintada son claros: bajados, no se queman con luz cercana.
            map,
            color: 0xa8a49c,
            roughness: 0.85,
            alphaTest: 0.5,
            ...(glow ? { emissive: new Color(glow, glow, glow), emissiveMap: map } : {})
        });
        const place = (id: keyof typeof L.SHEETS, zone: L.Zone, g: BufferGeometry, l: Look, extra: Object3D[] = []): Mesh => {
            const s = L.SHEETS[id];
            const m = new Mesh(g, this.mats.make(l, { ambient: ZONE_LIGHT[zone] }));
            m.castShadow = m.receiveShadow = true;
            const at = new Group();
            at.position.set(...s.p);
            at.rotation.y = s.yaw;
            at.add(m);
            this.scene.add(at);
            if (extra.length) {
                const still = new Group();
                still.position.copy(at.position);
                still.rotation.copy(at.rotation);
                still.add(...extra);
                this.fixed.add(still);
            }
            return m;
        };
        const S = L.SHEETS;
        const planks = img('valla');
        // El croquis y el registro son los papeles originales, sin el marco y las tablas que traían pintados.
        const { croquis, registro, lamina } = S;
        place('croquis', 'cabana', paper(0.845, 0.635, 0.012, [0.116, 0.884, 0.138, 0.859]).translate(0, 0, -0.008), look(img('croquis')), [
            d.frame(croquis.w, croquis.h, 'cabana', planks),
            d.pin(0.004, 0.292, 'cabana')
        ]);
        const log: [number, number] = [registro.w * 0.557, registro.h * 0.922];
        place('registro', 'cabana', paper(...log, 0.012, [0.224, 0.781, 0.031, 0.953]), look(img('registro')), [
            d.backing(registro.w, registro.h, 'cabana', planks),
            d.tacks(log[0] / 2 - 0.035, log[1] / 2 - 0.037, 'cabana')
        ]);
        place('lamina', 'cabana', paper(lamina.w, lamina.h, 0.008), look(img('lamina')), [d.rods(lamina.w, lamina.h, 'cabana')]);
        place('cartel', 'afuera', new BoxGeometry(S.cartel.w, S.cartel.h, 0.006), look(C.lockSignTexture(), 0.04), [
            d.screws(S.cartel.w, S.cartel.h, 'afuera')
        ]);
        const plate = img('chapaPosta');
        for (const id of PLATES) {
            const post = id.slice(6) as PostId;
            const { w, h } = S[id as keyof typeof S];
            const g = new PlaneGeometry(w, h);
            this.plates.set(post, place(id as keyof typeof S, 'afuera', g, look(plate, 0.05), [d.rim(w, h, plate)]));
        }
        const note = place('hoja', 'afuera', paper(S.hoja.w, S.hoja.h, 0.03), look(null, 0.06));
        note.parent!.rotation.set(-Math.PI / 2, 0, 0.5);
        note.parent!.position.y = 0.035;
        return note;
    }

    /** Junta los detalles quietos en una malla por material: son muchos y chicos, y así cuestan pocas llamadas. */
    private weld() {
        const groups = new Map<string, { material: Material; cast: boolean; order: number; parts: BufferGeometry[] }>();
        this.fixed.updateMatrixWorld(true);
        this.fixed.traverse((o) => {
            if (!(o instanceof Mesh)) return;
            const material = o.material as Material;
            const key = `${material.uuid}/${o.castShadow}`;
            if (!groups.has(key)) groups.set(key, { material, cast: o.castShadow, order: o.renderOrder, parts: [] });
            const source = o.geometry as BufferGeometry;
            groups.get(key)!.parts.push((source.index ? source.toNonIndexed() : source.clone()).applyMatrix4(o.matrixWorld));
        });
        for (const { material, cast, order, parts } of groups.values()) {
            // En Baja estas sombras casi no se ven y se pagan en cada cuadro con la linterna.
            const m = this.add(merge(parts), material, cast && this.quality !== 'baja');
            m.renderOrder = order;
        }
    }

    private buildCar(): Group {
        const { car, wheels, radius } = buildCar(this.props, !!this.post);
        this.wheels = wheels;
        this.wheelRadius = radius;
        car.visible = false;
        this.scene.add(car);
        return car;
    }

    // --- Estado ----------------------------------------------------------

    /** Muestra el estado de la partida. `instant` saltea las animaciones. */
    apply(g: Game, instant: boolean) {
        const key = `${g.night}/${g.draw.cells.length}`;
        if (this.drawn !== key) {
            this.drawn = key;
            this.deal(g);
        }
        for (const id of ITEMS) {
            const gone = g.taken.includes(id);
            this.items.get(id)!.visible = !gone;
        }
        for (const [id, o] of this.cells) o.visible = !g.cells.includes(id);
        for (const door of ['cabana', 'cobertizo', 'sotano'] as const) {
            for (const h of this.hinges[door]) {
                h.goal = g.doors.includes(door) ? h.open : 0;
                if (instant) h.now = h.goal;
                h.o.rotation[h.axis] = h.now;
            }
        }
        this.padlock.visible = !g.doors.includes('cobertizo');
        this.fuse.visible = g.fuse;
        this.crank.visible = g.crank;
        this.crankGoal = g.lockFree ? Math.PI * 4 : 0;
        if (instant) this.crankTurn = this.crankGoal;
        this.gateGoal = gateOpen(g) ? GATE_RISE : 0;
        if (instant) this.gateY = this.gateGoal;
        this.power = g.power;
        for (const m of this.lights) m.color.set(g.power ? 0x2cff6a : 0xff2a14).multiplyScalar(this.post ? 3 : 1);
        this.lamps.set(g.power, g.lampsOut, instant, g.events.includes('estallido'));
        this.darkGoal = this.lamps.gone;
        if (instant) shared.dark.value = this.darkGoal;
        this.prints.others = g.power || g.events.includes('apagon');
        this.forestSigns.set(g.name, letters(g), instant);
        this.shadows();
    }

    private deal(g: Game) {
        for (const o of [...this.items.values(), ...this.hooks.values(), ...this.cells.values()]) this.scene.remove(o);
        this.items.clear();
        this.cells.clear();
        for (const id of g.draw.cells) {
            const { p, yaw } = L.CELL_PLACE[id];
            const o = this.props.cell();
            o.position.set(p[0], 0.022, p[2]);
            o.rotation.y = yaw;
            // Un reflejo mínimo: se adivina sin linterna y en Baja.
            o.add(this.lamps.glint());
            this.scene.add(o);
            this.cells.set(id, o);
        }
        this.hooks.clear();
        for (const id of ['llave-cobertizo', 'llave-sotano'] as const) {
            const place = L.KEY_PLACE[g.draw.keys[id]];
            const zone = L.zoneAt(...place.p);
            const key = this.props.item(id, zone);
            key.position.set(...place.p);
            key.rotation.set(0, place.yaw, 0);
            key.translateZ(0.035);
            key.rotateZ(-Math.PI / 2);
            const board = this.details.hook(place.on === 'mueble', zone, this.assets.image('marco'));
            board.position.set(...place.p);
            board.rotation.y = place.yaw;
            this.scene.add(key, board);
            this.items.set(id, key);
            this.hooks.set(id, board);
        }
        for (const id of ['fusible', 'bidon', 'manivela'] as const) {
            const place = L.SPOT_PLACE[g.draw.hidden[id]];
            const o = this.props.item(id, L.zoneAt(...place.p));
            o.position.set(...place.p);
            o.rotation.y = place.yaw;
            this.scene.add(o);
            this.items.set(id, o);
        }
        const swap = (m: Mesh, t: Texture) => {
            const mat = m.material as Material & { map: Texture | null; emissiveMap: Texture | null };
            if (mat.map && mat.map !== this.assets.images.get('chapaPosta')) mat.map.dispose();
            mat.map = mat.emissiveMap = t;
            mat.needsUpdate = true;
        };
        for (const [post, mesh] of this.plates) swap(mesh, C.plateTexture(this.assets.image('chapaPosta'), post, g.draw.digits[post]));
        swap(this.note, C.noteTexture(g.draw.mixed));
    }

    private shadows() {
        this.sun.shadow.needsUpdate = true;
        this.lamps.refreshShadows();
    }

    stamp(x: number, z: number, yaw: number, left: boolean) {
        this.prints.stamp(x, z, yaw, left);
    }

    /** Prepara los faroles para estallar de a uno. Va antes de aplicar la partida ya a oscuras. */
    armLamps() {
        this.lamps.arm();
    }
    burstLamp(lamp: L.Lamp) {
        this.lamps.burst(lamp.id);
        this.sparks.burst(lamp.p, this.time);
        this.darkGoal = this.lamps.gone;
    }

    /** La captura vista desde arriba. `t` en segundos; null la saca. */
    captureAt(t: number | null) {
        if (t === null) {
            this.capture?.dispose();
            this.capture = null;
            return;
        }
        this.capture ??= new Capture(this.scene, this.props, this.quality === 'baja');
        this.captureLight = this.capture.at(t);
        for (const o of this.cells.values()) o.visible = false;
    }

    /** El auto que se va. `t` en segundos desde que arranca; null lo esconde. */
    carAt(t: number | null) {
        const on = t !== null && t < 11;
        this.car.visible = on;
        this.carLight.goal = on ? Math.max(0, 1 - t / 9) : 0;
        this.carBeam.goal = on ? 1 : 0;
        if (!on) return;
        const z = 13.4 + Math.max(0, t - 0.8) ** 1.75 * 0.78;
        this.car.position.set(0.2, hill(0, z), z);
        // Se hamaca un poco al arrancar y en los pozos.
        const speed = t > 0.8 ? Math.min(1, (t - 0.8) / 3) : 0;
        this.car.rotation.set(
            -0.012 * Math.sin(Math.min(1, speed * 2) * Math.PI) + Math.sin(z * 2.1) * 0.006 * speed,
            0,
            Math.sin(z * 1.3) * 0.009 * speed
        );
        for (const w of this.wheels) w.rotation.x = (z - 13.4) / this.wheelRadius;
        this.carLight.p.set(0.2, 0.8, z - 2.9);
        this.carBeam.p.set(0.2, 1.1, z + 5);
        this.gateSpeed = 0.55;
        this.gateY = Math.max(0, GATE_RISE - Math.max(0, t - 1.6) * 0.62);
    }

    /** Foto de un objeto para la mochila. */
    icons(): Record<ItemId, string> {
        const out = {} as Record<ItemId, string>;
        const size = 192;
        const rt = new WebGLRenderTarget(size, size, { samples: 4 });
        const r = this.renderer;
        const tone = r.toneMapping;
        r.toneMapping = ACESFilmicToneMapping;
        const s = new Scene();
        const key = new DirectionalLight(0xffe2b8, 5);
        key.position.set(-2, 3, 3);
        const rim = new DirectionalLight(0x9fc0ff, 3);
        rim.position.set(3, 1, -2);
        s.add(key, rim);
        const cam = new PerspectiveCamera(24, 1, 0.1, 10);
        const px = new Uint8Array(size * size * 4);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const x = canvas.getContext('2d')!;
        for (const id of ITEMS) {
            const o = this.props.item(id, 'cabana');
            const pivot = new Group();
            pivot.add(o);
            const big = id === 'bidon';
            o.position.y -= big ? 0.24 : id === 'fusible' ? 0.045 : id === 'manivela' ? 0.08 : 0;
            pivot.rotation.set(big ? 0.12 : 0.35, big ? 0.5 : 0.35, big ? 0 : 0.75);
            s.add(pivot);
            const d = big ? 1.5 : id === 'manivela' ? 1.1 : id === 'fusible' ? 0.95 : 0.82;
            cam.position.set(0, 0, d);
            r.setRenderTarget(rt);
            r.setClearColor(0, 0);
            r.clear();
            r.render(s, cam);
            r.readRenderTargetPixels(rt, 0, 0, size, size, px);
            const img = x.createImageData(size, size);
            for (let j = 0; j < size; j++) {
                for (let i = 0; i < size; i++) {
                    const a = ((size - 1 - j) * size + i) * 4;
                    const b = (j * size + i) * 4;
                    // El lienzo intermedio queda en lineal.
                    for (let k = 0; k < 3; k++) img.data[b + k] = Math.round(255 * Math.pow(px[a + k]! / 255, 1 / 2.2));
                    img.data[b + 3] = px[a + 3]!;
                }
            }
            x.putImageData(img, 0, 0);
            out[id] = canvas.toDataURL();
            s.remove(pivot);
        }
        r.setRenderTarget(null);
        r.setClearColor(0, 1);
        r.toneMapping = tone;
        rt.dispose();
        return out;
    }

    resize(w: number, h: number, ratio: number) {
        const p = this.preset;
        const k = Math.min(p.maxRatio, ratio) * p.scale;
        this.renderer.setPixelRatio(k);
        this.renderer.setSize(w, h, false);
        this.width = Math.max(2, Math.floor(w * k));
        this.height = Math.max(2, Math.floor(h * k));
        this.post?.resize(this.width, this.height);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
    }

    /** Posición en pantalla de un punto, o null si queda detrás. */
    project(p: L.V3): [number, number] | null {
        const v = new Vector3(...p).project(this.camera);
        return v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 ? [(v.x + 1) / 2, (1 - v.y) / 2] : null;
    }

    frame(dt: number, pose: Pose, cabinOpen: boolean) {
        this.time += dt;
        const scene = this.capture;
        if (scene) pose = { x: scene.eye.x, y: scene.eye.y, z: scene.eye.z, yaw: scene.yaw, pitch: -Math.PI / 2 + 0.04, bob: 0 };
        shared.dark.value += (this.darkGoal - shared.dark.value) * Math.min(1, dt * 6);
        shared.time.value = this.time;
        const cam = this.camera;
        cam.position.set(pose.x, pose.y + Math.sin(pose.bob * 2) * 0.022, pose.z);
        cam.rotation.set(pose.pitch, pose.yaw, pose.roll ?? 0, 'YXZ');
        cam.updateMatrixWorld();
        this.heaven.position.copy(cam.position);
        this.heaven.material.uniforms.uTime!.value = this.time;
        const eye = cam.position;
        const zone = L.zoneAt(pose.x, pose.y - (pose.tall ?? L.EYE), pose.z);

        let moved = false;
        for (const list of Object.values(this.hinges)) {
            for (const h of list) {
                if (h.now === h.goal) continue;
                const left = h.goal - h.now;
                const step = h.speed * dt * (0.35 + Math.min(1, Math.abs(left)));
                h.now = Math.abs(left) <= step ? h.goal : h.now + Math.sign(left) * step;
                h.o.rotation[h.axis] = h.now;
                moved = true;
            }
        }
        if (this.gateY !== this.gateGoal) {
            const left = this.gateGoal - this.gateY;
            const step = this.gateSpeed * dt;
            this.gateY = Math.abs(left) <= step ? this.gateGoal : this.gateY + Math.sign(left) * step;
            moved = true;
        }
        this.gate.position.y = this.gateY;
        if (this.crankTurn !== this.crankGoal) this.crankTurn = Math.min(this.crankGoal, this.crankTurn + dt * 9);
        this.crank.rotation.z = this.crankTurn;
        this.engine.position.y = L.GENERATOR[1] + (this.power ? Math.sin(this.time * 71) * 0.003 : 0);
        // Las sombras quietas se rehacen solo cuando algo se movió.
        if (moved && Math.floor(this.time * 12) !== Math.floor((this.time - dt) * 12)) this.shadows();
        else if (!moved && this.wasMoving) this.shadows();
        this.wasMoving = moved;
        if (scene) this.sun.shadow.needsUpdate = true;

        this.flashLevel += ((this.flashOn ? 1 : 0) - this.flashLevel) * Math.min(1, dt * 22);
        if (this.flashLevel < 0.01) this.flashLevel = 0;
        // Cerca de algo el haz baja, como el ojo que se acostumbra.
        const close = Math.max(FLASH.floor, Math.min(1, (pose.clear ?? 9) / FLASH.near));
        this.glare += (close - this.glare) * Math.min(1, dt * 7);
        this.flash.intensity = this.flashLevel * FLASH.power * this.glare * this.flashPower;
        this.flash.shadow.autoUpdate = false;
        if (this.flashLevel > 0 && (this.quality !== 'baja' || (this.odd = !this.odd))) this.flash.shadow.needsUpdate = true;
        this.hand.visible = this.flashOn && !scene;
        // La linterna llega un poco después que la mirada.
        const q = this.flashRig.quaternion;
        q.slerp(cam.quaternion, Math.min(1, dt * 16));
        if (q.angleTo(cam.quaternion) > 0.35) q.slerp(cam.quaternion, 0.5);
        this.tuck += (Math.max(0, 0.95 - (pose.clear ?? 9)) - this.tuck) * Math.min(1, dt * 14);
        this.flashRig.position.copy(eye).add(new Vector3(0, -this.tuck * 0.12, this.tuck).applyQuaternion(q));
        this.hand.position.set(Math.cos(pose.bob) * 0.006, Math.abs(Math.sin(pose.bob)) * -0.008, 0);
        // El haz apunta a lo que se mira, también de cerca: la mano está corrida a la derecha.
        const reach = Math.max(0.5, Math.min(7, pose.clear ?? 9)) + this.tuck;
        this.aimAt += (reach - this.aimAt) * Math.min(1, dt * 10);
        this.flash.target.position.set(0, 0, -this.aimAt);
        // Arrastrándose, la mano no se hunde en el suelo.
        this.flashRig.updateMatrixWorld();
        const low = pose.y - (pose.tall ?? L.EYE) + 0.14 - this.flash.getWorldPosition(new Vector3()).y;
        if (low > 0) this.flashRig.position.y += low;
        if (scene) {
            // La linterna quedó en el suelo, apuntando al cuerpo.
            this.flash.intensity = this.captureLight * FLASH.power;
            this.flash.shadow.needsUpdate = this.captureLight > 0;
            this.flashRig.quaternion.identity();
            this.flashRig.position.copy(scene.torch).sub(this.flash.position);
            this.flash.target.position.copy(scene.torchAim).sub(this.flashRig.position);
        }
        this.flashRig.updateMatrixWorld();

        this.lamps.update(dt, this.time, eye, zone, cabinOpen);
        this.forestSigns.update(dt, eye, zone);
        this.mist.update(dt, this.time, eye, zone === 'afuera');
        const from = this.flash.getWorldPosition(new Vector3());
        const dir = this.flash.target.getWorldPosition(new Vector3()).sub(from).normalize();
        this.motes.update(this.time, this.height, eye, from, dir, this.flashLevel, (id) => this.lamps.level(id) > 0.5);
        this.smoke.update(this.time, this.power, eye);
        this.sparks.update(this.time, this.height);

        const exposure = (scene ? 2.3 : 1.1) * this.brightness;
        if (this.post) {
            this.renderer.toneMappingExposure = 1;
            this.post.render(this.renderer, this.scene, cam, {
                glows: this.lamps.glows,
                flash: (scene ? this.captureLight : this.flashLevel) * this.flashPower,
                flashPos: from,
                flashDir: dir,
                time: this.time,
                exposure
            });
        } else {
            this.renderer.toneMappingExposure = exposure * 1.25;
            this.renderer.render(this.scene, cam);
        }
    }
    private wheels: Mesh[] = [];
    private wheelRadius = 1;
    private glare = 1;
    private aimAt = 7;
    private tuck = 0;
    private wasMoving = false;
    private odd = false;

    dispose() {
        this.capture?.dispose();
        this.sparks.dispose();
        this.post?.dispose();
        this.lamps.dispose();
        this.forestSigns.dispose();
        this.mats.dispose();
        this.scene.traverse((o) => {
            if (o instanceof InstancedMesh) o.dispose();
            if (o instanceof Mesh) o.geometry.dispose();
        });
        this.sun.dispose();
        this.flash.dispose();
        this.rustMap?.dispose();
    }
}
