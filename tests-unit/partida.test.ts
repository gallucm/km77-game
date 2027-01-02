import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeOf, drawNight, ITEMS, KEY_SPOTS, SPOTS, areaOf, type Difficulty } from '../src/rules/draw.ts';
import * as R from '../src/rules/game.ts';
import { newNight, parseNight, rngFrom, type Rng } from '../src/rules/rng.ts';
import { describeHard, describeRound, guardLine, noteLine, permutations, POSTS, solutions } from '../src/rules/round.ts';
import { parse, serialize } from '../src/rules/save.ts';
import { logLines } from '../src/rules/texts.ts';

const nights = (n: number) => {
    const rng = rngFrom('pruebas');
    return Array.from({ length: n }, () => newNight(rng));
};
const TARGETS: R.TargetId[] = [
    ...R.PLATES,
    ...R.PAPERS,
    'lamina',
    'cartel',
    ...ITEMS,
    'panel',
    'seguro',
    'generador',
    'puerta-cabana',
    'puerta-cobertizo',
    'puerta-sotano'
];

/** Juega al azar, probando cualquier cosa en cualquier lado, hasta salir. */
function playRandom(g: R.Game, rng: Rng, each?: (g: R.Game) => R.Game): R.Game {
    for (let i = 0; i < 20000; i++) {
        R.tick(g, 7);
        if (R.cross(g)) return g;
        const target = TARGETS[Math.floor(rng() * TARGETS.length)]!;
        const mine = R.bag(g);
        if (mine.length && rng() < 0.5) R.useItem(g, mine[Math.floor(rng() * mine.length)]!, target);
        else R.interact(g, target);
        // La clave sale de las pistas: las cifras leídas en el orden que dan las reglas.
        if (R.PLATES.every((p) => R.hasSeen(g, p)) && R.hasSeen(g, 'registro') && rng() < 0.2) {
            const [order] = solutions(g.draw.rules);
            R.tryCode(g, order!.map((p) => g.draw.digits[p]).join(''));
        }
        if (each) g = each(g);
    }
    throw new Error(`La noche ${g.night} no se pudo terminar`);
}

test('el sorteo cumple sus reglas en 5.000 noches', () => {
    const orders = new Set<string>();
    const usedKeys = new Set<string>();
    const usedSpots = new Set<string>();
    for (const night of nights(5000)) {
        const d = drawNight(night);
        assert.equal(new Set(Object.values(d.digits)).size, 4);
        assert.notEqual(d.keys['llave-cobertizo'], d.keys['llave-sotano']);
        assert.equal(new Set(Object.values(d.hidden).map(areaOf)).size, 3);
        assert.notDeepEqual(d.mixed, d.order);
        assert.deepEqual(solutions(d.rules), [d.order]);
        orders.add(d.order.join());
        Object.values(d.keys).forEach((k) => usedKeys.add(k));
        Object.values(d.hidden).forEach((s) => usedSpots.add(s));
    }
    assert.equal(orders.size, 24);
    assert.equal(usedKeys.size, KEY_SPOTS.length);
    assert.equal(usedSpots.size, SPOTS.length);
});

test('para cada orden hay reglas, y ninguna sobra', () => {
    const rng = rngFrom('ronda');
    for (const order of permutations(POSTS)) {
        for (let i = 0; i < 30; i++) {
            const rules = describeRound(order, rng);
            assert.deepEqual(solutions(rules), [order]);
            for (const r of rules) assert.ok(solutions(rules.filter((x) => x !== r)).length > 1);
            for (const r of rules) assert.ok(guardLine(r).length > 10 && noteLine(r).length > 10);
        }
    }
    assert.equal(guardLine({ kind: 'next', a: 'agua', b: 'luz' }), 'Del Agua voy derecho a la Luz.');
    assert.equal(guardLine({ kind: 'next', a: 'luz', b: 'agua' }), 'De la Luz voy derecho al Agua.');
});

test('la misma noche da el mismo sorteo', () => {
    assert.deepEqual(drawNight('ABC234'), drawNight('ABC234'));
    assert.equal(parseNight(' abc-234 '), 'ABC234');
    assert.equal(parseNight('ABC10O'), null);
});

test('3.000 partidas al azar llegan al final', () => {
    nights(3000).forEach((night, i) => {
        const g = playRandom(R.newGame(night), rngFrom(`juego-${i}`));
        assert.ok(g.escaped);
        assert.equal(R.bag(g).length, 0);
    });
});

test('se puede cerrar y continuar después de cada acción', () => {
    for (const night of nights(60)) {
        playRandom(R.newGame(night, '00:09'), rngFrom(night), (g) => {
            const again = parse(serialize(g));
            assert.ok(typeof again !== 'string', `No se pudo leer: ${String(again)}`);
            assert.deepEqual(again, g);
            return again;
        });
    }
});

function ready(night = 'ABC234', difficulty: Difficulty = 'media') {
    const g = R.newGame(night, null, { difficulty });
    for (const d of ['cabana', 'cobertizo', 'sotano'] as const) g.doors.push(d);
    g.taken.push(...ITEMS);
    g.used.push('llave-cobertizo', 'llave-sotano');
    return g;
}

