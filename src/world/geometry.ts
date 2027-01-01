// Malla fija del predio a partir de los datos. Corre igual en el navegador y en Node (para precalcular la luz).
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { FENCE, LAMP_POSTS, SOLIDS, type MatId, type Solid } from './layout.ts';

export type MeshId = MatId | 'suelo';
/** Metros que cubre una repetición de textura. */
export const TILE = 2;

interface Buffers {
    pos: number[];
    nor: number[];
    uv: number[];
    idx: number[];
}
const AXES: [Vector3, Vector3, Vector3][] = [
    // normal, u, v
    [new Vector3(1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
    [new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
    [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, -1)],
    [new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
    [new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)]
];
const matrixOf = (s: Solid) =>
    new Matrix4().compose(new Vector3(...s.c), new Quaternion().setFromEuler(new Euler(...(s.r ?? [0, 0, 0]))), new Vector3(1, 1, 1));

function addBox(b: Buffers, s: Solid) {
    const m = matrixOf(s);
    const half = new Vector3(s.s[0] / 2, s.s[1] / 2, s.s[2] / 2);
    const big = Math.max(...s.s) > 1.2;
    const cell = s.cell ?? (big ? 0.5 : 10);
    const shift = (s.c[0] * 0.37 + s.c[1] * 0.71 + s.c[2] * 0.53) % 1;
    for (const [n, u, v] of AXES) {
        const w = 2 * Math.abs(half.dot(u));
        const h = 2 * Math.abs(half.dot(v));
        if (w * h < 1e-5) continue;
        const nu = Math.max(1, Math.round(w / cell));
        const nv = Math.max(1, Math.round(h / cell));
        const base = b.pos.length / 3;
        const normal = n.clone().transformDirection(m);
        // La veta de la madera sigue el lado largo.
        const turn = s.m === 'marco' ? w > h : !!s.turn;
        // Las piezas chicas arrancan en otro punto de la textura, para que no se repitan.
        const flush = s.flush ?? (big && s.m !== 'marco');
        const along = flush ? s.c[0] * u.x + s.c[1] * u.y + s.c[2] * u.z : shift * 2;
        const up = flush ? s.c[0] * v.x + s.c[1] * v.y + s.c[2] * v.z : shift * 1.3;
        for (let j = 0; j <= nv; j++) {
            for (let i = 0; i <= nu; i++) {
                const a = (i / nu - 0.5) * w;
                const c = (j / nv - 0.5) * h;
                const p = new Vector3()
                    .addScaledVector(n, Math.abs(half.dot(n)))
                    .addScaledVector(u, a)
                    .addScaledVector(v, c)
                    .applyMatrix4(m);
                b.pos.push(p.x, p.y, p.z);
                b.nor.push(normal.x, normal.y, normal.z);
                const tu = (a + along) / TILE;
                const tv = (c + up) / TILE;
                if (turn) b.uv.push(tv, tu);
                else b.uv.push(tu, tv);
            }
        }
        for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu; i++) {
                const q = base + j * (nu + 1) + i;
                b.idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
            }
        }
    }
}

function addCylinder(b: Buffers, s: Solid) {
    const m = matrixOf(s);
    const r = s.s[0] / 2;
    const h = s.s[1];
    const n = 12;
    const put = (p: Vector3, nn: Vector3, u: number, v: number) => {
        p.applyMatrix4(m);
        nn.transformDirection(m);
        b.pos.push(p.x, p.y, p.z);
        b.nor.push(nn.x, nn.y, nn.z);
        b.uv.push(u, v);
    };
    const shift = (s.c[2] * 0.7 + s.c[1] * 1.3) % 1;
    let base = b.pos.length / 3;
    for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const d = new Vector3(Math.cos(a), 0, Math.sin(a));
        for (const y of [-h / 2, h / 2]) {
            put(new Vector3(d.x * r, y, d.z * r), d.clone(), (i / n) * Math.max(0.4, r * 3) + shift, y / TILE + shift);
        }
    }
    for (let i = 0; i < n; i++) {
        const q = base + i * 2;
        b.idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
    }
    for (const side of [1, -1]) {
        base = b.pos.length / 3;
        put(new Vector3(0, (side * h) / 2, 0), new Vector3(0, side, 0), shift, shift);
        for (let i = 0; i <= n; i++) {
            const a = (i / n) * Math.PI * 2;
            put(
                new Vector3(Math.cos(a) * r, (side * h) / 2, Math.sin(a) * r),
                new Vector3(0, side, 0),
                shift + Math.cos(a) * 0.05,
                shift + Math.sin(a) * 0.05
            );
        }
        for (let i = 1; i <= n; i++) {
            if (side > 0) b.idx.push(base, base + i + 1, base + i);
            else b.idx.push(base, base + i, base + i + 1);
        }
    }
}

