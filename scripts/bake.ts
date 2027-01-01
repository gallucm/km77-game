// Precalcula la luz indirecta del predio (cielo y un rebote de las lámparas fijas) por vértice.
// Uso: npm run bake. Escribe public/assets/luz.bin; hay que repetirlo si cambia src/world/layout.ts.
import { writeFileSync } from 'node:fs';
import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { BAKE_MAX, buildStatic, signature } from '../src/world/geometry.ts';
import { LAMPS, LAMP_POSTS, SOLIDS, zoneAt, type MatId, type Solid } from '../src/world/layout.ts';

const RAYS = 40;
const FAR = 14;
const SKY: [number, number, number] = [0.085, 0.125, 0.2];
const ALBEDO: Record<MatId | 'suelo', [number, number, number]> = {
    pared: [0.2, 0.17, 0.15],
    interior: [0.34, 0.24, 0.17],
    piso: [0.33, 0.21, 0.13],
    marco: [0.15, 0.1, 0.07],
    piedra: [0.28, 0.28, 0.26],
    chapa: [0.2, 0.23, 0.27],
    valla: [0.18, 0.16, 0.13],
    corteza: [0.16, 0.12, 0.09],
    cemento: [0.3, 0.3, 0.29],
    hierro: [0.06, 0.06, 0.06],
    oxido: [0.2, 0.1, 0.06],
    tierra: [0.16, 0.13, 0.1],
    tela: [0.2, 0.22, 0.18],
    vidrio: [0.1, 0.1, 0.1],
    suelo: [0.11, 0.1, 0.08]
};

interface Hull {
    half: Vector3;
    c: Vector3;
    q: Quaternion | null;
    inv: Quaternion | null;
    m: MatId;
    reach: number;
}
const hulls: Hull[] = [...SOLIDS, ...LAMP_POSTS]
    .filter((s: Solid) => s.shape !== 'gable' && Math.max(...s.s) > 0.25)
    .map((s: Solid) => {
        const half = new Vector3(s.s[0] / 2, s.s[1] / 2, s.s[2] / 2);
        const q = s.r ? new Quaternion().setFromEuler(new Euler(...s.r)) : null;
        return { half, c: new Vector3(...s.c), q, inv: q ? q.clone().invert() : null, m: s.m, reach: half.length() };
    });

const hit = { t: 0, n: new Vector3(), m: 'suelo' as MatId | 'suelo' };
const o = new Vector3();
const d = new Vector3();
/** Primer choque a menos de `max`. Con `any`, corta en el primero que encuentra. */
function trace(from: Vector3, dir: Vector3, near: Hull[], max: number, any: boolean): boolean {
    let best = max;
    let found = false;
    for (const h of near) {
        o.copy(from).sub(h.c);
        // Descarte rápido por esfera.
        const along = -o.dot(dir);
        if (along < -h.reach || along - h.reach > best) continue;
        if (o.lengthSq() - along * along > h.reach * h.reach) continue;
        d.copy(dir);
        if (h.inv) {
            o.applyQuaternion(h.inv);
            d.applyQuaternion(h.inv);
        }
        let t0 = -Infinity;
        let t1 = Infinity;
        let axis = 0;
        for (let i = 0; i < 3; i++) {
            const inv = 1 / (d.getComponent(i) || 1e-12);
            let a = (-h.half.getComponent(i) - o.getComponent(i)) * inv;
            let b = (h.half.getComponent(i) - o.getComponent(i)) * inv;
            if (a > b) [a, b] = [b, a];
            if (a > t0) [t0, axis] = [a, i];
            if (b < t1) t1 = b;
        }
        if (t0 > t1 || t0 < 1e-3 || t0 >= best) continue;
        best = t0;
        found = true;
        if (any) return true;
        hit.t = t0;
        hit.m = h.m;
        hit.n.set(0, 0, 0).setComponent(axis, d.getComponent(axis) > 0 ? -1 : 1);
        if (h.q) hit.n.applyQuaternion(h.q);
    }
    // El suelo, salvo los huecos de la cabaña y la rejilla.
    if (from.y > 0 && dir.y < 0) {
        const t = -from.y / dir.y;
        const x = from.x + dir.x * t;
        const z = from.z + dir.z * t;
        const hole = (x > -4 && x < 4 && z > -15 && z < -6) || (x > 0.5 && x < 1.5 && z > -18.5 && z < -17.5);
        if (t < best && !hole) {
            hit.t = t;
            hit.m = 'suelo';
            hit.n.set(0, 1, 0);
            return true;
        }
    }
    return found;
}

const lamps = LAMPS.filter((l) => !l.dies && !l.electric).map((l) => ({
    p: new Vector3(...l.p),
    c: new Color(l.color),
    power: l.power,
    range: l.range,
    zone: l.zone
}));
const dirs = Array.from({ length: RAYS }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / RAYS);
    const a = i * 2.399963;
    return new Vector3(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r));
});

const meshes = buildStatic();
const count = [...meshes.values()].reduce((n, g) => n + g.getAttribute('position').count, 0);
const out = new Uint8Array(4 + count * 3);
new DataView(out.buffer).setUint32(0, signature(meshes), true);
let at = 4;
const p = new Vector3();
const n = new Vector3();
const dir = new Vector3();
const spot = new Vector3();
const to = new Vector3();
const basis = new Matrix4();
const started = Date.now();
for (const g of meshes.values()) {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(nor, i);
        p.fromBufferAttribute(pos, i).addScaledVector(n, 0.03);
        const near = hulls.filter((h) => h.c.distanceTo(p) < FAR + h.reach);
        const t = Math.abs(n.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
        const u = t.cross(n).normalize();
        basis.makeBasis(u, n.clone().cross(u), n);
        const sum = [0, 0, 0];
        for (const v of dirs) {
            dir.copy(v).transformDirection(basis);
            if (!trace(p, dir, near, FAR, false)) {
                if (dir.y > -0.05 && p.y > -0.2)
                    for (let k = 0; k < 3; k++) sum[k]! += SKY[k]! * (0.6 + 0.4 * Math.max(0, dir.y)) * Math.PI;
                continue;
            }
            spot.copy(p).addScaledVector(dir, hit.t);
            const normal = hit.n.clone();
            const albedo = ALBEDO[hit.m];
            spot.addScaledVector(normal, 0.02);
            for (const l of lamps) {
                to.copy(l.p).sub(spot);
                const dist = to.length();
                if (dist > l.range || to.dot(normal) <= 0) continue;
                to.divideScalar(dist);
                const ray = to.clone();
                // Las lámparas de adentro no rebotan afuera.
                if (l.zone !== 'afuera' && zoneAt(spot.x, spot.y, spot.z) !== l.zone) continue;
                if (trace(spot, ray, near, dist - 0.25, true)) continue;
                const e = (l.power * normal.dot(ray)) / Math.max(0.15, dist * dist);
                sum[0]! += e * l.c.r * albedo[0];
                sum[1]! += e * l.c.g * albedo[1];
                sum[2]! += e * l.c.b * albedo[2];
            }
        }
        for (let k = 0; k < 3; k++) {
            const e = (sum[k]! / RAYS) * 1.5;
            out[at++] = Math.round(Math.min(1, Math.sqrt(e / BAKE_MAX)) * 255);
        }
    }
}
writeFileSync(new URL('../public/assets/luz.bin', import.meta.url), out);
console.log(`${count} vértices, ${((Date.now() - started) / 1000).toFixed(1)} s`);
