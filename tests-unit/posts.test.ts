import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { posts } from '../src/posts.ts';
import { createProgress, plateDigits } from '../src/progress.ts';
import type { PlateId } from '../src/progress.ts';

describe('postas de la ronda', () => {
    test('cada placa tiene su propio apodo y símbolo', () => {
        for (const key of ['plate', 'alias', 'symbol', 'path'] as const) {
            assert.equal(new Set(posts.map((post) => post[key])).size, 4);
        }
    });

    test('las reglas del registro tienen una sola solución, que es la del código, y no es el orden mostrado', () => {
        const order: PlateId[] = ['entry-plate', 'cabin-plate', 'shed-plate', 'well-plate'];
        const permutations = (items: PlateId[]): PlateId[][] =>
            items.length < 2
                ? [items]
                : items.flatMap((item) =>
                      permutations(items.filter((other) => other !== item)).map((rest) => [item, ...rest])
                  );
        const valid = permutations(order).filter((round) => {
            const at = (plate: PlateId) => round.indexOf(plate);
            return (
                at('entry-plate') < at('cabin-plate') &&
                at('shed-plate') === at('cabin-plate') + 1 &&
                at('well-plate') === 3
            );
        });
        assert.deepEqual(valid, [order]);

        const progress = createProgress(() => 0.5);
        const digits = plateDigits(progress);
        assert.equal(order.map((plate) => digits[plate]).join(''), progress.code);
        assert.notDeepEqual(
            posts.map(({ plate }) => plate),
            order
        );
    });
});
