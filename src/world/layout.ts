// El predio como datos: medidas en metros, sin Three.js. Lo leen la imagen, las colisiones y las pruebas.
// De espaldas al portón se mira hacia -z: el cobertizo queda en +x y el pozo en -x.
import type { CellId, Draw, HiddenId, KeyId, KeySpotId, SpotId } from '../rules/draw.ts';
import type { CheckpointId, DoorId, Game, TargetId } from '../rules/game.ts';

export type V3 = [number, number, number];
export type MatId =
    | 'pared'
    | 'interior'
    | 'piso'
    | 'marco'
    | 'piedra'
    | 'chapa'
    | 'valla'
    | 'corteza'
    | 'cemento'
    | 'hierro'
    | 'oxido'
    | 'tierra'
    | 'tela'
    | 'vidrio';

export interface Solid {
    shape: 'box' | 'cyl' | 'gable';
    /** Centro. En `gable`, centro de la base. */
    c: V3;
    /** Ancho, alto y profundidad. */
    s: V3;
    m: MatId;
    r?: V3;
    /** Choca con quien camina y tapa la vista. */
    hard: boolean;
    /** Tamaño de la grilla para la luz precalculada. */
    cell?: number;
    /** Gira la textura un cuarto de vuelta. */
    turn?: boolean;
    /** Textura alineada con el mundo: los paños de una misma pared siguen el dibujo. */
    flush?: boolean;
}

export const EYE = 1.62;
export const RADIUS = 0.27;
export const REACH = 2.6;
export const FENCE = { x0: -16, x1: 16, z0: -25, z1: 9 };
export const EXIT_Z = 12.6;
export const CABIN = { x0: -4.2, x1: 4.2, z0: -15.2, z1: -6, floor: 0.12, top: 2.75 };
export const SHED = { x0: 7, x1: 13, z0: -11, z1: -5.5, top: 2.7 };
export const HATCH = { x0: 1.7, x1: 2.9, z0: -14.6, z1: -12.2 };
export const BASEMENT = { x0: -1.3, x1: 3.9, z0: -20.4, z1: -15.2, floor: -2.6, top: -0.3 };
export const GATE_HALF = 2.35;
export const WELL: V3 = [-9.5, 0, -9];

const solids: Solid[] = [];
const box = (c: V3, s: V3, m: MatId, o: Partial<Solid> = {}) => solids.push({ shape: 'box', c, s, m, hard: !o.r, ...o });
const span = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: MatId, o: Partial<Solid> = {}) =>
    box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], m, o);
const cyl = (c: V3, d: number, h: number, m: MatId, o: Partial<Solid> = {}) =>
    solids.push({ shape: 'cyl', c, s: [d, h, d], m, hard: !o.r, ...o });

type Hole = { a: number; b: number; y0: number; y1: number };
/** Pared a lo largo de un eje, con aberturas. `m2` es el lado de adentro. */
function wall(
    axis: 'x' | 'z',
    a: number,
    b: number,
    at: number,
    side: 1 | -1,
    y0: number,
    y1: number,
    m: MatId,
    m2: MatId,
    holes: Hole[] = []
) {
    const cuts = [...new Set([a, b, ...holes.flatMap((h) => [h.a, h.b])])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
        const [p, q] = [cuts[i]!, cuts[i + 1]!];
        const hole = holes.find((h) => h.a <= p && h.b >= q);
        const parts = hole
            ? [
                  [y0, hole.y0],
                  [hole.y1, y1]
              ]
            : [[y0, y1]];
        for (const [u, v] of parts as [number, number][]) {
            if (v - u < 0.01) continue;
            // Dos hojas: la de afuera hacia `side`, la de adentro del otro lado.
            for (const [d, mat] of [
                [side * 0.05, m],
                [-side * 0.05, m2]
            ] as [number, MatId][]) {
                const o = { cell: 0.5, flush: true };
                if (axis === 'x') span(p, q, u, v, at + d - 0.05, at + d + 0.05, mat, o);
                else span(at + d - 0.05, at + d + 0.05, u, v, p, q, mat, o);
            }
        }
    }
}

