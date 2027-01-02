// El sorteo de cada partida: cifras, ronda y escondites.
import { pick, rngFrom, shuffle } from './rng.ts';
import { describeHard, newRound, POSTS, type PostId, type RoundRule } from './round.ts';

export const KEY_SPOTS = ['casa-1', 'casa-2', 'casa-3', 'casa-4', 'casa-5', 'casa-6', 'afuera-1', 'afuera-2'] as const;
export type KeySpotId = (typeof KEY_SPOTS)[number];

export const AREAS = ['cobertizo', 'sotano', 'patio'] as const;
export type AreaId = (typeof AREAS)[number];
export type SpotId = `${AreaId}-${1 | 2 | 3 | 4}`;
export const SPOTS = AREAS.flatMap((a) => ([1, 2, 3, 4] as const).map((n): SpotId => `${a}-${n}`));
export const areaOf = (spot: SpotId) => spot.slice(0, -2) as AreaId;

export type HiddenId = 'fusible' | 'bidon' | 'manivela';
export type KeyId = 'llave-cobertizo' | 'llave-sotano';
export type ItemId = HiddenId | KeyId;
export const ITEMS: readonly ItemId[] = ['llave-cobertizo', 'llave-sotano', 'fusible', 'bidon', 'manivela'];

export const DIFFICULTIES = ['media', 'dificil'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface Draw {
    digits: Record<PostId, number>;
    order: PostId[];
    rules: RoundRule[];
    keys: Record<KeyId, KeySpotId>;
    hidden: Record<HiddenId, SpotId>;
    /** Cómo aparecen mezcladas las postas en la hoja suelta y en el anotador. */
    mixed: PostId[];
}

/** La misma noche esconde lo mismo en las dos dificultades: en difícil cambia cómo se describe la ronda. */
export function drawNight(night: string, difficulty: Difficulty = 'media'): Draw {
    const rng = rngFrom(night);
    const n = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const { order, rules } = newRound(rng);
    const keys = shuffle(rng, KEY_SPOTS);
    const areas = shuffle(rng, AREAS);
    const spot = (i: number): SpotId => `${areas[i]!}-${pick(rng, [1, 2, 3, 4] as const)}`;
    let mixed = shuffle(rng, POSTS);
    // El anotador nunca empieza resuelto.
    if (mixed.every((p, i) => p === order[i])) mixed = [...mixed.slice(1), mixed[0]!];
    return {
        digits: { entrada: n[0]!, luz: n[1]!, maquina: n[2]!, agua: n[3]! },
        order,
        rules: difficulty === 'dificil' ? describeHard(order, rngFrom(`${night}-dificil`)) : rules,
        keys: { 'llave-cobertizo': keys[0]!, 'llave-sotano': keys[1]! },
        hidden: { fusible: spot(0), bidon: spot(1), manivela: spot(2) },
        mixed
    };
}

export const codeOf = (draw: Draw) => draw.order.map((p) => draw.digits[p]).join('');