test('las tres trabas se resuelven en cualquier orden y la última abre', () => {
    const steps = {
        energia: (g: R.Game) => {
            R.useItem(g, 'bidon', 'generador');
            R.useItem(g, 'fusible', 'generador');
            return R.interact(g, 'generador');
        },
        seguro: (g: R.Game) => {
            R.useItem(g, 'manivela', 'seguro');
            return R.interact(g, 'seguro');
        },
        clave: (g: R.Game) => R.tryCode(g, codeOf(g.draw))
    };
    for (const order of permutations(['energia', 'seguro', 'clave'] as const)) {
        if (order.indexOf('clave') < order.indexOf('energia')) continue;
        const g = ready();
        const outs = order.map((s) => steps[s](g));
        assert.deepEqual(
            outs.map((o) => !!o.opened),
            [false, false, true]
        );
        assert.ok(R.cross(g));
    }
});

test('sin energía no se ingresa la clave; con un error el panel descansa', () => {
    const g = ready();
    assert.deepEqual(R.tryCode(g, codeOf(g.draw)), {});
    assert.equal(R.panelState(g), 'sin-energia');
    R.useItem(g, 'bidon', 'generador');
    R.useItem(g, 'fusible', 'generador');
    R.interact(g, 'generador');
    const wrong = [...codeOf(g.draw)].reverse().join('');
    assert.equal(R.tryCode(g, wrong).effect, 'codigo-mal');
    assert.equal(R.panelState(g), 'descanso');
    assert.deepEqual(R.tryCode(g, codeOf(g.draw)), {});
    R.tick(g, R.panelRest(1) + 0.1);
    // El segundo error lo apaga más tiempo.
    R.tryCode(g, wrong);
    R.tick(g, R.panelRest(1) + 0.1);
    assert.equal(R.panelState(g), 'descanso');
    R.tick(g, R.panelRest(2));
    assert.equal(R.tryCode(g, codeOf(g.draw)).effect, 'codigo-bien');
    assert.equal(R.panelState(g), 'aceptado');
});

test('equivocarse de objeto no gasta nada y repetir no duplica', () => {
    const g = ready();
    assert.equal(R.useItem(g, 'manivela', 'generador').text, 'Eso no sirve acá.');
    assert.ok(R.bag(g).includes('manivela'));
    R.useItem(g, 'manivela', 'seguro');
    R.interact(g, 'seguro');
    R.interact(g, 'seguro');
    assert.deepEqual(R.interact(g, 'manivela'), {});
    assert.equal(g.used.filter((i) => i === 'manivela').length, 1);
});

test('un guardado imposible o de otra versión no se acepta', () => {
    const g = ready();
    const raw = JSON.parse(serialize(g));
    assert.equal(parse('{'), 'danada');
    assert.equal(parse(JSON.stringify({ ...raw, version: 99 })), 'mas-nueva');
    assert.equal(parse(JSON.stringify({ ...raw, game: { ...raw.game, power: true } })), 'danada');
    assert.equal(parse(JSON.stringify({ ...raw, game: { ...raw.game, taken: [] } })), 'danada');
});

test('el farol siempre tiene a qué apuntar y nunca a algo fuera de alcance', () => {
    for (const night of nights(40)) {
        playRandom(R.newGame(night), rngFrom(night), (g) => {
            const need = R.nextNeed(g);
            if (!R.gateOpen(g)) assert.ok(need && R.reachable(g, need));
            return g;
        });
    }
});

test('el registro se acuerda de la partida anterior', () => {
    assert.equal(logLines(R.newGame('ABC234')).length, 1);
    assert.match(logLines(R.newGame('ABC234', '00:09'))[0]!, /00:09\. Salió caminando/);
    assert.equal(R.clock(22 * 60), '00:09');
});

test('en difícil la ronda se deduce con cuatro pistas indirectas, y ninguna sobra', () => {
    const rng = rngFrom('dificil');
    for (const order of permutations(POSTS)) {
        for (let i = 0; i < 60; i++) {
            const rules = describeHard(order, rng);
            assert.equal(rules.length, 4);
            assert.deepEqual(solutions(rules), [order]);
            for (const r of rules) {
                assert.ok(!['first', 'last', 'next'].includes(r.kind));
                assert.ok(solutions(rules.filter((x) => x !== r)).length > 1);
                assert.ok(guardLine(r).length > 10 && noteLine(r).length > 10);
            }
        }
    }
});

test('la misma noche esconde lo mismo en las dos dificultades', () => {
    for (const night of nights(200)) {
        const { rules: a, ...media } = drawNight(night);
        const { rules: b, ...hard } = drawNight(night, 'dificil');
        assert.deepEqual(media, hard);
        assert.notDeepEqual(a, b);
    }
});

test('en difícil se llega siempre al final, con claves equivocadas y cerrando en el medio', () => {
    nights(300).forEach((night, i) => {
        const rng = rngFrom(`dificil-${i}`);
        const g = playRandom(R.newGame(night, null, { name: 'ANA', difficulty: 'dificil' }), rng, (now) => {
            if (rng() < 0.05) R.tryCode(now, '0000');
            const again = parse(serialize(now));
            assert.deepEqual(again, now);
            return now;
        });
        assert.ok(g.escaped);
    });
});

test('en difícil un error apaga el generador y se vuelve a arrancar', () => {
    const g = ready('ABC234', 'dificil');
    R.useItem(g, 'bidon', 'generador');
    R.useItem(g, 'fusible', 'generador');
    R.interact(g, 'generador');
    assert.equal(R.tryCode(g, '0000').effect, 'apagon');
    assert.equal(R.panelState(g), 'sin-energia');
    assert.equal(R.interact(g, 'generador').text, 'El generador vuelve a arrancar.');
    assert.equal(R.tryCode(g, codeOf(g.draw)).effect, 'codigo-bien');
});
