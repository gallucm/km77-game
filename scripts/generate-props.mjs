// Genera las piezas planas de pared: ventana del porche, lámina de la cabaña y chapa de las postas.
// Uso: node scripts/generate-props.mjs
// Parten de imágenes de frente sobre fondo magenta. La ventana lleva además un mapa emisivo,
// para que los vidrios sigan siendo la luz que guía al llegar.
/* global createImageBitmap, document -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { cutBoard } from './lib/cutout.mjs';

const SOURCE = new URL('../assets/source/', import.meta.url);
const OUTPUT = new URL('../public/assets/', import.meta.url);
const HEIGHT = 512;
const QUALITY = 0.82;

const pieces = [
    { from: 'cabin/ventana', to: 'cabin/ventana' },
    { from: 'cabin/mapa-pared', to: 'cabin/mapa-pared' },
    { from: 'signs/chapa-posta', to: 'signs/chapa-posta' }
];

/** Lo que brilla de la ventana: los cuatro vidrios, con un piso ámbar; la madera queda casi apagada. */
async function windowGlow([data, quality]) {
    const image = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob());
    const { width, height } = image;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.filter = 'brightness(0.1)';
    context.drawImage(image, 0, 0);
    // Fracciones del recorte: columnas y filas de los vidrios.
    for (const [left, right] of [
        [0.163, 0.482],
        [0.517, 0.838]
    ]) {
        for (const [top, bottom] of [
            [0.16, 0.486],
            [0.521, 0.846]
        ]) {
            const rect = [left * width, top * height, (right - left) * width, (bottom - top) * height];
            context.save();
            context.beginPath();
            context.rect(...rect);
            context.clip();
            context.filter = 'brightness(1.35) saturate(1.2)';
            context.drawImage(image, 0, 0);
            context.filter = 'none';
            context.globalCompositeOperation = 'lighter';
            context.fillStyle = 'rgb(62, 32, 6)';
            context.fillRect(...rect);
            context.restore();
        }
    }
    return canvas.toDataURL('image/webp', quality).split(',')[1];
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    let total = 0;
    const save = (name, data, size) => {
        const file = Buffer.from(data, 'base64');
        const target = new URL(`${name}.webp`, OUTPUT);
        mkdirSync(new URL('.', target), { recursive: true });
        writeFileSync(target, file);
        total += file.length;
        process.stdout.write(`${name}.webp: ${size.join(' x ')}, ${file.length} bytes\n`);
    };
    for (const { from, to } of pieces) {
        const input = readFileSync(new URL(`${from}.jpeg`, SOURCE)).toString('base64');
        const { size, data } = await page.evaluate(cutBoard, [input, HEIGHT, QUALITY]);
        save(to, data, size);
        if (to === 'cabin/ventana') save(`${to}-luz`, await page.evaluate(windowGlow, [data, QUALITY]), size);
    }
    process.stdout.write(`total: ${total} bytes\n`);
} finally {
    await browser.close();
}
