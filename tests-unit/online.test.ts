import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { handle, type Env } from '../server/ranking.ts';
import { ownRow, PENDING_KEY, PLAYER_KEY, readTop, send, sendPending } from '../src/online.ts';
import { newGame } from '../src/rules/game.ts';
import { entryOf, MIN_TIME, publishable, readPosted, type Entry } from '../src/rules/online.ts';
import type { Store } from '../src/rules/save.ts';

const realFetch = globalThis.fetch;
afterEach(() => void (globalThis.fetch = realFetch));
/** Reemplaza la red y anota los pedidos. */
function net(answer: (body: string) => Response | Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = async (url, init = {}) => {
        calls.push({ url: String(url), init });
        return answer(String(init.body ?? ''));
    };
    return calls;
}
const env: Env = { KV_REST_API_URL: 'https://base.ejemplo', KV_REST_API_TOKEN: 'clave', VERCEL_ENV: 'production' };
const good = { player: 'a'.repeat(32), name: 'ANA', difficulty: 'media', night: 'ABC234', time: 900.123 };
const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request('https://km77.ejemplo/api/ranking', {
        method: 'POST',
        headers: { host: 'km77.ejemplo', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body)
    });
const sentTo = (calls: { init: RequestInit }[], i = 0) => JSON.parse(String(calls[i]!.init.body)) as (string | number)[];

test('se publica un tiempo posible y se devuelve el puesto', async () => {
    const calls = net(() => Response.json({ result: [1, 3, '900.12'] }));
    const res = await handle(post(good), env);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { place: 3, best: 900.12 });
    const cmd = sentTo(calls);
    assert.equal(cmd[0], 'EVAL');
    assert.deepEqual(cmd.slice(3, 5), ['km77:tiempos:media', 'km77:noches:media']);
    assert.ok(cmd.slice(3, 3 + Number(cmd[2])).every((k) => String(k).startsWith('km77:')));
    assert.ok(cmd.includes(900.12));
});

test('las pruebas de una rama usan otra tabla', async () => {
    const calls = net(() => Response.json({ result: [1, 1, '900.12'] }));
    await handle(post(good), { ...env, VERCEL_ENV: 'preview' });
    assert.ok(String(sentTo(calls)[3]).startsWith('km77:prueba:'));
});

test('los datos que no cierran no llegan a la base', async () => {
    const calls = net(() => Response.json({ result: [1, 1, '1'] }));
    const bad = [
        { time: MIN_TIME - 1 },
        { time: 1e9 },
        { time: '900' },
        { time: null },
        { name: '<b>' },
        { name: 'ana' },
        { name: 'NADIE' },
        { night: 'AAAAA1' },
        { difficulty: 'facil' },
        { player: 'x' }
    ];
    for (const b of bad) assert.equal((await handle(post({ ...good, ...b }), env)).status, 400, JSON.stringify(b));
    assert.equal((await handle(post('{roto'), env)).status, 400);
    assert.equal((await handle(post('null'), env)).status, 400);
    assert.equal((await handle(post({ ...good, extra: 'x'.repeat(2000) }), env)).status, 413);
    assert.equal((await handle(post(good, { origin: 'https://otro.ejemplo' }), env)).status, 403);
    assert.equal(calls.length, 0);
});

test('demasiados envíos seguidos se frenan, y una base caída no cuenta detalles', async (t) => {
    t.mock.method(console, 'error', () => {});
    net(() => Response.json({ result: [0, 0, ''] }));
    assert.equal((await handle(post(good), env)).status, 429);
    net(() => Response.json({ error: 'detalle interno' }, { status: 500 }));
    const res = await handle(post(good), env);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'base' });
    assert.equal((await handle(post(good), {})).status, 503);
});

test('la lectura no muestra el código de nadie', async () => {
    net(() => Response.json({ result: [`${good.player}:ANA`, '900.12', 'ABC234', `${good.player}:LEO`, '950', ''] }));
    const res = await handle(new Request('https://km77.ejemplo/api/ranking?dificultad=media'), env);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { rows: [{ name: 'ANA', time: 900.12, night: 'ABC234' }] });
    assert.ok(!text.includes(good.player));
    assert.equal((await handle(new Request('https://km77.ejemplo/api/ranking'), env)).status, 400);
});

// --- Del lado del juego -----------------------------------------------------
const entry: Entry = { name: 'ANA', difficulty: 'media', night: 'ABC234', time: 900.123, stayed: false };
function memory(): Store & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

test('solo se publica a quien salió y dijo su nombre', () => {
    assert.ok(publishable(entry));
    assert.ok(!publishable({ ...entry, stayed: true }));
    assert.ok(!publishable({ ...entry, name: 'NADIE' }));
});

test('un tiempo sin conexión queda anotado y se manda después', async () => {
    const store = memory();
    net(() => Promise.reject(new Error('sin red')));
    assert.deepEqual(await send(store, entry), { kind: 'pendiente' });
    assert.equal(await readTop('media'), null);
    const player = store.data.get(PLAYER_KEY);
    const calls = net(() => Response.json({ place: 1, best: 900.12 }));
    await sendPending(store);
    assert.deepEqual(readPosted(JSON.parse(String(calls[0]!.init.body))), { ...good, player, time: 900.12 });
    assert.ok(!store.data.has(PENDING_KEY));
    await sendPending(store);
    assert.equal(calls.length, 1);
});

test('lo que se publicó o se rechazó no se vuelve a mandar', async () => {
    const store = memory();
    net(() => Response.json({ place: 2, best: 900.12 }));
    assert.deepEqual(await send(store, entry), { kind: 'publicado', place: 2, best: 900.12 });
    assert.ok(!store.data.has(PENDING_KEY));
    net(() => Response.json({ error: 'datos' }, { status: 400 }));
    assert.deepEqual(await send(store, entry), { kind: 'rechazado' });
    assert.ok(!store.data.has(PENDING_KEY));
    net(() => Response.json({}, { status: 503 }));
    await send(store, entry);
    assert.ok(store.data.has(PENDING_KEY));
});

test('la partida terminada lleva su final', () => {
    const g = newGame('ABC234', null, { name: 'ANA', difficulty: 'dificil' });
    g.time = 77;
    assert.deepEqual(entryOf(g), { name: 'ANA', difficulty: 'dificil', night: 'ABC234', time: 77, stayed: false });
    g.known = 1;
    assert.ok(entryOf(g).stayed);
});

test('se recuerda la fila propia, y un tiempo peor no la cambia', async () => {
    const store = memory();
    net(() => Response.json({ place: 2, best: 900.12 }));
    await send(store, entry);
    await send(store, { ...entry, time: 1000, night: 'XYZ789' });
    assert.deepEqual(ownRow(store, 'media'), { name: 'ANA', night: 'ABC234', time: 900.12 });
    assert.equal(ownRow(store, 'dificil'), null);
});