// --- Cabaña -------------------------------------------------------------
const C = CABIN;
/** Ventanas: centro a lo largo de la pared, eje y hacia dónde queda el afuera. */
export interface Window {
    axis: 'x' | 'z';
    /** Centro de la abertura, en el medio de la pared. */
    p: V3;
    side: 1 | -1;
}
export const WINDOW = { half: 0.52, y0: 1.06, y1: 2.12 };
export const WINDOWS: readonly Window[] = [
    { axis: 'x', p: [3.05, 1.59, C.z1 - 0.1], side: 1 },
    { axis: 'z', p: [C.x0 + 0.1, 1.59, -8], side: -1 },
    { axis: 'z', p: [C.x1 - 0.1, 1.59, -11.4], side: 1 }
];
const opening = (i: number): Hole => {
    const w = WINDOWS[i]!;
    const c = w.axis === 'x' ? w.p[0] : w.p[2];
    return { a: c - WINDOW.half, b: c + WINDOW.half, y0: WINDOW.y0, y1: WINDOW.y1 };
};
const DOOR: Hole = { a: -0.75, b: 0.75, y0: 0, y1: 2.15 };
wall('x', C.x0, C.x1, C.z1 - 0.1, 1, 0, C.top + 0.1, 'pared', 'interior', [DOOR, opening(0)]);
wall('x', C.x0, C.x1, C.z0 + 0.1, -1, 0, C.top + 0.1, 'pared', 'interior');
wall('z', C.z0 + 0.2, C.z1 - 0.2, C.x0 + 0.1, -1, 0, C.top + 0.1, 'pared', 'interior', [opening(1)]);
wall('z', C.z0 + 0.2, C.z1 - 0.2, C.x1 - 0.1, 1, 0, C.top + 0.1, 'pared', 'interior', [opening(2)]);
// Carpintería de las ventanas: cajón, tapajuntas de los dos lados, alféizar, hoja y travesaños.
for (const w of WINDOWS) {
    const c = w.axis === 'x' ? w.p[0] : w.p[2];
    const at = w.axis === 'x' ? w.p[2] : w.p[0];
    // `u` a lo largo de la pared desde el centro; `d` hacia afuera desde el medio de la pared.
    const put = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => {
        const [a, b] = [at + d0 * w.side, at + d1 * w.side].sort((p, q) => p - q) as [number, number];
        if (w.axis === 'x') span(c + u0, c + u1, y0, y1, a, b, 'marco', { hard: false });
        else span(a, b, y0, y1, c + u0, c + u1, 'marco', { hard: false });
    };
    const { half: h, y0, y1 } = WINDOW;
    const mid = (y0 + y1) / 2;
    for (const s of [-1, 1]) {
        const side = (from: number, to: number): [number, number] => (s > 0 ? [from, to] : [-to, -from]);
        put(...side(h - 0.03, h), y0, y1, -0.1, 0.1);
        put(...side(h - 0.02, h + 0.09), y0 - 0.02, y1 + 0.02, 0.1, 0.135);
        put(...side(h - 0.02, h + 0.08), y0 - 0.02, y1 + 0.02, -0.13, -0.1);
        put(...side(h - 0.085, h - 0.03), y0 + 0.03, y1 - 0.03, 0.005, 0.045);
    }
    put(-h, h, y1 - 0.03, y1, -0.1, 0.1);
    put(-h, h, y0, y0 + 0.03, -0.1, 0.1);
    put(-h - 0.13, h + 0.13, y1 - 0.02, y1 + 0.11, 0.1, 0.15);
    put(-h - 0.1, h + 0.1, y1 - 0.02, y1 + 0.08, -0.14, -0.1);
    put(-h - 0.14, h + 0.14, y0 - 0.07, y0 - 0.01, 0.08, 0.2);
    put(-h - 0.11, h + 0.11, y0 - 0.05, y0 - 0.005, -0.19, -0.08);
    put(-h + 0.085, h - 0.085, y1 - 0.085, y1 - 0.03, 0.005, 0.045);
    put(-h + 0.085, h - 0.085, y0 + 0.03, y0 + 0.095, 0.005, 0.045);
    put(-0.014, 0.014, y0 + 0.095, y1 - 0.085, 0.01, 0.04);
    put(-h + 0.085, h - 0.085, mid - 0.014, mid + 0.014, 0.008, 0.042);
}
// Piso con el hueco de la compuerta.
for (const [x0, x1, z0, z1] of [
    [C.x0 + 0.2, HATCH.x0, C.z0 + 0.2, C.z1 - 0.2],
    [HATCH.x1, C.x1 - 0.2, C.z0 + 0.2, C.z1 - 0.2],
    [HATCH.x0, HATCH.x1, HATCH.z1, C.z1 - 0.2],
    [HATCH.x0, HATCH.x1, C.z0 + 0.2, HATCH.z0]
] as const) {
    span(x0, x1, -0.05, C.floor, z0, z1, 'piso', { cell: 0.35 });
}
span(-0.75, 0.75, -0.05, C.floor, C.z1 - 0.2, C.z1, 'piso');
span(C.x0, C.x1, C.top, C.top + 0.08, C.z0, C.z1, 'interior', { turn: true });
// Esquineros, zócalo de piedra y marco de la puerta.
for (const x of [C.x0, C.x1]) for (const z of [C.z0, C.z1]) span(x - 0.1, x + 0.1, 0, C.top + 0.1, z - 0.1, z + 0.1, 'marco');
for (const z of [C.z0 - 0.06, C.z1 + 0.06]) {
    if (z > -10) {
        span(C.x0, -2.3, 0, 0.32, z - 0.08, z + 0.08, 'piedra');
        span(2.3, C.x1, 0, 0.32, z - 0.08, z + 0.08, 'piedra');
    } else span(C.x0, C.x1, 0, 0.32, z - 0.08, z + 0.08, 'piedra');
}
for (const x of [C.x0 - 0.06, C.x1 + 0.06]) span(x - 0.08, x + 0.08, 0, 0.32, C.z0, C.z1, 'piedra');
for (const x of [-0.82, 0.82]) span(x - 0.07, x + 0.07, 0, 2.22, C.z1 - 0.24, C.z1 + 0.05, 'marco');
span(-0.89, 0.89, 2.15, 2.3, C.z1 - 0.24, C.z1 + 0.05, 'marco');
// Vigas del techo, adentro.
for (const z of [-7.9, -10.5, -13.1]) span(C.x0 + 0.2, C.x1 - 0.2, C.top - 0.17, C.top, z - 0.08, z + 0.08, 'marco');
// Techo a dos aguas y tímpanos.
const roof = (x0: number, x1: number, z0: number, z1: number, base: number, rise: number, over: number) => {
    const half = (x1 - x0) / 2;
    const cx = (x0 + x1) / 2;
    const a = Math.atan2(rise, half);
    const len = Math.hypot(half, rise) + over;
    for (const d of [-1, 1]) {
        const mid = len / 2;
        const px = cx + d * Math.cos(a) * mid;
        const py = base + rise - Math.sin(a) * mid + 0.06;
        box([px, py, (z0 + z1) / 2], [len, 0.07, z1 - z0 + over * 2], 'chapa', { r: [0, 0, -d * a], turn: true });
        for (const z of [z0 - over + 0.04, z1 + over - 0.04]) {
            box([px, py - 0.09, z], [len, 0.14, 0.05], 'marco', { r: [0, 0, -d * a] });
        }
    }
    for (const z of [z0 + 0.1, z1 - 0.1]) {
        solids.push({ shape: 'gable', c: [cx, base, z], s: [x1 - x0, rise, 0.16], m: 'pared', hard: false });
    }
};
roof(C.x0, C.x1, C.z0, C.z1, C.top + 0.08, 1.45, 0.42);
// Chimenea.
span(-3.1, -2.4, 2.9, 5, -14.6, -13.9, 'piedra');
// Porche.
span(-2.3, 2.3, -0.05, C.floor, C.z1, -4.4, 'piso', { cell: 0.35 });
for (const x of [-2.15, 2.15]) span(x - 0.07, x + 0.07, 0.1, 2.36, -4.6, -4.46, 'marco');
span(-2.3, 2.3, 2.34, 2.48, -4.6, -4.46, 'marco');
box([0, 2.64, -5.2], [4.9, 0.06, 1.85], 'chapa', { r: [0.16, 0, 0] });
for (const s of [-1, 1]) span(s > 0 ? 1.1 : -2.15, s > 0 ? 2.15 : -1.1, 0.72, 0.8, -4.57, -4.49, 'marco');
for (const x of [-1.85, -1.5, -1.17, 1.17, 1.5, 1.85]) span(x - 0.03, x + 0.03, 0.12, 0.74, -4.56, -4.5, 'marco');

