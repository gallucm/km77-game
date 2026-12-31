import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createLocalRanking, formatTime, maxNameLength } from '../src/ranking.ts';

import { createStorage } from './support/storage.ts';

const rankingKey = 'km77-game.ranking';

const blocked = () => {
    throw new Error('Storage bloqueado');
};

describe('ranking local', () => {
    test('ordena de menor a mayor, con los empates por orden de llegada, y persiste', async () => {
        const storage = createStorage();
        const ranking = createLocalRanking(storage);
        for (const [name, timeMs] of [
            ['Ana', 3000],
            ['Beto', 1000],
            ['Caro', 3000],
            ['Dani', 2000]
        ] as const) {
            assert.equal(await ranking.submit(name, timeMs), true);
        }
        assert.deepEqual(await createLocalRanking(storage).list(), [
            { name: 'Beto', timeMs: 1000 },
            { name: 'Dani', timeMs: 2000 },
            { name: 'Ana', timeMs: 3000 },
            { name: 'Caro', timeMs: 3000 }
        ]);
    });

    test('recorta y colapsa espacios, y rechaza nombres vacíos o largos', async () => {
        const ranking = createLocalRanking(createStorage());
        const longest = 'x'.repeat(maxNameLength);
        assert.equal(maxNameLength, 16);
        assert.equal(await ranking.submit('  Ana \t  María  ', 1), true);
        assert.equal(await ranking.submit(` ${longest} `, 2), true);
        for (const name of ['', '   ', `${longest}x`]) {
            assert.equal(await ranking.submit(name, 3), false, JSON.stringify(name));
        }
        assert.deepEqual(
            (await ranking.list()).map((entry) => entry.name),
            ['Ana María', longest]
        );
    });

    test('rechaza tiempos inválidos sin escribir', async () => {
        const storage = createStorage();
        const ranking = createLocalRanking(storage);
        for (const timeMs of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
            assert.equal(await ranking.submit('Ana', timeMs), false, String(timeMs));
        }
        assert.equal(storage.length, 0);
    });

    test('guarda una fila por nombre, sin distinguir mayúsculas, con el mejor tiempo', async () => {
        const ranking = createLocalRanking(createStorage());
        await ranking.submit('Ana', 2000);
        assert.equal(await ranking.submit('ANA', 5000), true);
        assert.deepEqual(await ranking.list(), [{ name: 'Ana', timeMs: 2000 }]);
        assert.equal(await ranking.submit('ana', 1000), true);
        assert.deepEqual(await ranking.list(), [{ name: 'ana', timeMs: 1000 }]);
    });

    test('conserva como máximo los 50 mejores', async () => {
        const ranking = createLocalRanking(createStorage());
        for (let index = 1; index <= 50; index += 1) await ranking.submit(`j${index}`, index * 10);
        assert.equal(await ranking.submit('lento', 9999), true);
        assert.equal(await ranking.submit('rápido', 1), true);
        const names = (await ranking.list()).map((entry) => entry.name);
        assert.equal(names.length, 50);
        assert.equal(names[0], 'rápido');
        assert.equal(names.at(-1), 'j49');
    });

    test('datos corruptos equivalen a un ranking vacío que se puede volver a escribir', async () => {
        const storage = createStorage();
        const ranking = createLocalRanking(storage);
        const entries = (value: unknown) => JSON.stringify({ version: 1, entries: value });
        for (const raw of [
            '{',
            'null',
            '[]',
            '{"version":2,"entries":[]}',
            entries({}),
            entries([null]),
            entries([{ name: '', timeMs: 1 }]),
            entries([{ name: ' Ana ', timeMs: 1 }]),
            entries([{ name: 'x'.repeat(17), timeMs: 1 }]),
            entries([{ name: 'Ana', timeMs: -1 }]),
            entries([{ name: 'Ana', timeMs: '1' }])
        ]) {
            storage.setItem(rankingKey, raw);
            assert.deepEqual(await ranking.list(), [], raw);
        }
        assert.equal(await ranking.submit('Ana', 1), true);
        assert.deepEqual(await ranking.list(), [{ name: 'Ana', timeMs: 1 }]);
    });

    test('sin almacenamiento o bloqueado no lanza', async () => {
        const unreadable = createStorage();
        Object.assign(unreadable, { getItem: blocked, setItem: blocked });
        const readOnly = createStorage();
        Object.assign(readOnly, { setItem: blocked });
        for (const storage of [null, unreadable, readOnly]) {
            const ranking = createLocalRanking(storage);
            assert.equal(await ranking.submit('Ana', 1), false);
            assert.deepEqual(await ranking.list(), []);
        }
    });

    test('no pisa el ranking si no pudo leerlo', async () => {
        const storage = createStorage();
        Object.assign(storage, { getItem: blocked });
        assert.equal(await createLocalRanking(storage).submit('Ana', 1), false);
        assert.equal(storage.length, 0);
    });
});

describe('formato del tiempo', () => {
    test('mm:ss, o h:mm:ss desde una hora, truncando milisegundos', () => {
        for (const [ms, text] of [
            [0, '00:00'],
            [999, '00:00'],
            [1000, '00:01'],
            [61_999, '01:01'],
            [3_599_999, '59:59'],
            [3_600_000, '1:00:00'],
            [36_061_000, '10:01:01']
        ] as const) {
            assert.equal(formatTime(ms), text, String(ms));
        }
    });
});
