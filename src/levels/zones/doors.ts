// Puertas de dos hojas: abren hacia adentro, cada una sobre su borde exterior, donde están las bisagras.
import { Color, Entity, Geometry, Mesh, MeshInstance } from 'playcanvas';
import type { AppBase, StandardMaterial, Texture } from 'playcanvas';

import { material } from '../common';
import type { DoorSpan } from '../floor';
import type { LevelContext } from '../types';

export interface DoorTextures {
    cabin?: Texture;
    shed?: Texture;
    interior?: Texture;
}

export interface DoorHandle extends DoorSpan {
    readonly open: boolean;
    /** Sin `animate` la puerta aparece directamente en su estado (partida cargada o nueva). */
    set: (open: boolean, animate: boolean) => void;
    update: (dt: number) => void;
}

type Range = [from: number, to: number];
/** Esquina de una cara: posición (x, y) y píxel (px, py) de la textura. */
type Corner = [x: number, y: number, px: number, py: number];

// Píxeles de las texturas que produce scripts/generate-doors.mjs.
interface Exterior {
    size: [width: number, height: number];
    /** Columnas de cada hoja: la de x negativo y la de x positivo. */
    leaves: [Range, Range];
    /** Bisagras que sobresalen de las tablas: quedan fijas sobre el marco. */
    hinges: { columns: [Range, Range]; rows: Range[] };
}

export const DOOR_ART = {
    cabin: {
        exterior: {
            size: [753, 815],
            leaves: [
                [11, 375],
                [378, 742]
            ],
            hinges: {
                columns: [
                    [0, 11],
                    [742, 753]
                ],
                rows: [
                    [129, 186],
                    [636, 694]
                ]
            }
        },
        // La imagen interior se ve desde adentro: su mitad izquierda va en la hoja de x positivo.
        interior: [
            [367, 731],
            [0, 364]
        ]
    },
    shed: {
        exterior: {
            size: [974, 1031],
            leaves: [
                [37, 406],
                [409, 777]
            ],
            hinges: {
                columns: [
                    [0, 37],
                    [777, 814]
                ],
                rows: [
                    [116, 194],
                    [838, 916]
                ]
            }
        },
        // Hoja más angosta: cada mitad usa cuatro de sus cinco tablas en vez de estirarse.
        interior: [
            [441, 731],
            [0, 290]
        ]
    }
} satisfies Record<string, { exterior: Exterior; interior: [Range, Range] }>;

const INTERIOR_SIZE: [number, number] = [731, 815];
const THICKNESS = 0.06;
const GAP = 0.006;
const OPEN_DEGREES = 92;
const SPEED = 1.6;

export interface DoorSpec {
    id: 'cabin-door' | 'shed-door';
    x: number;
    /** Plano de la cara exterior. */
    z: number;
    width: number;
    bottom: number;
    top: number;
    /** Ancho del hueco de la pared: es lo que tapa la puerta cerrada. */
    opening: number;
    art: keyof typeof DOOR_ART;
}

/** Cara plana de contorno convexo, con las esquinas en sentido antihorario vistas desde +z. */
export function facePanel(
    app: AppBase,
    parent: Entity,
    surface: StandardMaterial,
    z: number,
    facing: 1 | -1,
    corners: Corner[],
    [width, height]: [number, number]
): Entity {
    const geometry = new Geometry();
    geometry.positions = corners.flatMap(([x, y]) => [x, y, 0]);
    geometry.normals = corners.flatMap(() => [0, 0, facing]);
    geometry.uvs = corners.flatMap(([, , px, py]) => [px / width, py / height]);
    geometry.indices = corners.slice(2).flatMap((_, i) => (facing > 0 ? [0, i + 1, i + 2] : [0, i + 2, i + 1]));
    const entity = new Entity('Cara de puerta');
    const mesh = Mesh.fromGeometry(app.graphicsDevice, geometry);
    entity.addComponent('render', { meshInstances: [new MeshInstance(mesh, surface, entity)] });
    entity.setLocalPosition(0, 0, z);
    parent.addChild(entity);
    return entity;
}

/** Rectángulo de textura `columns` x `rows`; la primera columna va del lado izquierdo de quien lo mira. */
function rectangle(x: Range, y: Range, columns: Range, rows: Range, facing: 1 | -1): Corner[] {
    const [left, right] = facing > 0 ? columns : [columns[1], columns[0]];
    return [
        [x[0], y[0], left, rows[1]],
        [x[1], y[0], right, rows[1]],
        [x[1], y[1], right, rows[0]],
        [x[0], y[1], left, rows[0]]
    ];
}

