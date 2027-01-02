// La pila de la linterna en locura. En media y difícil no se gasta.
import type { Game } from './game.ts';

/** Segundos de luz al llegar: apenas alcanza para encontrar la primera pila. */
export const FIRST_LIGHT = 35;
/** Lo que suma cada pila tirada en el pasto. */
export const CELL_LIGHT = 70;
/** Por debajo de esto la luz baja y falla. */
export const WEAK_LIGHT = 14;

/** Gasta `dt` segundos de linterna encendida. Devuelve si se acaba de agotar. */
export function burn(g: Game, dt: number): boolean {
    if (g.difficulty !== 'locura' || g.battery <= 0) return false;
    g.battery = Math.max(0, g.battery - dt);
    return g.battery === 0;
}
export const hasLight = (g: Game) => g.difficulty !== 'locura' || g.battery > 0;
/** Brillo de la linterna, de 0 a 1. */
export const torchPower = (g: Game) => (g.difficulty === 'locura' ? Math.min(1, 0.3 + (0.7 * g.battery) / WEAK_LIGHT) : 1);
/** Cargas que se muestran: una por pila, contando la que está por la mitad. */
export const charges = (g: Game) => Math.ceil(g.battery / CELL_LIGHT);
