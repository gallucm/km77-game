import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { act, clearProgress, createProgress, loadProgress, saveProgress, visitZone } from '../src/progress.ts';
import type { Progress, TargetId } from '../src/progress.ts';

import { createStorage } from './support/storage.ts';

const saveKey = 'km77-game.progress';

function apply(progress: Progress, ...targets: TargetId[]): Progress {
    return targets.reduce((current, target) => act(current, target, '2471').progress, progress);
}

const powered = () =>
    apply(createProgress(), 'shed-key', 'shed-door', 'fuse', 'fuel', 'generator', 'generator', 'generator');
const release = (progress: Progress) =>
    apply(progress, 'basement-key', 'basement-door', 'crank', 'gate-crank', 'gate-crank');
const enterCode = (progress: Progress) => apply(progress, 'gate-panel');

function load(progress: unknown): Progress | null {
    const storage = createStorage();
    storage.setItem(saveKey, JSON.stringify({ version: 1, progress }));
    return loadProgress(storage);
}

describe('portón: abre solo con corriente, seguro liberado y código', () => {
    //      corriente, seguro, código, abierto
    const cases = [
        [false, false, false, false],
        [false, false, true, false],
        [false, true, false, false],
        [false, true, true, false],
        [true, false, false, false],
        [true, false, true, false],
        [true, true, false, false],
        [true, true, true, true]
    ] as const;

    for (const [power, unlocked, code, open] of cases) {
        test(`corriente=${power} seguro=${unlocked} código=${code} -> abierto=${open}`, () => {
            const steps = [
                ...(power ? [(p: Progress) => apply(p, ...generatorSteps)] : []),
                ...(unlocked ? [release] : []),
                ...(code ? [enterCode] : [])
            ];
            // En todos los órdenes posibles.
            for (const order of permutations(steps)) {
                const progress = order.reduce((current, step) => step(current), createProgress());
                // Sin corriente el panel no registra el código.
                const accepted = code && power && order.indexOf(enterCode) > order.findIndex(isPowerStep);
                assert.equal(progress.generator.running, power);
                assert.equal(progress.gate.mechanicalLockReleased, unlocked);
                assert.equal(progress.gate.codeAccepted, accepted);
                assert.equal(progress.gate.open, open && accepted);
                assert.deepEqual(load(progress), progress);
            }
        });
    }
});

const generatorSteps: TargetId[] = ['shed-key', 'shed-door', 'fuse', 'fuel', 'generator', 'generator', 'generator'];
const isPowerStep = (step: (p: Progress) => Progress) => step !== release && step !== enterCode;

function permutations<T>(items: T[]): T[][] {
    if (items.length < 2) return [items];
    return items.flatMap((item, index) =>
        permutations(items.filter((_, other) => other !== index)).map((rest) => [item, ...rest])
    );
}

interface Patch {
    items?: Partial<Progress['items']>;
    doors?: Partial<Progress['doors']>;
    generator?: Partial<Progress['generator']>;
    gate?: Partial<Progress['gate']>;
    escaped?: boolean;
    tensionSeen?: boolean;
    checkpoint?: Progress['checkpoint'];
}

function patch(base: Progress, changes: Patch): Progress {
    return {
        ...base,
        ...changes,
        items: { ...base.items, ...changes.items },
        doors: { ...base.doors, ...changes.doors },
        generator: { ...base.generator, ...changes.generator },
        gate: { ...base.gate, ...changes.gate }
    };
}

describe('guardado: cada regla de coherencia', () => {
    const fresh = createProgress();
    const shed = patch(fresh, { items: { shedKey: true }, doors: { shed: true } });
    const basement = patch(fresh, { items: { basementKey: true }, doors: { basement: true } });
    const running = powered();
    const unlocked = release(createProgress());
    const open = enterCode(release(powered()));
    const fuelled = apply(shed, 'fuel', 'generator');

    // [regla, estado válido, único cambio que la rompe]
    const rules: [string, Progress, Patch][] = [
        ['cobertizo abierto exige llave', shed, { items: { shedKey: false } }],
        ['sótano abierto exige llave', basement, { items: { basementKey: false } }],
        ['fusible exige cobertizo abierto', apply(shed, 'fuse'), { doors: { shed: false }, checkpoint: 'cabin' }],
        [
            'manivela exige sótano abierto',
            apply(basement, 'crank'),
            { doors: { basement: false }, checkpoint: 'cabin' }
        ],
        ['fusible instalado exige fusible', apply(shed, 'fuse', 'generator'), { items: { fuse: false } }],
        ['combustible cargado exige bidón', fuelled, { items: { fuelCan: false } }],
        ['combustible cargado exige cobertizo', fuelled, { doors: { shed: false }, checkpoint: 'cabin' }],
        ['encendido exige fusible instalado', running, { generator: { fuseInstalled: false } }],
        ['encendido exige combustible', running, { generator: { fuelAdded: false } }],
        ['manivela instalada exige manivela', unlocked, { items: { gateCrank: false } }],
        ['seguro liberado exige manivela instalada', unlocked, { gate: { crankInstalled: false } }],
        ['código aceptado exige corriente', enterCode(running), { generator: { running: false } }],
        ['portón completo debe estar abierto', open, { gate: { open: false } }],
        ['portón abierto exige el código', open, { gate: { codeAccepted: false } }],
        ['escapar exige portón abierto', visitZone(running, 'gate'), { escaped: true }],
        ['tensión exige corriente', fresh, { tensionSeen: true }],
        ['checkpoint shed exige cobertizo abierto', patch(shed, { checkpoint: 'shed' }), { doors: { shed: false } }],
        [
            'checkpoint basement exige sótano abierto',
            patch(basement, { checkpoint: 'basement' }),
            { doors: { basement: false } }
        ],
        ['checkpoint woodpile exige bidón', apply(fresh, 'fuel'), { items: { fuelCan: false } }]
    ];

    for (const [rule, valid, breaking] of rules) {
        test(rule, () => {
            assert.deepEqual(load(valid), valid);
            assert.equal(load(patch(valid, breaking)), null);
        });
    }
});

