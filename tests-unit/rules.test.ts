import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
    act,
    backupProgress,
    clearProgress,
    completeIntro,
    createProgress,
    loadProgress,
    plateDigits,
    saveProgress,
    visitZone
} from '../src/progress.ts';
import type { Progress, SpotId, TargetId } from '../src/progress.ts';

import {
    apply,
    arrangements,
    hidden,
    initialKeySpots,
    initialSpots,
    keySpotIds,
    newGame,
    spotNumbers,
    zones
} from './support/progress.ts';
import { backupKey, loadAs, loaded, realV1, storageWith, toV1 } from './support/saves.ts';
import { createStorage } from './support/storage.ts';

const powered = () => apply(newGame(), 'shed-key', 'shed-door', 'fuse', 'fuel', 'generator', 'generator', 'generator');
const release = (progress: Progress) =>
    apply(progress, 'basement-key', 'basement-door', 'crank', 'gate-crank', 'gate-crank');
const enterCode = (progress: Progress) => apply(progress, 'gate-panel');

const load = (progress: unknown) => loadAs(2, progress);
const loadV1 = (progress: unknown) => loadAs(1, progress);
const migrated = (progress: Progress): Progress => ({ ...progress, introCompleted: true });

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
                const progress = order.reduce((current, step) => step(current), newGame());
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
    triggeredEvents?: Progress['triggeredEvents'];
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
    const fresh = newGame();
    const shed = patch(fresh, { items: { shedKey: true }, doors: { shed: true } });
    const basement = patch(fresh, { items: { basementKey: true }, doors: { basement: true } });
    const running = powered();
    const unlocked = release(newGame());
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
        ['el susurro (E05) exige corriente', fresh, { triggeredEvents: ['E05'] }],
        ['checkpoint shed exige cobertizo abierto', patch(shed, { checkpoint: 'shed' }), { doors: { shed: false } }],
        [
            'checkpoint basement exige sótano abierto',
            patch(basement, { checkpoint: 'basement' }),
            { doors: { basement: false } }
        ],
        [
            'fusible instalado exige cobertizo',
            apply(
                newGame({ fuse: 'yard-2', fuel: 'basement-2', crank: 'shed-2' }),
                'shed-key',
                'shed-door',
                'fuse',
                'generator'
            ),
            { doors: { shed: false }, checkpoint: 'cabin' }
        ]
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
        const progress = apply(newGame(), 'fuel');
        assert.equal(progress.checkpoint, 'woodpile');
        assert.deepEqual(progress.doors, newGame().doors);
        assert.deepEqual(load(progress), progress);
    });

    test('una partida anterior con el bidón y checkpoint en la cabaña sigue cargando', () => {
        const previous = { ...apply(newGame(), 'fuel'), checkpoint: 'cabin' };
        assert.deepEqual(load(previous), previous);
    });

    test('una partida sin doors.cabin carga con la cabaña cerrada', () => {
        const { doors, ...rest } = toV1(newGame());
        const previous = { ...rest, doors: { shed: doors.shed, basement: doors.basement } };
        assert.deepEqual(loadV1(previous), migrated(newGame()));
    });

    test('una partida sin spots carga con los objetos donde estaban', () => {
        const progress = apply(
            newGame(),
            'shed-key',
            'shed-door',
            'fuse',
            'basement-key',
            'basement-door',
            'crank',
            'fuel'
        );
        for (const state of [newGame(), progress]) {
            const { spots: _spots, ...previous } = toV1(state);
            assert.deepEqual(loadV1(previous), migrated({ ...state, spots: initialSpots }));
        }
    });

    test('una partida sin keySpots carga con las llaves sobre los muebles', () => {
        const { keySpots: _keySpots, ...previous } = toV1(newGame());
        assert.deepEqual(loadV1(previous), migrated({ ...newGame(), keySpots: initialKeySpots }));
    });

    test('rechaza lugares de llaves que no existen, incompletos o repetidos', () => {
        for (const keySpots of [
            null,
            {},
            { shed: 'house-1' },
            { ...initialKeySpots, extra: 'house-3' },
            { ...initialKeySpots, shed: 'house-9' },
            { ...initialKeySpots, shed: 'yard-1' },
            { shed: 'house-3', basement: 'house-3' }
        ]) {
            assert.equal(load({ ...newGame(), keySpots }), null, JSON.stringify(keySpots));
        }
    });

    test('el sorteo usa todos los lugares y nunca pone las dos llaves juntas', () => {
        const pairs = new Set<string>();
        for (let first = 0; first < keySpotIds.length; first += 1) {
            for (let second = 0; second < keySpotIds.length - 1; second += 1) {
                // Las llaves son lo último que se sortea: fusible, bidón y manivela gastan 6 tiradas y el código, 4.
                const rolls = [...Array<number>(10).fill(0), first / 8 + 0.01, second / 7 + 0.01];
                const { keySpots } = createProgress(() => rolls.shift()!);
                assert.notEqual(keySpots.shed, keySpots.basement);
                pairs.add(`${keySpots.shed} ${keySpots.basement}`);
            }
        }
        assert.equal(pairs.size, 56);
    });

    test('la llave de afuera guarda el checkpoint exterior y la de la casa, el de la cabaña', () => {
        const start: Progress = { ...newGame(), keySpots: { shed: 'outside-1', basement: 'house-4' } };
        assert.equal(apply(start, 'shed-key').checkpoint, 'woodpile');
        assert.equal(apply(start, 'basement-key').checkpoint, 'cabin');
    });

    test('rechaza escondites que no existen, incompletos o con dos objetos en una zona', () => {
        for (const spots of [
            null,
            [],
            {},
            { fuse: 'shed-1', fuel: 'yard-1' },
            { ...initialSpots, extra: 'yard-2' },
            { ...initialSpots, fuse: 'shed-5' },
            { ...initialSpots, fuse: 'roof-1' },
            { ...initialSpots, fuse: 1 },
            { ...initialSpots, fuse: 'yard-2' }
        ]) {
            assert.equal(load({ ...newGame(), spots }), null, JSON.stringify(spots));
        }
    });

    test('una partida sin code carga con el código de antes', () => {
        const progress = enterCode(release(powered()));
        const { code: _code, ...previous } = toV1(progress);
        assert.deepEqual(loadV1(previous), migrated({ ...progress, code: '2471' }));
    });

    test('rechaza un code que no sean cuatro cifras distintas', () => {
        for (const code of [null, 2471, '', '247', '24710', '2472', '1111', 'abcd', ' 247', '2471\n']) {
            assert.equal(load({ ...newGame(), code }), null, JSON.stringify(code));
        }
    });

    test('rechaza claves de más o de menos, tipos incorrectos y pistas inválidas', () => {
        const base = newGame();
        const { escaped: _escaped, ...missing } = base;
        for (const progress of [
            missing,
            { ...base, extra: true },
            { ...base, items: { ...base.items, extra: true } },
            { ...base, doors: { cabin: false, shed: false } },
            { ...base, generator: { ...base.generator, running: 0 } },
            { ...base, gate: { open: false } },
            { ...base, escaped: 'no' },
            { ...base, introCompleted: null },
            { ...base, tensionSeen: false },
            { ...base, triggeredEvents: 'E05' },
            { ...base, triggeredEvents: ['E07'] },
            { ...base, triggeredEvents: ['E01', 'E01'] },
            { ...base, clues: 'map' },
            { ...base, clues: ['map', 'map'] },
            { ...base, clues: ['fuel'] },
            { ...base, checkpoint: 'roof' }
        ]) {
            assert.equal(load(progress), null, JSON.stringify(progress));
        }
    });

    test('una partida v1 real carga sin perder nada y se termina', () => {
        const { tensionSeen: _tension, ...before } = JSON.parse(realV1).progress;
        const progress = loaded(storageWith(realV1))!;
        assert.deepEqual(progress, { ...before, introCompleted: true, triggeredEvents: ['E05'] });
        assert.equal(visitZone(enterCode(release(progress)), 'exit').escaped, true);
    });

    test('una partida v1 imposible o sin tensionSeen no carga', () => {
        const { tensionSeen: _tension, ...incomplete } = toV1(newGame());
        for (const progress of [incomplete, { ...toV1(newGame()), tensionSeen: true }, null]) {
            assert.equal(loadV1(progress), null);
        }
    });

    test('distingue si no hay partida, si está dañada o si es de una versión más nueva', () => {
        const valid = JSON.stringify({ version: 2, progress: newGame() });
        const status = (raw: string) => loadProgress(storageWith(raw)).status;
        const withVersion = (version: string) => valid.replace('"version":2', `"version":${version}`);
        assert.equal(loadProgress(createStorage()).status, 'none');
        assert.equal(status(valid), 'valid');
        for (const raw of ['', '{', 'null', '[]', valid + ' '.repeat(4096)]) assert.equal(status(raw), 'corrupt');
        for (const version of ['0', '-1', '1.5', '2.5', '"2"', 'null']) {
            assert.equal(status(withVersion(version)), 'corrupt', version);
        }
        assert.equal(status(withVersion('3')), 'incompatible');
        assert.equal(status(withVersion('3') + ' '.repeat(4096)), 'incompatible');
    });

    test('la copia es idéntica a lo guardado, y sin partida no pisa la anterior', () => {
        const storage = storageWith('{rota');
        assert.equal(backupProgress(storage), true);
        assert.equal(storage.getItem(backupKey), '{rota');
        clearProgress(storage);
        assert.equal(backupProgress(storage), true);
        assert.equal(storage.getItem(backupKey), '{rota');
    });

    test('la intro se completa una sola vez', () => {
        const seen = completeIntro(newGame());
        assert.equal(newGame().introCompleted, false);
        assert.equal(completeIntro(seen), seen);
        assert.deepEqual(load(seen), seen);
    });

    test('guarda, borra y tolera un almacenamiento bloqueado', () => {
        const storage = createStorage();
        assert.equal(saveProgress(storage, powered()), true);
        assert.deepEqual(loaded(storage), powered());
        clearProgress(storage);
        assert.equal(storage.length, 0);

        const blocked = () => {
            throw new Error('Storage bloqueado');
        };
        Object.assign(storage, { getItem: blocked, setItem: blocked, removeItem: blocked });
        assert.equal(loadProgress(storage).status, 'none');
        assert.equal(backupProgress(storage), false);
        assert.equal(saveProgress(storage, newGame()), false);
        assert.doesNotThrow(() => clearProgress(storage));
    });
});

