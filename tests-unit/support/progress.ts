// Partidas con el sorteo fijado, para que los tests no dependan del azar.
import { createProgress } from '../../src/progress.ts';
import type { Progress, SpotId } from '../../src/progress.ts';

/** Las posiciones de siempre: también las de las partidas guardadas sin sorteo. */
export const initialSpots: Progress['spots'] = { fuse: 'shed-1', fuel: 'yard-1', crank: 'basement-1' };

export const zones = ['shed', 'basement', 'yard'] as const;
export const spotNumbers = [1, 2, 3, 4] as const;
export const hidden = ['fuse', 'fuel', 'crank'] as const;

export const newGame = (spots: Progress['spots'] = initialSpots): Progress => ({
    ...createProgress(() => 0),
    spots: { ...spots }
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
