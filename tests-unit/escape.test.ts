import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { Vec3 } from 'playcanvas';
import type { Entity } from 'playcanvas';

import { CAMERA_HEIGHT, checkpoints, getZone } from '../src/levels/floor.ts';
import type { LevelHandle } from '../src/levels/index.ts';
import { keySpots, placement } from '../src/levels/spots.ts';
import { act, saveProgress, useItem, visitZone } from '../src/progress.ts';
import type { ItemId, KeySpotId, Progress, SpotId, TargetId } from '../src/progress.ts';

import { createLevel } from './support/level.ts';
import { arrangements, hidden, initialSpots, keySpotIds, newGame, spotNumbers, zones } from './support/progress.ts';
import { loaded } from './support/saves.ts';
import { createStorage } from './support/storage.ts';
import { walkable } from './support/walk.ts';
import type { Spot } from './support/walk.ts';

type Point = [number, number, number];

// Dónde apuntar para cada acción fija: el volumen de interacción de cada objeto.
const fixedAims: Partial<Record<TargetId, Point>> = {
    'cabin-door': [0, 1.2, -5.75],
    'shed-door': [9, 1.2, -4.9],
    'basement-door': [0, 0.05, -10.975],
    generator: [10.5, 0.72, -8.5],
    'gate-panel': [2.65, 1.55, 7.56],
    'gate-crank': [-2.65, 1.55, 7.56]
};

/** Los objetos sorteados se apuntan donde dice su escondite. */
function aimsFor(progress: Progress): [TargetId, Point][] {
    const drawn = hidden.map((object): [TargetId, Point] => [
        object,
        placement(progress.spots[object], object).position
    ]);
    const keys: [TargetId, Point][] = [
        ['shed-key', keySpots[progress.keySpots.shed].position],
        ['basement-key', keySpots[progress.keySpots.basement].position]
    ];
    return [...(Object.entries(fixedAims) as [TargetId, Point][]), ...keys, ...drawn];
}

interface Node {
    progress: Progress;
    next: string[];
}