describe('sorteo de escondites', () => {
    /** Generador pseudoaleatorio con semilla (mulberry32): el reparto es siempre el mismo. */
    function seeded(seed: number): () => number {
        return () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    test('reparte en tres zonas distintas y llega a todas las combinaciones por igual', () => {
        const random = seeded(17);
        const draws = 38400;
        const combinations = new Set<string>();
        const counts = new Map<string, number>();
        for (let index = 0; index < draws; index += 1) {
            const { spots } = createProgress(random);
            assert.equal(new Set(Object.values(spots).map((spot) => spot.split('-')[0])).size, 3);
            combinations.add(hidden.map((object) => spots[object]).join());
            for (const object of hidden) {
                const key = `${object} ${spots[object]}`;
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
        }
        // 6 repartos de zonas por 4 escondites en cada una de las 3.
        assert.equal(combinations.size, 6 * 4 ** 3);
        assert.equal(counts.size, hidden.length * zones.length * spotNumbers.length);
        const expected = draws / (zones.length * spotNumbers.length);
        for (const [key, count] of counts) assert.ok(Math.abs(count - expected) < expected * 0.1, `${key}: ${count}`);
    });

    test('los extremos del azar dan escondites válidos, que se pueden guardar', () => {
        for (const value of [0, 0.999999]) {
            const progress = createProgress(() => value);
            assert.deepEqual(load(progress), progress);
        }
    });
});

describe('sorteo del código', () => {
    test('los extremos del azar dan cuatro cifras distintas, que se pueden guardar', () => {
        for (const [value, code] of [
            [0, '0123'],
            [0.999999, '9876']
        ] as const) {
            const progress = createProgress(() => value);
            assert.equal(progress.code, code);
            assert.deepEqual(load(progress), progress);
        }
    });

    test('cambia de una partida a otra sin repetir cifras', () => {
        const codes = new Set<string>();
        for (let index = 0; index < 500; index += 1) {
            const { code } = createProgress();
            assert.match(code, /^\d{4}$/);
            assert.equal(new Set(code).size, 4, code);
            codes.add(code);
        }
        // Hay 5040 códigos posibles.
        assert.ok(codes.size > 400, `${codes.size}`);
    });

    test('cada placa muestra la cifra de su posición en el código', () => {
        assert.deepEqual(plateDigits({ ...newGame(), code: '5092' }), {
            'entry-plate': 5,
            'cabin-plate': 0,
            'shed-plate': 9,
            'well-plate': 2
        });
    });
});

describe('escondites: acceso y checkpoint según la zona', () => {
    const openZone: Record<(typeof zones)[number], TargetId[]> = {
        shed: ['shed-key', 'shed-door'],
        basement: ['basement-key', 'basement-door'],
        yard: []
    };
    const checkpointOf = { shed: 'shed', basement: 'basement', yard: 'woodpile' } as const;
    const itemOf = { fuse: 'fuse', fuel: 'fuelCan', crank: 'gateCrank' } as const;

    for (const spots of arrangements({ fuse: 2, fuel: 3, crank: 4 })) {
        for (const object of hidden) {
            const zone = zones.find((candidate) => spots[object].startsWith(candidate))!;
            test(`${object} en ${spots[object] satisfies SpotId}`, () => {
                const initial = newGame(spots);
                if (openZone[zone].length) assert.equal(apply(initial, object), initial);
                const picked = apply(initial, ...openZone[zone], object);
                assert.equal(picked.items[itemOf[object]], true);
                assert.equal(picked.checkpoint, checkpointOf[zone]);
                assert.deepEqual(load(picked), picked);
                // La puerta de su zona es la única que hace falta.
                if (openZone[zone].length) {
                    const closed = patch(picked, { doors: { [zone]: false }, checkpoint: 'cabin' });
                    assert.equal(load(closed), null);
                }
            });
        }
    }
});

describe('reglas de juego', () => {
    test('el generador y el seguro dicen qué falta sin nombrar de más', () => {
        const shed = apply(newGame(), 'shed-key', 'shed-door');
        const message = (progress: Progress, target: TargetId) => act(progress, target).message;
        assert.equal(message(shed, 'generator'), 'No arranca. El tanque suena hueco y en el tablero falta una pieza.');
        const fused = apply(shed, 'fuse', 'generator');
        assert.equal(message(fused, 'generator'), 'No arranca. El tanque suena hueco.');
        const fuelled = apply(shed, 'fuel', 'generator');
        assert.equal(message(fuelled, 'generator'), 'No arranca. En el tablero falta una pieza.');
        assert.equal(message(shed, 'gate-crank'), 'El seguro no cede con la mano. Hace falta algo para hacer palanca.');
    });

    test('las puertas y los repuestos exigen su llave o su puerta', () => {
        const initial = newGame();
        for (const target of ['shed-door', 'basement-door', 'fuse', 'crank', 'generator'] as const) {
            assert.equal(apply(initial, target), initial, target);
        }
        const key = apply(initial, 'shed-key');
        assert.equal(apply(key, 'basement-door'), key);
    });

    test('el generador necesita ambas cargas, en cualquier orden, antes de encender', () => {
        const shed = apply(newGame(), 'shed-key', 'shed-door');
        for (const only of ['fuse', 'fuel'] as const) {
            const loaded = apply(shed, only, 'generator', 'generator', 'generator');
            assert.equal(loaded.generator.running, false, only);
        }
        const both = apply(shed, 'fuel', 'fuse', 'generator', 'generator');
        assert.equal(both.generator.running, false);
        assert.equal(apply(both, 'generator').generator.running, true);
    });

    test('el panel rechaza sin corriente y con código distinto', () => {
        const initial = newGame();
        assert.equal(act(initial, 'gate-panel', initial.code).progress, initial);
        const running = powered();
        const { code } = running;
        for (const wrong of [undefined, '', '2471', '3210', ` ${code}`, `${code}0`]) {
            assert.equal(act(running, 'gate-panel', wrong).progress, running, wrong);
        }
    });

    test('el panel acepta el código de la partida y pide la clave si falta', () => {
        const running = { ...powered(), code: '5092' };
        assert.equal(act(running, 'gate-panel').message, 'Ingresá la clave de la ronda.');
        assert.equal(act(running, 'gate-panel', '5092').progress.gate.codeAccepted, true);
    });

    test('el papel tirado se registra una vez y se guarda con las demás pistas', () => {
        const progress = apply(newGame(), 'round-note', 'round-note');
        assert.deepEqual(progress.clues, ['round-note']);
        assert.deepEqual(load(progress), progress);
    });

    test('el seguro pide la manivela', () => {
        const initial = newGame();
        assert.equal(apply(initial, 'gate-crank'), initial);
    });

    test('las zonas: tensión una vez con corriente, escape solo con el portón abierto', () => {
        const initial = newGame();
        assert.equal(visitZone(initial, 'gate'), initial);
        assert.equal(visitZone(initial, 'exit'), initial);
        const running = powered();
        assert.equal(visitZone(running, null), running);
        const tense = visitZone(running, 'gate');
        assert.deepEqual(tense.triggeredEvents, ['E05']);
        assert.equal(tense.checkpoint, 'gate');
        assert.equal(visitZone(tense, 'gate'), tense);

        const escaped = visitZone(enterCode(release(running)), 'exit');
        assert.equal(escaped.escaped, true);
        assert.equal(visitZone(escaped, 'exit'), escaped);
        assert.equal(apply(escaped, 'map'), escaped);
    });

    test('las pistas se registran una sola vez y los objetos no se recogen dos veces', () => {
        const progress = apply(newGame(), 'map', 'log', 'map', 'fuel');
        assert.deepEqual(progress.clues, ['map', 'log']);
        const moved = { ...progress, checkpoint: 'spawn' as const };
        assert.equal(apply(moved, 'fuel'), moved);
    });
});
