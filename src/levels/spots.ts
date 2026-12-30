// Escondites de fusible, bidón y manivela. Sin PlayCanvas: el nivel y las pruebas leen los mismos datos.
import type { Progress, SpotId } from '../progress';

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
