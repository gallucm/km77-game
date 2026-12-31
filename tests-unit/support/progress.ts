// Partidas con el sorteo fijado, para que los tests no dependan del azar.
import { act, createProgress, requiredItems, useItem } from '../../src/progress.ts';
import type { KeySpotId, Progress, SpotId, TargetId } from '../../src/progress.ts';

/** Juega sobre cada objetivo: usa de la mochila lo primero que sirva y, si no hay nada, aprieta E. */
export function apply(progress: Progress, ...targets: TargetId[]): Progress {
    return targets.reduce((current, target) => {
        const item = requiredItems(current, target).find((needed) => current.items[needed]);
        return item ? useItem(current, target, item).progress : act(current, target, current.code).progress;
    }, progress);
}

/** Las posiciones de siempre: también las de las partidas guardadas sin sorteo. */
export const initialSpots: Progress['spots'] = { fuse: 'shed-1', fuel: 'yard-1', crank: 'basement-1' };

/** Las llaves sobre los muebles, como en las partidas guardadas sin su sorteo. */
export const initialKeySpots: Progress['keySpots'] = { shed: 'house-1', basement: 'house-2' };

export const keySpotIds: KeySpotId[] = [
    'house-1',
    'house-2',
    'house-3',
    'house-4',
    'house-5',
    'house-6',
    'outside-1',
    'outside-2'
];

export const zones = ['shed', 'basement', 'yard'] as const;
export const spotNumbers = [1, 2, 3, 4] as const;
export const hidden = ['fuse', 'fuel', 'crank'] as const;

export const newGame = (spots: Progress['spots'] = initialSpots): Progress => ({
    ...createProgress(() => 0),
    spots: { ...spots },
    keySpots: { ...initialKeySpots }
});

/** Las seis formas de repartir los tres objetos en las tres zonas, con un escondite por objeto. */
export function arrangements(numbers: Record<(typeof hidden)[number], 1 | 2 | 3 | 4>): Progress['spots'][] {
    return zones.flatMap((fuse) =>
        zones
            .filter((fuel) => fuel !== fuse)
            .map((fuel) => {
                const crank = zones.find((zone) => zone !== fuse && zone !== fuel)!;
                const at = (zone: (typeof zones)[number], number: number) => `${zone}-${number}` as SpotId;
                return { fuse: at(fuse, numbers.fuse), fuel: at(fuel, numbers.fuel), crank: at(crank, numbers.crank) };
            })
    );
}
