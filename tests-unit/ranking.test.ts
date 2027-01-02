import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame } from '../src/rules/game.ts';
import * as K from '../src/rules/ranking.ts';
import type { Store } from '../src/rules/save.ts';

const entry = (name: string, time: number, more: Partial<K.Entry> = {}): K.Entry => ({
    name,
    time,
    difficulty: 'media',
    night: 'ABC234',
    stayed: false,
    ...more
});
const all = (...list: K.Entry[]) => list.reduce<K.Entry[]>((t, e) => K.record(t, e).entries, []);
const names = (list: K.Entry[]) => list.map((e) => e.name);
function memory(): Store & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

test('la tabla va del más rápido al más lento, con cada dificultad aparte', () => {
    const t = all(entry('ANA', 900), entry('LEO', 600), entry('ANA', 1500, { difficulty: 'dificil' }));
    assert.deepEqual(names(K.tableOf(t, 'media').out), ['LEO', 'ANA']);
    assert.deepEqual(names(K.tableOf(t, 'dificil').out), ['ANA']);
});

test('cada nombre conserva solo su mejor tiempo', () => {
    const t = all(entry('ANA', 900), entry('LEO', 600));
    assert.deepEqual(K.record(t, entry('ANA', 1000)).result, { place: null, before: 900 });
    const better = K.record(t, entry('ANA', 500));
    assert.deepEqual(better.result, { place: 1, before: 900 });
    assert.equal(K.tableOf(better.entries, 'media').out.length, 2);
});

test('quien se quedó no tiene puesto, y salir caminando lo saca de ahí', () => {
    const stayed = K.record([], entry('ANA', 300, { stayed: true }));
    assert.deepEqual(stayed.result, { place: null, before: null });
    const t = K.record(stayed.entries, entry('LEO', 900));
    assert.equal(t.result.place, 1);
    assert.deepEqual(names(K.tableOf(t.entries, 'media').stayed), ['ANA']);
    const out = K.record(t.entries, entry('ANA', 1200));
    assert.equal(out.result.place, 2);
    assert.deepEqual(K.tableOf(out.entries, 'media').stayed, []);
});

test('quedarse no borra un tiempo ya logrado', () => {
    const t = K.record(all(entry('ANA', 900)), entry('ANA', 300, { stayed: true }));
    assert.deepEqual(t.result, { place: null, before: 900 });
    assert.deepEqual(K.tableOf(t.entries, 'media'), { out: [entry('ANA', 900)], stayed: [] });
});

test('la partida terminada pasa a la tabla con su final', () => {
    const g = newGame('ABC234', null, { name: 'ANA', difficulty: 'dificil' });
    g.time = 77;
    assert.deepEqual(K.entryOf(g), entry('ANA', 77, { difficulty: 'dificil' }));
    g.known = 1;
    assert.ok(K.entryOf(g).stayed);
});

test('la tabla se guarda, se lee y se borra', () => {
    const store = memory();
    assert.deepEqual(K.loadRanking(store), { entries: [], damaged: false });
    const t = all(entry('ANA', 900), entry('LEO', 600));
    assert.ok(K.saveRanking(store, t));
    assert.deepEqual(K.loadRanking(store), { entries: t, damaged: false });
    K.clearRanking(store);
    assert.deepEqual(K.loadRanking(store).entries, []);
});

test('una tabla que no se entiende se copia antes de empezar otra', () => {
    for (const text of ['{roto', 'null', '{"version":9,"entries":[]}', JSON.stringify({ version: 1, entries: [entry('<b>', 1)] })]) {
        const store = memory();
        store.data.set(K.RANKING_KEY, text);
        assert.deepEqual(K.loadRanking(store), { entries: [], damaged: true });
        assert.equal(store.data.get(K.RANKING_BACKUP_KEY), text);
        assert.equal(store.data.has(K.RANKING_KEY), false);
    }
});