// Muebles.
const legs = (x0: number, x1: number, z0: number, z1: number, y0: number, h: number, m: MatId = 'marco') => {
    for (const x of [x0 + 0.05, x1 - 0.05])
        for (const z of [z0 + 0.05, z1 - 0.05]) span(x - 0.035, x + 0.035, y0, h, z - 0.035, z + 0.035, m);
};
const F = C.floor;
// Escritorio, a la izquierda de quien entra.
span(-4, -3.3, F + 0.74, F + 0.8, -10.6, -9, 'marco');
span(-3.95, -3.35, F, F + 0.74, -10.55, -10.1, 'marco');
legs(-4, -3.3, -10.1, -9, F, F + 0.74);
// Aparador, a la derecha.
span(3.3, 4, F, F + 0.9, -9.8, -8.2, 'marco');
span(3.25, 4, F + 0.9, F + 0.95, -9.85, -8.15, 'marco');
for (const z of [-9.38, -8.62]) for (const y of [0.25, 0.65]) span(3.27, 3.31, F + y - 0.16, F + y + 0.16, z - 0.33, z + 0.33, 'interior');
for (const z of [-9.38, -8.62])
    for (const y of [0.25, 0.65]) span(3.235, 3.27, F + y - 0.012, F + y + 0.012, z - 0.07, z + 0.07, 'hierro', { hard: false });
// Mesa con dos bancos.
span(-1, 0.55, F + 0.72, F + 0.78, -11.1, -10.1, 'marco');
legs(-0.95, 0.5, -11.05, -10.15, F, F + 0.72);
for (const z of [-11.55, -9.65]) {
    span(-0.85, 0.4, F + 0.42, F + 0.47, z - 0.15, z + 0.15, 'marco');
    for (const x of [-0.7, 0.25]) span(x - 0.04, x + 0.04, F, F + 0.42, z - 0.12, z + 0.12, 'marco');
}
// Catre.
span(-4, -3.05, F + 0.28, F + 0.36, -14.95, -12.95, 'marco');
legs(-4, -3.05, -14.95, -12.95, F, F + 0.5);
// Cabecera de tablas; el colchón y la frazada van en details.ts.
for (const y of [0.55, 0.72]) span(-3.98, -3.07, F + y, F + y + 0.13, -14.95, -14.92, 'marco');
for (const x of [-3.95, -3.1]) span(x - 0.035, x + 0.035, F + 0.5, F + 0.92, -14.96, -14.89, 'marco');
// Cocina a leña y caño.
span(-1.1, -0.2, F, F + 0.1, -15, -14.3, 'piedra');
const iron = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    span(x0, x1, F + y0, F + y1, z0, z1, 'hierro', { hard: false });
span(-0.98, -0.32, F + 0.24, F + 0.82, -14.93, -14.42, 'hierro');
iron(-1.01, -0.29, 0.2, 0.25, -14.96, -14.39);
iron(-1.04, -0.26, 0.81, 0.85, -14.97, -14.36);
for (const x of [-0.95, -0.35]) for (const z of [-14.89, -14.46]) iron(x - 0.03, x + 0.03, 0.1, 0.2, z - 0.03, z + 0.03);
// Puerta del fuego a la izquierda, horno a la derecha y cenicero abajo.
iron(-0.95, -0.69, 0.44, 0.76, -14.42, -14.395);
iron(-0.92, -0.72, 0.53, 0.72, -14.395, -14.385);
iron(-0.64, -0.35, 0.3, 0.76, -14.42, -14.395);
iron(-0.61, -0.38, 0.34, 0.72, -14.395, -14.385);
iron(-0.95, -0.69, 0.28, 0.4, -14.42, -14.395);
for (let i = 0; i < 4; i++) iron(-0.9 + i * 0.05, -0.875 + i * 0.05, 0.465, 0.505, -14.397, -14.388);
for (const [x0, x1, y] of [
    [-0.74, -0.71, 0.6],
    [-0.6, -0.39, 0.67],
    [-0.87, -0.77, 0.34]
] as const)
    iron(x0, x1, y - 0.01, y + 0.012, -14.385, -14.35);
iron(-1.04, -0.26, 0.77, 0.79, -14.35, -14.33);
for (const x of [-1.02, -0.28]) iron(x - 0.01, x + 0.01, 0.77, 0.79, -14.42, -14.34);
// Hornallas y caño con sus uniones.
for (const [x, z, d] of [
    [-0.82, -14.56, 0.24],
    [-0.47, -14.62, 0.2]
] as const) {
    cyl([x, F + 0.852, z], d, 0.012, 'hierro', { hard: false });
    cyl([x, F + 0.86, z], d * 0.55, 0.01, 'hierro', { hard: false });
}
cyl([-0.65, 1.95, -14.82], 0.14, 1.9, 'hierro', { hard: false });
for (const y of [1.0, 1.65, 2.35]) cyl([-0.65, y, -14.82], 0.16, 0.04, 'hierro', { hard: false });
// Baranda de la compuerta.
for (const x of [HATCH.x0 - 0.05, HATCH.x1 + 0.05]) {
    span(x - 0.035, x + 0.035, F + 0.82, F + 0.9, HATCH.z0 - 0.08, HATCH.z1, 'marco');
    span(x - 0.025, x + 0.025, F + 0.42, F + 0.48, HATCH.z0, HATCH.z1, 'marco');
    for (const z of [HATCH.z0 - 0.05, -13.4, HATCH.z1 - 0.04]) span(x - 0.04, x + 0.04, F, F + 0.9, z - 0.04, z + 0.04, 'marco');
}
span(HATCH.x0, HATCH.x1, F + 0.82, F + 0.9, HATCH.z0 - 0.08, HATCH.z0 - 0.02, 'marco');
span(HATCH.x0, HATCH.x1, F + 0.42, F + 0.48, HATCH.z0 - 0.08, HATCH.z0 - 0.02, 'marco');

