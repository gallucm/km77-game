// Cómo está el cuerpo de quien juega. En locura llega golpeado y se recupera muy de a poco.
import type { Difficulty } from './draw.ts';

export interface Condition {
    /** Altura de los ojos, de 0 (en el suelo) a 1 (de pie). */
    stand: number;
    /** Parte de la velocidad normal. */
    speed: number;
    canRun: boolean;
    /** Dolor, de 1 al llegar a 0. */
    hurt: number;
}
/** Segundos de arrastrarse, hasta poder correr y hasta estar entero. */
export const CRAWL = 40;
export const RUN_AGAIN = 150;
export const HEALED = 180;
/** Lo que tarda en levantarse del suelo. */
const RISE = 7;

const WELL: Condition = { stand: 1, speed: 1, canRun: true, hurt: 0 };
const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Sale del tiempo de la partida: no hace falta guardar nada más. */
export function condition(difficulty: Difficulty, time: number): Condition {
    if (difficulty !== 'locura' || time >= HEALED) return WELL;
    const up = smooth(ramp(time, CRAWL, CRAWL + RISE));
    const walk = ramp(time, CRAWL + RISE, HEALED);
    return {
        // Se levanta encorvado y se endereza con los minutos.
        stand: up * (0.68 + 0.32 * walk),
        speed: time < CRAWL ? 0.2 + 0.1 * ramp(time, 0, CRAWL) : 0.3 + 0.1 * up + 0.6 * walk,
        canRun: time >= RUN_AGAIN,
        hurt: 1 - ramp(time, 0, HEALED)
    };
}
