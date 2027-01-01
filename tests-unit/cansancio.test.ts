import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breathe, fresh, RUN_TIME, SECOND_WIND } from '../src/rules/stamina.ts';

const DT = 1 / 60;
function run(s: ReturnType<typeof fresh>, wants: boolean, seconds: number): number {
    let ran = 0;
    for (let t = 0; t < seconds; t += DT) if (breathe(s, wants, DT)) ran += DT;
    return ran;
}

test('se corre unos segundos y después falta el aire', () => {
    const s = fresh();
    const ran = run(s, true, RUN_TIME + 0.4);
    assert.ok(Math.abs(ran - RUN_TIME) < 0.1, String(ran));
    assert.ok(s.spent);
});

test('el aire vuelve de a poco y hasta el máximo', () => {
    const s = fresh();
    run(s, true, RUN_TIME + 0.1);
    run(s, false, 1);
    const early = s.level;
    assert.ok(early < 0.1);
    assert.equal(breathe(s, true, DT), false);
    run(s, false, 2.5);
    assert.ok(s.level > SECOND_WIND && !s.spent, String(s.level));
    run(s, false, 6);
    assert.equal(s.level, 1);
    assert.equal(breathe(s, true, DT), true);
});

test('correr un rato corto no agota', () => {
    const s = fresh();
    run(s, true, 2);
    assert.ok(!s.spent && s.level > 0.6);
});