describe('partida con los objetos escondidos', () => {
    let level: LevelHandle;
    let camera: Entity;
    const regions = new Map<string, Spot[]>();
    const aimed = new Map<string, boolean>();

    before(async () => {
        ({ level, camera } = await createLevel());
    });

    /** Todo lo que se puede caminar al reaparecer en el checkpoint, con la colisión real. */
    function walkFrom(progress: Progress): Spot[] {
        const { checkpoint, doors, gate } = progress;
        const region = `${checkpoint} ${doors.cabin} ${doors.shed} ${doors.basement} ${gate.open}`;
        let walked = regions.get(region);
        if (!walked) {
            level.setProgress(progress);
            level.settle();
            walked = walkable(level, checkpoints[checkpoint]);
            regions.set(region, walked);
        }
        return walked;
    }

    function canAim(progress: Progress, id: TargetId, aim: Point): boolean {
        const walked = walkFrom(progress);
        level.setProgress(progress);
        level.settle();
        const point = new Vec3(...aim);
        return walked.some((spot) => {
            if (Math.hypot(spot.x - point.x, spot.z - point.z) > 2.6) return false;
            camera.setPosition(spot.x, spot.feet + CAMERA_HEIGHT, spot.z);
            camera.lookAt(point);
            return level.getTarget(camera) === id;
        });
    }

    for (const zone of zones) {
        for (const number of spotNumbers) {
            const spot: SpotId = `${zone}-${number}`;
            test(`${spot}: cualquiera de los objetos se ve y se apunta con solo la puerta de su zona`, () => {
                const all = arrangements({ fuse: number, fuel: number, crank: number });
                for (const object of hidden) {
                    const progress = newGame(all.find((drawn) => drawn[object] === spot)!);
                    // El sótano está dentro de la cabaña.
                    progress.doors = {
                        cabin: zone === 'basement',
                        shed: zone === 'shed',
                        basement: zone === 'basement'
                    };
                    assert.ok(
                        canAim(progress, object, placement(spot, object).position),
                        `${object} no se puede apuntar`
                    );
                }
            });
        }
    }

    /** Una partida con una llave en `spot` y la otra en el lugar siguiente. */
    function withKeyAt(spot: KeySpotId, key: 'shed' | 'basement'): Progress {
        const other = keySpotIds[(keySpotIds.indexOf(spot) + 1) % keySpotIds.length];
        const drawn = key === 'shed' ? { shed: spot, basement: other } : { shed: other, basement: spot };
        // Con el bidón en la leñera, junto a uno de los lugares de afuera: no tiene que taparlo.
        return { ...newGame(initialSpots), keySpots: drawn };
    }

    for (const spot of keySpotIds) {
        test(`${spot}: cualquiera de las llaves se ve y se apunta sin abrir nada con llave`, () => {
            for (const key of ['shed', 'basement'] as const) {
                for (const basement of [false, true]) {
                    const progress = withKeyAt(spot, key);
                    // Con la compuerta abierta, sus hojas tampoco la tapan.
                    progress.doors = { cabin: spot.startsWith('house'), shed: false, basement };
                    assert.ok(canAim(progress, `${key}-key`, keySpots[spot].position), `${key} no se puede apuntar`);
                }
            }
        });

        test(`recargando en cualquier estado se puede terminar con las llaves desde ${spot}`, () => {
            assertAlwaysEscapable(withKeyAt(spot, 'shed'));
        });
    }

    /** Lo que se puede hacer al reaparecer en el checkpoint, con la puntería y colisión reales. */
    function moves(progress: Progress): Progress[] {
        const walked = walkFrom(progress);
        const { checkpoint, doors, gate, items } = progress;
        // Lo único que cambia qué se ve desde una región: los objetos que quedan y dónde.
        const scene = JSON.stringify([checkpoint, doors, gate.open, items, progress.spots, progress.keySpots]);

        const results: Progress[] = [];
        for (const [id, aim] of aimsFor(progress)) {
            // Apretar E o elegir cualquier objeto de la mochila, sirva o no.
            const outcomes = [
                act(progress, id, progress.code).progress,
                ...(Object.keys(items) as ItemId[]).map((item) => useItem(progress, id, item).progress)
            ].filter((outcome) => outcome !== progress);
            if (!outcomes.length) continue;
            const key = `${scene} ${id}`;
            const reachable = aimed.get(key) ?? canAim(progress, id, aim);
            aimed.set(key, reachable);
            if (reachable) results.push(...outcomes);
        }
        for (const zone of ['gate', 'exit'] as const) {
            const outcome = visitZone(progress, zone);
            if (outcome !== progress && walked.some((spot) => getZone(spot.x, spot.z) === zone)) results.push(outcome);
        }
        return results;
    }

    function assertAlwaysEscapable(start: Progress): void {
        const storage = createStorage();
        const nodes = new Map<string, Node>();
        const queue = [start];
        const seen = new Set([JSON.stringify(start)]);
        for (const progress of queue) {
            saveProgress(storage, progress);
            assert.deepEqual(loaded(storage), progress, 'un estado alcanzable no se puede recargar');
            const next = progress.escaped
                ? []
                : moves(progress).map((outcome) => {
                      const key = JSON.stringify(outcome);
                      if (!seen.has(key)) {
                          seen.add(key);
                          queue.push(outcome);
                      }
                      return key;
                  });
            nodes.set(JSON.stringify(progress), { progress, next });
        }

        // Desde el final hacia atrás: los estados desde los que existe un camino a escapar.
        const canEscape = new Set([...nodes].filter(([, node]) => node.progress.escaped).map(([key]) => key));
        let grew = true;
        while (grew) {
            grew = false;
            for (const [key, node] of nodes) {
                if (!canEscape.has(key) && node.next.some((next) => canEscape.has(next))) {
                    canEscape.add(key);
                    grew = true;
                }
            }
        }

        assert.ok(canEscape.size > 0, 'no se puede terminar la partida');
        const stuck = [...nodes].filter(([key]) => !canEscape.has(key)).map(([, node]) => node.progress);
        assert.deepEqual(stuck.slice(0, 3), [], `${stuck.length} estados sin salida`);
        // El recorrido llegó a todos los objetos: si no, estaría probando menos de lo que dice.
        assert.ok(queue.some((p) => p.escaped && Object.values(p.items).every(Boolean)));
    }

    // Las reglas solo dependen de la zona de cada objeto: los seis repartos, pasando por cada escondite.
    for (const number of spotNumbers) {
        for (const drawn of arrangements({ fuse: number, fuel: number, crank: number })) {
            const name = hidden.map((object) => `${object} en ${drawn[object]}`).join(', ');
            test(`recargando en cualquier estado se puede terminar: ${name}`, () => {
                assertAlwaysEscapable(newGame(drawn));
            });
        }
    }
});