describe('guardado: forma y compatibilidad', () => {
    test('recoger el bidón guarda el checkpoint exterior sin tocar puertas', () => {
        const progress = apply(createProgress(), 'fuel');
        assert.equal(progress.checkpoint, 'woodpile');
        assert.deepEqual(progress.doors, createProgress().doors);
        assert.deepEqual(load(progress), progress);
    });

    test('una partida anterior con el bidón y checkpoint en la cabaña sigue cargando', () => {
        const previous = { ...apply(createProgress(), 'fuel'), checkpoint: 'cabin' };
        assert.deepEqual(load(previous), previous);
    });

    test('una partida sin doors.cabin carga con la cabaña cerrada', () => {
        const { doors, ...rest } = createProgress();
        assert.deepEqual(load({ ...rest, doors: { shed: doors.shed, basement: doors.basement } }), createProgress());
    });

    test('rechaza claves de más o de menos, tipos incorrectos y pistas inválidas', () => {
        const base = createProgress();
        const { escaped: _escaped, ...missing } = base;
        for (const progress of [
            missing,
            { ...base, extra: true },
            { ...base, items: { ...base.items, extra: true } },
            { ...base, doors: { cabin: false, shed: false } },
            { ...base, generator: { ...base.generator, running: 0 } },
            { ...base, gate: { open: false } },
            { ...base, escaped: 'no' },
            { ...base, tensionSeen: null },
            { ...base, clues: 'map' },
            { ...base, clues: ['map', 'map'] },
            { ...base, clues: ['fuel'] },
            { ...base, checkpoint: 'roof' }
        ]) {
            assert.equal(load(progress), null, JSON.stringify(progress));
        }
    });

    test('rechaza JSON roto, otra versión y entradas gigantes', () => {
        const storage = createStorage();
        const valid = JSON.stringify({ version: 1, progress: createProgress() });
        for (const raw of ['{', 'null', valid.replace('"version":1', '"version":2'), valid + ' '.repeat(4096)]) {
            storage.setItem(saveKey, raw);
            assert.equal(loadProgress(storage), null);
        }
    });

    test('guarda, borra y tolera un almacenamiento bloqueado', () => {
        const storage = createStorage();
        assert.equal(saveProgress(storage, powered()), true);
        assert.deepEqual(loadProgress(storage), powered());
        clearProgress(storage);
        assert.equal(storage.length, 0);

        const blocked = () => {
            throw new Error('Storage bloqueado');
        };
        Object.assign(storage, { getItem: blocked, setItem: blocked, removeItem: blocked });
        assert.equal(loadProgress(storage), null);
        assert.equal(saveProgress(storage, createProgress()), false);
        assert.doesNotThrow(() => clearProgress(storage));
    });
});

describe('reglas de juego', () => {
    test('las puertas y los repuestos exigen su llave o su puerta', () => {
        const initial = createProgress();
        for (const target of ['shed-door', 'basement-door', 'fuse', 'crank', 'generator'] as const) {
            assert.equal(apply(initial, target), initial, target);
        }
        const key = apply(initial, 'shed-key');
        assert.equal(apply(key, 'basement-door'), key);
    });

    test('el generador necesita ambas cargas, en cualquier orden, antes de encender', () => {
        const shed = apply(createProgress(), 'shed-key', 'shed-door');
        for (const only of ['fuse', 'fuel'] as const) {
            const loaded = apply(shed, only, 'generator', 'generator', 'generator');
            assert.equal(loaded.generator.running, false, only);
        }
        const both = apply(shed, 'fuel', 'fuse', 'generator', 'generator');
        assert.equal(both.generator.running, false);
        assert.equal(apply(both, 'generator').generator.running, true);
    });

    test('el panel rechaza sin corriente y con código distinto', () => {
        const initial = createProgress();
        assert.equal(act(initial, 'gate-panel', '2471').progress, initial);
        const running = powered();
        for (const code of [undefined, '', '1234', ' 2471', '24710']) {
            assert.equal(act(running, 'gate-panel', code).progress, running);
        }
    });

    test('el seguro pide la manivela', () => {
        const initial = createProgress();
        assert.equal(apply(initial, 'gate-crank'), initial);
    });

    test('las zonas: tensión una vez con corriente, escape solo con el portón abierto', () => {
        const initial = createProgress();
        assert.equal(visitZone(initial, 'gate'), initial);
        assert.equal(visitZone(initial, 'exit'), initial);
        const running = powered();
        assert.equal(visitZone(running, null), running);
        const tense = visitZone(running, 'gate');
        assert.equal(tense.tensionSeen, true);
        assert.equal(tense.checkpoint, 'gate');
        assert.equal(visitZone(tense, 'gate'), tense);

        const escaped = visitZone(enterCode(release(running)), 'exit');
        assert.equal(escaped.escaped, true);
        assert.equal(visitZone(escaped, 'exit'), escaped);
        assert.equal(apply(escaped, 'map'), escaped);
    });

    test('las pistas se registran una sola vez y los objetos no se recogen dos veces', () => {
        const progress = apply(createProgress(), 'map', 'log', 'map', 'fuel');
        assert.deepEqual(progress.clues, ['map', 'log']);
        const moved = { ...progress, checkpoint: 'spawn' as const };
        assert.equal(apply(moved, 'fuel'), moved);
    });
});
