// Planta del nivel y reglas de piso y colisión. Sin PlayCanvas: se puede probar aparte.
import type { Checkpoint } from '../progress';

export const CAMERA_HEIGHT = 1.68;
export const PLAYER_RADIUS = 0.24;

export const BASEMENT_DEPTH = 2.6;
// Rampa bajo el piso de la cabaña: baja de `top` a `bottom` (35°) y sigue plana hasta la sala.
export const RAMP = { top: -9.6, bottom: -13.32, halfWidth: 0.8, wall: 0.12 } as const;
// Compuerta: el hueco va de RAMP.top a `end`, lo justo para que la cámara pase bajo el piso.
// `leaf` es lo que ocupa cada hoja abierta a su costado y `rail`, el travesaño del extremo profundo.
export const HATCH = { end: -12.35, leaf: 0.16, rail: 0.1 } as const;
// Sala enterrada detrás de la cabaña, debajo del terreno.
export const BASEMENT_ROOM = { front: -15, back: -20.4, halfWidth: 2.6 } as const;
// Desnivel máximo en un paso: impide caer o saltar entre el terreno y el sótano.
const MAX_STEP = 0.3;

export const checkpoints = {
    spawn: { x: 0, z: 4.5, yaw: 180, feet: 0 },
    gate: { x: 0, z: 5.7, yaw: 180, feet: 0 },
    cabin: { x: 0, z: -7.2, yaw: 0, feet: 0 },
    shed: { x: 9, z: -3.3, yaw: 0, feet: 0 },
    basement: { x: 0, z: -17.2, yaw: 0, feet: -BASEMENT_DEPTH },
    // Reaparición de todo lo recogido afuera, junto a la leñera: no depende de ninguna puerta.
    woodpile: { x: 12.75, z: -3.2, yaw: 0, feet: 0 }
} satisfies Record<Checkpoint, { x: number; z: number; yaw: number; feet: number }>;

/** Hoja tirada en el patio, al oeste del camino, entre la cabaña y el pozo. No estorba el paso. */
export const ROUND_NOTE = { x: -6.5, z: -2.2 } as const;

export interface Blocker {
    center: readonly [number, number, number];
    size: readonly [number, number, number];
    entity: { enabled: boolean };
}

const isBelowGround = (feet: number) => feet < -1;

function inBasementRoom(x: number, z: number): boolean {
    return Math.abs(x) < BASEMENT_ROOM.halfWidth && z < BASEMENT_ROOM.front && z > BASEMENT_ROOM.back;
}

/** Altura del piso en (x, z) para un jugador cuyos pies están a la altura `feet`. */
export function floorAt(x: number, z: number, feet: number, hatchOpen: boolean): number {
    if (Math.abs(x) < RAMP.halfWidth && z < RAMP.top && z >= BASEMENT_ROOM.front) {
        // Sobre la rampa hay dos niveles: el piso de la cabaña (o la compuerta cerrada) y el subsuelo.
        const overHole = hatchOpen && z > HATCH.end;
        if (!overHole && !isBelowGround(feet)) return 0;
        return -BASEMENT_DEPTH * Math.min(1, (RAMP.top - z) / (RAMP.top - RAMP.bottom));
    }
    return isBelowGround(feet) && inBasementRoom(x, z) ? -BASEMENT_DEPTH : 0;
}

/**
 * Posición libre para quien está encima o pegado a la compuerta en el momento de abrirla.
 * Devuelve `null` si no estorba.
 */
export function stepOffHatch(x: number, z: number, feet: number): { x: number; z: number } | null {
    const side = RAMP.halfWidth + HATCH.leaf + PLAYER_RADIUS;
    const front = RAMP.top + PLAYER_RADIUS;
    const back = HATCH.end - HATCH.rail - PLAYER_RADIUS;
    if (isBelowGround(feet) || Math.abs(x) >= side || z >= front || z <= back) return null;
    if (Math.abs(x) >= RAMP.halfWidth) return { x: Math.sign(x) * (side + 0.05), z };
    if (z <= HATCH.end) return { x, z: back - 0.02 };
    // Desde el hueco se sale por la boca de la rampa.
    return { x: Math.max(-0.5, Math.min(0.5, x)), z: front + 0.06 };
}

/** Plano de la cara exterior de una puerta de dos hojas y su ancho; abre hacia -z. */
export interface DoorSpan {
    x: number;
    z: number;
    width: number;
}

/** Posición libre para quien está del lado hacia donde barren las hojas. `null` si no estorba. */
export function stepOffDoor(x: number, z: number, feet: number, door: DoorSpan): { x: number; z: number } | null {
    const leaf = door.width / 2;
    const clear = door.z - leaf - PLAYER_RADIUS;
    if (isBelowGround(feet) || Math.abs(x - door.x) >= leaf + PLAYER_RADIUS + 0.1) return null;
    if (z >= door.z || z <= clear) return null;
    return { x: door.x + Math.max(-0.2, Math.min(0.2, x - door.x)), z: clear };
}

export function canWalk(blockers: readonly Blocker[], x: number, z: number, feet: number, hatchOpen: boolean): boolean {
    if (Math.abs(x) > 15.8 || z < -25.8 || z > 12.6) return false;
    const floor = floorAt(x, z, feet, hatchOpen);
    if (Math.abs(floor - feet) > MAX_STEP) return false;
    return !blockers.some(
        ({ center, size, entity }) =>
            entity.enabled &&
            floor + 1.78 > center[1] - size[1] / 2 &&
            floor + 0.08 < center[1] + size[1] / 2 &&
            Math.abs(x - center[0]) < size[0] / 2 + PLAYER_RADIUS &&
            Math.abs(z - center[2]) < size[2] / 2 + PLAYER_RADIUS
    );
}

export function isInCabin(x: number, z: number, feet: number): boolean {
    const cabin = Math.abs(x) < 3.9 && z > -15.1 && z < -6;
    return cabin || (isBelowGround(feet) && inBasementRoom(x, z));
}

export function isIndoors(x: number, z: number, feet: number): boolean {
    const shed = x > 6.1 && x < 11.9 && z > -9.9 && z < -5;
    return shed || isInCabin(x, z, feet);
}

export function getZone(x: number, z: number): 'gate' | 'exit' | null {
    if (Math.abs(x) < 2.1 && z >= 10) return 'exit';
    if (Math.abs(x) < 4.5 && z >= 5.25 && z < 8.4) return 'gate';
    return null;
}
