// El cansancio al correr. No se guarda: al continuar se arranca con aire.
export interface Stamina {
    /** De 0, sin aire, a 1. */
    level: number;
    /** Se quedó sin aire: no corre hasta recuperar un poco. */
    spent: boolean;
    /** Segundos desde que dejó de correr. */
    rest: number;
}
/** Segundos que se puede correr de corrido. */
export const RUN_TIME = 7;
/** Hay que recuperar esto para volver a correr después de quedarse sin aire. */
export const SECOND_WIND = 0.3;

export const fresh = (): Stamina => ({ level: 1, spent: false, rest: 0 });

/** Avanza el tiempo. Devuelve si en este cuadro se corre. */
export function breathe(s: Stamina, wants: boolean, dt: number): boolean {
    if (wants && !s.spent) {
        s.rest = 0;
        s.level = Math.max(0, s.level - dt / RUN_TIME);
        if (s.level === 0) s.spent = true;
        return true;
    }
    s.rest += dt;
    // El aire vuelve de a poco y cada vez más rápido: unos 7 segundos de vacío a lleno.
    const speed = Math.min(1, Math.max(0, s.rest - 0.5) / 2.5);
    s.level = Math.min(1, s.level + speed * 0.2 * dt);
    if (s.spent && s.level >= SECOND_WIND) s.spent = false;
    return false;
}
