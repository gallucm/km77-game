// Ranking online visto desde el juego. Si falla, la partida sigue igual.
import type { Difficulty } from './rules/draw.ts';
import { isRow, publishable, readPosted, roundTime, type Board, type Placed, type Entry, type Posted, type Row } from './rules/online.ts';
import type { Store } from './rules/save.ts';

const URL_API = '/api/ranking';
export const PLAYER_KEY = 'km77.jugador';
export const PENDING_KEY = 'km77.por-publicar';
/** Lo último que se publicó en cada dificultad, para resaltarlo en la tabla. */
export const OWN_KEY = 'km77.publicado';
const MAX_PENDING = 10;
const WAIT = 8000;

export type Sent =
    | ({ kind: 'publicado' } & Placed)
    /** Queda anotado y se manda la próxima vez que se abra el juego. */
    | { kind: 'pendiente' }
    | { kind: 'rechazado' };

function player(store: Store): string {
    const old = store.getItem(PLAYER_KEY);
    if (old && /^[0-9a-f]{32}$/.test(old)) return old;
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    store.setItem(PLAYER_KEY, id);
    return id;
}
function pending(store: Store): Posted[] {
    try {
        const raw = JSON.parse(store.getItem(PENDING_KEY) ?? '[]') as unknown;
        return Array.isArray(raw) ? raw.map(readPosted).filter((p) => p !== null) : [];
    } catch {
        return [];
    }
}
function keep(store: Store, list: Posted[]) {
    try {
        if (list.length) store.setItem(PENDING_KEY, JSON.stringify(list.slice(-MAX_PENDING)));
        else store.removeItem(PENDING_KEY);
    } catch {
        // Sin guardado no hay reintento: el tiempo se pierde.
    }
}
const same = (a: Posted, b: Posted) =>
    a.name === b.name && a.difficulty === b.difficulty && a.night === b.night && a.time === b.time && a.lost === b.lost;
const ownKey = (d: Difficulty, lost = false) => `${OWN_KEY}.${d}${lost ? '.derrota' : ''}`;

async function post(p: Posted): Promise<Sent> {
    try {
        const res = await fetch(URL_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(p),
            signal: AbortSignal.timeout(WAIT)
        });
        // 400: los datos no sirven y no van a servir después. Lo demás puede ser pasajero.
        if (res.status === 400) return { kind: 'rechazado' };
        if (!res.ok) return { kind: 'pendiente' };
        const { place, best } = (await res.json()) as Partial<Placed>;
        return { kind: 'publicado', place: typeof place === 'number' ? place : null, best: typeof best === 'number' ? best : null };
    } catch {
        return { kind: 'pendiente' };
    }
}

/** Anota antes de mandar, por si se cierra el juego en el medio. Null si esa partida no se publica. */
export async function send(store: Store, e: Entry): Promise<Sent | null> {
    if (!publishable(e)) return null;
    let p: Posted;
    try {
        p = {
            player: player(store),
            name: e.name,
            difficulty: e.difficulty,
            night: e.night,
            time: roundTime(e.time),
            ...(e.lost ? { lost: true } : {})
        };
    } catch {
        return { kind: 'rechazado' };
    }
    keep(store, [...pending(store), p]);
    return settle(store, p);
}
async function settle(store: Store, p: Posted): Promise<Sent> {
    const sent = await post(p);
    if (sent.kind !== 'pendiente')
        keep(
            store,
            pending(store).filter((x) => !same(x, p))
        );
    // Si ya tenía un tiempo mejor, el que figura en la tabla es el otro.
    if (sent.kind === 'publicado' && sent.best === p.time) {
        try {
            store.setItem(ownKey(p.difficulty, p.lost), JSON.stringify({ name: p.name, night: p.night, time: p.time }));
        } catch {
            // Sin guardado, su fila no se resalta.
        }
    }
    return sent;
}
export function ownRow(store: Store, d: Difficulty, lost = false): Row | null {
    try {
        const raw = JSON.parse(store.getItem(ownKey(d, lost)) ?? 'null') as unknown;
        return isRow(raw) ? raw : null;
    } catch {
        return null;
    }
}
/** Manda lo que quedó sin publicar. Para en el primer fallo. */
export async function sendPending(store: Store): Promise<void> {
    for (const p of pending(store)) if ((await settle(store, p)).kind === 'pendiente') return;
}

/** La tabla de todos, o null si no se pudo leer. `fresh` saltea la copia de la red: recién se publicó algo. */
export async function readTop(d: Difficulty, fresh = false): Promise<Board | null> {
    try {
        const res = await fetch(`${URL_API}?dificultad=${d}${fresh ? `&t=${Date.now()}` : ''}`, { signal: AbortSignal.timeout(WAIT) });
        if (!res.ok) return null;
        const { rows, lost } = (await res.json()) as { rows?: unknown; lost?: unknown };
        return Array.isArray(rows) ? { rows: rows.filter(isRow), lost: Array.isArray(lost) ? lost.filter(isRow) : [] } : null;
    } catch {
        return null;
    }
}
