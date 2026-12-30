// Recorta los tableros del croquis y del registro y los guarda en public/assets/documents/.
// Uso: node scripts/generate-documents.mjs
// Parte de assets/source/documents/<nombre>.jpeg: un tablero de frente sobre fondo magenta.
/* global createImageBitmap, document -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

const SOURCE = new URL('../assets/source/documents/', import.meta.url);
const OUTPUT = new URL('../public/assets/documents/', import.meta.url);
// El ancho sale de la proporción del tablero recortado: el juego la lee de la textura.
const HEIGHT = 640;
const QUALITY = 0.82;

/**
 * Quita el magenta conectado con el borde de la imagen y recorta al contorno del tablero.
 * El color solo se corrige pegado a ese borde, así los rojos del interior quedan intactos.
 */
async function cutBoard([data, outHeight, quality]) {
    const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
    const { width, height } = image;
    const source = document.createElement('canvas');
    source.width = width;
    source.height = height;
    const sourceContext = source.getContext('2d');
    sourceContext.drawImage(image, 0, 0);
    const frame = sourceContext.getImageData(0, 0, width, height);
    const { data: pixels } = frame;
    const magenta = (i) => Math.min(pixels[i * 4], pixels[i * 4 + 2]) - pixels[i * 4 + 1];

    // Distancia al fondo, en píxeles: 0 es fondo y 255, lejos del borde.
    const distance = new Uint8Array(width * height).fill(255);
    let ring = [];
    const visit = (i, value, next) => {
        if (distance[i] <= value) return;
        distance[i] = value;
        next.push(i);
    };
    const neighbours = (i, value, next, accept) => {
        const x = i % width;
        for (const to of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
            if (to >= 0 && to < width * height && accept(to)) visit(to, value, next);
        }
    };
    for (let i = 0; i < width * height; i += 1) {
        const [x, y] = [i % width, Math.floor(i / width)];
        if ((x === 0 || y === 0 || x === width - 1 || y === height - 1) && magenta(i) > 60) visit(i, 0, ring);
    }
    while (ring.length) {
        const next = [];
        for (const i of ring) neighbours(i, 0, next, (to) => magenta(to) > 60);
        ring = next;
    }

    // Franja del contorno: las primeras filas se descartan (mezcla con el fondo) y el resto se despinta.
    const TRIM = 2;
    const DESPILL = 8;
    for (let i = 0; i < width * height; i += 1) if (distance[i] === 0) ring.push(i);
    for (let step = 1; step <= DESPILL; step += 1) {
        const next = [];
        for (const i of ring) neighbours(i, step, next, () => true);
        ring = next;
    }
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let i = 0; i < width * height; i += 1) {
        if (distance[i] <= TRIM) {
            pixels[i * 4 + 3] = 0;
            continue;
        }
        if (distance[i] <= DESPILL) {
            const excess = Math.max(0, magenta(i));
            pixels[i * 4] -= excess;
            pixels[i * 4 + 2] -= excess;
        }
        const [x, y] = [i % width, Math.floor(i / width)];
        [left, top] = [Math.min(left, x), Math.min(top, y)];
        [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];
    }
    sourceContext.putImageData(frame, 0, 0);

    const [cropWidth, cropHeight] = [right - left + 1, bottom - top + 1];
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((outHeight * cropWidth) / cropHeight);
    canvas.height = outHeight;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    return { size: [canvas.width, canvas.height], data: canvas.toDataURL('image/webp', quality).split(',')[1] };
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    for (const name of ['croquis', 'registro']) {
        const input = readFileSync(new URL(`${name}.jpeg`, SOURCE)).toString('base64');
        const { size, data } = await page.evaluate(cutBoard, [input, HEIGHT, QUALITY]);
        const image = Buffer.from(data, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), image);
        process.stdout.write(`${name}.webp: ${size.join(' x ')}, ${image.length} bytes\n`);
    }
} finally {
    await browser.close();
}