function addGable(b: Buffers, s: Solid) {
    const [cx, y, cz] = s.c;
    const [w, h, d] = s.s;
    for (const side of [1, -1]) {
        const base = b.pos.length / 3;
        const z = cz + (side * d) / 2;
        for (const [x, yy] of [
            [-w / 2, 0],
            [w / 2, 0],
            [0, h]
        ] as const) {
            b.pos.push(cx + x, y + yy, z);
            b.nor.push(0, 0, side);
            b.uv.push((cx + x) / TILE, (y + yy) / TILE);
        }
        if (side > 0) b.idx.push(base, base + 1, base + 2);
        else b.idx.push(base, base + 2, base + 1);
    }
}

/** Ondulación suave del suelo, solo lejos de donde se camina. */
export function hill(x: number, z: number): number {
    const dx = Math.max(0, FENCE.x0 - x, x - FENCE.x1);
    const dz = Math.max(0, FENCE.z0 - z, z - FENCE.z1);
    const out = Math.hypot(dx, dz);
    const road = z > FENCE.z1 ? Math.min(1, Math.max(0, (Math.abs(x) - 3) / 6)) : 1;
    return out <= 0 ? 0 : road * (Math.min(1, out / 14) ** 1.5 * 3.4 + Math.sin(x * 0.31) * Math.cos(z * 0.27) * Math.min(0.5, out * 0.05));
}

function addGround(b: Buffers) {
    const cell = 0.5;
    const [x0, x1, z0, z1] = [-17, 17, -26, 17];
    const nx = (x1 - x0) / cell;
    const nz = (z1 - z0) / cell;
    for (let j = 0; j <= nz; j++) {
        for (let i = 0; i <= nx; i++) {
            const x = x0 + i * cell;
            const z = z0 + j * cell;
            b.pos.push(x, hill(x, z), z);
            b.nor.push(0, 1, 0);
            b.uv.push(x / TILE, -z / TILE);
        }
    }
    for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
            const x = x0 + i * cell;
            const z = z0 + j * cell;
            // Huecos: el interior de la cabaña y la rejilla del sótano.
            if (x >= -4 && x < 4 && z >= -15 && z < -6) continue;
            if (x >= 0.5 && x < 1.5 && z >= -18.5 && z < -17.5) continue;
            const q = j * (nx + 1) + i;
            b.idx.push(q, q + nx + 1, q + nx + 2, q, q + nx + 2, q + 1);
        }
    }
}

const empty = (): Buffers => ({ pos: [], nor: [], uv: [], idx: [] });
export function buildStatic(): Map<MeshId, BufferGeometry> {
    const groups = new Map<MeshId, Buffers>();
    const at = (id: MeshId) => {
        if (!groups.has(id)) groups.set(id, empty());
        return groups.get(id)!;
    };
    for (const s of [...SOLIDS, ...LAMP_POSTS]) {
        (s.shape === 'box' ? addBox : s.shape === 'cyl' ? addCylinder : addGable)(at(s.m), s);
    }
    addGround(at('suelo'));
    return new Map(
        [...groups].map(([id, b]) => {
            const g = new BufferGeometry();
            g.setAttribute('position', new BufferAttribute(new Float32Array(b.pos), 3));
            g.setAttribute('normal', new BufferAttribute(new Float32Array(b.nor), 3));
            g.setAttribute('uv', new BufferAttribute(new Float32Array(b.uv), 2));
            g.setIndex(new BufferAttribute(new Uint32Array(b.idx), 1));
            return [id, g];
        })
    );
}

/** Huella de la malla: si cambia, hay que volver a precalcular la luz. */
export function signature(meshes: Map<MeshId, BufferGeometry>): number {
    let h = 2166136261;
    for (const g of meshes.values()) {
        const p = g.getAttribute('position').array;
        for (let i = 0; i < p.length; i += 3) {
            h = Math.imul(h ^ Math.round(p[i]! * 64 + p[i + 1]! * 640 + p[i + 2]! * 6400), 16777619);
        }
    }
    return h >>> 0;
}

/** Irradiancia máxima que entra en un byte (se guarda la raíz cuadrada). */
export const BAKE_MAX = 6;
/** Pega la luz precalculada. Devuelve false si el archivo no corresponde a esta malla. */
export function applyBake(meshes: Map<MeshId, BufferGeometry>, file: ArrayBuffer | null): boolean {
    const count = [...meshes.values()].reduce((n, g) => n + g.getAttribute('position').count, 0);
    const ok = !!file && file.byteLength === 4 + count * 3 && new DataView(file).getUint32(0, true) === signature(meshes);
    let at = 4;
    for (const g of meshes.values()) {
        const n = g.getAttribute('position').count * 3;
        const data = ok ? new Uint8Array(file!, at, n) : new Uint8Array(n).fill(60);
        g.setAttribute('luz', new BufferAttribute(data, 3, true));
        at += n;
    }
    return ok;
}
