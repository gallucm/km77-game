// Genera las texturas de las puertas desde assets/source/doors/.
// Uso: node scripts/generate-doors.mjs
// Salen opacas: el magenta se compone sobre una sombra oscura, así no quedan halos en los mipmaps.
// Los recortes de src/levels/zones/door-textures.ts dependen de las regiones definidas acá.
/* global document, ImageData -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { decodeImage, keyMagenta } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/doors/', import.meta.url);
const OUTPUT = new URL('../public/assets/doors/', import.meta.url);
const QUALITY = 0.82;
const SHADOW = [34, 27, 21];
const FEATHER = 6;
const BAND = 8;

// Regiones en píxeles de la imagen fuente.
const textures = [
    { name: 'puerta-cabana', crop: { x: 136, y: 104, width: 753, height: 815 } },
    {
        name: 'puerta-cobertizo',
        crop: { x: 25, y: 253, width: 814, height: 1031 },
        // El candado sale a un parche a la derecha y en las hojas se tapa con tablas de más abajo.
        patch: { x: 363, y: 742, width: 156, height: 102, atX: 818 },
        erase: { x: 357, y: 735, width: 167, height: 123, fromY: 132 }
    },
    {
        name: 'puerta-interior',
        crop: { x: 147, y: 104, width: 731, height: 815 },
        // El pasador pintado quedaría partido entre las dos hojas.
        erase: { x: 452, y: 484, width: 156, height: 82, fromY: 100 }
    }
];

// Color opaco de la fuente; solo los bordes contaminados usan el color corregido.
function flatten(source) {
    const { rgba } = keyMagenta(source);
    const out = new Uint8ClampedArray(source.width * source.height * 4);
    for (let i = 0; i < out.length; i += 4) {
        const alpha = rgba[i + 3];
        for (let c = 0; c < 3; c++) {
            const color = alpha < 1 ? rgba[i + c] : source.pixels[i + c];
            out[i + c] = color * alpha + SHADOW[c] * (1 - alpha);
        }
        out[i + 3] = 255;
    }
    return out;
}

function copyRegion(from, fromWidth, to, toWidth, { x, y, width, height }, targetX, targetY) {
    for (let row = 0; row < height; row++) {
        const start = ((y + row) * fromWidth + x) * 4;
        to.set(from.subarray(start, start + width * 4), ((targetY + row) * toWidth + targetX) * 4);
    }
}

// Diferencia media de tono entre la zona y su reemplazo en las filas vecinas a un borde.
function toneShift(pixels, imageWidth, column, firstRow, fromY, channel) {
    let sum = 0;
    for (let row = firstRow; row < firstRow + BAND; row++) {
        const at = (row * imageWidth + column) * 4 + channel;
        sum += pixels[at] - pixels[at + fromY * imageWidth * 4];
    }
    return sum / BAND;
}

// Clona en vertical (las juntas de las tablas siguen), iguala el tono y funde los bordes.
function erase(pixels, imageWidth, { x, y, width, height, fromY }) {
    const original = pixels.slice();
    for (let column = 0; column < width; column++) {
        for (let c = 0; c < 3; c++) {
            const above = toneShift(original, imageWidth, x + column, y - BAND, fromY, c);
            const below = toneShift(original, imageWidth, x + column, y + height, fromY, c);
            for (let row = 0; row < height; row++) {
                const edge = Math.min(column, width - 1 - column, row, height - 1 - row);
                const mix = Math.min(1, (edge + 1) / FEATHER);
                const at = ((y + row) * imageWidth + x + column) * 4 + c;
                const clone = original[at + fromY * imageWidth * 4] + above + ((below - above) * (row + 0.5)) / height;
                pixels[at] = original[at] * (1 - mix) + clone * mix;
            }
        }
    }
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    let total = 0;
    for (const { name, crop, patch, erase: hidden } of textures) {
        const source = await decodeImage(page, readFileSync(new URL(`${name}.jpeg`, SOURCE)));
        const pixels = flatten(source);
        const width = patch ? patch.atX + patch.width : crop.width;
        const atlas = new Uint8ClampedArray(width * crop.height * 4);
        for (let i = 0; i < atlas.length; i += 4) atlas.set([...SHADOW, 255], i);
        if (patch) copyRegion(pixels, source.width, atlas, width, patch, patch.atX, 0);
        if (hidden) erase(pixels, source.width, hidden);
        copyRegion(pixels, source.width, atlas, width, crop, 0, 0);

        const webp = await page.evaluate(
            ([data, width, height, quality]) => {
                const bytes = Uint8ClampedArray.from(atob(data), (char) => char.charCodeAt(0));
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').putImageData(new ImageData(bytes, width, height), 0, 0);
                return canvas.toDataURL('image/webp', quality).split(',')[1];
            },
            [Buffer.from(atlas.buffer).toString('base64'), width, crop.height, QUALITY]
        );
        const file = Buffer.from(webp, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), file);
        total += file.length;
        process.stdout.write(`${name}.webp: ${width}x${crop.height}, ${file.length} bytes\n`);
    }
    process.stdout.write(`total: ${total} bytes\n`);
} finally {
    await browser.close();
}
