import type { Quality } from './render/quality.ts';
import { DIFFICULTIES, type Difficulty } from './rules/draw.ts';
import { isName } from './rules/forest.ts';
import type { Store } from './rules/save.ts';

export interface Settings {
    quality: Quality;
    /** La sugerencia de calidad ya se mostró o se eligió una a mano. */
    chosen: boolean;
    sensitivity: number;
    general: number;
    ambiente: number;
    efectos: number;
    brightness: number;
    text: number;
    captions: boolean;
    calm: boolean;
    help: boolean;
    /** Lo último que se eligió al empezar una noche. */
    name: string;
    difficulty: Difficulty;
    /** Publicar los tiempos en el ranking online. Hasta que se pregunta al empezar una noche, no se publica nada. */
    publish: 'sin-preguntar' | 'si' | 'no';
}
export const DEFAULTS: Settings = {
    quality: 'baja',
    chosen: false,
    sensitivity: 1,
    general: 0.8,
    ambiente: 0.8,
    efectos: 0.9,
    brightness: 1,
    text: 1,
    captions: true,
    calm: false,
    help: true,
    name: '',
    difficulty: 'media',
    publish: 'sin-preguntar'
};
const KEY = 'km17.ajustes';

export function loadSettings(store: Store): Settings {
    const s = { ...DEFAULTS };
    try {
        const raw = JSON.parse(store.getItem(KEY) ?? '{}') as Record<string, unknown>;
        for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
            if (typeof raw[k] === typeof DEFAULTS[k]) (s as Record<string, unknown>)[k] = raw[k];
        }
        if (!['baja', 'media', 'alta'].includes(s.quality)) s.quality = 'baja';
        if (!DIFFICULTIES.includes(s.difficulty)) s.difficulty = 'media';
        if (!isName(s.name)) s.name = '';
        if (!['si', 'no'].includes(s.publish)) s.publish = 'sin-preguntar';
    } catch {
        // Ajustes ilegibles: se usan los de fábrica.
    }
    return s;
}
export function saveSettings(store: Store, s: Settings) {
    try {
        store.setItem(KEY, JSON.stringify(s));
    } catch {
        // Sin guardado: valen hasta cerrar.
    }
}
/** localStorage, o memoria si el navegador lo bloquea. */
export function openStore(): { store: Store; lasting: boolean } {
    try {
        const s = window.localStorage;
        s.setItem('km17.prueba', '1');
        s.removeItem('km17.prueba');
        return { store: s, lasting: true };
    } catch {
        const m = new Map<string, string>();
        return {
            store: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) },
            lasting: false
        };
    }
}