// --- Sótano -------------------------------------------------------------
const B = BASEMENT;
const STAIRS = { z0: C.z0, z1: HATCH.z1, y0: B.floor, y1: F };
const STEPS = 13;
for (let i = 0; i < STEPS; i++) {
    const z1 = STAIRS.z1 - (i * 3) / STEPS;
    const y = F - ((i + 1) * (F - B.floor)) / STEPS;
    span(HATCH.x0, HATCH.x1, y - 0.06, y, z1 - 3 / STEPS - 0.03, z1, 'marco', { hard: false });
}
span(HATCH.x0 - 0.15, HATCH.x0, B.floor, -0.05, C.z0, HATCH.z1 + 0.15, 'piedra');
span(HATCH.x1, HATCH.x1 + 0.15, B.floor, -0.05, C.z0, HATCH.z1 + 0.15, 'piedra');
span(HATCH.x0, HATCH.x1, B.floor, -0.05, HATCH.z1, HATCH.z1 + 0.15, 'piedra');
span(HATCH.x0, HATCH.x1, B.floor - 0.1, B.floor, C.z0, HATCH.z1, 'cemento');
span(B.x0, B.x1, B.floor - 0.1, B.floor, B.z0, B.z1, 'cemento', { cell: 0.35 });
// Cielorraso con la rejilla por donde entra la luna.
export const GRATE = { x0: 0.6, x1: 1.4, z0: -18.4, z1: -17.6 };
for (const [x0, x1, z0, z1] of [
    [B.x0, GRATE.x0, B.z0, B.z1],
    [GRATE.x1, B.x1, B.z0, B.z1],
    [GRATE.x0, GRATE.x1, B.z0, GRATE.z0],
    [GRATE.x0, GRATE.x1, GRATE.z1, B.z1]
] as const) {
    span(x0, x1, B.top, -0.06, z0, z1, 'cemento');
}
for (let i = 0; i < 6; i++)
    span(GRATE.x0, GRATE.x1, -0.06, -0.02, GRATE.z0 + 0.08 + i * 0.13, GRATE.z0 + 0.1 + i * 0.13, 'hierro', { hard: false });
wall('x', B.x0, B.x1, B.z0 - 0.1, -1, B.floor, B.top, 'piedra', 'piedra');
wall('x', B.x0, B.x1, B.z1 + 0.1, 1, B.floor, B.top, 'piedra', 'piedra', [{ a: HATCH.x0, b: HATCH.x1, y0: B.floor, y1: B.top }]);
wall('z', B.z0 - 0.2, B.z1 + 0.2, B.x0 - 0.1, -1, B.floor, B.top, 'piedra', 'piedra');
wall('z', B.z0 - 0.2, B.z1 + 0.2, B.x1 + 0.1, 1, B.floor, B.top, 'piedra', 'piedra');
for (const z of [-16.6, -19.2]) span(B.x0, B.x1, B.top - 0.16, B.top, z - 0.07, z + 0.07, 'marco', { hard: false });
// Estantería, cajones y tablero viejo.
const shelf = (x0: number, x1: number, z0: number, z1: number, y0: number, levels: number[]) => {
    for (const y of levels) span(x0, x1, y0 + y - 0.04, y0 + y, z0, z1, 'marco');
    for (const x of [x0 + 0.03, x1 - 0.03])
        for (const z of [z0 + 0.03, z1 - 0.03]) span(x - 0.03, x + 0.03, y0, y0 + Math.max(...levels), z - 0.03, z + 0.03, 'marco');
};
shelf(B.x0, B.x0 + 0.42, -18.8, -16.9, B.floor, [0.3, 0.9, 1.5]);
const crate = (c: V3, s: V3) => {
    box([c[0], c[1] + s[1] / 2, c[2]], s, 'interior');
    for (const y of [0.05, s[1] - 0.05]) box([c[0], c[1] + y, c[2]], [s[0] + 0.03, 0.07, s[2] + 0.03], 'marco');
};
crate([0.2, B.floor, -19.55], [0.9, 0.6, 0.55]);
crate([3.15, B.floor, -19.75], [0.45, 0.42, 0.45]);
crate([2.5, B.floor, -17.2], [0.6, 0.5, 0.6]);
span(3.78, 3.9, B.floor + 1, B.floor + 1.75, -18.1, -17.5, 'oxido');
// Puerta, bisagras, palanca y caños del tablero viejo.
const fuse = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: MatId = 'hierro') =>
    span(x0, x1, B.floor + y0, B.floor + y1, z0, z1, m, { hard: false });
fuse(3.765, 3.78, 1.04, 1.71, -18.06, -17.54, 'oxido');
for (const y of [1.16, 1.53]) fuse(3.755, 3.78, y, y + 0.07, -17.56, -17.53);
fuse(3.745, 3.765, 1.33, 1.42, -18.02, -17.99);
fuse(3.82, 3.86, 1.75, 2.3, -17.7, -17.66);
fuse(3.82, 3.86, 1.75, 2.3, -17.95, -17.91);

// --- Cobertizo ----------------------------------------------------------
const S = SHED;
export const SHED_DOOR: Hole = { a: 8, b: 9.6, y0: 0, y1: 2.2 };
wall('x', S.x0, S.x1, S.z1 - 0.1, 1, 0, S.top, 'pared', 'pared', [SHED_DOOR]);
wall('x', S.x0, S.x1, S.z0 + 0.1, -1, 0, S.top, 'pared', 'pared');
wall('z', S.z0 + 0.2, S.z1 - 0.2, S.x0 + 0.1, -1, 0, S.top, 'pared', 'pared');
wall('z', S.z0 + 0.2, S.z1 - 0.2, S.x1 - 0.1, 1, 0, S.top, 'pared', 'pared');
for (const x of [S.x0, S.x1]) for (const z of [S.z0, S.z1]) span(x - 0.09, x + 0.09, 0, S.top, z - 0.09, z + 0.09, 'marco');
for (const x of [7.93, 9.67]) span(x - 0.07, x + 0.07, 0, 2.27, S.z1 - 0.22, S.z1 + 0.04, 'marco');
span(7.86, 9.74, 2.2, 2.35, S.z1 - 0.22, S.z1 + 0.04, 'marco');
span(S.x0 + 0.2, S.x1 - 0.2, -0.02, 0.015, S.z0 + 0.2, S.z1 - 0.2, 'tierra', { hard: false, cell: 0.35 });
for (const z of [-7.3, -9.2]) span(S.x0 + 0.2, S.x1 - 0.2, S.top - 0.16, S.top, z - 0.07, z + 0.07, 'marco');
roof(S.x0, S.x1, S.z0, S.z1, S.top, 0.9, 0.3);
shelf(7.2, 7.62, -9.7, -7.7, 0, [0.35, 1.25]);
crate([7.5, 0, -6.72], [0.5, 0.55, 0.45]);
span(9, 11.3, 0.84, 0.9, S.z0 + 0.2, -10.15, 'marco');
legs(9, 11.3, S.z0 + 0.2, -10.15, 0, 0.84);

