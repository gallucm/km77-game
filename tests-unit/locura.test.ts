import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../server/ranking.ts';
import { condition, CRAWL, HEALED, RUN_AGAIN } from '../src/rules/body.ts';
import { CELLS, codeOf, drawNight, ITEMS } from '../src/rules/draw.ts';
import { CAUGHT_AFTER } from '../src/rules/forest.ts';
import * as R from '../src/rules/game.ts';
import { entryOf, publishable, readPosted } from '../src/rules/online.ts';
import { parse, serialize } from '../src/rules/save.ts';
import { burn, CELL_LIGHT, FIRST_LIGHT, FULL_LIGHT, hasLight, torchPower } from '../src/rules/torch.ts';
import { newNight, rngFrom } from '../src/rules/rng.ts';

const mad = (name = 'CRISTIAN') => R.newGame('ABC234', null, { name, difficulty: 'locura' });
function powered() {
    const g = mad();
    for (const d of ['cabana', 'cobertizo', 'sotano'] as const) g.doors.push(d);
    g.taken.push(...ITEMS);
    g.used.push('llave-cobertizo', 'llave-sotano');
    R.useItem(g, 'bidon', 'generador');
    R.useItem(g, 'fusible', 'generador');
    R.interact(g, 'generador');
    return g;
}
const wrong = (g: R.Game) => [...codeOf(g.draw)].reverse().join('');

test('a los 15 minutos el bosque atrapa, y ya no se puede hacer nada', () => {
    for (const name of ['B', 'CRISTIAN', 'MAXIMILIANO']) {
        const g = mad(name);
        for (let t = 0; t < CAUGHT_AFTER - 1; t++) R.tick(g, 1);
        assert.ok(!g.caught, name);
        R.tick(g, 2);
        assert.ok(g.caught, name);
        const { time } = g;
        R.tick(g, 50);
        assert.equal(g.time, time);
        assert.deepEqual(R.interact(g, 'panel'), {});
        assert.ok(!R.cross(g));
    }
});

test('en media y difícil nadie pierde ni gasta la linterna', () => {
    for (const difficulty of ['media', 'dificil'] as const) {
        const g = R.newGame('ABC234', null, { name: 'ANA', difficulty });
        R.tick(g, 99999);
        assert.ok(R.nameLearned(g) && !g.caught);
        assert.ok(!burn(g, 999));
        assert.ok(hasLight(g));
        assert.equal(torchPower(g), 1);
        assert.deepEqual(g.draw.cells, []);
        assert.equal(condition(difficulty, 0).speed, 1);
    }
});

test('cada clave equivocada adelanta la captura, y la que completa el nombre la dispara', () => {
    const g = powered();
    R.tryCode(g, wrong(g));
    assert.ok(Math.abs(g.known - 1 / 15) < 1e-9);
    assert.ok(!g.power);
    g.known = 0.95;
    R.interact(g, 'generador');
    R.tryCode(g, wrong(g));
    assert.ok(g.caught);
});

test('con el portón abierto a tiempo se sale', () => {
    const g = powered();
    R.tick(g, CAUGHT_AFTER - 5);
    R.useItem(g, 'manivela', 'seguro');
    R.interact(g, 'seguro');
    assert.ok(R.tryCode(g, codeOf(g.draw)).opened);
    R.tick(g, 60);
    assert.ok(!g.caught && R.cross(g));
    assert.ok(publishable(entryOf(g)) && !entryOf(g).lost);
});

test('la linterna se gasta, se apaga y vuelve con una pila', () => {
    const g = mad();
    assert.ok(!burn(g, FIRST_LIGHT - 1));
    assert.ok(torchPower(g) < 0.5);
    assert.ok(burn(g, 5));
    assert.ok(!hasLight(g) && !burn(g, 5));
    const id = g.draw.cells[0]!;
    assert.ok(R.interact(g, id).changed);
    assert.equal(g.battery, CELL_LIGHT);
    assert.deepEqual(R.interact(g, id), {});
    for (const c of g.draw.cells) R.interact(g, c);
    assert.equal(g.battery, FULL_LIGHT);
    const missing = CELLS.find((c) => !g.draw.cells.includes(c))!;
    assert.deepEqual(R.interact(g, missing), {});
});

