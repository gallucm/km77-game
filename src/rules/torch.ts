// La pila de la linterna en locura. En media y difícil no se gasta.
import type { Game } from './game.ts';

/** Segundos de luz con la batería llena. */
export const FULL_LIGHT = 180;
/** Al llegar queda un cuarto: apenas alcanza para encontrar la primera pila. */
export const FIRST_LIGHT = 45;
/** Lo que suma cada pila tirada en el pasto. */
export const CELL_LIGHT = 72;
/** Por debajo de esto la luz baja y falla. */
export const WEAK_LIGHT = 14;

/** Gasta `dt` segundos de linterna encendida. Devuelve si se acaba de agotar. */
export function burn(g: Game, dt: number): boolean {
    if (g.difficulty !== 'locura' || g.battery <= 0) return false;
    g.battery = Math.max(0, g.battery - dt);
    return g.battery === 0;
}
export const hasLight = (g: Game) => g.difficulty !== 'locura' || g.battery > 0;
/** Cuánta batería queda, de 0 a 1. */
export const charge = (g: Game) => Math.min(1, g.battery / FULL_LIGHT);
/** Brillo de la linterna, de 0 a 1: baja de a poco con la batería, y de golpe al final. */
export const torchPower = (g: Game) =>
    g.difficulty === 'locura' ? Math.min(1, 0.3 + (0.7 * g.battery) / WEAK_LIGHT) * (0.6 + 0.4 * charge(g)) : 1;
