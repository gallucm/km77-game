import { ADDRESS_CLAMP_TO_EDGE, PIXELFORMAT_RGBA8, Texture } from 'playcanvas';
import type { GraphicsDevice } from 'playcanvas';

const SIZE = 256;
// Intensidad según la distancia al centro (0 a 1): punto caliente y anillos suaves del reflector.
// El borde no baja de 0,8 para no achicar la zona útil; el desvanecido lo sigue dando el cono.
const PROFILE: [number, number][] = [
    [0, 1],
    [0.2, 1],
    [0.36, 0.83],
    [0.5, 0.95],
    [0.68, 0.82],
    [0.82, 0.92],
    [1, 0.8]
];

function brightness(radius: number): number {
    for (let i = 1; i < PROFILE.length; i++) {
        const [to, high] = PROFILE[i];
        const [from, low] = PROFILE[i - 1];
        if (radius > to) continue;
        const t = (radius - from) / (to - from);
        return low + (high - low) * t * t * (3 - 2 * t);
    }
    return PROFILE[PROFILE.length - 1][1];
}

export function createFlashlightCookie(device: GraphicsDevice): Texture {
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const radius = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2) / (SIZE / 2);
            const value = Math.round(255 * brightness(radius));
            pixels.set([value, value, value, 255], (y * SIZE + x) * 4);
        }
    }
    return new Texture(device, {
        name: 'Mancha de la linterna',
        width: SIZE,
        height: SIZE,
        format: PIXELFORMAT_RGBA8,
        mipmaps: false,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE,
        levels: [pixels]
    });
}
