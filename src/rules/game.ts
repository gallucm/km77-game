// Las reglas de la partida. No conoce la imagen, el sonido ni la interfaz.
import { areaOf, CELLS, codeOf, drawNight, type CellId, type Difficulty, type Draw, type HiddenId, type ItemId } from './draw.ts';
import { lettersKnown, listen, mistakeCost, NOBODY } from './forest.ts';
import type { PostId } from './round.ts';
import * as T from './texts.ts';
import { CELL_LIGHT, FIRST_LIGHT, FULL_LIGHT } from './torch.ts';

export type PlateId = `placa-${PostId}`;
export type PaperId = 'croquis' | 'hoja' | 'registro';
export type DocId = PlateId | PaperId | 'lamina' | 'cartel';
export type DoorId = 'cabana' | 'cobertizo' | 'sotano';
export type TargetId = DocId | ItemId | CellId | 'panel' | 'seguro' | 'generador' | 'puerta-cabana' | 'puerta-cobertizo' | 'puerta-sotano';
export type CheckpointId = 'porton' | 'cabana' | 'cobertizo' | 'sotano' | 'patio';
export type EventId = 'auto' | 'regreso' | 'apagon' | 'estallido';
export type LampId = string;

export const PLATES: readonly PlateId[] = ['placa-entrada', 'placa-luz', 'placa-maquina', 'placa-agua'];
export const PAPERS: readonly PaperId[] = ['croquis', 'hoja', 'registro'];
export const plateOf = (post: PostId): PlateId => `placa-${post}`;
/** Segundos que el panel queda apagado después del error número `nth`: 4, 8, 12… hasta 20. */
export const panelRest = (nth: number) => Math.min(20, 4 * nth);
/** Segundos sin avances hasta que titila un farol: mientras falta encontrar algo, y cuando solo queda pensar la clave. */
export const HELP_AFTER = { buscar: 180, pensar: 300 };

export interface Game {
    night: string;
    difficulty: Difficulty;
    /** Cómo se llama quien juega. Lo escribe el bosque. */
    name: string;
    /** Cuánto sabe el bosque de ese nombre, de 0 a 1. */
    known: number;
    /** Claves equivocadas en esta partida. */
    mistakes: number;
    draw: Draw;
    taken: ItemId[];
    used: ItemId[];
    doors: DoorId[];
    fuse: boolean;
    fuel: boolean;
    power: boolean;
    crank: boolean;
    lockFree: boolean;
    codeOk: boolean;
    escaped: boolean;
    /** El bosque completó el nombre en locura: la partida terminó mal. */
    caught: boolean;
    /** Segundos de luz que le quedan a la linterna. Solo cuenta en locura. */
    battery: number;
    /** Pilas que ya se levantaron. */
    cells: CellId[];
    /** Todo lo que ya se leyó o examinó. */
    seen: TargetId[];
    events: EventId[];
    /** Faroles del camino que ya se apagaron. */
    lampsOut: LampId[];
    notepad: PostId[];
    /** Hora de salida de la partida anterior, si hubo. */
    lastExit: string | null;
    /** Nombre que el bosque aprendió en la partida anterior, si lo completó. */
    lastName: string | null;
    time: number;
    lastAdvance: number;
    panelRest: number;
    checkpoint: CheckpointId;
}

export type Effect =
    | 'puerta'
    | 'candado'
    | 'compuerta'
    | 'recoger'
    | 'fusible'
    | 'nafta'
    | 'arranque'
    | 'no-arranca'
    | 'colocar-manivela'
    | 'girar-manivela'
    | 'traba'
    | 'codigo-bien'
    | 'codigo-mal'
    | 'apagon'
    | 'papel';

export interface Outcome {
    text?: string;
    effect?: Effect;
    /** Abrir este papel o placa. */
    read?: DocId;
    /** Abrir el panel del portón. */
    panel?: true;
    /** Abrir la mochila para elegir qué probar acá. */
    choose?: TargetId;
    /** Esta acción abrió el portón. */
    opened?: true;
    /** La partida cambió y hay que guardarla. */
    changed?: true;
}

export interface Who {
    name?: string;
    difficulty?: Difficulty;
    lastName?: string | null;
}
export function newGame(night: string, lastExit: string | null = null, who: Who = {}): Game {
    const { name = NOBODY, difficulty = 'media', lastName = null } = who;
    const draw = drawNight(night, difficulty);
    return {
        night,
        difficulty,
        name,
        known: 0,
        mistakes: 0,
        draw,
        taken: [],
        used: [],
        doors: [],
        fuse: false,
        fuel: false,
        power: false,
        crank: false,
        lockFree: false,
        codeOk: false,
        escaped: false,
        caught: false,
        battery: FIRST_LIGHT,
        cells: [],
        seen: [],
        events: [],
        lampsOut: [],
        notepad: [...draw.mixed],
        lastExit,
        lastName,
        time: 0,
        lastAdvance: 0,
        panelRest: 0,
        checkpoint: 'porton'
    };
}

