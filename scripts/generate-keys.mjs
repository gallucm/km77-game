// Genera las dos llaves de la cabaña como GLB desde las fotos de assets/source/keys/ (fondo magenta).
// Uso: node scripts/generate-keys.mjs && node scripts/optimize-glb.mjs
// La silueta (con sus huecos) se extruye con bisel y la caña se tornea encima para que sea redonda.
/* global document, ImageData -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { bleedColor, clamp, decodeImage } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/keys/', import.meta.url);
const OUTPUT = new URL('../public/assets/keys/', import.meta.url);

const LENGTH = 0.267; // largo en metros: el volumen de interacción depende de él
const HALF_DEPTH = 0.0065;
const BEVEL = 0.0014;
const TOLERANCE = 1.5; // px de desvío admitido al simplificar la silueta
const EDGE = 3; // px del borde cuyo color se descarta por estar contaminado de magenta
const TEXTURE = { width: 512, height: 256, quality: 0.86 };
const LATHE_SIDES = 20;
const LATHE_STEP = 5; // px entre anillos de la caña

const keys = [
    { name: 'cobertizo', gain: [1.08, 1.06, 1] },
    // Acero azulado, aclarado para que se lea de noche.
    { name: 'sotano', gain: [1.12, 1.26, 1.5] }
];

// Opacidad según cuánto magenta tiene el píxel.
function matte({ width, height, pixels }) {
    const alpha = new Float32Array(width * height);
    for (let i = 0; i < alpha.length; i++) {
        const excess = Math.min(pixels[i * 4], pixels[i * 4 + 2]) - pixels[i * 4 + 1];
        alpha[i] = clamp((150 - excess) / 130);
    }
    return { width, height, alpha };
}

// Marching squares: contornos cerrados de la isolínea 0.5, con precisión de subpíxel.
function traceContours({ width, height, alpha }) {
    const value = (x, y) => alpha[y * width + x] - 0.5;
    const points = new Map();
    const links = new Map();
    const crossing = (ax, ay, bx, by) => {
        const id = `${ax},${ay},${bx},${by}`;
        const t = value(ax, ay) / (value(ax, ay) - value(bx, by));
        points.set(id, [ax + (bx - ax) * t, ay + (by - ay) * t]);
        return id;
    };
    const link = (a, b) => {
        for (const [from, to] of [
            [a, b],
            [b, a]
        ]) {
            if (!links.has(from)) links.set(from, []);
            links.get(from).push(to);
        }
    };
    for (let y = 0; y < height - 1; y++) {
        for (let x = 0; x < width - 1; x++) {
            const corners = [
                [x, y],
                [x + 1, y],
                [x + 1, y + 1],
                [x, y + 1]
            ];
            const inside = corners.map(([u, v]) => value(u, v) >= 0);
            const cut = [];
            for (let side = 0; side < 4; side++) {
                const next = (side + 1) % 4;
                if (inside[side] === inside[next]) continue;
                // Extremos siempre en el mismo orden, para que las celdas vecinas compartan el punto.
                const [a, b] = side < 2 ? [corners[side], corners[next]] : [corners[next], corners[side]];
                cut.push(crossing(...a, ...b));
            }
            for (let i = 0; i < cut.length; i += 2) link(cut[i], cut[i + 1]);
        }
    }
    const visited = new Set();
    const loops = [];
    for (const start of links.keys()) {
        if (visited.has(start)) continue;
        const loop = [];
        for (let id = start; id !== undefined; id = links.get(id).find((next) => !visited.has(next))) {
            visited.add(id);
            loop.push(points.get(id));
        }
        loops.push(loop);
    }
    return loops;
}

// Douglas-Peucker sobre un contorno cerrado.
function simplify(loop) {
    const open = (points) => {
        const [a, b] = [points[0], points.at(-1)];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        let far = 0;
        let distance = 0;
        for (let i = 1; i < points.length - 1; i++) {
            const d = Math.abs((b[0] - a[0]) * (a[1] - points[i][1]) - (a[0] - points[i][0]) * (b[1] - a[1])) / length;
            if (d > distance) [far, distance] = [i, d];
        }
        if (distance <= TOLERANCE) return [a, b];
        return [...open(points.slice(0, far + 1)).slice(0, -1), ...open(points.slice(far))];
    };
    const half = loop.length >> 1;
    return [...open(loop.slice(0, half + 1)).slice(0, -1), ...open([...loop.slice(half), loop[0]]).slice(0, -1)];
}

const area = (loop) =>
    loop.reduce((sum, [x, y], i) => {
        const [u, v] = loop[(i + 1) % loop.length];
        return sum + (x * v - u * y) / 2;
    }, 0);

function contains(loop, [x, y]) {
    let inside = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const [[ax, ay], [bx, by]] = [loop[i], loop[j]];
        if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside;
    }
    return inside;
}

// Contornos exteriores antihorarios y huecos horarios: el metal queda siempre a la izquierda.
function orient(loops) {
    return loops.map((loop) => {
        const depth = loops.filter((other) => other !== loop && contains(other, loop[0])).length;
        return area(loop) > 0 === (depth % 2 === 0) ? loop : loop.toReversed();
    });
}

const unit = (x, y) => {
    const length = Math.hypot(x, y) || 1;
    return [x / length, y / length];
};

// Por vértice: normales exteriores de sus dos aristas y el punto desplazado hacia adentro.
function offsets(loop, inset) {
    return loop.map(([x, y], i) => {
        const before = loop.at(i - 1);
        const after = loop[(i + 1) % loop.length];
        const a = unit(y - before[1], before[0] - x);
        const b = unit(after[1] - y, x - after[0]);
        const smooth = a[0] * b[0] + a[1] * b[1] > 0.75;
        const middle = unit(a[0] + b[0], a[1] + b[1]);
        const miter = Math.min(1.6, 1 / Math.max(0.3, middle[0] * a[0] + middle[1] * a[1])) * inset;
        return {
            outer: [x, y],
            inner: [x - middle[0] * miter, y - middle[1] * miter],
            // Las aristas vivas conservan una normal por cara.
            incoming: smooth ? middle : a,
            outgoing: smooth ? middle : b
        };
    });
}

// Triangulación por franjas horizontales (regla par-impar): admite huecos sin dependencias.
function fill(loops, emit) {
    const edges = loops.flatMap((loop) => loop.map((point, i) => [point, loop[(i + 1) % loop.length]]));
    const levels = [...new Set(loops.flat().map(([, y]) => y))].sort((a, b) => a - b);
    for (let i = 0; i < levels.length - 1; i++) {
        const [low, high] = [levels[i], levels[i + 1]];
        const middle = (low + high) / 2;
        const x = ([[ax, ay], [bx, by]], y) => ax + ((bx - ax) * (y - ay)) / (by - ay);
        const spans = edges
            .filter(([a, b]) => Math.min(a[1], b[1]) < middle && Math.max(a[1], b[1]) > middle)
            .sort((a, b) => x(a, middle) - x(b, middle));
        for (let s = 0; s + 1 < spans.length; s += 2) {
            const [left, right] = [spans[s], spans[s + 1]];
            const corners = [
                [x(left, low), low],
                [x(right, low), low],
                [x(right, high), high],
                [x(left, high), high]
            ];
            emit(corners[0], corners[1], corners[2]);
            emit(corners[0], corners[2], corners[3]);
        }
    }
}

// Eje y perfil de la caña, medidos por arriba (abajo está el paletón).
function measureShaft({ width, height, alpha }, box) {
    const solid = (x, y) => alpha[y * width + x] >= 0.5;
    const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
    const spans = [];
    for (let x = Math.round(box.x + box.width * 0.55); x < box.x + box.width * 0.68; x++) {
        let top = 0;
        while (top < height && !solid(x, top)) top++;
        let bottom = top;
        while (bottom < height - 1 && solid(x, bottom + 1)) bottom++;
        spans.push([(top + bottom) / 2, (bottom - top) / 2]);
    }
    const axis = median(spans.map(([center]) => center));
    const radius = median(spans.map(([, half]) => half));
    const above = (x) => {
        let y = Math.round(axis);
        if (!solid(x, y)) return 0;
        while (y > 0 && solid(x, y - 1)) y--;
        return axis - y;
    };
    const middle = Math.round(box.x + box.width * 0.6);
    let start = middle;
    while (above(start - 1) < radius * 1.65) start--;
    let end = middle;
    while (above(end + 1) > 0) end++;
    // Cerrada en las dos puntas.
    const rings = [[start, 0]];
    for (let x = start; x < end; x += LATHE_STEP) rings.push([x, above(x)]);
    rings.push([end, above(end)], [end, 0]);
    return { axis, radius, above, rings, start, end };
}

// Quita de la placa lo que ya cubre la caña torneada, para que no asome como un canto plano.
function removeShaft({ width, height, alpha }, { axis, radius, above, start, end }) {
    const plate = alpha.slice();
    const bottom = (x) => {
        let y = Math.round(axis);
        while (y < height - 1 && alpha[(y + 1) * width + x] >= 0.5) y++;
        return y;
    };
    // El paletón va desde la primera hasta la última columna que cuelga bien por debajo de la caña.
    const hanging = [];
    for (let x = Math.round((start + end) / 2); x <= end; x++) {
        if (bottom(x) > axis + radius * 1.25) hanging.push(x);
    }
    for (let x = start + LATHE_STEP; x <= end + 2; x++) {
        // En el paletón se conserva un solape con la caña; en el resto se borra la columna.
        const bit = x >= hanging[0] && x <= hanging.at(-1);
        const limit = bit ? Math.round(axis + above(x) * 0.5) : height;
        for (let y = 0; y < limit; y++) plate[y * width + x] = 0;
    }
    return { width, height, alpha: plate };
}

// Caja de todos los píxeles de la llave.
function bounds({ width, alpha }) {
    let [left, top, right, bottom] = [Infinity, Infinity, 0, 0];
    for (let i = 0; i < alpha.length; i++) {
        if (alpha[i] < 0.5) continue;
        const [x, y] = [i % width, Math.floor(i / width)];
        [left, top] = [Math.min(left, x), Math.min(top, y)];
        [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
}

function buildMesh(mask) {
    const box = bounds(mask);
    const shaft = measureShaft(mask, box);
    const loops = orient(
        traceContours(removeShaft(mask, shaft))
            .filter((loop) => Math.abs(area(loop)) > 200)
            .map(simplify)
    );
    const scale = LENGTH / box.width;

    const positions = [];
    const normals = [];
    const uvs = [];
    // Vértice en píxeles de la foto (y hacia abajo) con z en metros; la UV es la proyección frontal.
    const vertex = ([x, y], z, [nx, ny, nz], [u, v] = [x, y]) => {
        positions.push((x - box.x - box.width / 2) * scale, (box.y + box.height / 2 - y) * scale, z);
        normals.push(nx, -ny, nz);
        uvs.push((u - box.x) / box.width, (v - box.y) / box.height);
    };
    // Ordena cada triángulo según sus normales, así la cara visible siempre mira hacia afuera.
    const triangle = (...corners) => {
        const first = positions.length;
        for (const corner of corners) vertex(...corner);
        const [a, b, c] = [0, 1, 2].map((i) => positions.slice(first + i * 3, first + i * 3 + 3));
        const [u, v] = [b, c].map((point) => point.map((value, i) => value - a[i]));
        const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const facing = face.reduce((sum, value, i) => sum + value * (normals[first + i] + normals[first + 3 + i]), 0);
        if (facing >= 0) return;
        for (const [list, size] of [
            [positions, 3],
            [normals, 3],
            [uvs, 2]
        ]) {
            const start = (first / 3) * size;
            const second = list.slice(start + size, start + 2 * size);
            list.splice(start + size, size, ...list.slice(start + 2 * size, start + 3 * size));
            list.splice(start + 2 * size, size, ...second);
        }
    };
    const quad = (a, b, c, d) => {
        triangle(a, b, c);
        triangle(a, c, d);
    };

    const rims = loops.map((loop) => {
        const deep = offsets(loop, (BEVEL / scale) * 2.5);
        return offsets(loop, BEVEL / scale).map((point, i) => ({ ...point, deep: deep[i].inner }));
    });
    const flank = HALF_DEPTH - BEVEL;
    for (const side of [-1, 1]) {
        fill(
            rims.map((rim) => rim.map((point) => point.inner)),
            (...corners) => triangle(...corners.map((point) => [point, side * HALF_DEPTH, [0, 0, side]]))
        );
    }
    for (const rim of rims) {
        for (const [i, a] of rim.entries()) {
            const b = rim[(i + 1) % rim.length];
            const [na, nb] = [a.outgoing, b.incoming];
            // El canto recorre una franja de la foto hacia adentro, para que no se vea rayado.
            quad(
                [a.outer, -flank, [...na, 0], a.deep],
                [b.outer, -flank, [...nb, 0], b.deep],
                [b.outer, flank, [...nb, 0], b.inner],
                [a.outer, flank, [...na, 0], a.inner]
            );
            for (const side of [-1, 1]) {
                const tilt = ([x, y]) => [x * Math.SQRT1_2, y * Math.SQRT1_2, side * Math.SQRT1_2];
                quad(
                    [a.outer, side * flank, tilt(na), a.inner],
                    [b.outer, side * flank, tilt(nb), b.inner],
                    [b.inner, side * HALF_DEPTH, tilt(nb)],
                    [a.inner, side * HALF_DEPTH, tilt(na)]
                );
            }
        }
    }

    const { axis, rings } = shaft;
    const ringVertex = (index, turn) => {
        const [x, radius] = rings[index];
        const [px, pr] = rings[Math.max(0, index - 1)];
        const [nx, nr] = rings[Math.min(rings.length - 1, index + 1)];
        const [along, out] = unit(pr - nr, nx - px);
        const angle = (turn / LATHE_SIDES) * Math.PI * 2;
        const [up, depth] = [Math.cos(angle), Math.sin(angle)];
        return [
            [x, axis - up * radius],
            depth * radius * scale,
            [along, -up * out, depth * out],
            [x, axis - up * radius * 0.82]
        ];
    };
    for (let i = 0; i < rings.length - 1; i++) {
        for (let turn = 0; turn < LATHE_SIDES; turn++) {
            quad(ringVertex(i, turn), ringVertex(i + 1, turn), ringVertex(i + 1, turn + 1), ringVertex(i, turn + 1));
        }
    }
    return { positions, normals, uvs, box };
}

// Recorte de la foto a la caja de la silueta, sin fondo: el borde se rellena con el metal vecino.
function bakeTexture(source, { alpha }, box, gain) {
    const size = TEXTURE.width;
    const atlas = new Float32Array(size * size * 4);
    const solid = new Uint8Array(size * size);
    const inner = (x, y) => {
        for (let v = -EDGE; v <= EDGE; v++) {
            for (let u = -EDGE; u <= EDGE; u++) {
                if (alpha[(y + v) * source.width + x + u] < 0.99) return false;
            }
        }
        return true;
    };
    for (let y = 0; y < TEXTURE.height; y++) {
        for (let x = 0; x < size; x++) {
            const sum = [0, 0, 0];
            let count = 0;
            const [left, right] = [x, x + 1].map((n) => Math.round(box.x + (n / size) * box.width));
            const [top, bottom] = [y, y + 1].map((n) => Math.round(box.y + (n / TEXTURE.height) * box.height));
            for (let v = top; v < bottom; v++) {
                for (let u = left; u < right; u++) {
                    if (!inner(u, v)) continue;
                    for (let c = 0; c < 3; c++) sum[c] += source.pixels[(v * source.width + u) * 4 + c];
                    count++;
                }
            }
            if (!count) continue;
            const at = y * size + x;
            solid[at] = 1;
            for (let c = 0; c < 3; c++) atlas[at * 4 + c] = Math.min(255, (sum[c] / count) * gain[c]);
        }
    }
    bleedColor(atlas, solid, size);
    const pixels = new Uint8ClampedArray(size * TEXTURE.height * 4);
    pixels.set(atlas.subarray(0, pixels.length));
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    return pixels;
}

async function encodeJpeg(page, pixels) {
    const data = await page.evaluate(
        ([base64, { width, height, quality }]) => {
            const bytes = Uint8ClampedArray.from(atob(base64), (char) => char.charCodeAt(0));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').putImageData(new ImageData(bytes, width, height), 0, 0);
            return canvas.toDataURL('image/jpeg', quality).split(',')[1];
        },
        [Buffer.from(pixels.buffer).toString('base64'), TEXTURE]
    );
    return Buffer.from(data, 'base64');
}

function encodeGlb({ positions, normals, uvs }, image) {
    const arrays = [positions, normals, uvs].map((values) => Buffer.from(Float32Array.from(values).buffer));
    const parts = [...arrays, image];
    let offset = 0;
    const bufferViews = parts.map((part, i) => {
        const view = { buffer: 0, byteOffset: offset, byteLength: part.length, ...(i < 3 && { target: 34962 }) };
        offset += part.length;
        return view;
    });
    const count = positions.length / 3;
    const bounds = (pick) =>
        [0, 1, 2].map((axis) =>
            positions.reduce((best, value, i) => (i % 3 === axis ? pick(best, value) : best), positions[axis])
        );
    const binary = Buffer.concat([...parts, Buffer.alloc((4 - (offset % 4)) % 4)]);
    const json = {
        asset: { version: '2.0', generator: 'Kilómetro 17 generate-keys.mjs' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, material: 0 }] }],
        materials: [
            {
                pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0.4, roughnessFactor: 0.42 },
                // Un brillo propio mínimo evita que se pierdan de noche.
                emissiveTexture: { index: 0 },
                emissiveFactor: [0.07, 0.07, 0.07]
            }
        ],
        textures: [{ source: 0, sampler: 0 }],
        samplers: [{ wrapS: 33071, wrapT: 33071 }],
        images: [{ bufferView: 3, mimeType: 'image/jpeg' }],
        buffers: [{ byteLength: binary.length }],
        bufferViews,
        accessors: [
            {
                bufferView: 0,
                componentType: 5126,
                count,
                type: 'VEC3',
                min: bounds(Math.min),
                max: bounds(Math.max)
            },
            { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
            { bufferView: 2, componentType: 5126, count, type: 'VEC2' }
        ]
    };
    let text = Buffer.from(JSON.stringify(json));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const header = (...values) => Buffer.from(Uint32Array.from(values).buffer);
    return Buffer.concat([
        header(0x46546c67, 2, 28 + text.length + binary.length, text.length, 0x4e4f534a),
        text,
        header(binary.length, 0x004e4942),
        binary
    ]);
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    for (const { name, gain } of keys) {
        const source = await decodeImage(page, readFileSync(new URL(`llave-${name}.jpeg`, SOURCE)));
        const mask = matte(source);
        const mesh = buildMesh(mask);
        const glb = encodeGlb(mesh, await encodeJpeg(page, bakeTexture(source, mask, mesh.box, gain)));
        writeFileSync(new URL(`${name}.glb`, OUTPUT), glb);
        process.stdout.write(`${name}.glb: ${mesh.positions.length / 9} triángulos, ${glb.length} bytes\n`);
    }
} finally {
    await browser.close();
}