test('siempre hay siete pilas, dos cerca de la llegada, y el resto de la noche no cambia', () => {
    const rng = rngFrom('pilas');
    for (let i = 0; i < 500; i++) {
        const night = newNight(rng);
        const d = drawNight(night, 'locura');
        assert.equal(new Set(d.cells).size, 7);
        assert.ok(d.cells.filter((c) => CELLS.indexOf(c) < 4).length >= 2);
        assert.deepEqual({ ...d, cells: [] }, drawNight(night, 'media'));
    }
});

test('el cuerpo se recupera de a poco y nunca retrocede', () => {
    let last = condition('locura', 0);
    assert.ok(last.stand === 0 && last.hurt === 1 && !last.canRun);
    for (let t = 1; t <= HEALED + 5; t++) {
        const now = condition('locura', t);
        assert.ok(now.stand >= last.stand && now.speed >= last.speed && now.hurt <= last.hurt);
        assert.equal(now.canRun, t >= RUN_AGAIN);
        if (t <= CRAWL) assert.equal(now.stand, 0);
        last = now;
    }
    assert.deepEqual(last, condition('media', 0));
});

test('la partida de locura se guarda entera, y una imposible se rechaza', () => {
    const g = mad();
    R.interact(g, g.draw.cells[2]!);
    burn(g, 12.5);
    R.tick(g, 100);
    R.once(g, 'estallido');
    assert.deepEqual(parse(serialize(g)), g);
    const raw = JSON.parse(serialize(g));
    const other = CELLS.find((c) => !g.draw.cells.includes(c))!;
    for (const bad of [{ battery: -1 }, { battery: 'x' }, { cells: ['pila-99'] }, { cells: [other] }, { caught: 1 }]) {
        assert.equal(parse(JSON.stringify({ ...raw, game: { ...raw.game, ...bad } })), 'danada', JSON.stringify(bad));
    }
});

test('la derrota se publica aparte: aguantar más queda primero', async (t) => {
    const g = mad();
    R.tick(g, CAUGHT_AFTER + 1);
    const e = entryOf(g);
    assert.ok(e.lost && !e.stayed && publishable(e));
    const post = { player: 'a'.repeat(32), name: 'ANA', difficulty: 'locura', night: 'ABC234', time: 700.5, lost: true };
    assert.deepEqual(readPosted(post), post);
    assert.equal(readPosted({ ...post, difficulty: 'media' }), null);
    assert.equal(readPosted({ ...post, lost: 'si' }), null);

    const sent: (string | number)[][] = [];
    t.mock.method(globalThis, 'fetch', async (_: unknown, init: RequestInit) => {
        const cmd = JSON.parse(String(init.body)) as (string | number)[];
        sent.push(cmd);
        if (cmd.includes(-700.5)) return Response.json({ result: [1, 1, '-700.5'] });
        const lost = String(cmd[3]).includes('derrotas');
        return Response.json({ result: [`${post.player}:ANA`, lost ? '-700.5' : '600', 'ABC234'] });
    });
    const env = { KV_REST_API_URL: 'https://base.ejemplo', KV_REST_API_TOKEN: 'clave', VERCEL_ENV: 'production' };
    const url = 'https://km77.ejemplo/api/ranking';
    const res = await handle(new Request(url, { method: 'POST', headers: { host: 'km77.ejemplo' }, body: JSON.stringify(post) }), env);
    assert.deepEqual(await res.json(), { place: 1, best: 700.5 });
    assert.equal(sent[0]![3], 'km77:derrotas:locura');
    const board = await (await handle(new Request(`${url}?dificultad=locura`), env)).json();
    assert.deepEqual(board, {
        rows: [{ name: 'ANA', time: 600, night: 'ABC234' }],
        lost: [{ name: 'ANA', time: 700.5, night: 'ABC234' }]
    });
});
