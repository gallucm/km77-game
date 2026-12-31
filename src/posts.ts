// Las cuatro postas: el apodo que les puso el guardia y el símbolo que las une en placas, papeles y anotador.
import type { PlateId } from './progress';

export interface Post {
    plate: PlateId;
    alias: string;
    symbol: string;
    /** Trazado del símbolo en un cuadro de SYMBOL_SIZE, con relleno «evenodd». */
    path: string;
}

export const SYMBOL_SIZE = 24;

/** Mezcladas a propósito: este orden se ve en la hoja suelta y no es la respuesta. */
export const posts: readonly Post[] = [
    {
        plate: 'well-plate',
        alias: 'Agua',
        symbol: 'una gota',
        path: 'M12 1.5C16 7.5 19 11 19 15a7 7 0 0 1-14 0C5 11 8 7.5 12 1.5z'
    },
    {
        plate: 'shed-plate',
        alias: 'Máquina',
        symbol: 'un engranaje',
        path: 'M10.2 4.6L10.3 1.3L13.7 1.3L13.8 4.6L15.9 5.5L18.3 3.2L20.8 5.7L18.5 8.1L19.4 10.2L22.7 10.3L22.7 13.7L19.4 13.8L18.5 15.9L20.8 18.3L18.3 20.8L15.9 18.5L13.8 19.4L13.7 22.7L10.3 22.7L10.2 19.4L8.1 18.5L5.7 20.8L3.2 18.3L5.5 15.9L4.6 13.8L1.3 13.7L1.3 10.3L4.6 10.2L5.5 8.1L3.2 5.7L5.7 3.2L8.1 5.5zM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 0 0 0-7.2z'
    },
    {
        plate: 'entry-plate',
        alias: 'Entrada',
        symbol: 'un portón',
        path: 'M2 3h3v18H2zM19 3h3v18h-3zM5 7h14v2.2H5zM5 16.8h14V19H5zM7.6 9.2h1.8v7.6H7.6zM11.1 9.2h1.8v7.6h-1.8zM14.6 9.2h1.8v7.6h-1.8z'
    },
    {
        plate: 'cabin-plate',
        alias: 'Luz',
        symbol: 'un farol',
        path: 'M10 1h4v2h-4zM5.5 7.5L9 3h6l3.5 4.5zM6.5 8.5h11v11h-11zM8.7 10.5v7h6.6v-7zM12 11c1.6 2 2 2.7 2 3.7a2 2 0 0 1-4 0c0-1 .4-1.7 2-3.7zM5 20.5h14V23H5z'
    }
];

export function postOf(plate: PlateId): Post {
    return posts.find((post) => post.plate === plate)!;
}
