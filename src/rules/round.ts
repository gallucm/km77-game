// La ronda del guardia: orden de las postas y reglas que lo describen.
import { shuffle, type Rng } from './rng.ts';

export const POSTS = ['entrada', 'luz', 'maquina', 'agua'] as const;
export type PostId = (typeof POSTS)[number];

export type RoundRule =
    | { kind: 'before'; a: PostId; b: PostId }
    | { kind: 'next'; a: PostId; b: PostId }
    | { kind: 'first'; a: PostId }
    | { kind: 'last'; a: PostId };

const NAME: Record<PostId, { the: string; of: string; by: string; name: string }> = {
    entrada: { name: 'Entrada', the: 'la Entrada', of: 'de la Entrada', by: 'por la Entrada' },
    luz: { name: 'Luz', the: 'la Luz', of: 'de la Luz', by: 'por la Luz' },
    maquina: { name: 'Máquina', the: 'la Máquina', of: 'de la Máquina', by: 'por la Máquina' },
    agua: { name: 'Agua', the: 'el Agua', of: 'del Agua', by: 'por el Agua' }
};
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const postName = (id: PostId) => NAME[id].name;

export function holds(rule: RoundRule, order: readonly PostId[]): boolean {
    const at = order.indexOf(rule.a);
    switch (rule.kind) {
        case 'before':
            return at < order.indexOf(rule.b);
        case 'next':
            return order.indexOf(rule.b) === at + 1;
        case 'first':
            return at === 0;
        case 'last':
            return at === order.length - 1;
    }
}

export function permutations<T>(list: readonly T[]): T[][] {
    if (list.length < 2) return [[...list]];
    return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}
const ORDERS = permutations(POSTS);
export const solutions = (rules: readonly RoundRule[]) => ORDERS.filter((order) => rules.every((rule) => holds(rule, order)));

/**
 * Tres reglas de tipos distintos con una única solución. Las tres hacen falta:
 * sacando cualquiera queda más de un orden posible.
 */
export function describeRound(order: readonly PostId[], rng: Rng): RoundRule[] {
    const all: RoundRule[] = [
        { kind: 'first', a: order[0]! },
        { kind: 'last', a: order[3]! }
    ];
    for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
            all.push({ kind: 'before', a: order[i]!, b: order[j]! });
            if (j === i + 1) all.push({ kind: 'next', a: order[i]!, b: order[j]! });
        }
    }
    const good: RoundRule[][] = [];
    for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
            for (let k = j + 1; k < all.length; k++) {
                const set = [all[i]!, all[j]!, all[k]!];
                if (new Set(set.map((r) => r.kind)).size < 3) continue;
                if (solutions(set).length !== 1) continue;
                if (set.some((r) => solutions(set.filter((x) => x !== r)).length === 1)) continue;
                good.push(set);
            }
        }
    }
    const rank = { first: 0, before: 1, next: 2, last: 3 };
    return good[Math.floor(rng() * good.length)]!.sort((x, y) => rank[x.kind] - rank[y.kind]);
}

export function newRound(rng: Rng): { order: PostId[]; rules: RoundRule[] } {
    const order = shuffle(rng, POSTS);
    return { order, rules: describeRound(order, rng) };
}

/** Como lo escribe el guardia en el registro. */
export function guardLine(rule: RoundRule): string {
    const a = NAME[rule.a];
    switch (rule.kind) {
        case 'first':
            return `Arranco siempre ${a.by}.`;
        case 'before':
            return `Paso ${a.by} antes que ${NAME[rule.b].by}.`;
        case 'next': {
            const to = rule.b === 'agua' ? 'al Agua' : `a ${NAME[rule.b].the}`;
            return `${upper(a.of)} voy derecho ${to}.`;
        }
        case 'last':
            return `${upper(a.the)} queda para el final.`;
    }
}

/** Como lo resume el anotador. */
export function noteLine(rule: RoundRule): string {
    const a = NAME[rule.a];
    switch (rule.kind) {
        case 'first':
            return `${upper(a.the)} es la primera.`;
        case 'before':
            return `${upper(a.the)} va antes que ${NAME[rule.b].the}.`;
        case 'next':
            return `Enseguida después ${a.of} viene ${NAME[rule.b].the}.`;
        case 'last':
            return `${upper(a.the)} es la última.`;
    }
}