// --- Leñera -------------------------------------------------------------
for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 11 - (row % 2); i++) {
        const z = -10.3 + i * 0.27 + (row % 2) * 0.135;
        const d = 0.2 + ((i * 7 + row * 3) % 5) * 0.014;
        solids.push({ shape: 'cyl', c: [13.5, 0.14 + row * 0.215, z], s: [d, 0.72, d], m: 'corteza', r: [0, 0, Math.PI / 2], hard: false });
    }
}
for (const z of [-10.5, -7.35]) for (const x of [13.18, 13.82]) span(x - 0.04, x + 0.04, 0, 1.5, z - 0.04, z + 0.04, 'marco');
box([13.5, 1.56, -8.92], [1, 0.05, 3.5], 'chapa', { r: [0, 0, -0.12], turn: true });
crate([13.55, 0, -6.35], [0.65, 0.55, 0.6]);

// --- Pozo ---------------------------------------------------------------
for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    box([WELL[0] + Math.cos(a) * 1, 0.42, WELL[2] + Math.sin(a) * 1], [0.28, 0.86, 0.47], 'piedra', { r: [0, -a, 0] });
    box([WELL[0] + Math.cos(a) * 1, 0.88, WELL[2] + Math.sin(a) * 1], [0.36, 0.1, 0.5], 'cemento', { r: [0, -a, 0] });
}
for (const s of [-1, 1]) span(WELL[0] + s * 1.02 - 0.06, WELL[0] + s * 1.02 + 0.06, 0, 2.15, WELL[2] - 0.06, WELL[2] + 0.06, 'marco');
cyl([WELL[0], 1.75, WELL[2]], 0.16, 2, 'corteza', { r: [0, 0, Math.PI / 2] });
for (const s of [-1, 1]) box([WELL[0], 2.3, WELL[2] + s * 0.42], [2.5, 0.05, 1], 'marco', { r: [s * 0.5, 0, 0] });
// Soporte de la placa, del lado del camino.
span(-8.06, -7.94, 0, 1.75, -7.56, -7.44, 'marco');
// Tocón.
cyl([-11.2, 0.25, -11.7], 0.62, 0.5, 'corteza');

// --- Portón -------------------------------------------------------------
for (const s of [-1, 1]) {
    span(s * 2.65 - 0.3, s * 2.65 + 0.3, 0, 3.1, 8.7, 9.3, 'piedra', { cell: 0.3 });
    span(s * 2.65 - 0.36, s * 2.65 + 0.36, 3.1, 3.22, 8.64, 9.36, 'cemento');
    // Corredor de salida.
    span(s * 2.9 - 0.1, s * 2.9 + 0.1, 0, 2.2, 9.3, 16, 'valla', { turn: false });
}
// Dintel doble: la hoja sube por el medio, entre dos guías altas.
for (const z of [8.77, 9.23]) span(-3.1, 3.1, 3.22, 3.5, z - 0.05, z + 0.05, 'oxido');
for (const x of [-2.42, 2.42]) for (const z of [8.85, 9.15]) span(x - 0.05, x + 0.05, 0, 5.5, z - 0.05, z + 0.05, 'hierro');
span(-2.6, 2.6, 5.5, 5.66, 8.78, 9.22, 'oxido');
// Cartel del kilómetro.
for (const x of [4.75, 6.25]) span(x - 0.06, x + 0.06, 0, 2.15, 7.34, 7.46, 'marco');
// Bloques caídos.
box([-4.7, 0.2, 7.85], [0.62, 0.4, 0.5], 'piedra', { r: [0, 0.25, 0], hard: true });
box([-5.3, 0.16, 7.5], [0.5, 0.32, 0.42], 'piedra', { r: [0, -0.5, 0], hard: true });
box([-4.35, 0.12, 7.25], [0.4, 0.24, 0.34], 'piedra', { r: [0.1, 0.9, 0.05], hard: true });

// --- Valla --------------------------------------------------------------
const FH = 2.5;
const fence = (x0: number, x1: number, z0: number, z1: number) => {
    const along = x1 - x0 > z1 - z0;
    const len = along ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i < n; i++) {
        const a = (len * i) / n;
        const b = (len * (i + 1)) / n;
        const h = FH + Math.sin(i * 2.7 + x0) * 0.08;
        if (along) {
            span(x0 + a, x0 + b, 0.05, h, z0, z1, 'valla', { cell: 0.8 });
            span(x0 + a - 0.07, x0 + a + 0.07, 0, FH + 0.15, z0 - 0.07, z1 + 0.07, 'marco');
        } else {
            span(x0, x1, 0.05, h, z0 + a, z0 + b, 'valla', { cell: 0.8 });
            span(x0 - 0.07, x1 + 0.07, 0, FH + 0.15, z0 + a - 0.07, z0 + a + 0.07, 'marco');
        }
    }
};
const E = FENCE;
fence(E.x0, -2.95, E.z1 - 0.04, E.z1 + 0.04);
fence(2.95, E.x1, E.z1 - 0.04, E.z1 + 0.04);
fence(E.x0, E.x1, E.z0 - 0.04, E.z0 + 0.04);
fence(E.x0 - 0.04, E.x0 + 0.04, E.z0, E.z1);
fence(E.x1 - 0.04, E.x1 + 0.04, E.z0, E.z1);

export const SOLIDS: readonly Solid[] = solids;

// --- Pinos dentro del predio ---------------------------------------------
/** x, z, altura, giro. */
export const YARD_TREES: readonly [number, number, number, number][] = [
    [-6.4, 4.6, 10.5, 0.4],
    [-11.8, 6, 12, 2.1],
    [-13.4, 0.6, 11, 4],
    [-9.2, 1.4, 9.5, 1.2],
    [-13.9, -6.2, 12.4, 5.3],
    [-7, -17.6, 11.6, 0.9],
    [-12.4, -18.6, 12.8, 3.3],
    [7.6, 1.2, 10.8, 2.8],
    [12.2, 4.8, 12.2, 1.7],
    [11.6, -1.4, 9.8, 4.6],
    [14.4, -14.6, 11.9, 0.2],
    [8.4, -15.4, 12.6, 5.9],
    [6, -21.4, 11.2, 2.4],
    [-3.4, -22.6, 12.1, 3.9],
    [12, -21.2, 10.6, 1.1]
];
const TRUNK = 0.24;

