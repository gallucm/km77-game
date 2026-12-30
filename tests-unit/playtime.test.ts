import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { addPlayTime, claimPlayTime, createProgress, loadProgress, saveProgress } from '../src/progress.ts';
import type { Progress } from '../src/progress.ts';

import { newGame } from './support/progress.ts';
import { createStorage } from './support/storage.ts';

const saveKey = 'km77-game.progress';

// Partida ganada y coherente: corriente, seguro, código y portón abierto.
const escaped = (playMs: number | null): Progress => ({
    ...newGame(),
    items: { shedKey: true, basementKey: true, fuse: true, fuelCan: true, gateCrank: true },
    doors: { cabin: true, shed: true, basement: true },
    generator: { fuseInstalled: true, fuelAdded: true, running: true },
    gate: { crankInstalled: true, mechanicalLockReleased: true, codeAccepted: true, open: true },
    escaped: true,
    checkpoint: 'gate',
    playMs
});

function loadRaw(raw: string): Progress | null {
    const storage = createStorage();
    storage.setItem(saveKey, raw);
    return loadProgress(storage);
}

describe('tiempo jugado', () => {
    test('una partida nueva arranca en cero', () => {
        assert.equal(createProgress().playMs, 0);
    });

    test('suma en milisegundos enteros sin modificar el original', () => {
        const initial = newGame();
        const next = addPlayTime(addPlayTime(initial, 1000), 16.6);
        assert.equal(next.playMs, 1017);
        assert.equal(initial.playMs, 0);
        assert.equal(addPlayTime(next, Number.MAX_VALUE).playMs, Number.MAX_SAFE_INTEGER);
    });

    test('devuelve el mismo objeto si no corresponde sumar', () => {
        const initial = newGame();
        for (const ms of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
            assert.equal(addPlayTime(initial, ms), initial, String(ms));
        }
        for (const progress of [{ ...initial, playMs: null }, escaped(5000)]) {
            assert.equal(addPlayTime(progress, 1000), progress);
        }
    });

    test('el tiempo de una partida ganada se toma una sola vez, también tras recargar', () => {
        const won = escaped(61_000);
        const claim = claimPlayTime(won);
        assert.deepEqual(claim, { progress: { ...won, playMs: null }, timeMs: 61_000 });
        assert.equal(claimPlayTime(claim!.progress), null);

        const storage = createStorage();
        saveProgress(storage, claim!.progress);
        assert.deepEqual(loadProgress(storage), claim!.progress);
    });

    test('no hay tiempo para tomar sin escapar o sin contador', () => {
        assert.equal(claimPlayTime({ ...newGame(), playMs: 5000 }), null);
        assert.equal(claimPlayTime(escaped(null)), null);
    });

    test('un guardado anterior sin playMs carga con null', () => {
        for (const progress of [newGame(), escaped(0)]) {
            const { playMs: _playMs, ...previous } = progress;
            assert.deepEqual(loadRaw(JSON.stringify({ version: 1, progress: previous })), {
                ...progress,
                playMs: null
            });
        }
    });

    test('rechaza tiempos inválidos', () => {
        const raw = JSON.stringify({ version: 1, progress: { ...newGame(), playMs: 7 } });
        for (const value of ['-1', '1.5', '"7"', 'true', '{}', '[]', '1e999']) {
            assert.equal(loadRaw(raw.replace('"playMs":7', `"playMs":${value}`)), null, value);
        }
    });
});
