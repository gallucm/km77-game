import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { act, requiredItems, useItem } from '../src/progress.ts';
import type { ItemId, Progress, TargetId } from '../src/progress.ts';

import { apply, newGame } from './support/progress.ts';

/** Con todos los objetos encima y nada usado. */
const carrying = () =>
    apply(newGame(), 'shed-key', 'basement-key', 'basement-door', 'crank', 'fuel', 'shed-door', 'fuse');
/** Lo mismo, con el cobertizo y el sótano todavía cerrados. */
const locked = (): Progress => ({ ...carrying(), doors: { cabin: false, shed: false, basement: false } });

const allItems = Object.keys(newGame().items) as ItemId[];

// [objetivo, objeto, estado antes de usarlo, mensaje]
const uses: [TargetId, ItemId, () => Progress, string][] = [
    ['shed-door', 'shedKey', locked, 'Abriste el cobertizo.'],
    ['basement-door', 'basementKey', locked, 'Abriste el sótano.'],
    ['generator', 'fuse', carrying, 'Instalaste el fusible.'],
    ['generator', 'fuelCan', carrying, 'Cargaste combustible.'],
    ['gate-crank', 'gateCrank', carrying, 'Colocaste la manivela. Apretá E para girarla.']
];

describe('requiredItems', () => {
    test('dice lo que falta, se lleve o no', () => {
        const empty = newGame();
        assert.deepEqual(requiredItems(empty, 'shed-door'), ['shedKey']);
        assert.deepEqual(requiredItems(empty, 'basement-door'), ['basementKey']);
        assert.deepEqual(requiredItems(empty, 'gate-crank'), ['gateCrank']);
        assert.deepEqual(requiredItems(carrying(), 'generator'), ['fuse', 'fuelCan']);
    });

    test('el generador pide solo lo que todavía no tiene', () => {
        const fused = useItem(carrying(), 'generator', 'fuse').progress;
        assert.deepEqual(requiredItems(fused, 'generator'), ['fuelCan']);
        const fuelled = useItem(carrying(), 'generator', 'fuelCan').progress;
        assert.deepEqual(requiredItems(fuelled, 'generator'), ['fuse']);
    });

    test('vacío con el cobertizo cerrado, para lo ya hecho y para lo que no usa objetos', () => {
        assert.deepEqual(requiredItems(newGame(), 'generator'), []);
        const done = apply(carrying(), 'basement-door', 'generator', 'generator', 'gate-crank');
        for (const target of ['shed-door', 'basement-door', 'generator', 'gate-crank'] as const) {
            assert.deepEqual(requiredItems(done, target), [], target);
        }
        for (const target of ['cabin-door', 'gate-panel', 'fuse', 'map'] as const) {
            assert.deepEqual(requiredItems(newGame(), target), [], target);
        }
    });

    test('vacío con la partida ganada', () => {
        const escaped = { ...newGame(), escaped: true };
        for (const target of ['shed-door', 'basement-door', 'generator', 'gate-crank'] as const) {
            assert.deepEqual(requiredItems(escaped, target), [], target);
        }
    });
});

describe('useItem', () => {
    for (const [target, item, before, message] of uses) {
        test(`${item} sobre ${target}`, () => {
            const initial = before();
            const outcome = useItem(initial, target, item);
            assert.equal(outcome.used, true);
            assert.equal(outcome.message, message);
            assert.notEqual(outcome.progress, initial);
            assert.ok(!requiredItems(outcome.progress, target).includes(item));
            // El objeto sigue contando como recogido: el guardado no cambia.
            assert.deepEqual(outcome.progress.items, initial.items);
        });

        test(`${item}: sin cambios si no se lleva, ya se usó o se usa en otro lado`, () => {
            const initial = before();
            const rejected = (progress: Progress, on: TargetId) => {
                const outcome = useItem(progress, on, item);
                assert.equal(outcome.used, false, on);
                assert.equal(outcome.message, 'Eso no sirve acá.');
                assert.equal(outcome.progress, progress);
            };
            rejected({ ...initial, items: { ...initial.items, [item]: false } }, target);
            rejected(useItem(initial, target, item).progress, target);
            for (const other of ['cabin-door', 'shed-door', 'basement-door', 'generator', 'gate-crank'] as const) {
                if (other !== target) rejected(initial, other);
            }
        });
    }

    test('cada paso deja el checkpoint de siempre', () => {
        const start: Progress = { ...carrying(), checkpoint: 'spawn' };
        assert.equal(useItem(start, 'generator', 'fuse').progress.checkpoint, 'shed');
        assert.equal(useItem(start, 'generator', 'fuelCan').progress.checkpoint, 'shed');
        assert.equal(useItem(start, 'gate-crank', 'gateCrank').progress.checkpoint, 'gate');
        const closed: Progress = { ...locked(), checkpoint: 'spawn' };
        assert.equal(useItem(closed, 'shed-door', 'shedKey').progress.checkpoint, 'spawn');
        assert.equal(useItem(closed, 'basement-door', 'basementKey').progress.checkpoint, 'spawn');
    });

    test('con el cobertizo cerrado no se carga el generador', () => {
        for (const item of allItems) assert.equal(useItem(locked(), 'generator', item).used, false, item);
    });
});

describe('act no consume objetos', () => {
    const pending: [TargetId, () => Progress, string][] = [
        ['shed-door', locked, 'El cobertizo está cerrado con llave.'],
        ['basement-door', locked, 'El sótano está cerrado con llave.'],
        ['generator', carrying, 'No arranca. El tanque suena hueco y en el tablero falta una pieza.'],
        ['gate-crank', carrying, 'El seguro no cede con la mano. Hace falta algo para hacer palanca.']
    ];

    for (const [target, before, message] of pending) {
        test(`${target}: dice lo que falta, se lleve el objeto o no`, () => {
            const carried = before();
            const empty = { ...carried, items: newGame().items };
            for (const progress of [carried, empty]) {
                const outcome = act(progress, target);
                assert.equal(outcome.progress, progress);
                assert.equal(outcome.message, message);
            }
        });
    }
});