// --- Caminos ------------------------------------------------------------
/** Tramos de camino de tierra: desde, hasta y semiancho. */
export const PATHS: readonly [number, number, number, number, number][] = [
    [0, 30, 0, -4.6, 1.75],
    [0, -2.6, 8.8, -4.3, 0.95],
    [8.8, -4.3, 13.9, -5, 0.8],
    [0, -2.2, -6.4, -3.9, 0.85],
    [-6.4, -3.9, -7.6, -7, 0.85],
    [0.5, 6.6, 5.4, 6.3, 0.8]
];
export const onPath = (x: number, z: number, margin = 0) =>
    PATHS.some(([ax, az, bx, bz, w]) => {
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < w + margin;
    });

// --- Luces --------------------------------------------------------------
export type Zone = 'afuera' | 'cabana' | 'cobertizo' | 'sotano';
export interface Lamp {
    id: string;
    p: V3;
    color: number;
    /** Candelas. */
    power: number;
    range: number;
    zone: Zone;
    /** Farol a querosén, aplique, foco eléctrico o luna. */
    kind: 'poste' | 'colgante' | 'foco' | 'luna';
    /** Base del poste, si cuelga de uno. */
    post?: [number, number];
    /** Se apaga después de arrancar el generador. */
    dies?: true;
    /** Necesita corriente. */
    electric?: true;
}
const AMBER = 0xff9a45;
const arm = (id: string, x: number, z: number, side: 1 | -1, extra: Partial<Lamp> = {}): Lamp => ({
    id,
    p: [x + side * 0.42, 2.12, z],
    color: AMBER,
    power: 9,
    range: 8,
    zone: 'afuera',
    kind: 'poste',
    post: [x, z],
    ...extra
});
export const LAMPS: readonly Lamp[] = [
    arm('camino-1', 2.35, 3.4, -1, { dies: true }),
    arm('camino-2', -2.35, 0.2, 1, { dies: true }),
    arm('camino-3', 2.35, -2, -1, { dies: true }),
    arm('senda-cobertizo', 6.2, -2.9, 1, { dies: true }),
    arm('senda-pozo', -5.1, -4.5, -1, { dies: true }),
    arm('cartel', 4.3, 7.5, 1, { power: 8 }),
    { id: 'porton', p: [-2.05, 2.25, 8.3], color: AMBER, power: 6.5, range: 7, zone: 'afuera', kind: 'colgante' },
    { id: 'porche', p: [-1.35, 2.12, -5.25], color: AMBER, power: 9, range: 7.5, zone: 'afuera', kind: 'colgante' },
    { id: 'cabana', p: [-0.2, 2.02, -10.6], color: 0xffbe85, power: 21, range: 12, zone: 'cabana', kind: 'colgante' },
    { id: 'cobertizo', p: [10.75, 2.2, -5.1], color: AMBER, power: 7, range: 7, zone: 'afuera', kind: 'colgante' },
    arm('lenera', 14.7, -5.4, -1, { power: 8 }),
    { id: 'pozo', p: [-9.1, 1.68, -8.6], color: AMBER, power: 7, range: 7.5, zone: 'afuera', kind: 'colgante' },
    { id: 'sotano', p: [1, -0.55, -18], color: 0x8fb4ff, power: 7, range: 8, zone: 'sotano', kind: 'luna' },
    { id: 'foco-cobertizo', p: [10, 2.4, -8.2], color: 0xfff0cf, power: 15, range: 9, zone: 'cobertizo', kind: 'foco', electric: true },
    { id: 'foco-porton', p: [0, 3.2, 7.55], color: 0xdfeaff, power: 46, range: 17, zone: 'afuera', kind: 'foco', electric: true }
];
export const HANDWHEEL: V3 = [-2.65, 1.22, 8.62];
export const PANEL: V3 = [2.65, 1.42, 8.66];
export const GENERATOR: V3 = [11.35, 0.72, -6.75];

// Postes de los faroles, que también chocan, y los hierros de donde cuelgan.
const bit = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: MatId): Solid => ({
    shape: 'box',
    c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    s: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)],
    m,
    hard: false
});
const rod = (p: V3, top: number) => bit(p[0] - 0.01, p[0] + 0.01, p[1] + 0.2, top, p[2] - 0.01, p[2] + 0.01, 'hierro');
const postSolids: Solid[] = LAMPS.filter((l) => l.kind === 'poste' || l.kind === 'colgante').flatMap((l) => {
    const [x, y, z] = l.p;
    if (!l.post) {
        if (l.id === 'cabana') return [rod(l.p, CABIN.top)];
        if (l.id === 'porche') return [rod(l.p, 2.64)];
        if (l.id === 'pozo') return [rod(l.p, 2.3)];
        const wall = l.id === 'porton' ? 8.72 : -5.5;
        const top = l.id === 'porton' ? 3.34 : y + 0.28;
        return [rod(l.p, top), bit(x - 0.02, x + 0.02, top - 0.02, top + 0.02, z, wall, 'hierro')];
    }
    const [px] = l.post;
    return [
        { shape: 'box', c: [px, 1.25, z], s: [0.13, 2.5, 0.13], m: 'marco', hard: true },
        bit(px - Math.sign(px - x) * 0.05, x, 2.36, 2.41, z - 0.03, z + 0.03, 'marco'),
        rod(l.p, 2.38),
        // Puntal en diagonal.
        {
            shape: 'box',
            c: [(px + x) / 2 + (px - x) * 0.2, 2.24, z],
            s: [0.3, 0.035, 0.035],
            m: 'marco',
            hard: false,
            r: [0, 0, px > x ? -0.85 : 0.85]
        }
    ];
});

