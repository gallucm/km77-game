import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newGame } from '../src/rules/game.ts';
import * as S from '../src/rules/save.ts';
import { applyBake, buildStatic } from '../src/world/geometry.ts';

function memory(full = false): S.Store & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
        data,
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => {
            if (full) throw new Error('sin lugar');
            data.set(k, v);
        },
        removeItem: (k) => void data.delete(k)
    };
}

test('guardar y cargar devuelve la misma partida', () => {
    const store = memory();
    assert.deepEqual(S.load(store), { kind: 'vacia' });
    const g = newGame('ABC234', '00:31');
    assert.ok(S.save(store, g));
    assert.deepEqual(S.load(store), { kind: 'ok', game: g });
});

test('una partida ilegible se copia antes de liberar su lugar', () => {
    for (const [text, reason] of [
        ['{roto', 'danada'],
        ['{"version":99}', 'mas-nueva']
    ] as const) {
        const store = memory();
        store.data.set(S.SAVE_KEY, text);
        assert.deepEqual(S.load(store), { kind: 'ilegible', reason, backedUp: true });
        assert.equal(store.data.get(S.BACKUP_KEY), text);
        assert.equal(store.data.has(S.SAVE_KEY), false);
    }
});

test('si no se puede copiar, la partida ilegible queda donde estaba', () => {
    const store = memory(true);
    store.data.set(S.SAVE_KEY, '{roto');
    assert.deepEqual(S.load(store), { kind: 'ilegible', reason: 'danada', backedUp: false });
    assert.equal(store.data.get(S.SAVE_KEY), '{roto');
    assert.equal(S.save(store, newGame('ABC234')), false);
});

test('la luz precalculada corresponde al predio actual', () => {
    const file = readFileSync(new URL('../public/assets/luz.bin', import.meta.url));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
    assert.ok(applyBake(buildStatic(), bytes), 'Cambió el escenario: correr npm run bake');
});
