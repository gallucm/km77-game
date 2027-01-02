// La ronda del guardia: orden de las postas y reglas que lo describen.
import { shuffle, type Rng } from './rng.ts';

export const POSTS = ['entrada', 'luz', 'maquina', 'agua'] as const;
export type PostId = (typeof POSTS)[number];

export type RoundRule =
    | { kind: 'before'; a: PostId; b: PostId }
    | { kind: 'next'; a: PostId; b: PostId }
    | { kind: 'first'; a: PostId }
    | { kind: 'last'; a: PostId }
    // Estas tres salen solo en difícil: dicen lo que no pasa.
    | { kind: 'notFirst'; a: PostId }
    | { kind: 'notLast'; a: PostId }
    | { kind: 'apart'; a: PostId; b: PostId };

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
        case 'notFirst':
            return at > 0;
        case 'notLast':
            return at < order.length - 1;
        case 'apart':
            return Math.abs(order.indexOf(rule.b) - at) > 1;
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
    const rank: Partial<Record<RoundRule['kind'], number>> = { first: 0, before: 1, next: 2, last: 3 };
    return good[Math.floor(rng() * good.length)]!.sort((x, y) => rank[x.kind]! - rank[y.kind]!);
}

/** Conjuntos de cuatro reglas indirectas para el orden de POSTS. Se calculan una vez y después se traducen a cada orden. */
let hardSets: RoundRule[][] | null = null;
function findHardSets(): RoundRule[][] {
    const order = POSTS;
    const all: RoundRule[] = [];
    for (let i = 0; i < 4; i++) {
        if (i > 0) all.push({ kind: 'notFirst', a: order[i]! });
        if (i < 3) all.push({ kind: 'notLast', a: order[i]! });
        for (let j = i + 1; j < 4; j++) {
            all.push({ kind: 'before', a: order[i]!, b: order[j]! });
            if (j > i + 1) all.push({ kind: 'apart', a: order[i]!, b: order[j]! });
        }
    }
    const sets: RoundRule[][] = [];
    const grow = (from: number, set: RoundRule[]) => {
        if (set.length < 4) {
            for (let i = from; i < all.length; i++) grow(i + 1, [...set, all[i]!]);
            return;
        }
        if (new Set(set.map((r) => r.kind)).size < 3 || solutions(set).length !== 1) return;
        if (set.some((r) => solutions(set.filter((x) => x !== r)).length === 1)) return;
        sets.push(set);
    };
    grow(0, []);
    return sets;
}

/**
 * La ronda en difícil: cuatro reglas que nunca dicen un lugar exacto ni qué posta sigue a cuál.
 * Las cuatro hacen falta y dan un solo orden.
 */
export function describeHard(order: readonly PostId[], rng: Rng): RoundRule[] {
    hardSets ??= findHardSets();
    const set = hardSets[Math.floor(rng() * hardSets.length)]!;
    const to = (p: PostId) => order[POSTS.indexOf(p)]!;
    const mapped = set.map((r): RoundRule => {
        if (!('b' in r)) return { ...r, a: to(r.a) };
        // «Lejos de» vale en los dos sentidos: se mezcla para no delatar el orden.
        const [a, b] = r.kind === 'apart' && rng() < 0.5 ? [r.b, r.a] : [r.a, r.b];
        return { ...r, a: to(a), b: to(b) };
    });
    return shuffle(rng, mapped);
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
        case 'notFirst':
            return `Nunca arranco ${a.by}.`;
        case 'notLast':
            return `Nunca termino ${rule.a === 'agua' ? 'en el Agua' : `en ${a.the}`}.`;
        case 'apart':
            return `Entre ${a.the} y ${NAME[rule.b].the} siempre paso por otra posta.`;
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
        case 'notFirst':
            return `${upper(a.the)} no es la primera.`;
        case 'notLast':
            return `${upper(a.the)} no es la última.`;
        case 'apart':
            return `${upper(a.the)} y ${NAME[rule.b].the} no van seguidas.`;
    }
}
