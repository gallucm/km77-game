// Genera las texturas tileables de las construcciones desde assets/source/surfaces/.
// Uso: node scripts/generate-surfaces.mjs
// Cada imagen cubre 2 x 2 m: a 1024 px quedan 512 px por metro.
// Informa la discontinuidad de cada borde antes y después de fundir la costura: es el salto entre
// lados opuestos dividido por el percentil 95 de los saltos entre líneas vecinas (más de 1: conviene mirarlo).
/* global document, ImageData -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { decodeImage } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/surfaces/', import.meta.url);
const OUTPUT = new URL('../public/assets/surfaces/', import.meta.url);
const BAND = 48; // px a cada lado en los que se reparte la corrección
const SMOOTH = 4; // radio del promedio a lo largo del borde, para no estirar el grano en rayas
const LIMIT = 1;
const PATCH = 64; // medio ancho de la franja clonada sobre la costura
const FEATHER = 48;

const textures = [
    // La veta y los descascarados se cortan en seco a los lados: se tapa con una franja sin clavos.
    { name: 'pared-tablas', quality: 0.8, cloneX: 512 },
    { name: 'techo-chapa', quality: 0.87 },
    { name: 'madera-marcos', quality: 0.85 },
    { name: 'piedra', quality: 0.75 },
    { name: 'piso-tablas', quality: 0.84 }
];

// Índice del píxel "line" a lo ancho del eje y "along" a lo largo del borde.
const at = (size, axis, line, along) => (axis === 'x' ? along * size + line : line * size + along) * 4;

function step(pixels, size, axis, from, to) {
    let sum = 0;
    for (let along = 0; along < size; along++) {
        const a = at(size, axis, from, along);
        const b = at(size, axis, to, along);
        for (let c = 0; c < 3; c++) sum += Math.abs(pixels[a + c] - pixels[b + c]);
    }
    return sum / (size * 3);
}

function discontinuity(pixels, size, axis) {
    const inner = Array.from({ length: size - 1 }, (_, line) => step(pixels, size, axis, line, line + 1));
    inner.sort((a, b) => a - b);
    return step(pixels, size, axis, size - 1, 0) / inner[Math.floor(inner.length * 0.95)];
}

// Reparte la diferencia entre lados opuestos en una rampa: corrige el salto sin duplicar detalle.
function blendSeam(pixels, size, axis) {
    const original = pixels.slice();
    for (let c = 0; c < 3; c++) {
        const gap = Array.from(
            { length: size },
            (_, along) => original[at(size, axis, size - 1, along) + c] - original[at(size, axis, 0, along) + c]
        );
        for (let along = 0; along < size; along++) {
            let delta = 0;
            for (let k = -SMOOTH; k <= SMOOTH; k++) delta += gap[(along + k + size) % size];
            delta /= SMOOTH * 2 + 1;
            for (let line = 0; line < BAND; line++) {
                const weight = (delta / 2) * (1 - line / BAND) ** 2;
                const first = at(size, axis, line, along) + c;
                const last = at(size, axis, size - 1 - line, along) + c;
                pixels[first] = original[first] + weight;
                pixels[last] = original[last] - weight;
            }
        }
    }
}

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

        const webp = await page.evaluate(
            ([data, size, quality]) => {
                const bytes = Uint8ClampedArray.from(atob(data), (char) => char.charCodeAt(0));
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
                return canvas.toDataURL('image/webp', quality).split(',')[1];
            },
            [Buffer.from(pixels.buffer).toString('base64'), size, quality]
        );
        const file = Buffer.from(webp, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), file);
        total += file.length;
        process.stdout.write(`${name}.webp: ${size}x${size}, ${file.length} bytes; ${report.join(', ')}\n`);
    }
    process.stdout.write(`total: ${total} bytes\n`);
} finally {
    await browser.close();
}
