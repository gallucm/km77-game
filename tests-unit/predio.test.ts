import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AREAS, CELLS, KEY_SPOTS, SPOTS, type Draw, type SpotId } from '../src/rules/draw.ts';
import { newGame, type DoorId, type Game, type TargetId } from '../src/rules/game.ts';
import * as L from '../src/world/layout.ts';
import { aim, eyeAt, obstaclesFor, walk, type Walker } from '../src/world/physics.ts';

const STEP = 0.2;
/** Todos los puntos a los que se llega caminando desde `from`. */
function explore(g: Game, from: readonly number[]): Walker[] {
    const walls = obstaclesFor(g);
    const hatch = g.doors.includes('sotano');
    const seen = new Set<string>();
    const key = (w: Walker) => `${Math.round(w.x / STEP)},${Math.round(w.z / STEP)},${Math.round(w.y / 1.2)}`;
    const queue: Walker[] = [{ x: from[0]!, y: from[1]!, z: from[2]! }];
    seen.add(key(queue[0]!));
    for (let i = 0; i < queue.length; i++) {
        for (const [dx, dz] of [
            [STEP, 0],
            [-STEP, 0],
            [0, STEP],
            [0, -STEP]
        ] as const) {
            const w = { ...queue[i]! };
            walk(w, dx, dz, walls, hatch);
            const k = key(w);
            if (seen.has(k)) continue;
            seen.add(k);
            queue.push(w);
        }
    }
    return queue;
}
const ALL: DoorId[] = ['cabana', 'cobertizo', 'sotano'];
function game(doors: DoorId[], draw: Partial<Draw> = {}): Game {
    const g = newGame('ABC234');
    g.doors = doors;
    Object.assign(g.draw, draw);
    return g;
}
function canTouch(g: Game, points: Walker[], id: TargetId): boolean {
    const spots = L.spotsFor(g.draw);
    const walls = obstaclesFor(g);
    const target = spots.find((s) => s.id === id)!;
    return points.some((w) => {
        const eye = eyeAt(w);
        const d: L.V3 = [target.p[0] - eye[0], target.p[1] - eye[1], target.p[2] - eye[2]];
        const len = Math.hypot(...d);
        if (len > L.REACH) return false;
        return aim(g, spots, eye, [d[0] / len, d[1] / len, d[2] / len], walls) === id;
    });
}

const closed = game([]);
const outside = explore(closed, L.START.p);
const open = game(ALL);
const everywhere = explore(open, L.START.p);

test('con todo cerrado se camina el patio y nada más', () => {
    assert.ok(outside.length > 5000);
    for (const w of outside) {
        assert.equal(L.zoneAt(w.x, w.y, w.z) === 'afuera' || w.z > L.CABIN.z1 - 0.3, true, JSON.stringify(w));
        assert.ok(w.z < 9 && w.y >= 0);
        assert.ok(Math.abs(w.x) < 16 && w.z > -25);
    }
});

test('por las ventanas se ve, pero no se pasa ni se toca', () => {
    const g = game([]);
    const walls = obstaclesFor(g);
    const spots = L.spotsFor(g.draw);
    for (const w of L.WINDOWS) {
        const [dx, dz] = w.axis === 'x' ? [0, -w.side] : [-w.side, 0];
        // Empujando contra el vidrio desde afuera.
        const me: Walker = { x: w.p[0] - dx, y: 0, z: w.p[2] - dz };
        walk(me, dx * 2, dz * 2, walls, false);
        assert.equal(L.zoneAt(me.x, me.y, me.z), 'afuera');
        for (const s of spots.filter((t) => L.zoneAt(...t.p) === 'cabana')) {
            const eye = eyeAt(me);
            const d: L.V3 = [s.p[0] - eye[0], s.p[1] - eye[1], s.p[2] - eye[2]];
            const len = Math.hypot(...d);
            assert.notEqual(aim(g, spots, eye, [d[0] / len, d[1] / len, d[2] / len], walls), s.id);
        }
    }
});

