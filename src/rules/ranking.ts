// La tabla de tiempos de este navegador: el mejor tiempo de cada nombre, separado por dificultad.
import { DIFFICULTIES, type Difficulty } from './draw.ts';
import { isName } from './forest.ts';
import { nameLearned, type Game } from './game.ts';
import { parseNight } from './rng.ts';
import type { Store } from './save.ts';

export const RANKING_KEY = 'km17.ranking';
export const RANKING_BACKUP_KEY = 'km17.ranking.copia';
const VERSION = 1;

export interface Entry {
    name: string;
    difficulty: Difficulty;
    night: string;
    /** Segundos adentro. */
    time: number;
    /** El bosque completó el nombre: figura aparte y sin puesto. */
    stayed: boolean;
}
export interface Table {
    /** Quienes salieron caminando, del más rápido al más lento. */
    out: Entry[];
    /** Quienes se quedaron y todavía no salieron nunca en esta dificultad. */
    stayed: Entry[];
}
export interface Result {
    /** Puesto de la partida recién terminada, desde 1. Null si se quedó o si ya tenía un tiempo mejor. */
    place: number | null;
    /** Mejor tiempo anterior con ese nombre, si había. */
    before: number | null;
}

function isEntry(x: unknown): x is Entry {
    if (!x || typeof x !== 'object') return false;
    const e = x as Record<string, unknown>;
    return (
        isName(e.name) &&
        DIFFICULTIES.includes(e.difficulty as Difficulty) &&
        typeof e.night === 'string' &&
        parseNight(e.night) === e.night &&
        typeof e.time === 'number' &&
        Number.isFinite(e.time) &&
        e.time >= 0 &&
        typeof e.stayed === 'boolean'
    );
}

/** Si la tabla no se entiende, guarda una copia y empieza otra. */
export function loadRanking(store: Store): { entries: Entry[]; damaged: boolean } {
    let text: string | null = null;
    try {
        text = store.getItem(RANKING_KEY);
        if (!text) return { entries: [], damaged: false };
        const raw = JSON.parse(text) as { version?: unknown; entries?: unknown } | null;
        if (raw?.version === VERSION && Array.isArray(raw.entries) && raw.entries.every(isEntry)) {
            return { entries: raw.entries, damaged: false };
        }
    } catch {
        if (!text) return { entries: [], damaged: false };
    }
    try {
        store.setItem(RANKING_BACKUP_KEY, text);
        store.removeItem(RANKING_KEY);
    } catch {
        // Sin lugar para la copia: la original queda hasta que se guarde otro tiempo.
    }
    return { entries: [], damaged: true };
}

export function saveRanking(store: Store, entries: readonly Entry[]): boolean {
    try {
        store.setItem(RANKING_KEY, JSON.stringify({ version: VERSION, entries }));
        return true;
    } catch {
        return false;
    }
}
export function clearRanking(store: Store): void {
    try {
        store.removeItem(RANKING_KEY);
    } catch {
        // Sin guardado no hay nada que borrar.
    }
}

export function tableOf(entries: readonly Entry[], difficulty: Difficulty): Table {
    const mine = entries.filter((e) => e.difficulty === difficulty).sort((a, b) => a.time - b.time);
    return { out: mine.filter((e) => !e.stayed), stayed: mine.filter((e) => e.stayed) };
}

export const entryOf = (g: Game): Entry => ({
    name: g.name,
    difficulty: g.difficulty,
    night: g.night,
    time: g.time,
    stayed: nameLearned(g)
});

/**
 * Suma una partida terminada. Cada nombre ocupa un solo lugar por dificultad: salir caminando borra un «se quedó»,
 * y quedarse no borra un tiempo ya logrado.
 */
export function record(entries: readonly Entry[], e: Entry): { entries: Entry[]; result: Result } {
    const same = (x: Entry) => x.name === e.name && x.difficulty === e.difficulty;
    const old = entries.find(same);
    const before = old && !old.stayed ? old.time : null;
    if (before !== null && (e.stayed || e.time >= before)) return { entries: [...entries], result: { place: null, before } };
    const next = [...entries.filter((x) => !same(x)), e];
    const place = e.stayed ? null : tableOf(next, e.difficulty).out.indexOf(e) + 1;
    return { entries: next, result: { place, before } };
}
