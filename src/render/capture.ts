// El final de quien pierde en locura, visto desde arriba: figuras que salen de los pinos, raíces que se cierran y el cuerpo que se va.
import {
    CapsuleGeometry,
    CatmullRomCurve3,
    Group,
    LatheGeometry,
    Mesh,
    SphereGeometry,
    TubeGeometry,
    Vector2,
    Vector3,
    type BufferGeometry,
    type Material,
    type Scene
} from 'three';
import { rngFrom } from '../rules/rng.ts';
import { START } from '../world/layout.ts';
import { merge, type Props } from './props.ts';

/** Segundos de cada momento. */
export const CAPTURE = { reach: 3.9, drag: 5.6, torchOut: 7.2, end: 8.4 };
const ease = (t: number, a: number, b: number) => {
    const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return k * k * (3 - 2 * k);
};
/** Hacia dónde lo arrastran: el pino de al lado del camino. */
const AWAY = new Vector3(-0.96, 0, 0.28);

interface Root {
    mesh: Mesh;
    from: number;
    total: number;
}

export class Capture {
    private readonly all = new Group();
    /** El cuerpo y lo que lo agarra. */
    private readonly prey = new Group();
    private readonly body: Group;
    private readonly roots: Root[] = [];
    private readonly figures: { o: Group; angle: number; from: number; to: number }[] = [];
    readonly eye = new Vector3();
    readonly torch = new Vector3();
    readonly torchAim = new Vector3();
    yaw = 0;

    constructor(
        private readonly scene: Scene,
        props: Props,
        low: boolean
    ) {
        this.all.position.set(...START.p);
        this.body = person(props);
        this.prey.add(this.body);
        const rng = rngFrom('captura');
        const bark = props.mat('raiz', 'afuera', { color: 0x3a2c20, roughness: 0.9 });
        const count = low ? 9 : 15;
        for (let i = 0; i < count; i++) {
            const angle = ((i + rng() * 0.6) / count) * Math.PI * 2;
            const g = root(angle, rng);
            const mesh = new Mesh(g, bark);
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            g.setDrawRange(0, 0);
            this.prey.add(mesh);
            this.roots.push({ mesh, from: 0.5 + rng() * 1.3, total: g.index!.count });
        }
        const shade = props.mat('figura', 'afuera', { color: 0x0a0c10, roughness: 1 });
        const shape = figure();
        for (let i = 0; i < 7; i++) {
            const o = new Group();
            const m = new Mesh(shape, shade);
            m.castShadow = true;
            m.scale.setScalar(0.92 + rng() * 0.22);
            o.add(m);
            this.all.add(o);
            this.figures.push({ o, angle: ((i + 0.3 + rng() * 0.4) / 7) * Math.PI * 2, from: 7.5 + rng() * 2, to: 2.5 + rng() * 0.7 });
        }
        this.all.add(this.prey);
        scene.add(this.all);
        this.at(0);
    }

    /** Acomoda todo para el segundo `t`. Devuelve cuánto alumbra la linterna caída. */
    at(t: number): number {
        const at = this.all.position;
        // La cámara sube despacio y gira apenas.
        this.eye.set(at.x + 0.35, 2.7 + 2.9 * ease(t, 0, 7.5), at.z + 0.25);
        this.yaw = 0.5 + t * 0.045;
        for (const r of this.roots) {
            const k = ease(t, r.from, CAPTURE.reach + r.from * 0.3);
            // De a caras enteras: cada una son tres índices.
            r.mesh.geometry.setDrawRange(0, Math.floor((r.total * k) / 3) * 3);
        }
        for (const f of this.figures) {
            // Avanzan de a pasos, todas a la vez, y después siguen al cuerpo.
            const step = Math.floor(Math.min(t, CAPTURE.reach) / 0.65);
            const part = Math.min(1, ((Math.min(t, CAPTURE.reach) / 0.65 - step) * 2.2) ** 2);
            const d = f.from + (f.to - f.from) * Math.min(1, (step + part) / 6);
            f.o.position.set(Math.cos(f.angle) * d, 0, Math.sin(f.angle) * d);
            f.o.rotation.y = -f.angle - Math.PI / 2;
        }
        // Un tirón corto, y después no para.
        const pull = 0.35 * ease(t, CAPTURE.reach + 0.5, CAPTURE.reach + 0.8) + Math.max(0, t - CAPTURE.drag) ** 2 * 1.9;
        this.prey.position.copy(AWAY).multiplyScalar(pull);
        const fight = t > CAPTURE.reach - 1 && t < CAPTURE.drag ? Math.sin(t * 17) * 0.035 : 0;
        this.body.rotation.y = 0.35 + fight + 0.9 * ease(t, CAPTURE.drag, CAPTURE.drag + 1.2);
        this.torch.set(at.x + 1.15, 0.13, at.z - 0.95);
        this.torchAim.set(at.x - 0.15, 0.2, at.z + 0.1);
        if (t > CAPTURE.torchOut) return 0;
        const fail = t > CAPTURE.torchOut - 1.1 ? 0.35 + 0.4 * Math.abs(Math.sin(t * 9)) : 1;
        return 1.5 * fail;
    }

    dispose() {
        this.scene.remove(this.all);
        this.all.traverse((o) => o instanceof Mesh && (o.geometry as BufferGeometry).dispose());
    }
}

