// Ranking online: lee y guarda tiempos en Redis por su API REST. Las claves llegan por variables de entorno.
import { createHash } from 'node:crypto';
import { isDifficulty, isRow, readPosted, SHOWN, type Board, type Placed, type Posted, type Row } from '../src/rules/online.ts';
import type { Difficulty } from '../src/rules/draw.ts';

export type Env = Record<string, string | undefined>;

/** Lugares guardados por dificultad. La base es compartida con otro juego: no puede crecer sin límite. */
const KEPT = 500;
/** Publicaciones por conexión en cada ventana de segundos. */
const LIMIT = 20;
const WINDOW = 600;
const MAX_BODY = 1000;

/** Todo en un solo paso: freno, mejor tiempo, recorte y puesto. Devuelve [aceptado, puesto o 0, mejor tiempo]. */
const PUBLISH = `
local n = redis.call('INCR', KEYS[3])
if n == 1 then redis.call('EXPIRE', KEYS[3], ARGV[6]) end
if n > tonumber(ARGV[5]) then return {0, 0, ''} end
local old = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not old or tonumber(ARGV[2]) < tonumber(old) then
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1])
  redis.call('HSET', KEYS[2], ARGV[1], ARGV[3])
  for _, m in ipairs(redis.call('ZRANGE', KEYS[1], ARGV[4], -1)) do
    redis.call('ZREM', KEYS[1], m)
    redis.call('HDEL', KEYS[2], m)
  end
end
local rank = redis.call('ZRANK', KEYS[1], ARGV[1])
if not rank then return {1, 0, ''} end
return {1, rank + 1, redis.call('ZSCORE', KEYS[1], ARGV[1])}`;

/** Devuelve miembro, tiempo y noche, uno atrás del otro. */
const READ = `
local out = {}
local top = redis.call('ZRANGE', KEYS[1], 0, tonumber(ARGV[1]) - 1, 'WITHSCORES')
for i = 1, #top, 2 do
  out[#out + 1] = top[i]
  out[#out + 1] = top[i + 1]
  out[#out + 1] = redis.call('HGET', KEYS[2], top[i]) or ''
end
return out`;

/** Los dos juegos de nombres que usa Upstash según cómo se conectó. */
function database(env: Env): { url: string; token: string } | null {
    for (const [u, t] of [
        ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
        ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']
    ] as const) {
        const [url, token] = [env[u], env[t]];
        if (url && token) return { url, token };
    }
    return null;
}
/** Las pruebas de una rama no se mezclan con la tabla del sitio publicado. */
const prefix = (env: Env) => (env.VERCEL_ENV === 'production' ? 'km77:' : 'km77:prueba:');
const keys = (env: Env, d: Difficulty) => [`${prefix(env)}tiempos:${d}`, `${prefix(env)}noches:${d}`];
/** Las derrotas van aparte y en negativo: en la misma cuenta, aguantar más queda primero. */
const lostKeys = (env: Env, d: Difficulty) => [`${prefix(env)}derrotas:${d}`, `${prefix(env)}derrotas-noches:${d}`];

async function run(env: Env, script: string, names: string[], args: (string | number)[]): Promise<unknown[]> {
    const db = database(env);
    if (!db) throw new Error('Faltan las variables de la base');
    const res = await fetch(db.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(['EVAL', script, names.length, ...names, ...args]),
        signal: AbortSignal.timeout(5000)
    });
    const data = (await res.json()) as { result?: unknown; error?: string };
    if (!res.ok || !Array.isArray(data.result)) throw new Error(`La base respondió ${res.status}: ${data.error ?? 'sin resultado'}`);
    return data.result;
}

async function read(env: Env, from: string[]): Promise<Row[]> {
    const flat = await run(env, READ, from, [SHOWN]);
    const rows: unknown[] = [];
    for (let i = 0; i < flat.length; i += 3) {
        rows.push({ name: String(flat[i]).split(':')[1], time: Math.abs(Number(flat[i + 1])), night: flat[i + 2] });
    }
    return rows.filter(isRow);
}
async function top(env: Env, d: Difficulty): Promise<Partial<Board>> {
    if (d !== 'locura') return { rows: await read(env, keys(env, d)) };
    const [rows, lost] = await Promise.all([read(env, keys(env, d)), read(env, lostKeys(env, d))]);
    return { rows, lost };
}
async function publish(env: Env, p: Posted, ip: string): Promise<Placed | null> {
    const who = createHash('sha256').update(ip).digest('hex').slice(0, 24);
    const [ok, place, best] = await run(
        env,
        PUBLISH,
        [...(p.lost ? lostKeys : keys)(env, p.difficulty), `${prefix(env)}freno:${who}`],
        [`${p.player}:${p.name}`, p.lost ? -p.time : p.time, p.night, KEPT, LIMIT, WINDOW]
    );
    if (!Number(ok)) return null;
    return Number(place) ? { place: Number(place), best: Math.abs(Number(best)) } : { place: null, best: null };
}

const reply = (status: number, body: unknown, cache = 'no-store') =>
    Response.json(body, { status, headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });

export async function handle(req: Request, env: Env): Promise<Response> {
    try {
        if (req.method === 'GET') {
            const d = new URL(req.url, 'http://km77').searchParams.get('dificultad');
            if (!isDifficulty(d)) return reply(400, { error: 'dificultad' });
            // La red de Vercel repite la respuesta 10 segundos, para no gastar la cuota de la base.
            return reply(200, await top(env, d), 'public, max-age=0, s-maxage=10');
        }
        if (req.method === 'POST') {
            const origin = req.headers.get('origin');
            if (origin && URL.parse(origin)?.host !== req.headers.get('host')) return reply(403, { error: 'origen' });
            if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return reply(413, { error: 'largo' });
            const text = await req.text();
            if (text.length > MAX_BODY) return reply(413, { error: 'largo' });
            let raw: unknown;
            try {
                raw = JSON.parse(text);
            } catch {
                return reply(400, { error: 'formato' });
            }
            const posted = readPosted(raw);
            if (!posted) return reply(400, { error: 'datos' });
            const placed = await publish(env, posted, req.headers.get('x-real-ip') ?? 'sin-ip');
            return placed ? reply(200, placed) : reply(429, { error: 'espera' });
        }
        return reply(405, { error: 'metodo' });
    } catch (e) {
        console.error('ranking:', e instanceof Error ? e.message : e);
        return reply(503, { error: 'base' });
    }
}