// --- Escondites ---------------------------------------------------------
/** Punto de apoyo del objeto y giro. */
export const SPOT_PLACE: Record<SpotId, { p: V3; yaw: number }> = {
    'cobertizo-1': { p: [7.42, 1.25, -8.6], yaw: 1.3 },
    'cobertizo-2': { p: [12.3, 0.02, -10.3], yaw: -0.6 },
    'cobertizo-3': { p: [7.55, 0.02, -10.25], yaw: 0.7 },
    'cobertizo-4': { p: [7.5, 0.02, -6.1], yaw: 1.7 },
    'sotano-1': { p: [0.2, B.floor + 0.63, -19.55], yaw: 0.3 },
    'sotano-2': { p: [0.15, B.floor, -20.08], yaw: 0.1 },
    'sotano-3': { p: [-0.9, B.floor, -15.7], yaw: 0.9 },
    'sotano-4': { p: [3.55, B.floor, -20.1], yaw: 0.8 },
    'patio-1': { p: [13.55, 0.58, -6.35], yaw: 0.5 },
    'patio-2': { p: [-11.2, 0.5, -11.7], yaw: 0.4 },
    'patio-3': { p: [-2.5, 0, -15.75], yaw: 0.2 },
    'patio-4': { p: [-4.7, 0.4, 7.85], yaw: 0.25 }
};
/** Centro de la llave, hacia dónde mira y si cuelga de una pared o está parada en un mueble. */
export const KEY_PLACE: Record<KeySpotId, { p: V3; yaw: number; on: 'pared' | 'mueble' }> = {
    'casa-1': { p: [-3.55, F + 0.98, -9.3], yaw: Math.PI / 2, on: 'mueble' },
    'casa-2': { p: [3.55, F + 1.13, -8.45], yaw: -Math.PI / 2, on: 'mueble' },
    'casa-3': { p: [0.8, 1.5, -14.97], yaw: 0, on: 'pared' },
    'casa-4': { p: [-2.6, 1.5, -6.23], yaw: Math.PI, on: 'pared' },
    'casa-5': { p: [-3.97, 1.5, -12.1], yaw: Math.PI / 2, on: 'pared' },
    'casa-6': { p: [3.97, 1.5, -7.1], yaw: -Math.PI / 2, on: 'pared' },
    'afuera-1': { p: [1.3, 1.5, -5.97], yaw: 0, on: 'pared' },
    'afuera-2': { p: [14.7, 1.45, -5.31], yaw: 0, on: 'pared' }
};
/** Pilas tiradas en el pasto, cerca de los caminos. Las cuatro primeras rodean el lugar donde deja el auto. */
export const CELL_PLACE: Record<CellId, { p: V3; yaw: number }> = {
    'pila-1': { p: [-3.1, 0.035, 3.6], yaw: 0.6 },
    'pila-2': { p: [3.3, 0.035, 4.9], yaw: 2.1 },
    'pila-3': { p: [-3.3, 0.035, 6.5], yaw: 1.2 },
    'pila-4': { p: [3.4, 0.035, 0.8], yaw: 0.2 },
    'pila-5': { p: [-4.4, 0.035, -0.9], yaw: 2.6 },
    'pila-6': { p: [5, 0.035, -1.2], yaw: 1.7 },
    'pila-7': { p: [-9.9, 0.035, -5.2], yaw: 0.9 },
    'pila-8': { p: [-6.2, 0.035, -9.6], yaw: 2.9 },
    'pila-9': { p: [5.6, 0.035, -7.4], yaw: 0.4 },
    'pila-10': { p: [11.4, 0.035, -2.9], yaw: 1.4 },
    'pila-11': { p: [5.7, 0.035, -13.2], yaw: 2.3 },
    'pila-12': { p: [-4.9, 0.035, -16.6], yaw: 1.1 }
};
/** Placas y papeles: centro, giro y tamaño. */
export const SHEETS = {
    'placa-entrada': { p: [5.05, 1.12, 7.3] as V3, yaw: Math.PI, w: 0.36, h: 0.48 },
    'placa-luz': { p: [-1.35, 1.5, -5.96] as V3, yaw: 0, w: 0.36, h: 0.48 },
    'placa-maquina': { p: [11.35, 1.5, -5.46] as V3, yaw: 0, w: 0.36, h: 0.48 },
    'placa-agua': { p: [-8, 1.42, -7.42] as V3, yaw: 0, w: 0.36, h: 0.48 },
    croquis: { p: [-3.97, 1.72, -10.15] as V3, yaw: Math.PI / 2, w: 1.1, h: 0.88 },
    registro: { p: [3.97, 1.78, -9.1] as V3, yaw: -Math.PI / 2, w: 0.96, h: 0.81 },
    lamina: { p: [-2.05, 1.7, -14.97] as V3, yaw: 0, w: 0.9, h: 0.65 },
    hoja: { p: [-5.6, 0.03, -3.35] as V3, yaw: 0.5, w: 0.3, h: 0.4 },
    cartel: { p: [-2.65, 1.85, 8.66] as V3, yaw: Math.PI, w: 0.44, h: 0.3 }
} as const;

export const CHECKPOINT: Record<CheckpointId, { p: V3; yaw: number }> = {
    porton: { p: [0, 0, 4.2], yaw: Math.PI },
    cabana: { p: [0.4, F, -7.8], yaw: 0 },
    cobertizo: { p: [8.8, 0, -3.9], yaw: 0 },
    sotano: { p: [0.9, F, -12.6], yaw: 0 },
    patio: { p: [0, 0, -2.4], yaw: 0 }
};
export const START = { p: [0, 0, 2.6] as V3, yaw: Math.PI };

