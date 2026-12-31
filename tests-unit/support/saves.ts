import { loadProgress } from '../../src/progress.ts';
import type { Progress } from '../../src/progress.ts';

import { createStorage } from './storage.ts';

export const saveKey = 'km77-game.progress';
export const backupKey = 'km77-game.progress.backup';

/** Lo que escribió el juego con la versión 1: portón con corriente, falta el sótano y el código. */
export const realV1 =
    '{"version":1,"timestamp":1798751332059,"progress":{"items":{"shedKey":true,"basementKey":false,"fuse":true,"fuelCan":true,"gateCrank":false},"doors":{"cabin":true,"shed":true,"basement":false},"generator":{"fuseInstalled":true,"fuelAdded":true,"running":true},"gate":{"crankInstalled":false,"mechanicalLockReleased":false,"codeAccepted":false,"open":false},"escaped":false,"tensionSeen":true,"clues":["map"],"checkpoint":"gate","spots":{"fuse":"shed-1","fuel":"yard-1","crank":"basement-1"},"code":"0123","keySpots":{"shed":"house-1","basement":"house-2"},"playMs":345678}}';

/** La partida guardada, o null si no hay una que se pueda continuar. */
export function loaded(storage: Storage): Progress | null {
    const result = loadProgress(storage);
    return result.status === 'valid' ? result.progress : null;
}

export function storageWith(raw: string): Storage {
    const storage = createStorage();
    storage.setItem(saveKey, raw);
    return storage;
}

/** Carga un progreso como si lo hubiera guardado esa versión del juego. */
export function loadAs(version: number, progress: unknown): Progress | null {
    return loaded(storageWith(JSON.stringify({ version, progress })));
}

/** El mismo progreso con la forma de la versión 1. */
export function toV1({ introCompleted: _intro, triggeredEvents, ...rest }: Progress) {
    return { ...rest, tensionSeen: triggeredEvents.includes('E05') };
}
