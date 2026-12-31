// La hoja que el guardia dejó tirada en el patio, con los nombres y símbolos de las cuatro postas.
import { ADDRESS_CLAMP_TO_EDGE, Color, Entity, PIXELFORMAT_SRGBA8, StandardMaterial, Texture } from 'playcanvas';
import type { AppBase } from 'playcanvas';

import { SYMBOL_SIZE, posts } from '../../posts';
import type { Point } from '../common';
import { ROUND_NOTE } from '../floor';
import type { LevelContext } from '../types';

import { facePanel } from './doors';

// Metros de la hoja y píxeles de su imagen, con la misma proporción.
const WIDTH = 0.54;
const HEIGHT = 0.72;
const PIXELS = { width: 384, height: 512 };
// Con este giro el renglón de arriba queda al oeste: se lee derecho llegando desde el camino.
const YAW = 90;

/** La marca «E» va pasando el borde superior, para no tapar las palabras. */
export const ROUND_NOTE_MARK: Point = [ROUND_NOTE.x - HEIGHT / 2 - 0.1, 0.08, ROUND_NOTE.z];

function paintSheet(app: AppBase): Texture | undefined {
    const canvas = document.createElement('canvas');
    canvas.width = PIXELS.width;
    canvas.height = PIXELS.height;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    const { width, height } = PIXELS;
    context.fillStyle = '#d6c69b';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#8b7650';
    context.lineWidth = 8;
    context.strokeRect(4, 4, width - 8, height - 8);
    // Manchas de tierra hacia los bordes, sin llegar a las palabras.
    context.fillStyle = 'rgba(92, 67, 38, 0.28)';
    for (const [x, y, radius] of [
        [42, 60, 26],
        [346, 122, 16],
        [30, 402, 18],
        [328, 468, 34]
    ]) {
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }
    context.fillStyle = '#211b12';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.font = 'bold 64px sans-serif';
    const icon = 68;
    for (const [index, { alias, path }] of posts.entries()) {
        const y = 92 + index * 110;
        context.save();
        context.translate(28, y - icon / 2);
        context.scale(icon / SYMBOL_SIZE, icon / SYMBOL_SIZE);
        context.fill(new Path2D(path), 'evenodd');
        context.restore();
        context.fillText(alias, 114, y, width - 134);
    }

    const texture = new Texture(app.graphicsDevice, {
        name: 'Hoja suelta',
        width,
        height,
        format: PIXELFORMAT_SRGBA8,
        anisotropy: Math.min(8, app.graphicsDevice.maxAnisotropy),
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE,
        levels: [new Uint8Array(context.getImageData(0, 0, width, height).data)]
    });
    app.once('destroy', () => texture.destroy());
    return texture;
}

export function buildRoundNote(ctx: LevelContext): void {
    const { app, root, clue } = ctx;
    const { x, z } = ROUND_NOTE;
    // El volumen para apuntar es algo más alto que la hoja; no es un obstáculo.
    const box = ctx.target('round-note', clue, [x, 0.04, z], [HEIGHT, 0.08, WIDTH]);
    box.entity.render!.enabled = false;

    const surface = new StandardMaterial();
    surface.name = 'Hoja suelta';
    const texture = paintSheet(app);
    if (texture) {
        surface.diffuse = new Color(0.8, 0.8, 0.8);
        surface.diffuseMap = texture;
        // Se tiene que leer de noche, también sin linterna.
        surface.emissive = new Color(1, 1, 1);
        surface.emissiveMap = texture;
        surface.emissiveIntensity = 0.3;
    }
    surface.update();
    app.once('destroy', () => surface.destroy());

    const sheet = new Entity('Hoja suelta en el suelo');
    sheet.setLocalPosition(x, 0.012, z);
    sheet.setLocalEulerAngles(0, YAW, 0);
    root.addChild(sheet);
    const [right, top] = [WIDTH / 2, HEIGHT / 2];
    const face = facePanel(
        app,
        sheet,
        surface,
        0,
        1,
        [
            [-right, -top, 0, 1],
            [right, -top, 1, 1],
            [right, top, 1, 0],
            [-right, top, 0, 0]
        ],
        [1, 1]
    );
    face.setLocalEulerAngles(-90, 0, 0);
}
