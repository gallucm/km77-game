// Genera las texturas tileables de brazos y linterna desde assets/source/player/.
// Uso: node scripts/generate-arm-textures.mjs
// Las fotos traen sombras y pliegues pintados: se aplana la iluminación a gran escala y el relieve
// se deriva del detalle fino. Informa la discontinuidad de cada borde antes y después de fundirlo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { at, blendSeam, decodeImage, discontinuity, encodeWebp } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/player/', import.meta.url);
const OUTPUT = new URL('../public/assets/player/', import.meta.url);
const SIZE = 512;
const FLATTEN_RADIUS = 20; // px: las manchas más grandes que esto se atenúan
const DETAIL_RADIUS = 4; // px: el relieve solo sale de lo más chico que esto
const SLOPE = 0.22; // pendiente media del mapa normal

const textures = [
    { name: 'cuero-guante', quality: 0.82, flatten: 0.8, normal: true },
    { name: 'tela-campera', quality: 0.82, flatten: 0.6, normal: true },
    { name: 'metal-linterna', quality: 0.85, flatten: 0.5 }
];

const wrap = (value) => (value + SIZE) % SIZE;

// Promedio por área: las fuentes miden un múltiplo exacto del tamaño final.
function shrink({ width, pixels }) {
    const factor = width / SIZE;
    const out = new Uint8ClampedArray(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const sum = [0, 0, 0];
            for (let v = y * factor; v < (y + 1) * factor; v++) {
                for (let u = x * factor; u < (x + 1) * factor; u++) {
                    for (let c = 0; c < 3; c++) sum[c] += pixels[(v * width + u) * 4 + c];
                }
            }
            const i = (y * SIZE + x) * 4;
            for (let c = 0; c < 3; c++) out[i + c] = sum[c] / factor ** 2;
            out[i + 3] = 255;
        }
    }
    return out;
}

// Desenfoque de caja repetido y circular, para no romper el tileado.
function blur(values, radius) {
    let result = values;
    for (let pass = 0; pass < 3; pass++) {
        for (const [dx, dy] of [
            [1, 0],
            [0, 1]
        ]) {
            const from = result;
            result = from.map((_, i) => {
                const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
                let sum = 0;
                for (let k = -radius; k <= radius; k++) sum += from[wrap(y + k * dy) * SIZE + wrap(x + k * dx)];
                return sum / (radius * 2 + 1);
            });
        }
    }
    return result;
}

const luminance = (pixels) =>
    Float32Array.from(
        { length: SIZE * SIZE },
        (_, i) => 0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]
    );

function flatten(pixels, strength) {
    const light = blur(luminance(pixels), FLATTEN_RADIUS);
    const mean = light.reduce((sum, value) => sum + value, 0) / light.length;
    for (let i = 0; i < light.length; i++) {
        const gain = (mean / Math.max(1, light[i])) ** strength;
        for (let c = 0; c < 3; c++) pixels[i * 4 + c] *= gain;
    }
}

// Convención OpenGL (la de glTF): verde hacia arriba de la imagen.
function normalMap(pixels) {
    const height = luminance(pixels);
    const smooth = blur(height, DETAIL_RADIUS);
    const detail = height.map((value, i) => value - smooth[i]);
    const slopes = Array.from(detail, (_, i) => {
        const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
        const dx = detail[y * SIZE + wrap(x + 1)] - detail[y * SIZE + wrap(x - 1)];
        const dy = detail[wrap(y + 1) * SIZE + x] - detail[wrap(y - 1) * SIZE + x];
        return [-dx, dy];
    });
    const scale = SLOPE / Math.sqrt(slopes.reduce((sum, [x, y]) => sum + x * x + y * y, 0) / slopes.length);
    const out = new Uint8ClampedArray(SIZE * SIZE * 4);
    slopes.forEach(([x, y], i) => {
        const normal = [x * scale, y * scale, 1];
        const length = Math.hypot(...normal);
        out.set([...normal.map((v) => 127.5 + (127.5 * v) / length), 255], i * 4);
    });
    return out;
}

// Color medio en lineal: player-arms.ts lo necesita para no oscurecer dos veces.
function meanLinear(pixels) {
    const sum = [0, 0, 0];
    for (let i = 0; i < SIZE * SIZE; i++) {
        for (let c = 0; c < 3; c++) sum[c] += (pixels[at(SIZE, 'x', i % SIZE, Math.floor(i / SIZE)) + c] / 255) ** 2.2;
    }
    return sum.map((value) => (value / (SIZE * SIZE)).toFixed(3)).join(', ');
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    const save = async (name, pixels, quality) => {
        const file = await encodeWebp(page, pixels, SIZE, quality);
        writeFileSync(new URL(`${name}.webp`, OUTPUT), file);
        return file.length;
    };
    for (const { name, quality, flatten: strength, normal } of textures) {
        const pixels = shrink(await decodeImage(page, readFileSync(new URL(`${name}.jpeg`, SOURCE))));
        flatten(pixels, strength);
        const report = [];
        for (const [axis, label] of [
            ['x', 'izq/der'],
            ['y', 'arriba/abajo']
        ]) {
            const before = discontinuity(pixels, SIZE, axis);
            if (before > 1) blendSeam(pixels, SIZE, axis);
            report.push(`${label} ${before.toFixed(2)} -> ${discontinuity(pixels, SIZE, axis).toFixed(2)}`);
        }
        const size = await save(name, pixels, quality);
        process.stdout.write(`${name}.webp: ${size} bytes; ${report.join(', ')}; lineal ${meanLinear(pixels)}\n`);
        if (normal) {
            const relief = await save(`${name}-normal`, normalMap(pixels), 0.9);
            process.stdout.write(`${name}-normal.webp: ${relief} bytes\n`);
        }
    }
} finally {
    await browser.close();
}
