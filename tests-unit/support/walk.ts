// Recorre con la colisión real todo lo que se puede caminar desde un punto.
import type { LevelHandle } from '../../src/levels/index.ts';

export const CELL = 0.15;

export interface Spot {
    x: number;
    z: number;
    feet: number;
}

export function walkable(level: LevelHandle, start: Spot): Spot[] {
    const spots: Spot[] = [start];
    // Sobre la rampa hay dos niveles en el mismo (x, z): la altura forma parte de la celda.
    const key = (column: number, row: number, feet: number) => `${column},${row},${Math.round(feet * 4)}`;
    const cells: [column: number, row: number][] = [[0, 0]];
    const seen = new Set([key(0, 0, start.feet)]);
    for (let index = 0; index < spots.length; index += 1) {
        const from = spots[index];
        const [column, row] = cells[index];
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const x = start.x + (column + dx) * CELL;
            const z = start.z + (row + dz) * CELL;
            if (!level.canWalkAt(x, z, from.feet)) continue;
            const feet = level.floorHeight(x, z, from.feet);
            const id = key(column + dx, row + dz, feet);
            if (seen.has(id)) continue;
            seen.add(id);
            cells.push([column + dx, row + dz]);
            spots.push({ x, z, feet });
        }
    }
    return spots;
}
