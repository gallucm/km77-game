import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEMS, codeOf } from '../src/rules/draw.ts';
import { cleanName, NAME_MAX, PACE } from '../src/rules/forest.ts';
import * as R from '../src/rules/game.ts';
import * as S from '../src/rules/save.ts';
import { logLines, onGlass } from '../src/rules/texts.ts';

function powered(name: string, difficulty: 'media' | 'dificil' = 'media') {
    const g = R.newGame('ABC234', null, { name, difficulty });
    for (const d of ['cabana', 'cobertizo', 'sotano'] as const) g.doors.push(d);
    g.taken.push(...ITEMS);
    g.used.push('llave-cobertizo', 'llave-sotano');
    R.useItem(g, 'bidon', 'generador');
    R.useItem(g, 'fusible', 'generador');
    R.interact(g, 'generador');
    return g;
}
const wrong = (g: R.Game) => [...codeOf(g.draw)].reverse().join('');

test('el nombre se limpia antes de usarlo', () => {
    assert.equal(cleanName('  josé luis '), 'JOSE');
    assert.equal(cleanName('Íñigo'), 'IÑIGO');
    assert.equal(cleanName('Zoë'), 'ZOE');
    assert.equal(cleanName('<b>1'), 'B');
    assert.equal(cleanName(' 123 '), null);
    assert.equal(cleanName('x'.repeat(40))!.length, NAME_MAX);
});

test('el bosque aprende el nombre con el tiempo, parejo para nombres cortos y largos', () => {
    for (const difficulty of ['media', 'dificil'] as const) {
        for (const name of ['B', 'ANA', 'MAXIMILIANO']) {
            const g = R.newGame('ABC234', null, { name, difficulty });
            let before = 0;
            const { seconds } = PACE[difficulty];
            for (let t = 1; t < seconds; t++) {
                R.tick(g, 1);
                assert.ok(R.letters(g) >= before);
                before = R.letters(g);
            }
            assert.ok(!R.nameLearned(g), name);
            R.tick(g, 2);
            assert.ok(R.nameLearned(g), name);
        }
    }
});

test('cada clave equivocada lo acerca: ocho errores en media y cuatro en difícil', () => {
    for (const [difficulty, tries] of [
        ['media', 8],
        ['dificil', 4]
    ] as const) {
        const g = powered('CRISTIAN', difficulty);
        for (let i = 0; i < tries; i++) {
            assert.ok(!R.nameLearned(g));
            R.tryCode(g, wrong(g));
            g.panelRest = 0;
            R.interact(g, 'generador');
        }
        assert.ok(R.nameLearned(g));
    }
});

test('con el nombre completo se puede salir igual, y con el portón abierto ya no aprende', () => {
    for (const known of [0.5, 1]) {
        const g = powered('ANA');
        g.known = known;
        R.useItem(g, 'manivela', 'seguro');
        R.interact(g, 'seguro');
        assert.ok(R.tryCode(g, codeOf(g.draw)).opened);
        R.tick(g, 99999);
        assert.equal(g.known, known);
        assert.ok(R.cross(g));
        assert.equal(R.nameLearned(g), known === 1);
    }
});

test('en los vidrios nunca se adelantan letras', () => {
    assert.equal(onGlass('ANA', 0), '_ _ _');
    assert.equal(onGlass('IÑIGO', 2), 'I Ñ _ _ _');
});

test('el registro recuerda a quien se quedó, y se olvida si la próxima sale', () => {
    const data = new Map<string, string>();
    const store: S.Store = {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v),
        removeItem: (k) => void data.delete(k)
    };
    S.rememberExit(store, '00:31', 'ANA');
    const g = R.newGame('ABC234', S.lastExit(store), { lastName: S.lastName(store) });
    assert.equal(logLines(g)[0], 'Anoche, 00:31. ANA se quedó.');
    assert.deepEqual(S.parse(S.serialize(g)), g);
    S.rememberExit(store, '00:09');
    assert.equal(S.lastName(store), null);
});

test('una partida guardada antes de estas reglas sigue en media', () => {
    const raw = JSON.parse(S.serialize(R.newGame('ABC234', '00:09')));
    for (const k of ['name', 'difficulty', 'known', 'lastName']) delete raw.game[k];
    assert.deepEqual(S.parse(JSON.stringify(raw)), R.newGame('ABC234', '00:09'));
    for (const bad of [{ name: '<b>' }, { difficulty: 'imposible' }, { known: 2 }, { known: null }, { lastName: 4 }]) {
        assert.equal(S.parse(JSON.stringify({ ...raw, game: { ...raw.game, ...bad } })), 'danada');
    }
});
