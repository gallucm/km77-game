import { ADDRESS_CLAMP_TO_EDGE, PIXELFORMAT_SRGBA8, Texture } from 'playcanvas';
import type { AppBase } from 'playcanvas';

import { SYMBOL_SIZE } from '../../posts';
import type { Post } from '../../posts';

const PIXELS = 256;

/** El símbolo de una posta sobre fondo transparente, para colgarlo en su placa. */
export function symbolTexture(app: AppBase, { alias, path }: Post, color: string): Texture | undefined {
    const canvas = document.createElement('canvas');
    canvas.width = PIXELS;
    canvas.height = PIXELS;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.scale(PIXELS / SYMBOL_SIZE, PIXELS / SYMBOL_SIZE);
    context.fillStyle = color;
    context.fill(new Path2D(path), 'evenodd');
    const pixels = context.getImageData(0, 0, PIXELS, PIXELS).data;
    // El color va también en lo transparente: sin esto los bordes toman un halo negro.
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
    for (let i = 0; i < pixels.length; i += 4) pixels.set([red, green, blue], i);

    const texture = new Texture(app.graphicsDevice, {
        name: `Símbolo · ${alias}`,
        width: PIXELS,
        height: PIXELS,
        format: PIXELFORMAT_SRGBA8,
        anisotropy: Math.min(4, app.graphicsDevice.maxAnisotropy),
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE,
        levels: [new Uint8Array(pixels)]
    });
    app.once('destroy', () => texture.destroy());
    return texture;
}
