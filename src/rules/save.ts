// Guardado local. Nunca pisa en silencio una partida que no entiende.
import { CELLS, DIFFICULTIES, ITEMS, drawNight, type Difficulty } from './draw.ts';
import { isName } from './forest.ts';
import { newGame, type Game } from './game.ts';
import { parseNight } from './rng.ts';
import { POSTS } from './round.ts';

export const SAVE_KEY = 'km17.partida';
export const BACKUP_KEY = 'km17.partida.copia';
export const LAST_KEY = 'km17.ultima-salida';
/** Nombre que el bosque aprendió, si la última partida terminó así. */
export const LAST_NAME_KEY = 'km17.ultimo-nombre';
export const SAVE_VERSION = 1;

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type Loaded =
    { kind: 'vacia' } | { kind: 'ok'; game: Game } | { kind: 'ilegible'; reason: 'danada' | 'mas-nueva'; backedUp: boolean };

const BOOLS = ['fuse', 'fuel', 'power', 'crank', 'lockFree', 'codeOk', 'escaped'] as const;
const LISTS = ['taken', 'used', 'doors', 'seen', 'events', 'lampsOut', 'notepad'] as const;
const DOORS = ['cabana', 'cobertizo', 'sotano'];
const CHECKPOINTS = ['porton', 'cabana', 'cobertizo', 'sotano', 'patio'];

export function serialize(g: Game): string {
    const { draw: _draw, ...rest } = g;
    return JSON.stringify({ version: SAVE_VERSION, game: rest });
}

/** Valida campo por campo y revisa que el estado sea posible. */
export function parse(text: string): Game | 'danada' | 'mas-nueva' {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return 'danada';
    }
    if (!raw || typeof raw !== 'object') return 'danada';
    const { version, game } = raw as { version?: unknown; game?: Record<string, unknown> };
    if (typeof version === 'number' && version > SAVE_VERSION) return 'mas-nueva';
    if (version !== SAVE_VERSION || !game || typeof game !== 'object') return 'danada';
    const night = typeof game.night === 'string' ? parseNight(game.night) : null;
    if (!night) return 'danada';
    if (BOOLS.some((k) => typeof game[k] !== 'boolean')) return 'danada';
    // Las partidas de antes de estas reglas no traen nombre ni dificultad: siguen en media.
    if (game.difficulty !== undefined && !DIFFICULTIES.includes(game.difficulty as Difficulty)) return 'danada';
    const difficulty = (game.difficulty as Difficulty | undefined) ?? 'media';
    if (game.name !== undefined && !isName(game.name)) return 'danada';
    if (game.lastName !== undefined && game.lastName !== null && !isName(game.lastName)) return 'danada';
    if (game.known !== undefined && !(typeof game.known === 'number' && game.known >= 0 && game.known <= 1)) return 'danada';
    if (game.mistakes !== undefined && !(Number.isInteger(game.mistakes) && (game.mistakes as number) >= 0)) return 'danada';
    // Lo de locura tampoco está en las partidas viejas.
    const { caught = false, battery = 0, cells = [] } = game;
    if (typeof caught !== 'boolean' || typeof battery !== 'number' || !Number.isFinite(battery) || battery < 0) return 'danada';
    if (!Array.isArray(cells) || new Set(cells).size !== cells.length || cells.some((c) => !CELLS.includes(c))) return 'danada';
    for (const k of LISTS) {
        const list = game[k];
        if (!Array.isArray(list) || list.some((x) => typeof x !== 'string')) return 'danada';
        if (new Set(list).size !== list.length) return 'danada';
    }
    for (const k of ['time', 'lastAdvance', 'panelRest']) {
        const n = game[k];
        if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return 'danada';
    }
    if (game.lastExit !== null && !/^\d\d:\d\d$/.test(String(game.lastExit))) return 'danada';
    if (!CHECKPOINTS.includes(game.checkpoint as string)) return 'danada';
    const g = { ...newGame(night), ...game, night, difficulty, draw: drawNight(night, difficulty) } as Game;
    const inList = (list: readonly string[], allowed: readonly string[]) => list.every((x) => allowed.includes(x));
    const has = (item: string) => (g.used as string[]).includes(item);
    const possible =
        inList(g.taken, ITEMS) &&
        inList(g.cells, g.draw.cells) &&
        (!g.caught || (difficulty === 'locura' && !g.escaped)) &&
        inList(g.used, g.taken) &&
        inList(g.doors, DOORS) &&
        g.notepad.length === 4 &&
        inList(g.notepad, POSTS) &&
        has('fusible') === g.fuse &&
        has('bidon') === g.fuel &&
        has('manivela') === g.crank &&
        has('llave-cobertizo') === g.doors.includes('cobertizo') &&
        has('llave-sotano') === g.doors.includes('sotano') &&
        (!g.power || (g.fuse && g.fuel)) &&
        (!g.lockFree || g.crank) &&
        (!g.codeOk || g.power) &&
        (!g.escaped || (g.power && g.lockFree && g.codeOk));
    return possible ? g : 'danada';
}

export function load(store: Store): Loaded {
    let text: string | null;
    try {
        text = store.getItem(SAVE_KEY);
    } catch {
        return { kind: 'vacia' };
    }
    if (!text) return { kind: 'vacia' };
    const game = parse(text);
    if (typeof game !== 'string') return { kind: 'ok', game };
    let backedUp = false;
    try {
        store.setItem(BACKUP_KEY, text);
        backedUp = store.getItem(BACKUP_KEY) === text;
        if (backedUp) store.removeItem(SAVE_KEY);
    } catch {
        // Sin lugar para la copia: la partida original queda donde estaba.
    }
    return { kind: 'ilegible', reason: game, backedUp };
}

/** Devuelve false si el navegador no dejó guardar. */
export function save(store: Store, g: Game): boolean {
    try {
        store.setItem(SAVE_KEY, serialize(g));
        return true;
    } catch {
        return false;
    }
}
export function clear(store: Store): void {
    try {
        store.removeItem(SAVE_KEY);
    } catch {
        // No hay nada que borrar.
    }
}
export function lastExit(store: Store): string | null {
    try {
        const text = store.getItem(LAST_KEY);
        return text && /^\d\d:\d\d$/.test(text) ? text : null;
    } catch {
        return null;
    }
}
/** El nombre que quedó en el registro la última vez, o null si se salió caminando. */
export function lastName(store: Store): string | null {
    try {
        const text = store.getItem(LAST_NAME_KEY);
        return isName(text) ? text : null;
    } catch {
        return null;
    }
}
export function rememberExit(store: Store, time: string, learned: string | null = null): void {
    try {
        store.setItem(LAST_KEY, time);
        if (learned) store.setItem(LAST_NAME_KEY, learned);
        else store.removeItem(LAST_NAME_KEY);
    } catch {
        // El registro no se va a acordar; la partida termina igual.
    }
}
