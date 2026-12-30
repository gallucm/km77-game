// Genera las texturas de suelo y camino desde assets/source/ground/.
// Uso: node scripts/generate-ground.mjs
// Cada imagen cubre 2 x 2 m: a 1024 px quedan 512 px por metro.
/* global createImageBitmap, document -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

const SOURCE = new URL('../assets/source/ground/', import.meta.url);
const OUTPUT = new URL('../public/assets/ground/', import.meta.url);
const SIZE = 1024;
const QUALITY = 0.8;

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    for (const name of ['suelo-bosque', 'suelo-camino']) {
        const webp = await page.evaluate(
            async ([data, size, quality]) => {
                const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const context = canvas.getContext('2d');
                context.imageSmoothingQuality = 'high';
                context.drawImage(image, 0, 0, size, size);
                return canvas.toDataURL('image/webp', quality).split(',')[1];
            },
            [readFileSync(new URL(`${name}.jpeg`, SOURCE)).toString('base64'), SIZE, QUALITY]
        );
        const file = Buffer.from(webp, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), file);
        process.stdout.write(`${name}.webp: ${file.length} bytes\n`);
    }
} finally {
    await browser.close();
}
