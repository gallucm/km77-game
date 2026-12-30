// Recorte de magenta y atlas PNG indexado, compartido por los generadores de vegetación.
/* global createImageBitmap, document, ImageData -- usados dentro de page.evaluate */
import { deflateSync } from 'node:zlib';

export const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));

// Recorte del fondo magenta: alfa según "cuánto magenta" tiene el píxel y despill.
export function keyMagenta({ width, height, pixels }) {
    const rgba = new Float32Array(width * height * 4);
    const purity = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
        const [r, g, b] = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]];
        const tint = Math.min(r, b) - g;
        const excess = Math.max(0, tint);
        // Con contaminación visible, ni el rojo ni el azul pueden dominar al verde.
        // El JPEG derrama croma magenta sobre las agujas finas: desde tint -6 se corrige.
        const tinted = tint > -6;
        rgba[i * 4] = tinted ? Math.min(r - excess, g * 0.96) : r;
        rgba[i * 4 + 1] = g;
        rgba[i * 4 + 2] = tinted ? Math.min(b - excess, g * 0.84) : b;
        rgba[i * 4 + 3] = clamp((150 - excess) / 130);
        purity[i] = clamp((-2 - tint) / 14);
    }
    return { width, height, rgba, purity };
}

// Reducción por área con alfa premultiplicado.
export function blitScaled(source, rect, atlas, solid, { left, top, width, height, size, gain }) {
    const sx = rect.width / width;
    const sy = rect.height / height;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const sum = [0, 0, 0];
            let coverage = 0;
            let pure = 0;
            let area = 0;
            const [ax, bx] = [rect.x + x * sx, rect.x + (x + 1) * sx];
            const [ay, by] = [rect.y + y * sy, rect.y + (y + 1) * sy];
            for (let v = Math.floor(ay); v < by; v++) {
                for (let u = Math.floor(ax); u < bx; u++) {
                    const weight = (Math.min(bx, u + 1) - Math.max(ax, u)) * (Math.min(by, v + 1) - Math.max(ay, v));
                    const i = (v * source.width + u) * 4;
                    const alpha = source.rgba[i + 3] * weight;
                    const clean = alpha * (source.purity[v * source.width + u] + 0.001);
                    for (let c = 0; c < 3; c++) sum[c] += source.rgba[i + c] * clean;
                    coverage += alpha;
                    pure += clean;
                    area += weight;
                }
            }
            const o = ((top + y) * size + left + x) * 4;
            if (pure > 0) for (let c = 0; c < 3; c++) atlas[o + c] = Math.min(255, (sum[c] / pure) * gain);
            // Interior opaco (madera): su color ya corregido sirve aunque no sea "puro".
            solid[o / 4] = pure / area >= 0.22 || coverage / area >= 0.93 ? 1 : 0;
            // Ganancia de alfa: compensa la cobertura que las agujas finas pierden en los mipmaps.
            atlas[o + 3] = clamp((coverage / area) * 1.3);
        }
    }
}

// Push-pull: rellena el color bajo la transparencia desde los píxeles limpios vecinos.
export function bleedColor(atlas, solid, size) {
    const levels = [new Float32Array(size * size * 4)];
    for (let i = 0; i < size * size; i++) {
        const weight = solid[i];
        for (let c = 0; c < 3; c++) levels[0][i * 4 + c] = atlas[i * 4 + c] * weight;
        levels[0][i * 4 + 3] = weight;
    }
    for (let width = size; width > 1; width /= 2) {
        const fine = levels.at(-1);
        const half = width / 2;
        const coarse = new Float32Array(half * half * 4);
        for (let y = 0; y < width; y++) {
            for (let x = 0; x < width; x++) {
                const to = ((y >> 1) * half + (x >> 1)) * 4;
                for (let c = 0; c < 4; c++) coarse[to + c] += fine[(y * width + x) * 4 + c];
            }
        }
        levels.push(coarse);
    }
    for (let level = levels.length - 2; level >= 0; level--) {
        const fine = levels[level];
        const coarse = levels[level + 1];
        const width = size >> level;
        for (let y = 0; y < width; y++) {
            for (let x = 0; x < width; x++) {
                const i = (y * width + x) * 4;
                if (fine[i + 3] > 0) continue;
                const from = ((y >> 1) * (width / 2) + (x >> 1)) * 4;
                for (let c = 0; c < 4; c++) fine[i + c] = coarse[from + c];
            }
        }
    }
    for (let i = 0; i < size * size; i++) {
        if (solid[i]) continue;
        for (let c = 0; c < 3; c++) atlas[i * 4 + c] = levels[0][i * 4 + c] / levels[0][i * 4 + 3];
    }
}

