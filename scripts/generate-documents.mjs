// Genera los tableros del croquis y del registro en public/assets/documents/.
// Uso: node scripts/generate-documents.mjs
// Parten de assets/source/documents/: un tablero de frente sobre fondo magenta. El del croquis ya
// trae el dibujo; al del registro (una hoja en blanco, más angosto que el tablero que usa el juego)
// se lo ensancha con madera y se le agregan trazos manuscritos que no forman palabras.
/* global createImageBitmap, document -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { cutBoard } from './lib/cutout.mjs';

const SOURCE = new URL('../assets/source/', import.meta.url);
const OUTPUT = new URL('../public/assets/documents/', import.meta.url);
// El ancho sale de la proporción del tablero recortado: el juego la lee de la textura.
const HEIGHT = 640;
const QUALITY = 0.82;
// Ancho del tablero del registro: el que ya tenía colgado en la pared.
const LOG_WIDTH = 758;

const read = (path) => readFileSync(new URL(path, SOURCE)).toString('base64');

/** Ensancha el tablero con tablas horizontales y escribe la hoja. */
async function composeLog([boardData, woodData, width, height, quality]) {
    const load = async (data, type) =>
        createImageBitmap(await (await fetch(`data:image/${type};base64,${data}`)).blob());
    const board = await load(boardData, 'webp');
    const wood = await load(woodData, 'jpeg');

    const makeCanvas = (w, h) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        return [canvas, context];
    };
    const [canvas, context] = makeCanvas(width, height);
    const own = Math.round((height * board.width) / board.height);
    const extra = width - own;
    const left = Math.floor(extra / 2);
    // Columnas del borde original que quedan por fuera del añadido, y ancho del fundido.
    const CAP = 12;
    const FADE = 10;

    // Añadido: la veta de la madera de marcos, acostada, con las juntas donde las tiene el tablero.
    const planks = [0, 0.31, 0.686, 1];
    for (const [from, to] of [
        [CAP, CAP + left + FADE],
        [width - CAP - (extra - left) - FADE, width - CAP]
    ]) {
        for (let i = 0; i < planks.length - 1; i += 1) {
            const y = Math.round(planks[i] * height);
            const rows = Math.round(planks[i + 1] * height) - y;
            context.save();
            context.beginPath();
            context.rect(from, y + 2, to - from, rows - 4);
            context.clip();
            context.translate(from, y + rows);
            context.rotate(-Math.PI / 2);
            context.filter = 'brightness(1.12) saturate(0.85) contrast(1.15)';
            context.drawImage(
                wood,
                (i * 311 + (from > CAP ? 170 : 0)) % 500,
                100,
                rows,
                to - from,
                0,
                0,
                rows,
                to - from
            );
            context.restore();
        }
        for (const gap of planks.slice(1, -1)) {
            context.fillStyle = '#15100b';
            context.fillRect(from, Math.round(gap * height) - 2, to - from, 4);
        }
    }

    // El tablero original: sus dos mitades se corren a los lados y el centro queda entero.
    const [full, fullContext] = makeCanvas(own, height);
    fullContext.drawImage(board, 0, 0, own, height);
    const piece = (x, w, fadeLeft, fadeRight, at) => {
        const [part, partContext] = makeCanvas(w, height);
        partContext.drawImage(full, x, 0, w, height, 0, 0, w, height);
        partContext.globalCompositeOperation = 'destination-out';
        for (const [on, start, end] of [
            [fadeLeft, 0, FADE],
            [fadeRight, w, w - FADE]
        ]) {
            if (!on) continue;
            const ramp = partContext.createLinearGradient(start, 0, end, 0);
            ramp.addColorStop(0, 'rgba(0, 0, 0, 1)');
            ramp.addColorStop(1, 'rgba(0, 0, 0, 0)');
            partContext.fillStyle = ramp;
            partContext.fillRect(Math.min(start, end), 0, FADE, height);
        }
        context.drawImage(part, at, 0);
    };
    piece(0, CAP + FADE, false, true, 0);
    piece(own - CAP - FADE, CAP + FADE, true, false, width - CAP - FADE);
    piece(CAP, own - CAP * 2, true, true, left + CAP);

    // Trazos manuscritos: lazos y arcos al azar (semilla fija) que no llegan a ser letras.
    let seed = 1907;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    context.strokeStyle = 'rgba(52, 40, 28, 0.82)';
    context.lineWidth = 1.3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const scrawl = (x, end, baseline) => {
        context.beginPath();
        context.moveTo(x, baseline);
        while (x < end) {
            const step = 4 + random() * 3;
            const tall = random();
            const rise = tall > 0.86 ? 11 + random() * 3 : tall < 0.06 ? -7 : 4 + random() * 3;
            // Los que se cruzan hacen lazos; el resto, lomos redondeados.
            const loop = tall > 0.86 || random() > 0.65;
            context.bezierCurveTo(
                x + step * (loop ? 1.5 : 0.2),
                baseline - rise * (0.6 + random() * 0.4),
                x + step * (loop ? -0.4 : 0.9),
                baseline - rise,
                x + step,
                baseline + random() * 2 - 1
            );
            x += step;
        }
        context.stroke();
    };
    const margin = left + Math.round(own * 0.15);
    const limit = left + Math.round(own * 0.86);
    let shortLine = true;
    for (let baseline = height * 0.155; baseline < height * 0.87; baseline += 23) {
        let x = margin + (shortLine ? 26 : random() * 4);
        shortLine = random() > 0.82;
        const stop = shortLine ? margin + (limit - margin) * (0.3 + random() * 0.4) : limit;
        const drift = random() * 3 - 1.5;
        while (x < stop - 14) {
            const word = Math.min(14 + random() * 38, stop - x);
            scrawl(x, x + word, baseline + (drift * (x - margin)) / (limit - margin));
            x += word + 7 + random() * 5;
        }
    }
    return canvas.toDataURL('image/webp', quality).split(',')[1];
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    const save = (name, data, width) => {
        const image = Buffer.from(data, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), image);
        process.stdout.write(`${name}.webp: ${width} x ${HEIGHT}, ${image.length} bytes\n`);
    };

    const map = await page.evaluate(cutBoard, [read('documents/croquis.jpeg'), HEIGHT, QUALITY]);
    save('croquis', map.data, map.size[0]);

    const board = await page.evaluate(cutBoard, [read('documents/tablero-hoja.jpeg'), HEIGHT, 0.95]);
    const wood = read('surfaces/madera-marcos.jpeg');
    save('registro', await page.evaluate(composeLog, [board.data, wood, LOG_WIDTH, HEIGHT, QUALITY]), LOG_WIDTH);
} finally {
    await browser.close();
}
