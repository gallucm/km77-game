import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import {
    BASEMENT_DEPTH,
    BASEMENT_ROOM,
    CAMERA_HEIGHT,
    HATCH,
    PLAYER_RADIUS,
    RAMP,
    canWalk,
    checkpoints
} from '../src/levels/floor.ts';
import type { LevelHandle } from '../src/levels/index.ts';
import { createProgress } from '../src/progress.ts';
import type { Progress } from '../src/progress.ts';

import { createLevel } from './support/level.ts';
import { walkable } from './support/walk.ts';
import type { Spot } from './support/walk.ts';

function withDoors(cabin: boolean, shed: boolean, basement: boolean): Progress {
    return { ...createProgress(), doors: { cabin, shed, basement } };
}

const isUnder = (spot: Spot) => spot.feet < -0.01;

/** El subsuelo solo existe en la rampa y en la sala. */
function assertInsideBasement(spot: Spot): void {
    const where = `bajo tierra en x=${spot.x.toFixed(2)} z=${spot.z.toFixed(2)}`;
    assert.ok(spot.z <= RAMP.top && spot.z > BASEMENT_ROOM.back, where);
    if (spot.z >= BASEMENT_ROOM.front) {
        assert.ok(Math.abs(spot.x) < RAMP.halfWidth, where);
        return;
    }
    // En la sala las paredes frenan al jugador a su radio de distancia.
    assert.ok(Math.abs(spot.x) <= BASEMENT_ROOM.halfWidth - PLAYER_RADIUS, where);
    assert.ok(spot.z >= BASEMENT_ROOM.back + PLAYER_RADIUS, where);
}

describe('colisiones del nivel', () => {
    let level: LevelHandle;
    before(async () => {
        ({ level } = await createLevel());
    });

    const spotsFrom = (progress: Progress, start: Spot) => {
        level.setProgress(progress);
        level.settle();
        return walkable(level, start);
    };
    const near = (spots: Spot[], x: number, z: number, feet: number) =>
        spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 0.2 && Math.abs(spot.feet - feet) < 0.1);

    test('con la compuerta cerrada nadie baja, ni rodeando la cabaña ni desde adentro', () => {
        const spots = spotsFrom(withDoors(true, true, false), checkpoints.spawn);
        assert.deepEqual(spots.filter(isUnder), []);
        // Detrás de la cabaña, encima de la sala, y sobre las hojas cerradas se camina a nivel.
        assert.ok(near(spots, 0, -17.2, 0));
        assert.ok(near(spots, 3, -18, 0));
        assert.ok(near(spots, 0, -11, 0));
    });

    test('con la compuerta abierta se baja hasta la sala, y solo por la rampa', () => {
        const spots = spotsFrom(withDoors(true, false, true), checkpoints.spawn);
        assert.ok(near(spots, 0, -17.2, -BASEMENT_DEPTH));
        for (const spot of spots.filter(isUnder)) assertInsideBasement(spot);
    });

    test('con la compuerta abierta y la cabaña cerrada no hay forma de bajar desde afuera', () => {
        const spots = spotsFrom(withDoors(false, false, true), checkpoints.spawn);
        assert.deepEqual(spots.filter(isUnder), []);
        assert.ok(near(spots, 0, -17.2, 0));
    });

    test('desde la sala no se atraviesan las paredes ni se sale con la compuerta cerrada', () => {
        for (const open of [false, true]) {
            const spots = spotsFrom(withDoors(false, false, open), checkpoints.basement);
            for (const spot of spots.filter(isUnder)) assertInsideBasement(spot);
        }
    });

    test('la compuerta abierta se rodea: no se entra al hueco por los costados ni por el fondo', () => {
        const middle = (RAMP.top + HATCH.end) / 2;
        for (const open of [false, true]) {
            level.setProgress(withDoors(true, false, open));
            level.settle();
            for (const [x, z] of [
                [-RAMP.halfWidth - 0.1, middle],
                [RAMP.halfWidth + 0.1, middle],
                [0, HATCH.end - 0.05]
            ]) {
                assert.equal(level.canWalkAt(x, z, 0), !open, `abierta=${open} x=${x} z=${z}`);
            }
        }
    });

    test('las puertas cerradas tapan su ambiente y abiertas lo dejan pasar', () => {
        const closed = spotsFrom(withDoors(false, false, false), checkpoints.spawn);
        assert.equal(near(closed, 0, -8, 0), false);
        assert.equal(near(closed, 9, -7, 0), false);
        const open = spotsFrom(withDoors(true, true, false), checkpoints.spawn);
        assert.ok(near(open, 0, -8, 0));
        assert.ok(near(open, 9, -7, 0));
    });

    test('el portón cerrado impide llegar a la salida', () => {
        const closed = spotsFrom(createProgress(), checkpoints.spawn);
        assert.equal(
            closed.some((spot) => spot.z > 8),
            false
        );
        const progress = createProgress();
        progress.gate.open = true;
        assert.ok(near(spotsFrom(progress, checkpoints.spawn), 0, 10.5, 0));
    });

    test('el checkpoint del bidón está afuera, libre, cerca del cobertizo y con el resto cerrado', () => {
        const { woodpile } = checkpoints;
        level.setProgress(withDoors(false, false, false));
        level.settle();
        assert.equal(level.canWalkAt(woodpile.x, woodpile.z, woodpile.feet), true);
        const spots = walkable(level, woodpile);
        assert.ok(near(spots, checkpoints.spawn.x, checkpoints.spawn.z, 0), 'no se llega al resto del predio');
        assert.ok(Math.hypot(woodpile.x - 9, woodpile.z + 5) < 4.5, 'lejos del cobertizo');
        assert.ok(woodpile.z > -5, 'no está frente al cobertizo');
        assert.ok(woodpile.feet + CAMERA_HEIGHT > 0);
    });

    test('todos los checkpoints están libres con las puertas que su estado garantiza', () => {
        for (const [id, spot] of Object.entries(checkpoints)) {
            level.setProgress(withDoors(false, id === 'shed', id === 'basement'));
            level.settle();
            assert.equal(level.canWalkAt(spot.x, spot.z, spot.feet), true, id);
            assert.equal(level.floorHeight(spot.x, spot.z, spot.feet), spot.feet, id);
        }
    });
});

test('aun sin paredes, un paso no salta entre el terreno y el subsuelo', () => {
    assert.equal(canWalk([], 0, HATCH.end + 0.1, 0, true), false, 'caída al hueco');
    assert.equal(canWalk([], BASEMENT_ROOM.halfWidth + 0.1, -17, -BASEMENT_DEPTH, false), false, 'salto al terreno');
});