// Corte por la mediana más unas pasadas de k-means sobre los colores sólidos.
function buildPalette(atlas, solid, count) {
    const samples = [];
    for (let i = 0; i < atlas.length; i += 4) {
        if (solid[i / 4]) samples.push([atlas[i], atlas[i + 1], atlas[i + 2]]);
    }
    const boxes = [samples];
    while (boxes.length < count) {
        let best = { score: 0 };
        for (const [index, box] of boxes.entries()) {
            for (let c = 0; c < 3; c++) {
                let low = 255;
                let high = 0;
                for (const color of box) {
                    low = Math.min(low, color[c]);
                    high = Math.max(high, color[c]);
                }
                const score = (high - low) * Math.sqrt(box.length);
                if (score > best.score) best = { score, index, channel: c };
            }
        }
        const box = boxes[best.index].sort((a, b) => a[best.channel] - b[best.channel]);
        boxes.splice(best.index, 1, box.slice(0, box.length >> 1), box.slice(box.length >> 1));
    }
    let palette = boxes.map((box) => [0, 1, 2].map((c) => box.reduce((sum, color) => sum + color[c], 0) / box.length));
    for (let pass = 0; pass < 3; pass++) {
        const sums = palette.map(() => [0, 0, 0, 0]);
        for (const color of samples) {
            const sum = sums[nearest(palette, color[0], color[1], color[2])];
            for (let c = 0; c < 3; c++) sum[c] += color[c];
            sum[3]++;
        }
        palette = sums.map((sum, i) => (sum[3] ? [0, 1, 2].map((c) => sum[c] / sum[3]) : palette[i]));
    }
    return palette.map((color) => color.map(Math.round));
}

function nearest(palette, r, g, b) {
    let best = 0;
    let distance = Infinity;
    for (let i = 0; i < palette.length; i++) {
        const [u, v, w] = palette[i];
        const d = (r - u) ** 2 + (g - v) ** 2 + (b - w) ** 2;
        if (d < distance) {
            distance = d;
            best = i;
        }
    }
    return best;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
    return out;
}

// PNG indexado: 64 colores x 4 niveles de alfa (el RGB se conserva también con alfa 0).
export function encodeAtlas(atlas, solid, size) {
    const colors = buildPalette(atlas, solid, 64);
    const alphas = [0, 80, 165, 255];
    const raw = Buffer.alloc((size + 1) * size);
    const cache = new Map();
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = (y * size + x) * 4;
            const [r, g, b] = [atlas[i] >> 2, atlas[i + 1] >> 2, atlas[i + 2] >> 2];
            const key = (r << 12) | (g << 6) | b;
            let color = cache.get(key);
            if (color === undefined) {
                color = nearest(colors, r * 4 + 2, g * 4 + 2, b * 4 + 2);
                cache.set(key, color);
            }
            raw[y * (size + 1) + 1 + x] = color * 4 + Math.round(atlas[i + 3] * 3);
        }
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    header.set([8, 3, 0, 0, 0], 8);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', header),
        chunk('PLTE', Buffer.from(colors.flatMap((color) => alphas.flatMap(() => color)))),
        chunk('tRNS', Buffer.from(colors.flatMap(() => alphas))),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

// Decodifica un JPEG con el canvas de Chrome: devuelve RGB(A) de 8 bits.
export async function decodeImage(page, bytes) {
    const result = await page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const { data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
        let binary = '';
        for (let i = 0; i < pixels.length; i += 0x8000) {
            binary += String.fromCharCode(...pixels.subarray(i, i + 0x8000));
        }
        return { width: canvas.width, height: canvas.height, pixels: btoa(binary) };
    }, bytes.toString('base64'));
    return { width: result.width, height: result.height, pixels: Buffer.from(result.pixels, 'base64') };
}

// Costuras de las texturas tileables cuadradas en RGBA.
const BAND = 48; // px a cada lado en los que se reparte la corrección
const SMOOTH = 4; // radio del promedio a lo largo del borde, para no estirar el grano en rayas

// Índice del píxel "line" a lo ancho del eje y "along" a lo largo del borde.
export const at = (size, axis, line, along) => (axis === 'x' ? along * size + line : line * size + along) * 4;

function step(pixels, size, axis, from, to) {
    let sum = 0;
    for (let along = 0; along < size; along++) {
        const a = at(size, axis, from, along);
        const b = at(size, axis, to, along);
        for (let c = 0; c < 3; c++) sum += Math.abs(pixels[a + c] - pixels[b + c]);
    }
    return sum / (size * 3);
}

export function discontinuity(pixels, size, axis) {
    const inner = Array.from({ length: size - 1 }, (_, line) => step(pixels, size, axis, line, line + 1));
    inner.sort((a, b) => a - b);
    return step(pixels, size, axis, size - 1, 0) / inner[Math.floor(inner.length * 0.95)];
}

// Reparte la diferencia entre lados opuestos en una rampa: corrige el salto sin duplicar detalle.
export function blendSeam(pixels, size, axis) {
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

export async function encodeWebp(page, pixels, size, quality) {
    const data = await page.evaluate(
        ([base64, size, quality]) => {
            const bytes = Uint8ClampedArray.from(atob(base64), (char) => char.charCodeAt(0));
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
            return canvas.toDataURL('image/webp', quality).split(',')[1];
        },
        [Buffer.from(pixels.buffer).toString('base64'), size, quality]
    );
    return Buffer.from(data, 'base64');
}