test('portón, trabas, postas y hoja se examinan sin abrir nada', () => {
    for (const id of [
        'panel',
        'seguro',
        'cartel',
        'placa-entrada',
        'placa-luz',
        'placa-maquina',
        'placa-agua',
        'hoja',
        'puerta-cabana',
        'puerta-cobertizo'
    ] as const) {
        assert.ok(canTouch(closed, outside, id), id);
    }
});

test('con las puertas abiertas se llega a todas las zonas y al resto de las pistas', () => {
    for (const zone of ['cabana', 'cobertizo', 'sotano', 'afuera']) {
        assert.ok(
            everywhere.some((w) => L.zoneAt(w.x, w.y, w.z) === zone),
            zone
        );
    }
    for (const id of ['croquis', 'registro', 'lamina', 'generador'] as const) assert.ok(canTouch(open, everywhere, id), id);
    const cabin = game(['cabana']);
    assert.ok(canTouch(cabin, explore(cabin, L.START.p), 'puerta-sotano'));
});

test('cada llave se alcanza en sus ocho lugares sin abrir nada con llave', () => {
    const cabin = game(['cabana']);
    const points = explore(cabin, L.START.p);
    KEY_SPOTS.forEach((spot, i) => {
        const other = KEY_SPOTS[(i + 1) % KEY_SPOTS.length]!;
        const g = game(['cabana'], { keys: { 'llave-cobertizo': spot, 'llave-sotano': other } });
        assert.ok(canTouch(g, points, 'llave-cobertizo'), spot);
    });
});

test('cada objeto se ve y se alcanza en los doce escondites', () => {
    for (const spot of SPOTS) {
        for (const item of ['fusible', 'bidon', 'manivela'] as const) {
            const rest = AREAS.filter((a) => !spot.startsWith(a)).map((a): SpotId => `${a}-1`);
            const others = (['fusible', 'bidon', 'manivela'] as const).filter((i) => i !== item);
            const hidden = { [item]: spot, [others[0]!]: rest[0], [others[1]!]: rest[1] } as Draw['hidden'];
            assert.ok(canTouch(game(ALL, { hidden }), everywhere, item), `${item} en ${spot}`);
        }
    }
});

test('desde cualquier punto caminable se vuelve al portón', () => {
    for (let i = 0; i < everywhere.length; i += 1700) {
        const w = everywhere[i]!;
        const back = explore(open, [w.x, w.y, w.z]);
        assert.ok(
            back.some((p) => Math.hypot(p.x, p.z - 7.5) < 0.4 && p.y === 0),
            JSON.stringify(w)
        );
    }
});

test('al continuar se aparece en un lugar libre y conectado', () => {
    for (const c of Object.values(L.CHECKPOINT)) {
        const w = { x: c.p[0], y: c.p[1], z: c.p[2] };
        walk(w, 0, 0, obstaclesFor(open), true);
        assert.deepEqual([w.x, w.y, w.z], c.p);
        assert.ok(everywhere.some((p) => Math.hypot(p.x - w.x, p.z - w.z) < 0.3 && Math.abs(p.y - w.y) < 0.3));
    }
});

test('con el portón abierto se cruza', () => {
    const g = game(ALL);
    g.power = g.fuse = g.fuel = g.crank = g.lockFree = g.codeOk = true;
    assert.ok(explore(g, L.START.p).some((w) => w.z > L.EXIT_Z));
    assert.ok(!everywhere.some((w) => w.z > 9));
});

test('todas las pilas se alcanzan, también arrastrándose', () => {
    const g = newGame('ABC234', null, { difficulty: 'locura' });
    const walls = obstaclesFor(g);
    for (const id of CELLS) {
        g.draw.cells = [id];
        const spots = L.spotsFor(g.draw);
        const { p } = spots.find((s) => s.id === id)!;
        assert.ok(!L.onPath(p[0], p[2], 0.05), `${id} está en el camino`);
        for (const tall of [0.38, L.EYE]) {
            const ok = outside.some((w) => {
                const eye = eyeAt(w, tall);
                const d: L.V3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
                const len = Math.hypot(...d);
                return len < L.REACH && aim(g, spots, eye, [d[0] / len, d[1] / len, d[2] / len], walls, tall) === id;
            });
            assert.ok(ok, `${id} a ${tall} m`);
        }
    }
});
