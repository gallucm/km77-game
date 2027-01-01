// Azar reproducible: la misma noche (código) da siempre el mismo sorteo.
export type Rng = () => number;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const NIGHT_LENGTH = 6;

export function rngFrom(text: string): Rng {
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function pick<T>(rng: Rng, list: readonly T[]): T {
    return list[Math.floor(rng() * list.length)]!;
}

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

export function newNight(rng: Rng = Math.random): string {
    return Array.from({ length: NIGHT_LENGTH }, () => pick(rng, [...ALPHABET])).join('');
}

/** Normaliza lo que alguien escribe. Devuelve null si no es un código de noche. */
export function parseNight(text: string): string | null {
    const clean = text.trim().toUpperCase().replace(/[\s-]/g, '');
    if (clean.length !== NIGHT_LENGTH) return null;
    return [...clean].every((c) => ALPHABET.includes(c)) ? clean : null;
}