/** Alguien boca abajo, con un brazo estirado hacia la linterna. */
function person(props: Props): Group {
    const out = new Group();
    const limb = (r: number, a: [number, number, number], b: [number, number, number]) => {
        const [p, q] = [new Vector3(...a), new Vector3(...b)];
        const g = new CapsuleGeometry(r, p.distanceTo(q), 4, 10);
        const o = new Group();
        o.position.copy(p).add(q).multiplyScalar(0.5);
        o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), q.sub(p).normalize());
        o.updateMatrix();
        return g.applyMatrix4(o.matrix);
    };
    const add = (m: Material, ...parts: BufferGeometry[]) => {
        const mesh = new Mesh(merge(parts), m);
        mesh.castShadow = mesh.receiveShadow = true;
        out.add(mesh);
    };
    const coat = props.mat('caido-campera', 'afuera', { color: 0x51483a, roughness: 0.95 });
    const jean = props.mat('caido-pantalon', 'afuera', { color: 0x262c34, roughness: 0.95 });
    const skin = props.mat('caido-piel', 'afuera', { color: 0xa87a5c, roughness: 0.8 });
    const dark = props.mat('caido-pelo', 'afuera', { color: 0x17110d, roughness: 0.9 });
    add(
        coat,
        new CapsuleGeometry(0.19, 0.34, 6, 16)
            .rotateX(Math.PI / 2)
            .scale(1.12, 0.66, 1)
            .translate(0, 0.14, 0),
        limb(0.062, [0.2, 0.13, -0.24], [0.48, 0.08, -0.42]),
        limb(0.052, [0.48, 0.08, -0.42], [0.62, 0.07, -0.66]),
        limb(0.062, [-0.2, 0.13, -0.22], [-0.42, 0.08, -0.02]),
        limb(0.052, [-0.42, 0.08, -0.02], [-0.33, 0.07, 0.24])
    );
    add(
        jean,
        limb(0.085, [0.1, 0.11, 0.34], [0.17, 0.09, 0.76]),
        limb(0.066, [0.17, 0.09, 0.76], [0.13, 0.07, 1.16]),
        limb(0.085, [-0.1, 0.11, 0.34], [-0.27, 0.09, 0.68]),
        limb(0.066, [-0.27, 0.09, 0.68], [-0.15, 0.07, 1.05])
    );
    add(
        skin,
        limb(0.04, [0.63, 0.06, -0.72], [0.65, 0.05, -0.79]),
        limb(0.04, [-0.32, 0.06, 0.28], [-0.3, 0.05, 0.34]),
        limb(0.055, [0, 0.14, -0.36], [0.01, 0.14, -0.44])
    );
    add(
        dark,
        new SphereGeometry(0.115, 18, 12).scale(0.9, 0.95, 1.12).translate(0.02, 0.14, -0.53),
        limb(0.045, [0.13, 0.05, 1.2], [0.15, 0.05, 1.34]),
        limb(0.045, [-0.15, 0.05, 1.09], [-0.2, 0.05, 1.22])
    );
    return out;
}

/** Una raíz que llega desde el bosque, se afina y pasa por encima del cuerpo. */
function root(angle: number, rng: () => number): BufferGeometry {
    const dir = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new Vector3(-dir.z, 0, dir.x);
    const points: Vector3[] = [];
    const far = 8.5;
    for (let d = far; d > 0.75; d -= 0.75) {
        const sway = (rng() - 0.5) * 0.62 * Math.min(1, d / 2);
        points.push(
            dir
                .clone()
                .multiplyScalar(d)
                .addScaledVector(side, sway)
                .setY(0.02 + rng() * 0.07)
        );
    }
    // Se cierra sobre el cuerpo, a distinta altura cada una.
    const along = (rng() - 0.45) * 1.1;
    const over = (d: number, y: number) =>
        dir
            .clone()
            .multiplyScalar(d)
            .add(new Vector3(0, y, along * 0.8));
    points.push(over(0.3, 0.2), over(0.02, 0.31), over(-0.27, 0.15), over(-0.36, 0.03));
    const curve = new CatmullRomCurve3(points);
    const [n, ring] = [72, 6];
    const g = new TubeGeometry(curve, n, 1, ring, false);
    const pos = g.getAttribute('position');
    const v = new Vector3();
    for (let i = 0; i <= n; i++) {
        const c = curve.getPointAt(i / n);
        const r = (0.085 * (1 - i / n) + 0.02) * (0.85 + 0.3 * rng());
        for (let j = 0; j <= ring; j++) {
            const k = i * (ring + 1) + j;
            v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
            pos.setXYZ(k, v.x, v.y, v.z);
        }
    }
    g.computeVertexNormals();
    return g;
}

/** Una silueta alta y sin cara. Desde arriba es una cabeza, unos hombros y una sombra larga. */
function figure(): BufferGeometry {
    const p = (...xy: [number, number][]) => xy.map(([x, y]) => new Vector2(x, y));
    return merge([
        new LatheGeometry(p([0.2, 0], [0.17, 0.7], [0.2, 1.3], [0.23, 1.62], [0.15, 1.76], [0.055, 1.82], [0, 1.83]), 16).scale(
            1.15,
            1,
            0.72
        ),
        new SphereGeometry(0.115, 14, 10).scale(0.9, 1.25, 1).translate(0, 1.96, 0.05),
        ...[-1, 1].map((s) => new CapsuleGeometry(0.035, 0.95, 3, 8).rotateZ(s * 0.1).translate(s * 0.31, 1.12, 0.06))
    ]);
}
