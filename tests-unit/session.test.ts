import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { act, loadProgress, saveProgress } from '../src/progress.ts';
import type { Progress } from '../src/progress.ts';

import { newGame } from './support/progress.ts';
import './support/resolve.ts';
import { createStorage } from './support/storage.ts';

const { createSession } = await import('../src/session.ts');

const won = (playMs: number): Progress => ({
    ...newGame(),
    items: { shedKey: true, basementKey: true, fuse: true, fuelCan: true, gateCrank: true },
    doors: { cabin: true, shed: true, basement: true },
    generator: { fuseInstalled: true, fuelAdded: true, running: true },
    gate: { crankInstalled: true, mechanicalLockReleased: true, codeAccepted: true, open: true },
    escaped: true,
    checkpoint: 'gate',
    playMs
});

function start({ storage = createStorage() as Storage | null, saved = null as Progress | null } = {}) {
    if (storage && saved) saveProgress(storage, saved);
    const world = { time: 0, playing: false };
    const stored: boolean[] = [];
    const session = createSession({
        storage,
        isPlaying: () => world.playing,
        onStored: (ok) => stored.push(ok),
        now: () => world.time
    });
    return { session, storage, stored, world };
}

describe('sesión de juego', () => {
    test('sin partida guardada empieza una nueva', () => {
        const { session } = start();
        assert.equal(session.hasSave, false);
        assert.equal(session.progress.playMs, 0);
    });

    test('continúa la partida guardada', () => {
        const saved = act(newGame(), 'cabin-door').progress;
        const { session } = start({ saved });
        assert.equal(session.hasSave, true);
        assert.deepEqual(session.progress, saved);
    });

    test('guarda cada avance y no repite si nada cambió', () => {
        const { session, storage, stored } = start();
        const next = act(session.progress, 'cabin-door').progress;
        assert.equal(session.advance(next), true);
        assert.equal(session.advance(next), false);
        assert.deepEqual(stored, [true]);
        assert.deepEqual(loadProgress(storage!), next);
        assert.equal(session.hasSave, true);
    });

    test('sin almacenamiento se juega igual y avisa que no guardó', () => {
        const { session, stored } = start({ storage: null });
        assert.equal(session.advance(act(session.progress, 'cabin-door').progress), true);
        assert.equal(session.progress.doors.cabin, true);
        assert.equal(session.hasSave, false);
        assert.deepEqual(stored, [false]);
    });

    test('el reloj cuenta jugando y se detiene en pausa', () => {
        const { session, world } = start();
        world.playing = true;
        session.tick();
        world.time = 1000;
        world.playing = false;
        session.tick();
        world.time = 9000;
        session.tick();
        world.playing = true;
        session.tick();
        world.time = 9500;
        session.tick();
        assert.equal(session.progress.playMs, 1500);
    });

    test('guarda el tiempo cada cinco segundos y al pausar', () => {
        const { session, stored, world } = start();
        world.playing = true;
        for (world.time = 0; world.time < 5000; world.time += 1000) session.update(world.time);
        assert.deepEqual(stored, []);
        session.update(world.time);
        assert.deepEqual(stored, [true]);
        world.time += 200;
        session.persistTime();
        session.persistTime();
        assert.deepEqual(stored, [true, true]);
        assert.equal(session.progress.playMs, 5200);
    });

    test('el tiempo de una partida ganada se anota una sola vez', () => {
        const { session, storage } = start({ saved: won(1234) });
        assert.equal(session.claimTime(), true);
        assert.equal(session.claimTime(), false);
        assert.equal(loadProgress(storage!)?.playMs, null);
    });

    test('empezar de nuevo borra lo guardado y el reloj arranca en cero', () => {
        const { session, storage, world } = start({ saved: won(1234) });
        world.playing = true;
        session.tick();
        session.restart();
        assert.equal(session.hasSave, false);
        assert.equal(session.progress.escaped, false);
        assert.equal(loadProgress(storage!), null);
        world.time = 700;
        session.tick();
        assert.equal(session.progress.playMs, 0);
    });
});
