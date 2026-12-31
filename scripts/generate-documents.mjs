// Genera los tableros del croquis y del registro en public/assets/documents/.
// Uso: node scripts/generate-documents.mjs
// Parten de assets/source/documents/: un tablero de frente sobre fondo magenta. Al del
// croquis se le redibuja el plano con las medidas del nivel (src/levels/); al del registro (una hoja en blanco, más angosto que el tablero que usa el juego)
// se lo ensancha con madera y se le agregan trazos manuscritos que no forman palabras.
/* global createImageBitmap, document, Path2D -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { posts } from '../src/posts.ts';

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

/** Tapa el dibujo de la foto y traza el plano: el portón abajo, el cobertizo a la derecha y el pozo a la izquierda. */
async function composeMap([boardData, posts, quality]) {
    const board = await createImageBitmap(await (await fetch(`data:image/webp;base64,${boardData}`)).blob());
    const { width, height } = board;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(board, 0, 0);

    let seed = 1977;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    // Papel limpio con borde fundido; las orillas gastadas de la hoja quedan de la foto.
    const paper = document.createElement('canvas');
    paper.width = width;
    paper.height = height;
    const sheet = paper.getContext('2d');
    sheet.filter = 'blur(7px)';
    sheet.fillStyle = '#dcc7a0';
    sheet.fillRect(116, 124, 572, 410);
    sheet.filter = 'none';
    sheet.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 60; i += 1) {
        const [x, y, r] = [random() * width, random() * height, 20 + random() * 70];
        const stain = sheet.createRadialGradient(x, y, 0, x, y, r);
        stain.addColorStop(0, random() > 0.5 ? 'rgba(150, 112, 62, 0.10)' : 'rgba(245, 230, 198, 0.16)');
        stain.addColorStop(1, 'rgba(200, 170, 120, 0)');
        sheet.fillStyle = stain;
        sheet.fillRect(0, 0, width, height);
    }
    for (let i = 0; i < 9000; i += 1) {
        sheet.fillStyle = random() > 0.5 ? 'rgba(90, 62, 30, 0.07)' : 'rgba(255, 245, 220, 0.09)';
        sheet.fillRect(random() * width, random() * height, 1 + random() * 2, 1);
    }
    sheet.fillStyle = 'rgba(110, 80, 45, 0.16)';
    sheet.fillRect(400, 0, 1.5, height);
    sheet.fillRect(0, 322, width, 1.5);
    context.drawImage(paper, 0, 0);

    // Metros del nivel a píxeles: el norte (-z) va arriba.
    const S = 11.2;
    const X = (x) => 401 + x * S;
    const Y = (z) => 428 + z * S;
    const ink = '#33271a';
    const wobble = () => (random() - 0.5) * 1.6;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const line = (points, w = 1.6, color = ink) => {
        context.strokeStyle = color;
        context.lineWidth = w;
        context.beginPath();
        for (const [i, [x, y]] of points.entries()) context[i ? 'lineTo' : 'moveTo'](x + wobble(), y + wobble());
        context.stroke();
    };
    const box = (x0, z0, x1, z1) => [
        [X(x0), Y(z0)],
        [X(x1), Y(z0)],
        [X(x1), Y(z1)],
        [X(x0), Y(z1)],
        [X(x0), Y(z0)]
    ];
    const fence = (x0, z0, x1, z1) => {
        line([
            [X(x0), Y(z0)],
            [X(x1), Y(z1)]
        ]);
        const steps = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2);
        for (let i = 0; i <= steps; i += 1) {
            const [x, y] = [X(x0 + ((x1 - x0) * i) / steps), Y(z0 + ((z1 - z0) * i) / steps)];
            line(
                [
                    [x, y - 4],
                    [x, y + 4]
                ],
                2.2
            );
        }
    };
    fence(-16, 8, -16, -26);
    fence(16, 8, 16, -26);
    fence(-16, -26, 16, -26);
    fence(-16, 8, -2.65, 8);
    fence(2.65, 8, 16, 8);

    // Camino del portón al porche, con desvíos al cobertizo y al pozo.
    const path = 'rgba(80, 58, 32, 0.55)';
    for (const side of [-1, 1])
        line(
            [
                [X(side * 1.5), Y(7.6)],
                [X(side * 1.4), Y(1)],
                [X(side * 1.5), Y(-5)]
            ],
            1.3,
            path
        );
    line(
        [
            [X(1.6), Y(-1.5)],
            [X(5), Y(-2.6)],
            [X(8.6), Y(-4.4)]
        ],
        1.3,
        path
    );
    line(
        [
            [X(-1.6), Y(-1.5)],
            [X(-4.6), Y(-4)],
            [X(-7.6), Y(-9.6)]
        ],
        1.3,
        path
    );

    const house = (x0, z0, x1, z1) => {
        context.fillStyle = 'rgba(105, 78, 45, 0.22)';
        context.fillRect(X(x0), Y(z0), (x1 - x0) * S, (z1 - z0) * S);
        line(box(x0, z0, x1, z1), 2.2);
        const ridge = (z0 + z1) / 2;
        line(
            [
                [X(x0), Y(ridge)],
                [X(x1), Y(ridge)]
            ],
            1.8
        );
        for (let x = x0 + 0.6; x < x1; x += 0.7)
            line(
                [
                    [X(x), Y(z0)],
                    [X(x), Y(z1)]
                ],
                0.6,
                'rgba(51, 39, 26, 0.5)'
            );
    };
    house(-4, -15, 4, -6);
    house(6, -10, 12, -5);
    for (const radius of [1.15, 0.75]) {
        context.lineWidth = 2;
        context.strokeStyle = ink;
        context.beginPath();
        context.arc(X(-8), Y(-12), radius * S, 0, Math.PI * 2);
        context.stroke();
    }
    context.fillStyle = 'rgba(40, 30, 20, 0.7)';
    context.fill();
    // Hojas del portón.
    line(
        [
            [X(-2.65), Y(8) - 9],
            [X(-2.65), Y(8) + 7]
        ],
        4
    );
    line(
        [
            [X(2.65), Y(8) - 9],
            [X(2.65), Y(8) + 7]
        ],
        4
    );
    line(
        [
            [X(-2.65), Y(8)],
            [X(2.65), Y(8)]
        ],
        3
    );

    for (const [x, z] of [
        [-5, 0],
        [-9.9, -7.4],
        [13.9, -11.5],
        [-5.5, -18],
        [6.5, -17],
        [-3.6, -23],
        [5.6, -23.5],
        [-12.5, -19],
        [12.5, -21],
        [-12.5, 3.5],
        [12, 2]
    ]) {
        const points = [];
        for (let i = 0; i <= 16; i += 1) {
            const r = i % 2 ? 9 : 13;
            const angle = (i * Math.PI) / 8;
            points.push([X(x) + Math.cos(angle) * r, Y(z) + Math.sin(angle) * r]);
        }
        line(points, 1.2, 'rgba(51, 39, 26, 0.75)');
    }

    context.fillStyle = ink;
    context.font = 'italic 19px "Liberation Serif", Georgia, serif';
    context.textAlign = 'center';
    for (const [text, x, z] of [
        ['cabaña', 0, -16],
        ['cobertizo', 9, -11],
        ['pozo', -8, -14.2],
        ['portón', -5.4, 7]
    ]) {
        context.fillText(text, X(x), Y(z));
    }

    // Las cuatro postas, donde están las placas, con su símbolo.
    const red = '#a3221c';
    for (const { path: shape, at } of posts) {
        const [cx, cy] = [X(at[0]), Y(at[1])];
        context.fillStyle = 'rgba(232, 214, 176, 0.92)';
        context.beginPath();
        context.arc(cx, cy, 17, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = red;
        context.lineWidth = 2.6;
        for (const turn of [0, 0.5]) {
            context.beginPath();
            context.ellipse(cx + turn, cy - turn, 18 + turn * 2, 17, turn, turn, Math.PI * 2 + turn);
            context.stroke();
        }
        context.save();
        context.translate(cx - 11, cy - 11);
        context.scale(22 / 24, 22 / 24);
        context.fillStyle = red;
        context.fill(new Path2D(shape), 'evenodd');
        context.restore();
    }
    return canvas.toDataURL('image/webp', quality).split(',')[1];
}

// Lugar de cada posta en el plano (x, z), apenas corrido para no tapar lo que tiene al lado.
const MAP_POSTS = {
    'entry-plate': [5, 5.6],
    'cabin-plate': [-2.5, -4.9],
    'shed-plate': [11, -3.8],
    'well-plate': [-8, -9.4]
};

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    const save = (name, data, width) => {
        const image = Buffer.from(data, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), image);
        process.stdout.write(`${name}.webp: ${width} x ${HEIGHT}, ${image.length} bytes\n`);
    };

    const map = await page.evaluate(cutBoard, [read('documents/croquis.jpeg'), HEIGHT, 0.95]);
    const marks = posts.map(({ plate, path }) => ({ path, at: MAP_POSTS[plate] }));
    save('croquis', await page.evaluate(composeMap, [map.data, marks, QUALITY]), map.size[0]);

    const board = await page.evaluate(cutBoard, [read('documents/tablero-hoja.jpeg'), HEIGHT, 0.95]);
    const wood = read('surfaces/madera-marcos.jpeg');
    save('registro', await page.evaluate(composeLog, [board.data, wood, LOG_WIDTH, HEIGHT, QUALITY]), LOG_WIDTH);
} finally {
    await browser.close();
}
