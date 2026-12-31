// Genera las texturas tileables de las construcciones desde assets/source/surfaces/.
// Uso: node scripts/generate-surfaces.mjs
// Cada imagen cubre 2 x 2 m: a 1024 px quedan 512 px por metro.
// Informa la discontinuidad de cada borde antes y después de fundir la costura: es el salto entre
// lados opuestos dividido por el percentil 95 de los saltos entre líneas vecinas (más de 1: conviene mirarlo).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { at, blendSeam, decodeImage, discontinuity, encodeWebp } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/surfaces/', import.meta.url);
const OUTPUT = new URL('../public/assets/surfaces/', import.meta.url);
const LIMIT = 1;
const PATCH = 64; // medio ancho de la franja clonada sobre la costura
const FEATHER = 48;

const textures = [
    // La veta y los descascarados se cortan en seco a los lados: se tapa con una franja sin clavos.
    { name: 'pared-tablas', quality: 0.8, cloneX: 512 },
    { name: 'techo-chapa', quality: 0.87 },
    { name: 'madera-marcos', quality: 0.85 },
    { name: 'piedra', quality: 0.75 },
    { name: 'piso-tablas', quality: 0.84 },
    { name: 'valla-tablones', quality: 0.72 }
];

// Tapa la costura izq/der con una franja de las mismas filas, así las tablas siguen derechas.
function cloneSeam(pixels, size, fromX) {
    const original = pixels.slice();
    for (let offset = -PATCH; offset < PATCH; offset++) {
        const mix = Math.min(1, (PATCH - Math.abs(offset + 0.5)) / FEATHER);
        for (let y = 0; y < size; y++) {
            const to = at(size, 'x', (offset + size) % size, y);
            const from = at(size, 'x', fromX + offset, y);
            for (let c = 0; c < 3; c++) pixels[to + c] = original[to + c] * (1 - mix) + original[from + c] * mix;
        }
    }
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    let total = 0;
    for (const { name, quality, cloneX } of textures) {
        const source = await decodeImage(page, readFileSync(new URL(`${name}.jpeg`, SOURCE)));
        const size = source.width;
        const pixels = new Uint8ClampedArray(source.pixels);
        const report = [];
        for (const [axis, label] of [
            ['x', 'izq/der'],
            ['y', 'arriba/abajo']
        ]) {
            const before = discontinuity(pixels, size, axis);
            if (axis === 'x' && cloneX) cloneSeam(pixels, size, cloneX);
            else if (before > LIMIT) blendSeam(pixels, size, axis);
            const after = discontinuity(pixels, size, axis);
            report.push(`${label} ${before.toFixed(2)} -> ${after.toFixed(2)}`);
        }

        const file = await encodeWebp(page, pixels, size, quality);
        writeFileSync(new URL(`${name}.webp`, OUTPUT), file);
        total += file.length;
        process.stdout.write(`${name}.webp: ${size}x${size}, ${file.length} bytes; ${report.join(', ')}\n`);
    }
    process.stdout.write(`total: ${total} bytes\n`);
} finally {
    await browser.close();
}
