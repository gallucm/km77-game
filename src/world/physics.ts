// Caminar, apuntar y ver. Geometría pura, sin Three.js.
import type { Game, TargetId } from '../rules/game.ts';
import { gateOpen, reachable } from '../rules/game.ts';
import { DOOR_BOX, EYE, RADIUS, REACH, ROUND, WALLS, floorAt, zoneAt, type Aabb, type Spot, type V3 } from './layout.ts';

/** Obstáculos según qué puertas están abiertas. */
export function obstacles(g: Pick<Game, 'doors'>, gate: boolean): Aabb[] {
    const list = [...WALLS];
    if (!g.doors.includes('cabana')) list.push(DOOR_BOX.cabana);
    if (!g.doors.includes('cobertizo')) list.push(DOOR_BOX.cobertizo);
    if (!gate) list.push(DOOR_BOX.porton);
    return list;
}
export const obstaclesFor = (g: Game) => obstacles(g, gateOpen(g));

/** Saca el círculo de quien camina de adentro de los obstáculos. */
export function pushOut(x: number, z: number, feet: number, walls: readonly Aabb[]): [number, number] {
    const lo = feet + 0.32;
    const hi = feet + 1.6;
    for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        for (const w of walls) {
            if (w.y1 <= lo || w.y0 >= hi) continue;
            const cx = Math.max(w.x0, Math.min(x, w.x1));
            const cz = Math.max(w.z0, Math.min(z, w.z1));
            const dx = x - cx;
            const dz = z - cz;
            const d2 = dx * dx + dz * dz;
            if (d2 >= RADIUS * RADIUS) continue;
            moved = true;
            if (d2 > 1e-9) {
                const d = Math.sqrt(d2);
                x = cx + (dx / d) * RADIUS;
                z = cz + (dz / d) * RADIUS;
            } else {
                const out: [number, number, number][] = [
                    [x - w.x0, w.x0 - RADIUS, z],
                    [w.x1 - x, w.x1 + RADIUS, z],
                    [z - w.z0, x, w.z0 - RADIUS],
                    [w.z1 - z, x, w.z1 + RADIUS]
                ];
                out.sort((a, b) => a[0] - b[0]);
                [, x, z] = out[0]!;
            }
        }
        for (const c of ROUND) {
            if (c.y1 <= lo || feet < -1) continue;
            const d = Math.hypot(x - c.x, z - c.z);
            if (d >= c.r + RADIUS || d < 1e-6) continue;
            moved = true;
            x = c.x + ((x - c.x) / d) * (c.r + RADIUS);
            z = c.z + ((z - c.z) / d) * (c.r + RADIUS);
        }
        if (!moved) break;
    }
    return [x, z];
}

export interface Walker {
    x: number;
    y: number;
    z: number;
}
/** Un paso corto: avanza, resuelve choques y busca el piso. */
export function walk(w: Walker, dx: number, dz: number, walls: readonly Aabb[], hatchOpen: boolean): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < steps; i++) {
        const [x, z] = pushOut(w.x + dx / steps, w.z + dz / steps, w.y, walls);
        const y = floorAt(x, z, w.y, hatchOpen);
        // Un desnivel grande hacia abajo solo se baja por la escalera o si se abrió la compuerta.
        w.x = x;
        w.z = z;
        w.y = y;
    }
}

/** Distancia a la que un rayo entra en una caja, o Infinity. */
export function rayBox(o: V3, d: V3, b: Aabb): number {
    let t0 = 0;
    let t1 = Infinity;
    const lo = [b.x0, b.y0, b.z0];
    const hi = [b.x1, b.y1, b.z1];
    for (let i = 0; i < 3; i++) {
        const inv = 1 / d[i]!;
        let a = (lo[i]! - o[i]!) * inv;
        let c = (hi[i]! - o[i]!) * inv;
        if (Number.isNaN(a) || Number.isNaN(c)) {
            if (o[i]! < lo[i]! || o[i]! > hi[i]!) return Infinity;
            continue;
        }
        if (a > c) [a, c] = [c, a];
        if (a > t0) t0 = a;
        if (c < t1) t1 = c;
        if (t0 > t1) return Infinity;
    }
    return t0;
}

/** ¿Se ve el punto desde el ojo? `slack` perdona lo que el objeto toca. */
export function sees(eye: V3, p: V3, walls: readonly Aabb[], slack = 0.3): boolean {
    const d: V3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
    const len = Math.hypot(...d) || 1;
    const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
    return walls.every((w) => rayBox(eye, dir, w) >= len - slack);
}

/** Qué se está apuntando, o null. `tall` es la altura del ojo: más baja al arrastrarse. */
export function aim(g: Game, spots: readonly Spot[], eye: V3, dir: V3, walls: readonly Aabb[], tall = EYE): TargetId | null {
    const here = zoneAt(eye[0], eye[1] - tall, eye[2]);
    let best: TargetId | null = null;
    let score = 1;
    for (const s of spots) {
        if (!active(g, s.id)) continue;
        // Nada se lee ni se agarra a través de una pared.
        if (!s.id.startsWith('puerta-') && zoneAt(...s.p) !== here) continue;
        const v: V3 = [s.p[0] - eye[0], s.p[1] - eye[1], s.p[2] - eye[2]];
        const along = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
        const far = Math.hypot(...v);
        if (along <= 0 || far > REACH + Math.max(0, s.r - 0.35)) continue;
        const off = Math.sqrt(Math.max(0, far * far - along * along)) / s.r;
        // A igual puntería gana lo más chico: un fusible sobre un cajón, antes que la puerta.
        const value = off * (0.6 + s.r * 0.4);
        if (off < 1 && value < score && sees(eye, s.p, walls, s.slack ?? 0.3)) {
            best = s.id;
            score = value;
        }
    }
    return best;
}

/** ¿Tiene sentido ofrecer esta acción ahora? */
export function active(g: Game, id: TargetId): boolean {
    if (!reachable(g, id)) return false;
    if (id === 'puerta-cabana') return !g.doors.includes('cabana');
    if (id === 'puerta-cobertizo') return !g.doors.includes('cobertizo');
    if (id === 'puerta-sotano') return !g.doors.includes('sotano');
    return true;
}

export const eyeAt = (w: Walker, tall = EYE): V3 => [w.x, w.y + tall, w.z];