export function doorMaterial(name: string, texture: Texture): StandardMaterial {
    const surface = material(name, new Color(0.94, 0.94, 0.94));
    surface.diffuseMap = texture;
    surface.update();
    return surface;
}

export function buildDoor(
    ctx: LevelContext,
    spec: DoorSpec,
    front: StandardMaterial | undefined,
    back: StandardMaterial | undefined
): DoorHandle {
    const { app, root, wood, dark } = ctx;
    const { id, x, z, width, bottom, top, opening, art } = spec;
    const { exterior, interior } = DOOR_ART[art];
    const [columnsWidth, rowsHeight] = exterior.size;
    const height = top - bottom;
    const middle = bottom + height / 2;
    const leafWidth = width / 2 - GAP / 2;

    const leaves = ([-1, 1] as const).map((side, index) => {
        const pivot = new Entity('Hoja de puerta');
        pivot.setLocalPosition(x + (side * width) / 2, 0, z);
        root.addChild(pivot);
        // De la bisagra (0) hacia el centro de la puerta.
        const span: Range = side < 0 ? [0, leafWidth] : [-leafWidth, 0];
        // Con foto, el núcleo queda un poco hundido y solo se ve su canto.
        const depth = front && back ? THICKNESS - 0.004 : THICKNESS;
        ctx.primitive(
            pivot,
            'Canto de puerta',
            wood,
            [(span[0] + span[1]) / 2, middle, -THICKNESS / 2],
            [leafWidth, height, depth]
        );
        if (front && back) {
            const y: Range = [bottom, top];
            const rows: Range = [0, rowsHeight];
            facePanel(app, pivot, front, 0, 1, rectangle(span, y, exterior.leaves[index], rows, 1), exterior.size);
            const inner = rectangle(span, y, interior[index], [0, INTERIOR_SIZE[1]], -1);
            facePanel(app, pivot, back, -THICKNESS, -1, inner, INTERIOR_SIZE);
        }
        return { pivot, side };
    });

    if (front) {
        const pixel = width / (exterior.leaves[1][1] - exterior.leaves[0][0]);
        for (const [index, side] of [-1, 1].entries()) {
            const columns = exterior.hinges.columns[index];
            const overhang = (columns[1] - columns[0]) * pixel;
            const edge = x + (side * width) / 2;
            const span: Range = side < 0 ? [edge - overhang, edge] : [edge, edge + overhang];
            for (const rows of exterior.hinges.rows) {
                const y: Range = [top - (rows[1] / rowsHeight) * height, top - (rows[0] / rowsHeight) * height];
                facePanel(app, root, front, z + 0.001, 1, rectangle(span, y, columns, rows, 1), [
                    columnsWidth,
                    rowsHeight
                ]);
            }
        }
    }

    // Cerrada: un volumen invisible tapa el hueco para el paso y la puntería.
    const closed = ctx.target(id, dark, [x, top / 2, z - THICKNESS / 2], [opening, top, THICKNESS], true);
    closed.entity.render!.enabled = false;

    // Abiertas: las hojas quedan contra los costados de la entrada. El volumen no pasa del espesor
    // de la hoja para no atrapar a quien está apoyado en la pared de afuera.
    const barrier = new Entity('Hojas abiertas');
    root.addChild(barrier);
    for (const side of [-1, 1]) {
        ctx.blockers.push({
            center: [x + (side * (width + THICKNESS)) / 2, top / 2, z - THICKNESS - (leafWidth - THICKNESS) / 2],
            size: [THICKNESS, top, leafWidth - THICKNESS],
            entity: barrier
        });
    }

    let open = false;
    let motion = 0;
    const pose = () => {
        const eased = motion * motion * (3 - 2 * motion);
        for (const { pivot, side } of leaves) pivot.setLocalEulerAngles(0, -side * eased * OPEN_DEGREES, 0);
    };
    barrier.enabled = false;

    return {
        x,
        z,
        width,
        get open() {
            return open;
        },
        set(next, animate) {
            open = next;
            closed.entity.enabled = !open;
            barrier.enabled = open;
            if (open && animate) return;
            motion = open ? 1 : 0;
            pose();
        },
        update(dt) {
            if (!open || motion >= 1) return;
            motion = Math.min(1, motion + dt * SPEED);
            pose();
        }
    };
}
