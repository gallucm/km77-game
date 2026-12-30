// Ranking local de tiempos de escape. La interfaz es asíncrona para poder pasarlo a una base de datos.
export interface RankingEntry {
    name: string;
    timeMs: number;
}

export interface Ranking {
    /** De menor a mayor tiempo; a igual tiempo, primero el que llegó antes. */
    list(): Promise<RankingEntry[]>;
    /** false si el nombre o el tiempo no son válidos o no se pudo guardar. */
    submit(name: string, timeMs: number): Promise<boolean>;
}

export const maxNameLength = 16;

const rankingKey = 'km77-game.ranking';
const rankingVersion = 1;
const maxEntries = 50;

function cleanName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

function isValidName(name: string): boolean {
    return name.length > 0 && name.length <= maxNameLength;
}

function isValidTime(timeMs: unknown): timeMs is number {
    return typeof timeMs === 'number' && Number.isSafeInteger(timeMs) && timeMs >= 0;
}

function isEntry(value: unknown): value is RankingEntry {
    if (typeof value !== 'object' || value === null) return false;
    const { name, timeMs } = value as Record<string, unknown>;
    return typeof name === 'string' && isValidName(name) && name === cleanName(name) && isValidTime(timeMs);
}

// El orden es estable: entre tiempos iguales se conserva el de llegada.
function byTime(entries: RankingEntry[]): RankingEntry[] {
    return [...entries].sort((a, b) => a.timeMs - b.timeMs).slice(0, maxEntries);
}

function parse(raw: string | null): RankingEntry[] {
    if (!raw) return [];
    try {
        const data: unknown = JSON.parse(raw);
        if (typeof data !== 'object' || data === null) return [];
        const { version, entries } = data as Record<string, unknown>;
        if (version !== rankingVersion || !Array.isArray(entries) || !entries.every(isEntry)) return [];
        return byTime(entries.map(({ name, timeMs }) => ({ name, timeMs })));
    } catch {
        return [];
    }
}

export function createLocalRanking(storage: Storage | null): Ranking {
    return {
        async list() {
            try {
                return storage ? parse(storage.getItem(rankingKey)) : [];
            } catch {
                return [];
            }
        },

        async submit(name, timeMs) {
            const player = cleanName(name);
            if (!storage || !isValidName(player) || !isValidTime(timeMs)) return false;
            try {
                // Si no se puede leer, no se escribe: se pisaría un ranking que quizás sigue ahí.
                const entries = parse(storage.getItem(rankingKey));
                const key = player.toLowerCase();
                const previous = entries.find((entry) => entry.name.toLowerCase() === key);
                if (previous && previous.timeMs <= timeMs) return true;
                const others = entries.filter((entry) => entry !== previous);
                const next = byTime([...others, { name: player, timeMs }]);
                storage.setItem(rankingKey, JSON.stringify({ version: rankingVersion, entries: next }));
                return true;
            } catch {
                return false;
            }
        }
    };
}

/** mm:ss, o h:mm:ss desde una hora. Trunca los milisegundos. */
export function formatTime(ms: number): string {
    const total = Math.floor(ms / 1000);
    const hours = Math.floor(total / 3600);
    const pad = (value: number) => String(value).padStart(2, '0');
    const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    return hours > 0 ? `${hours}:${rest}` : rest;
}
