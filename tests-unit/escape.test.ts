import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Vec3 } from 'playcanvas';

import { CAMERA_HEIGHT, checkpoints, getZone } from '../src/levels/floor.ts';
import { act, createProgress, loadProgress, saveProgress, visitZone } from '../src/progress.ts';
import type { Progress, TargetId } from '../src/progress.ts';

import { createLevel } from './support/level.ts';
import { createStorage } from './support/storage.ts';
import { walkable } from './support/walk.ts';
import type { Spot } from './support/walk.ts';

// Dónde apuntar para cada acción: el volumen de interacción de cada objeto.
const aims: Partial<Record<TargetId, [number, number, number]>> = {
    'cabin-door': [0, 1.2, -5.75],
    'shed-door': [9, 1.2, -4.9],
    'basement-door': [0, 0.05, -10.975],
    'shed-key': [-2.5, 1.4, -12],
    'basement-key': [2.5, 1.4, -12],
    fuse: [7.45, 1.35, -7.8],
    fuel: [12.75, 1.0, -4.5],
    generator: [10.5, 0.72, -8.5],
    crank: [0, -1.29, -19.4],
    'gate-panel': [2.65, 1.55, 7.56],
    'gate-crank': [-2.65, 1.55, 7.56]
};

interface Node {
    progress: Progress;
    next: string[];
}

test('recargando en cualquier estado alcanzable se puede terminar la partida', async () => {
    const { level, camera } = await createLevel();
    const regions = new Map<string, Spot[]>();
    const storage = createStorage();

    /** Lo que se puede hacer al reaparecer en el checkpoint, con la puntería y colisión reales. */
    function moves(progress: Progress): Progress[] {
        level.setProgress(progress);
        level.settle();
        // main.ts carga así: estado primero y después el checkpoint.
        const { checkpoint, doors, gate } = progress;
        const start = checkpoints[checkpoint];
        const region = `${checkpoint} ${doors.cabin} ${doors.shed} ${doors.basement} ${gate.open}`;
        const spots = regions.get(region) ?? walkable(level, start);
        regions.set(region, spots);

        const results: Progress[] = [];
        for (const [id, aim] of Object.entries(aims) as [TargetId, [number, number, number]][]) {
            const outcome = act(progress, id, '2471').progress;
            if (outcome === progress) continue;
            const point = new Vec3(...aim);
            const reachable = spots.some((spot) => {
                if (Math.hypot(spot.x - point.x, spot.z - point.z) > 2.6) return false;
                camera.setPosition(spot.x, spot.feet + CAMERA_HEIGHT, spot.z);
                camera.lookAt(point);
                return level.getTarget(camera) === id;
            });
            if (reachable) results.push(outcome);
        }
        for (const zone of ['gate', 'exit'] as const) {
            const outcome = visitZone(progress, zone);
            if (outcome !== progress && spots.some((spot) => getZone(spot.x, spot.z) === zone)) results.push(outcome);
        }
        return results;
    }

    const nodes = new Map<string, Node>();
    const queue = [createProgress()];
    const seen = new Set([JSON.stringify(queue[0])]);
    for (const progress of queue) {
        saveProgress(storage, progress);
        assert.deepEqual(loadProgress(storage), progress, 'un estado alcanzable no se puede recargar');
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
});