// --- Colisiones ---------------------------------------------------------
export interface Aabb {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
}
const aabb = (s: Solid): Aabb => {
    const yaw = s.r?.[1] ?? 0;
    const hx = (Math.abs(Math.cos(yaw)) * s.s[0] + Math.abs(Math.sin(yaw)) * s.s[2]) / 2;
    const hz = (Math.abs(Math.sin(yaw)) * s.s[0] + Math.abs(Math.cos(yaw)) * s.s[2]) / 2;
    return { x0: s.c[0] - hx, x1: s.c[0] + hx, y0: s.c[1] - s.s[1] / 2, y1: s.c[1] + s.s[1] / 2, z0: s.c[2] - hz, z1: s.c[2] + hz };
};
const around = (x: number, z: number, r: number, y0: number, y1: number): Aabb => ({ x0: x - r, x1: x + r, y0, y1, z0: z - r, z1: z + r });
export const LAMP_POSTS: readonly Solid[] = postSolids;
/** Lo que tapa la vista y el paso, siempre. */
export const WALLS: readonly Aabb[] = [
    ...solids.filter((s) => s.hard).map(aabb),
    ...postSolids.filter((s) => s.hard).map(aabb),
    ...YARD_TREES.map(([x, z]) => around(x, z, TRUNK, 0, 9)),
    { x0: GENERATOR[0] - 0.6, x1: GENERATOR[0] + 0.6, y0: 0, y1: 1.25, z0: GENERATOR[2] - 0.48, z1: GENERATOR[2] + 0.48 },
    // El vidrio no se ve en la malla, pero frena el paso y la mano.
    ...WINDOWS.map(({ axis, p }): Aabb => {
        const [hx, hz] = axis === 'x' ? [WINDOW.half, 0.1] : [0.1, WINDOW.half];
        return { x0: p[0] - hx, x1: p[0] + hx, y0: WINDOW.y0, y1: WINDOW.y1, z0: p[2] - hz, z1: p[2] + hz };
    }),
    // Fin del camino, pasando el portón.
    { x0: -4, x1: 4, y0: 0, y1: 3, z0: 15, z1: 16 }
];
/** El brocal del pozo es redondo. */
export const ROUND: readonly { x: number; z: number; r: number; y1: number }[] = [{ x: WELL[0], z: WELL[2], r: 1.18, y1: 0.95 }];
export const DOOR_BOX: Record<Exclude<DoorId, 'sotano'> | 'porton', Aabb> = {
    cabana: { x0: -0.75, x1: 0.75, y0: 0, y1: 2.15, z0: C.z1 - 0.16, z1: C.z1 - 0.06 },
    cobertizo: { x0: 8, x1: 9.6, y0: 0, y1: 2.2, z0: S.z1 - 0.14, z1: S.z1 - 0.04 },
    porton: { x0: -GATE_HALF, x1: GATE_HALF, y0: 0, y1: 3.1, z0: 8.9, z1: 9.1 }
};

/** Objetos que se pueden tocar: dónde están y qué tan grande es la zona sensible. */
export interface Spot {
    id: TargetId;
    p: V3;
    r: number;
    /** Cuánto del propio objeto se perdona al mirar si algo lo tapa. */
    slack?: number;
}
const ITEM_LIFT: Record<HiddenId, number> = { fusible: 0.05, bidon: 0.2, manivela: 0.06 };
export function spotsFor(draw: Draw): Spot[] {
    const keys = (Object.keys(draw.keys) as KeyId[]).map((id): Spot => ({ id, p: KEY_PLACE[draw.keys[id]].p, r: 0.2 }));
    const hidden = (Object.keys(draw.hidden) as HiddenId[]).map((id): Spot => {
        const { p } = SPOT_PLACE[draw.hidden[id]];
        return { id, p: [p[0], p[1] + ITEM_LIFT[id], p[2]], r: id === 'bidon' ? 0.28 : 0.22 };
    });
    const sheets = (Object.keys(SHEETS) as (keyof typeof SHEETS)[]).map((id): Spot => {
        const s = SHEETS[id];
        return { id, p: s.p, r: Math.max(s.w, s.h) / 2 + (id === 'hoja' ? 0.12 : 0.02) };
    });
    const cells = draw.cells.map((id): Spot => ({ id, p: [CELL_PLACE[id].p[0], 0.06, CELL_PLACE[id].p[2]], r: 0.26 }));
    return [
        ...keys,
        ...cells,
        ...hidden,
        ...sheets,
        { id: 'panel', p: PANEL, r: 0.34 },
        { id: 'seguro', p: HANDWHEEL, r: 0.34 },
        { id: 'generador', p: [GENERATOR[0], 0.8, GENERATOR[2]], r: 0.62, slack: 0.8 },
        { id: 'puerta-cabana', p: [0, 1.15, C.z1 - 0.1], r: 0.85 },
        { id: 'puerta-cobertizo', p: [8.8, 1.15, S.z1 - 0.1], r: 0.85 },
        { id: 'puerta-sotano', p: [(HATCH.x0 + HATCH.x1) / 2, F, HATCH.z1 - 0.7], r: 0.7 }
    ];
}
/** Lugar de un objetivo, para elegir el farol que titila. */
export function lampNear(g: Game, id: TargetId): string {
    const spot = spotsFor(g.draw).find((s) => s.id === id)!;
    const [x, y, z] = spot.p;
    if (y < 0) return 'sotano';
    if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1 - 0.1 && id !== 'puerta-cabana') return 'cabana';
    let best = LAMPS[0]!;
    let min = Infinity;
    for (const l of LAMPS) {
        if (l.zone !== 'afuera' || l.electric) continue;
        const d = Math.hypot(l.p[0] - x, l.p[2] - z);
        if (d < min) [min, best] = [d, l];
    }
    return best.id;
}

/** Altura del piso bajo un punto, para unos pies que están a `feet`. */
export function floorAt(x: number, z: number, feet: number, hatchOpen: boolean): number {
    const reach = feet + 0.5;
    let best = -Infinity;
    const offer = (y: number) => {
        if (y <= reach && y > best) best = y;
    };
    const inCabin = x > C.x0 && x < C.x1 && z > C.z0 && z <= C.z1;
    const inHole = x > HATCH.x0 && x < HATCH.x1 && z > HATCH.z0 && z < HATCH.z1;
    if (inCabin) {
        if (!inHole || !hatchOpen) offer(F);
    } else offer(x > -2.3 && x < 2.3 && z > C.z1 && z < -4.4 ? F : 0);
    if (hatchOpen && x > HATCH.x0 - 0.1 && x < HATCH.x1 + 0.1 && z > STAIRS.z0 - 0.01 && z < STAIRS.z1) {
        offer(STAIRS.y0 + ((z - STAIRS.z0) / (STAIRS.z1 - STAIRS.z0)) * (STAIRS.y1 - STAIRS.y0));
    }
    if (x > B.x0 && x < B.x1 && z > B.z0 && z <= STAIRS.z0) offer(B.floor);
    return best === -Infinity ? feet : best;
}

export function zoneAt(x: number, y: number, z: number): Zone {
    if (y < -0.6) return 'sotano';
    if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1) return 'cabana';
    if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return 'cobertizo';
    return 'afuera';
}
export const onWood = (x: number, y: number, z: number) =>
    y > -0.5 && ((x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1) || (x > -2.3 && x < 2.3 && z >= C.z1 && z < -4.4));
