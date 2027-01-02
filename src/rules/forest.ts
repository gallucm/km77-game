// El bosque aprende tu nombre: cuánto sabe, letra por letra. En media y difícil nunca cierra el camino; en locura, te atrapa.
import type { Difficulty } from './draw.ts';

export const NAME_MAX = 12;
/** Para quien no quiso decir su nombre. */
export const NOBODY = 'NADIE';

/**
 * Segundos que tarda en aprender cada mitad del nombre sin errores, y cuánto le regala la primera clave equivocada.
 * En media la primera mitad va rápido, para que la amenaza se note en una partida normal, y la segunda da aire a quien
 * se pierde. En difícil va parejo. En locura el nombre completo es el final: son los minutos que hay para salir.
 */
export const CAUGHT_AFTER = 15 * 60;
export const PACE: Record<Difficulty, { halves: [number, number]; mistake: number }> = {
    media: { halves: [15 * 60, 30 * 60], mistake: 1 / 20 },
    dificil: { halves: [12.5 * 60, 12.5 * 60], mistake: 1 / 8 },
    // La primera clave equivocada adelanta un minuto; la segunda, dos.
    locura: { halves: [CAUGHT_AFTER / 2, CAUGHT_AFTER / 2], mistake: 1 / 15 }
};
/** Segundos hasta el nombre completo, sin errores. */
export const fullTime = (d: Difficulty) => PACE[d].halves[0] + PACE[d].halves[1];

/** Cuánto sabe después de escuchar `dt` segundos más. */
export function listen(known: number, dt: number, d: Difficulty): number {
    const [a, b] = PACE[d].halves;
    const heard = (known < 0.5 ? known * 2 * a : a + (known - 0.5) * 2 * b) + dt;
    return Math.min(1, heard < a ? heard / a / 2 : 0.5 + (heard - a) / b / 2);
}
/** La primera clave equivocada casi no cuesta; cada una pesa más que la anterior. `nth` empieza en 1. */
export const mistakeCost = (d: Difficulty, nth: number) => PACE[d].mistake * nth;

/** El primer nombre, en mayúsculas y sin acentos. Devuelve null si no queda nada que escribir. */
export function cleanName(text: string): string | null {
    const first = text.trim().split(/\s+/)[0]!.toUpperCase();
    const plain = [...first.normalize('NFC')].map((c) => (c === 'Ñ' ? c : c.normalize('NFD')[0]!)).join('');
    const letters = plain.replace(/[^A-ZÑ]/g, '').slice(0, NAME_MAX);
    return letters || null;
}
export const isName = (x: unknown): x is string => typeof x === 'string' && cleanName(x) === x;

/** Letras que ya sabe. `known` va de 0 a 1. */
export const lettersKnown = (name: string, known: number) => Math.min(name.length, Math.floor(name.length * known + 1e-6));