export const gateOpen = (g: Game) => g.power && g.lockFree && g.codeOk;
/** Letras del nombre que ya están en los vidrios. */
export const letters = (g: Game) => lettersKnown(g.name, g.known);
/** El bosque lo sabe entero: cruzar el portón lleva al otro final. */
export const nameLearned = (g: Game) => letters(g) === g.name.length;
/** En locura se puede perder, la linterna se gasta y se llega golpeado. */
export const mad = (g: Game) => g.difficulty === 'locura';
/** Ya terminó, bien o mal. */
export const over = (g: Game) => g.escaped || g.caught;
export const isCell = (id: TargetId): id is CellId => (CELLS as readonly string[]).includes(id);
export const bag = (g: Game) => g.taken.filter((i) => !g.used.includes(i));
export const hasSeen = (g: Game, id: TargetId) => g.seen.includes(id);

/** Hora del juego: 23:47 más lo que lleva la partida. */
export function clock(seconds: number): string {
    const m = (23 * 60 + 47 + Math.floor(Math.max(0, seconds) / 60)) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function advance(g: Game, checkpoint?: CheckpointId): void {
    g.lastAdvance = g.time;
    if (checkpoint) g.checkpoint = checkpoint;
}

/** Marca algo como visto. Devuelve si era la primera vez. */
export function see(g: Game, id: TargetId): boolean {
    if (hasSeen(g, id)) return false;
    g.seen.push(id);
    advance(g);
    return true;
}

export function once(g: Game, id: EventId): boolean {
    if (g.events.includes(id)) return false;
    g.events.push(id);
    return true;
}

export function lampOut(g: Game, id: LampId): boolean {
    // Lo que ya estalló no se apaga.
    if (!g.power || g.lampsOut.includes(id) || g.events.includes('estallido')) return false;
    g.lampsOut.push(id);
    return true;
}

const KEY_DOOR = { 'llave-cobertizo': 'cobertizo', 'llave-sotano': 'sotano' } as const;

/** ¿Está a la vista y del lado de acá de una puerta cerrada? */
export function reachable(g: Game, id: TargetId): boolean {
    if (isCell(id)) return g.draw.cells.includes(id) && !g.cells.includes(id);
    const inCabin = g.doors.includes('cabana');
    const inShed = g.doors.includes('cobertizo');
    const inBasement = g.doors.includes('sotano');
    switch (id) {
        case 'croquis':
        case 'registro':
        case 'lamina':
        case 'puerta-sotano':
            return inCabin;
        case 'generador':
            return inShed;
        case 'llave-cobertizo':
        case 'llave-sotano':
            return !g.taken.includes(id) && (g.draw.keys[id].startsWith('afuera') || inCabin);
        case 'fusible':
        case 'bidon':
        case 'manivela': {
            if (g.taken.includes(id)) return false;
            const area = areaOf(g.draw.hidden[id]);
            return area === 'patio' || (area === 'cobertizo' ? inShed : inBasement);
        }
        default:
            return true;
    }
}

function openDoor(g: Game, door: DoorId): Outcome {
    if (g.doors.includes(door)) return {};
    if (door === 'sotano' && !g.doors.includes('cabana')) return {};
    g.doors.push(door);
    advance(g, door);
    const effect = door === 'cabana' ? 'puerta' : door === 'cobertizo' ? 'candado' : 'compuerta';
    return { effect, changed: true };
}

function locked(g: Game, target: TargetId, text: string): Outcome {
    const first = see(g, target);
    const out: Outcome = bag(g).length ? { text, choose: target } : { text };
    if (first) out.changed = true;
    return out;
}

function openedNow(g: Game, out: Outcome): Outcome {
    if (gateOpen(g)) out.opened = true;
    return out;
}

/** Apretar E sobre algo. */
export function interact(g: Game, id: TargetId): Outcome {
    if (over(g) || !reachable(g, id)) return {};
    if (isCell(id)) {
        g.cells.push(id);
        g.battery = Math.min(FULL_LIGHT, g.battery + CELL_LIGHT);
        return { text: T.CELL_TAKEN, effect: 'recoger', changed: true };
    }
    if (id.startsWith('placa-') || id === 'croquis' || id === 'hoja' || id === 'registro') {
        const doc = id as DocId;
        const first = see(g, doc);
        if (first && (id === 'croquis' || id === 'registro')) g.checkpoint = 'cabana';
        return first ? { read: doc, effect: 'papel', changed: true } : { read: doc, effect: 'papel' };
    }
    switch (id) {
        case 'lamina':
        case 'cartel':
            return { read: id, effect: 'papel' };
        case 'puerta-cabana':
            return openDoor(g, 'cabana');
        case 'puerta-cobertizo':
            return g.doors.includes('cobertizo') ? {} : locked(g, id, T.SHED_LOCKED);
        case 'puerta-sotano':
            return g.doors.includes('sotano') ? {} : locked(g, id, T.HATCH_LOCKED);
        case 'llave-cobertizo':
        case 'llave-sotano':
        case 'fusible':
        case 'bidon':
        case 'manivela':
            return take(g, id);
        case 'generador':
            return startGenerator(g);
        case 'seguro':
            return useLock(g);
        case 'panel': {
            const first = see(g, id);
            return first ? { panel: true, changed: true } : { panel: true };
        }
    }
    return {};
}

function take(g: Game, id: ItemId): Outcome {
    g.taken.push(id);
    const inHouse = id in KEY_DOOR && !g.draw.keys[id as keyof typeof KEY_DOOR].startsWith('afuera');
    const area = id in KEY_DOOR ? 'patio' : areaOf(g.draw.hidden[id as HiddenId]);
    advance(g, inHouse ? 'cabana' : area);
    return { text: T.taken(id), effect: 'recoger', changed: true };
}

function startGenerator(g: Game): Outcome {
    if (g.power) return { text: T.GENERATOR_ON };
    if (g.fuse && g.fuel) {
        g.power = true;
        g.seen.includes('generador') || g.seen.push('generador');
        advance(g, 'cobertizo');
        return openedNow(g, { text: g.events.includes('apagon') ? T.POWER_BACK : T.POWER_ON, effect: 'arranque', changed: true });
    }
    const text = !g.fuse && !g.fuel ? T.NO_START_BOTH : g.fuse ? T.NO_START_FUEL : T.NO_START_FUSE;
    return { ...locked(g, 'generador', text), effect: 'no-arranca' };
}

function useLock(g: Game): Outcome {
    if (g.lockFree) return { text: T.LOCK_DONE };
    if (!g.crank) return locked(g, 'seguro', T.LOCK_STUCK);
    g.lockFree = true;
    advance(g, 'porton');
    return openedNow(g, { text: T.LOCK_FREED, effect: 'girar-manivela', changed: true });
}

/** Probar un objeto de la mochila en un lugar. Equivocarse no tiene castigo. */
export function useItem(g: Game, item: ItemId, target: TargetId): Outcome {
    if (over(g) || !bag(g).includes(item) || !reachable(g, target)) return {};
    const spend = (out: Outcome, at?: CheckpointId): Outcome => {
        g.used.push(item);
        advance(g, at);
        return { ...out, changed: true };
    };
    if (item === 'llave-cobertizo' && target === 'puerta-cobertizo') {
        return spend({ ...openDoor(g, 'cobertizo'), text: T.SHED_OPEN });
    }
    if (item === 'llave-sotano' && target === 'puerta-sotano') {
        return spend({ ...openDoor(g, 'sotano'), text: T.HATCH_OPEN });
    }
    if (item === 'fusible' && target === 'generador') {
        g.fuse = true;
        return spend({ text: T.FUSE_IN, effect: 'fusible' }, 'cobertizo');
    }
    if (item === 'bidon' && target === 'generador') {
        g.fuel = true;
        return spend({ text: T.FUEL_IN, effect: 'nafta' }, 'cobertizo');
    }
    if (item === 'manivela' && target === 'seguro') {
        g.crank = true;
        return spend({ text: T.CRANK_IN, effect: 'colocar-manivela' }, 'porton');
    }
    return { text: T.WRONG_ITEM };
}

export type PanelState = 'sin-energia' | 'descanso' | 'pide' | 'aceptado' | 'abierto';
export function panelState(g: Game): PanelState {
    if (!g.power) return 'sin-energia';
    if (gateOpen(g)) return 'abierto';
    if (g.codeOk) return 'aceptado';
    return g.panelRest > 0 ? 'descanso' : 'pide';
}

export function tryCode(g: Game, code: string): Outcome {
    if (over(g) || panelState(g) !== 'pide' || !/^\d{4}$/.test(code)) return {};
    if (code !== codeOf(g.draw)) {
        g.mistakes++;
        g.known = Math.min(1, g.known + mistakeCost(g.difficulty, g.mistakes));
        if (mad(g) && nameLearned(g)) g.caught = true;
        if (g.difficulty !== 'media') {
            // El error ahoga el generador: hay que volver a arrancarlo.
            g.power = false;
            once(g, 'apagon');
            return { text: T.CODE_BAD_STALL, effect: 'apagon', changed: true };
        }
        g.panelRest = panelRest(g.mistakes);
        return { text: T.CODE_BAD, effect: 'codigo-mal', changed: true };
    }
    g.codeOk = true;
    advance(g, 'porton');
    const text = g.lockFree ? T.GATE_OPENS : T.CODE_OK_LOCKED;
    return openedNow(g, { text, effect: 'codigo-bien', changed: true });
}

export function swapNotes(g: Game, i: number, j: number): void {
    const n = g.notepad;
    if (n[i] && n[j]) [n[i], n[j]] = [n[j], n[i]];
}

/** El anotador aparece con la primera pista de la clave. */
export const notepadReady = (g: Game) =>
    g.seen.some((id) => id.startsWith('placa-') || id === 'panel' || id === 'hoja' || id === 'registro' || id === 'croquis');

export function tick(g: Game, dt: number): void {
    if (over(g)) return;
    g.time += dt;
    // Con el portón abierto ya no aprende más.
    if (!gateOpen(g)) g.known = listen(g.known, dt, g.difficulty);
    if (mad(g) && nameLearned(g)) g.caught = true;
    g.panelRest = Math.max(0, g.panelRest - dt);
}

export function cross(g: Game): boolean {
    if (!gateOpen(g) || over(g)) return false;
    g.escaped = true;
    return true;
}

export interface Hurdle {
    text: string;
    done: boolean;
}
/** El objetivo suma cada traba recién cuando se la examina. */
export function objective(g: Game): { text: string; hurdles: Hurdle[] } {
    if (gateOpen(g)) return { text: T.GOAL_CROSS, hurdles: [] };
    const hurdles: Hurdle[] = [];
    if (hasSeen(g, 'panel') || g.power) {
        hurdles.push({ text: g.power ? 'con corriente' : 'sin corriente', done: g.power });
    }
    if (hasSeen(g, 'seguro') || g.crank) {
        hurdles.push({ text: g.lockFree ? 'seguro liberado' : 'seguro puesto', done: g.lockFree });
    }
    if (hasSeen(g, 'panel')) {
        hurdles.push({ text: g.codeOk ? 'clave aceptada' : 'falta la clave', done: g.codeOk });
    }
    return { text: T.GOAL_OPEN, hurdles };
}

/**
 * Qué falta ahora mismo, para el farol que titila. Nunca se le dice a quien juega:
 * el mundo lo usa solo para elegir un farol cercano.
 */
export function nextNeed(g: Game): TargetId | null {
    if (over(g) || gateOpen(g)) return null;
    const need: TargetId[] = [];
    if (!hasSeen(g, 'panel')) need.push('panel');
    if (!g.doors.includes('cabana')) need.push('puerta-cabana');
    for (const key of ['llave-cobertizo', 'llave-sotano'] as const) {
        if (!g.taken.includes(key)) need.push(key);
        else if (!g.used.includes(key)) need.push(`puerta-${KEY_DOOR[key]}`);
    }
    for (const id of ['fusible', 'bidon', 'manivela'] as const) {
        if (!g.taken.includes(id)) need.push(id);
    }
    if (!g.lockFree) need.push('seguro');
    if (!g.power) need.push('generador');
    if (!g.codeOk) {
        for (const id of [...PLATES, ...PAPERS]) if (!hasSeen(g, id)) need.push(id);
        need.push('panel');
    }
    return need.find((id) => reachable(g, id)) ?? null;
}

/** Lo que tiene que señalar el farol, o null si todavía no hace falta ayuda. Ayuda solo en media. */
export function helpNeed(g: Game): TargetId | null {
    if (g.difficulty !== 'media') return null;
    const idle = g.time - g.lastAdvance;
    if (idle <= HELP_AFTER.buscar) return null;
    const need = nextNeed(g);
    // Con todo leído, `panel` quiere decir que solo falta deducir: se da más tiempo.
    const thinking = need === 'panel' && hasSeen(g, 'panel');
    return thinking && idle <= HELP_AFTER.pensar ? null : need;
}
