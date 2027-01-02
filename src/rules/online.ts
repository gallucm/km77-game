// Lo que viaja entre el juego y el ranking online. Lo usan los dos lados, así validan lo mismo.
import { DIFFICULTIES, type Difficulty } from './draw.ts';
import { isName, NOBODY } from './forest.ts';
import { nameLearned, type Game } from './game.ts';
import { parseNight } from './rng.ts';

/** Ni corriendo con la clave sabida se baja de acá: hay que pasar por el sótano, el cobertizo y el portón. */
export const MIN_TIME = 45;
export const MAX_TIME = 24 * 60 * 60;
/** Puestos que se muestran. */
export const SHOWN = 50;

export interface Posted {
    /** Código al azar de este navegador. No se muestra: separa a dos personas con el mismo nombre. */
    player: string;
    name: string;
    difficulty: Difficulty;
    night: string;
    /** Segundos, con centésimas. */
    time: number;
}
export type Row = Pick<Posted, 'name' | 'night' | 'time'>;
export interface Placed {
    /** Puesto del mejor tiempo de esa persona, o null si no entró en la tabla. */
    place: number | null;
    /** Su mejor tiempo publicado, o null si no entró. */
    best: number | null;
}

const isPlayer = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x);
const isNight = (x: unknown): x is string => typeof x === 'string' && parseNight(x) === x;
const isTime = (x: unknown): x is number => typeof x === 'number' && x >= MIN_TIME && x <= MAX_TIME;
export const isDifficulty = (x: unknown): x is Difficulty => DIFFICULTIES.includes(x as Difficulty);

export const roundTime = (s: number) => Math.round(s * 100) / 100;

/** Una partida terminada. */
export interface Entry {
    name: string;
    difficulty: Difficulty;
    night: string;
    /** Segundos adentro. */
    time: number;
    /** El bosque completó el nombre. */
    stayed: boolean;
}
export const entryOf = (g: Game): Entry => ({
    name: g.name,
    difficulty: g.difficulty,
    night: g.night,
    time: g.time,
    stayed: nameLearned(g)
});

/** Solo se publica a quien salió caminando y dijo su nombre. */
export const publishable = (e: Entry) => !e.stayed && e.name !== NOBODY && isTime(e.time);

/** Valida campo por campo y descarta lo que sobre. */
export function readPosted(x: unknown): Posted | null {
    if (!x || typeof x !== 'object') return null;
    const { player, name, difficulty, night, time } = x as Record<string, unknown>;
    if (!isPlayer(player) || !isName(name) || name === NOBODY || !isDifficulty(difficulty) || !isNight(night) || !isTime(time)) return null;
    return { player, name, difficulty, night, time: roundTime(time) };
}
export function isRow(x: unknown): x is Row {
    if (!x || typeof x !== 'object') return false;
    const r = x as Record<string, unknown>;
    return isName(r.name) && isNight(r.night) && isTime(r.time);
}
