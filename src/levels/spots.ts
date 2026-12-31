// Escondites de fusible, bidón y manivela, y lugares de las llaves. Sin PlayCanvas: el nivel y las pruebas leen los mismos datos.
import type { KeySpotId, Progress, SpotId } from '../progress';

export type HiddenObject = keyof Progress['spots'];

export interface SpotPlace {
    position: [number, number, number];
    yaw: 0 | 90 | 180 | 270;
}

// Del centro del volumen de interacción a la base del modelo de cada objeto.
const REST: Record<HiddenObject, number> = { fuse: 0.038, fuel: 0.3, crank: 0.15 };

/**
 * `position` es el centro para el objeto propio de la zona (fusible en `shed`, bidón en `yard` y
 * manivela en `basement`); `placement` lo ajusta en altura cuando cae otro. Altura = apoyo + REST.
 */
export const spots: Record<SpotId, SpotPlace> = {
    // Cobertizo: repisa de repuestos (apoyo 1,312), rincones del piso de tierra.
    'shed-1': { position: [7.45, 1.35, -7.8], yaw: 0 },
    'shed-2': { position: [11.55, 0.043, -9.6], yaw: 0 },
    'shed-3': { position: [6.33, 0.043, -7.8], yaw: 90 },
    'shed-4': { position: [6.4, 0.043, -5.36], yaw: 0 },
    // Sótano: cajón del fondo (apoyo -1,44) y rincones del piso (-2,6).
    'basement-1': { position: [0, -1.29, -19.4], yaw: 0 },
    'basement-2': { position: [0.15, -2.45, -20.2], yaw: 0 },
    'basement-3': { position: [-2.3, -2.45, -15.35], yaw: 90 },
    'basement-4': { position: [2.35, -2.45, -20.15], yaw: 0 },
    // Exterior: cajón de la leñera, tocón tras el pozo, suelo tras la cabaña y bloques del portón.
    'yard-1': { position: [12.75, 1.0, -4.5], yaw: 0 },
    'yard-2': { position: [-8.35, 0.75, -13.45], yaw: 180 },
    'yard-3': { position: [2.9, 0.3, -15.38], yaw: 180 },
    'yard-4': { position: [-3.85, 0.65, 7.62], yaw: 180 }
};

const zoneObject = { shed: 'fuse', yard: 'fuel', basement: 'crank' } as const;

/** Centro y giro del volumen de `object` apoyado en el escondite `id`. */
export function placement(id: SpotId, object: HiddenObject): SpotPlace {
    const { position, yaw } = spots[id];
    const [x, y, z] = position;
    const zone = id.startsWith('shed') ? 'shed' : id.startsWith('yard') ? 'yard' : 'basement';
    return { position: [x, y - REST[zoneObject[zone]] + REST[object], z], yaw };
}

export interface KeyPlace extends SpotPlace {
    /** Colgada de una pared o un poste, o en un soporte parado sobre un mueble. */
    support: 'wall' | 'stand';
}

/**
 * Lugares de las llaves: todos a la altura de las manos y con una lámpara cerca que les da de frente,
 * nunca en el suelo ni en el pasto. `position` es el centro de la llave, que mira hacia `yaw` (0 = +z).
 */
export const keySpots: Record<KeySpotId, KeyPlace> = {
    // Casa, con la lámpara del comedor: los dos muebles y las cuatro paredes.
    'house-1': { position: [-2.5, 1.4, -12], yaw: 0, support: 'stand' },
    'house-2': { position: [2.5, 1.4, -12], yaw: 0, support: 'stand' },
    'house-3': { position: [1.5, 1.5, -14.835], yaw: 0, support: 'wall' },
    'house-4': { position: [-2.6, 1.5, -6.165], yaw: 180, support: 'wall' },
    'house-5': { position: [-3.845, 1.5, -13.4], yaw: 90, support: 'wall' },
    'house-6': { position: [3.845, 1.5, -7.4], yaw: 270, support: 'wall' },
    // Afuera: bajo el farol del porche, junto a la puerta, y en el poste del farol de la leñera.
    'outside-1': { position: [-1.65, 1.5, -5.835], yaw: 0, support: 'wall' },
    'outside-2': { position: [12.55, 1.55, -5.275], yaw: 0, support: 'wall' }
};
