// El bosque aprende tu nombre: cuánto sabe, letra por letra. Nunca cierra el camino; cambia el final.
import type { Difficulty } from './draw.ts';

export const NAME_MAX = 12;
/** Para quien no quiso decir su nombre. */
export const NOBODY = 'NADIE';

/** Segundos que tarda en aprenderlo sin errores, y cuánto le regala cada clave equivocada. */
export const PACE: Record<Difficulty, { seconds: number; mistake: number }> = {
    media: { seconds: 40 * 60, mistake: 1 / 8 },
    dificil: { seconds: 25 * 60, mistake: 1 / 4 }
};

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
