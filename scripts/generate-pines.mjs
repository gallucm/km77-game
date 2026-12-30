// Genera los pinos de Kilómetro 17 como GLB 2.0 a partir de assets/source/trees/.
// Uso: node scripts/generate-pines.mjs
// Chrome headless (@playwright/test) solo decodifica los JPEG y codifica la corteza.
// El resto es Node puro y determinista: misma entrada y mismo Chrome, mismos bytes.
/* global createImageBitmap, document -- usados dentro de page.evaluate */
import { readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { bleedColor, blitScaled, clamp, encodeAtlas, keyMagenta } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/trees/', import.meta.url);
const OUTPUT = new URL('../public/assets/trees/', import.meta.url);

const ATLAS_SIZE = 1024;
const CELL = ATLAS_SIZE / 2;
const PADDING = 8;
const BARK_SIZE = 512;
const ALPHA_CUTOFF = 0.34;
const MAX_TRIANGLES = 9000;
// Las fotos son oscuras para la noche del juego: se aclaran las texturas, no las luces.
const FOLIAGE_GAIN = 1.5;
const BARK_GAIN = 1.3;

// ---------------------------------------------------------------------------
// Imágenes

async function readSources() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage();
        const load = async (name, size) => {
            const base64 = readFileSync(new URL(name, SOURCE)).toString('base64');
            const result = await page.evaluate(
                async ([data, size, gain]) => {
                    const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
                    const canvas = document.createElement('canvas');
                    canvas.width = size || image.width;
                    canvas.height = size || image.height;
                    const context = canvas.getContext('2d');
                    context.imageSmoothingQuality = 'high';
                    if (size) context.filter = `brightness(${gain})`;
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    if (size) return { jpeg: canvas.toDataURL('image/jpeg', 0.86).split(',')[1] };
                    const { data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
                    let binary = '';
                    for (let i = 0; i < pixels.length; i += 0x8000) {
                        binary += String.fromCharCode(...pixels.subarray(i, i + 0x8000));
                    }
                    return { width: canvas.width, height: canvas.height, pixels: btoa(binary) };
                },
                [base64, size, BARK_GAIN]
            );
            if (result.jpeg) return Buffer.from(result.jpeg, 'base64');
            return { width: result.width, height: result.height, pixels: Buffer.from(result.pixels, 'base64') };
        };
        return { branches: await load('pino-ramas.jpeg'), bark: await load('pino-corteza.jpeg', BARK_SIZE) };
    } finally {
        await browser.close();
    }
}

// Rectángulo ocupado y altura del tallo en el borde izquierdo de un cuadrante.
function measureBranch({ width, rgba }, x0, y0, size) {
    const box = { left: size, top: size, right: 0, bottom: 0 };
    const columns = new Uint32Array(size);
    const rows = new Uint32Array(size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (rgba[((y0 + y) * width + x0 + x) * 4 + 3] < 0.6) continue;
            columns[x]++;
            rows[y]++;
        }
    }
    // Al menos 3 píxeles por fila o columna: descarta ruido suelto de compresión.
    for (let i = 0; i < size; i++) {
        if (columns[i] >= 3) {
            box.left = Math.min(box.left, i);
            box.right = Math.max(box.right, i + 1);
        }
        if (rows[i] >= 3) {
            box.top = Math.min(box.top, i);
            box.bottom = Math.max(box.bottom, i + 1);
        }
    }
    let sum = 0;
    let count = 0;
    for (let y = box.top; y < box.bottom; y++) {
        for (let x = box.left; x < box.left + 12; x++) {
            if (rgba[((y0 + y) * width + x0 + x) * 4 + 3] < 0.6) continue;
            sum += y;
            count++;
        }
    }
    return {
        x: x0 + box.left,
        y: y0 + box.top,
        width: box.right - box.left,
        height: box.bottom - box.top,
        stem: (sum / count - box.top) / (box.bottom - box.top)
    };
}

// Atlas 2x2: densa, media, seca y penacho, en el orden de la imagen fuente.
function buildAtlas(source) {
    const keyed = keyMagenta(source);
    const half = keyed.width / 2;
    const atlas = new Float32Array(ATLAS_SIZE * ATLAS_SIZE * 4);
    const solid = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE);
    const cards = [0, 1, 2, 3].map((index) => {
        const [column, row] = [index % 2, index >> 1];
        const rect = measureBranch(keyed, column * half, row * half, half);
        const scale = (CELL - PADDING * 2) / Math.max(rect.width, rect.height);
        const width = Math.round(rect.width * scale);
        const height = Math.round(rect.height * scale);
        const left = column * CELL + PADDING;
        const top = row * CELL + ((CELL - height) >> 1);
        blitScaled(keyed, rect, atlas, solid, { left, top, width, height, size: ATLAS_SIZE, gain: FOLIAGE_GAIN });
        return {
            u0: left / ATLAS_SIZE,
            u1: (left + width) / ATLAS_SIZE,
            v0: top / ATLAS_SIZE,
            v1: (top + height) / ATLAS_SIZE,
            aspect: height / width,
            stem: rect.stem
        };
    });
    bleedColor(atlas, solid, ATLAS_SIZE);
    return { png: encodeAtlas(atlas, solid, ATLAS_SIZE), cards };
}

// ---------------------------------------------------------------------------
// Geometría (árbol de altura 1, pivote en el suelo)

const add = (...vectors) => vectors.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
const UP = [0, 1, 0];

function random(seed) {
    let state = seed;
    return (low = 0, high = 1) => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return low + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (high - low);
    };
}

const createMesh = () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });

function vertex(mesh, position, normal, uv, shade) {
    mesh.positions.push(position);
    mesh.normals.push(unit(normal));
    mesh.uvs.push(uv);
    const value = Math.round(clamp(shade) * 255);
    mesh.colors.push([value, value, value, 255]);
    return mesh.positions.length - 1;
}

// Tubo con la corteza repetida en mosaico: `around` vueltas y `along` por unidad de altura.
function tube(mesh, rings, sides, around, along, shade = 1) {
    const offset = mesh.positions.length;
    let length = 0;
    for (const [i, [center, radius]] of rings.entries()) {
        const previous = rings[Math.max(0, i - 1)][0];
        const axis = unit(sub(rings[Math.min(rings.length - 1, i + 1)][0], previous));
        const side = unit(cross(axis, Math.abs(axis[1]) < 0.95 ? UP : [0, 0, 1]));
        const other = cross(axis, side);
        length += Math.hypot(...sub(center, previous));
        for (let j = 0; j <= sides; j++) {
            const angle = (2 * Math.PI * (j % sides)) / sides;
            const normal = add(mul(side, Math.cos(angle)), mul(other, Math.sin(angle)));
            vertex(mesh, add(center, mul(normal, radius)), normal, [(j / sides) * around, -length * along], shade);
            if (i && j) {
                const d = offset + i * (sides + 1) + j;
                const a = d - sides - 2;
                mesh.indices.push(a, a + 1, d, a, d, d - 1);
            }
        }
    }
}

// Tarjeta de rama: nace en `base`, avanza por `direction`, gira `roll` sobre su eje,
// se pliega en V a lo largo del tallo y cae (o levanta la punta) con `droop`.
function card(mesh, rect, { base, direction, length, roll, droop, fold, width = 1, shade, flip, floor }) {
    const axis = unit(direction);
    const flat = unit(cross(axis, Math.abs(axis[1]) < 0.97 ? UP : [1, 0, 0]));
    const top = cross(flat, axis);
    const side = add(mul(flat, Math.cos(roll)), mul(top, Math.sin(roll)));
    let face = cross(side, axis);
    if (face[1] < 0) face = mul(face, -1);
    const span = length * rect.aspect * width;
    const stem = flip ? 1 - rect.stem : rect.stem;
    const across = fold ? [0, stem, 1] : [0, 1];
    const offset = mesh.positions.length;
    const segments = 3;
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        for (const [j, w] of across.entries()) {
            const lateral = (stem - w) * span;
            const position = add(
                base,
                mul(axis, length * t),
                mul(side, lateral),
                mul(UP, -droop * length * t * t),
                mul(face, -Math.abs(lateral) * fold)
            );
            position[1] = clamp(position[1], floor, 1);
            const radial = [position[0], 0, position[2]];
            const outward = Math.hypot(...radial) > 1e-4 ? unit(radial) : [0, 0, 0];
            const normal = add(mul(face, 0.55), mul(outward, 0.45), mul(UP, 0.5));
            const v = flip ? 1 - w : w;
            const uv = [rect.u0 + (rect.u1 - rect.u0) * t, rect.v0 + (rect.v1 - rect.v0) * v];
            vertex(mesh, position, normal, uv, shade * (0.76 + 0.24 * t));
            if (i && j) {
                const d = offset + i * across.length + j;
                const c = d - 1;
                const b = d - across.length;
                const a = b - 1;
                for (const triangle of [
                    [a, b, d],
                    [a, d, c]
                ]) {
                    const [p, q, r] = triangle.map((index) => mesh.positions[index]);
                    // La cara frontal mira hacia arriba: la iluminación a dos caras depende de esto.
                    if (dot(cross(sub(q, p), sub(r, p)), face) < 0) triangle.reverse();
                    mesh.indices.push(...triangle);
                }
            }
        }
    }
}

const VARIANTS = [
    {
        name: 'pino-alto',
        seed: 1743,
        low: 0.43,
        high: 0.9,
        radius: 0.27,
        levels: 18,
        arms: [5, 4],
        maxWidth: 0.55,
        lean: 0.012,
        floor: 0.37,
        dense: 0.6
    },
    {
        name: 'pino-abierto',
        seed: 3197,
        low: 0.45,
        high: 0.88,
        radius: 0.36,
        levels: 11,
        arms: [5, 4],
        maxWidth: 0.68,
        lean: -0.022,
        floor: 0.38,
        dense: 0.25
    }
];

// Celdas del atlas.
const [DENSE, MEDIUM, DRY, TUFT] = [0, 1, 2, 3];

function pine(variant, cards) {
    const rng = random(variant.seed);
    const bark = createMesh();
    const foliage = createMesh();
    const { floor } = variant;
    const centerAt = (y) => [variant.lean * Math.sin(y * Math.PI) * y, y, 0.009 * Math.sin(y * 5.2) * y];
    const radiusAt = [
        [0, 0.043],
        [0.012, 0.032],
        [0.035, 0.026],
        [0.1, 0.023],
        [0.22, 0.0205],
        [0.34, 0.018],
        [0.46, 0.0155],
        [0.58, 0.0128],
        [0.7, 0.0098],
        [0.8, 0.0072],
        [0.9, 0.0042],
        [0.975, 0.0012]
    ];
    tube(
        bark,
        radiusAt.map(([y, radius]) => [centerAt(y), radius]),
        12,
        2,
        9
    );

    // Raíces.
    for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3 + rng(-0.25, 0.25);
        const out = [Math.cos(angle), 0, Math.sin(angle)];
        const extent = rng(0.048, 0.072);
        tube(
            bark,
            [
                [add(mul(out, 0.016), [0, 0.028, 0]), 0.012],
                [add(mul(out, extent * 0.7), [0, 0.008, 0]), 0.0075],
                [add(mul(out, extent), [0, 0.001, 0]), 0.001]
            ],
            5,
            1,
            9,
            0.85
        );
    }

    // Ramas secas del tronco desnudo, por encima de la cabeza del jugador.
    for (let i = 0; i < 6; i++) {
        const y = 0.343 + i * 0.018 + rng(-0.006, 0.006);
        const angle = i * 2.4 + rng(-0.3, 0.3);
        const out = [Math.cos(angle), 0, Math.sin(angle)];
        const length = rng(0.035, 0.075);
        const start = centerAt(y);
        tube(
            bark,
            [
                [start, 0.0055],
                [add(start, mul(out, length * 0.65), [0, -0.006, 0]), 0.0032],
                [add(start, mul(out, length), [0, 0.006, 0]), 0.0006]
            ],
            4,
            1,
            9,
            0.8
        );
    }

    for (let level = 0; level < variant.levels; level++) {
        const t = level / (variant.levels - 1);
        const y = variant.low + (variant.high - variant.low) * t;
        const reach = variant.radius * ((1 - t) ** 0.85 * 0.8 + 0.2) * (level ? 1 : 0.88);
        const count = variant.arms[level % 2];
        for (let arm = 0; arm < count; arm++) {
            const angle = level * 2.4 + (arm * 2 * Math.PI) / count + rng(-0.3, 0.3);
            const out = [Math.cos(angle), 0, Math.sin(angle)];
            const length = reach * rng(0.74, 1.08);
            const height = y + rng(-0.45, 0.45) * ((variant.high - variant.low) / variant.levels);
            const rise = -0.2 + t * 0.62 + rng(-0.12, 0.12);
            const direction = unit(add(out, [0, rise, 0]));
            const start = centerAt(height);
            const droop = 0.16 * (1 - t) - 0.05;
            const shade = rng(0.82, 1);
            let cell = rng() < variant.dense ? DENSE : MEDIUM;
            if (level === 0 && arm % 2) cell = DRY;
            if (t > 0.86) cell = TUFT;

            const at = (s) => add(start, mul(direction, length * s), [0, -droop * length * s * s, 0]);
            const thickness = 0.0048 * (1 - t * 0.7);
            const wood = [
                [start, thickness],
                [at(0.34), thickness * 0.7],
                [at(0.66), thickness * 0.12]
            ];
            for (const ring of wood) ring[0][1] = Math.max(ring[0][1], floor);
            tube(bark, wood, 5, 1, 9, 0.85);

            const common = { base: start, direction, droop, shade, floor, flip: rng() < 0.5 };
            card(foliage, cards[cell], {
                ...common,
                length,
                roll: rng(-0.3, 0.3),
                fold: 0.3,
                width: cell === TUFT ? 1 : 0.92
            });
            // Segunda tarjeta casi vertical: da volumen al mirar de costado.
            card(foliage, cards[cell === DRY ? DRY : MEDIUM], {
                ...common,
                length: length * 0.9,
                roll: (rng() < 0.5 ? 1 : -1) * rng(1.1, 1.45),
                fold: 0,
                width: 0.7,
                shade: shade * 0.9
            });
            // Penacho intermedio: tapa huecos entre pisos sin agrandar la copa.
            const twist = angle + rng(0.45, 0.85);
            card(foliage, cards[TUFT], {
                base: centerAt(height + 0.012),
                direction: [Math.cos(twist), rng(0.05, 0.5), Math.sin(twist)],
                length: length * rng(0.42, 0.6),
                roll: rng(-0.9, 0.9),
                droop: 0,
                fold: 0.2,
                shade: shade * 0.85,
                flip: rng() < 0.5,
                floor
            });
        }
    }

    // Punta: penachos alrededor del eje y uno vertical que fija la altura en 1.
    for (let i = 0; i < 11; i++) {
        const y = variant.high + (i / 11) * (0.95 - variant.high);
        const angle = i * 2.4;
        card(foliage, cards[TUFT], {
            base: centerAt(y),
            direction: [Math.cos(angle), 0.8 + i * 0.12, Math.sin(angle)],
            length: 0.085 - i * 0.003,
            roll: rng(-1.2, 1.2),
            droop: 0,
            fold: 0.15,
            shade: 0.95,
            flip: i % 2 === 0,
            floor
        });
    }
    for (const roll of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        const base = centerAt(0.9);
        card(foliage, cards[TUFT], {
            base,
            direction: UP,
            length: 1 - base[1],
            roll,
            droop: 0,
            fold: 0,
            width: 0.8,
            shade: 1,
            flip: false,
            floor
        });
    }

    // La copa nunca supera el ancho pedido.
    const points = [...bark.positions, ...foliage.positions];
    const extent = (axis) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
    const fit = Math.min(1, variant.maxWidth / Math.max(extent(0), extent(2)));
    for (const position of points) {
        position[0] *= fit;
        position[2] *= fit;
    }
    return { bark, foliage };
}

// ---------------------------------------------------------------------------
// GLB

function glb(name, { bark, foliage }, barkJpeg, atlasPng) {
    const parts = [];
    const bufferViews = [];
    const accessors = [];
    let size = 0;
    const view = (data, target) => {
        const padding = (4 - (size % 4)) % 4;
        parts.push(Buffer.alloc(padding), data);
        size += padding;
        bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length, ...(target && { target }) });
        size += data.length;
        return bufferViews.length - 1;
    };
    const accessor = (rows, Type, type, extra = {}, target = 34962) => {
        const array = Type.from(rows.flat());
        const componentType = { Float32Array: 5126, Uint8Array: 5121, Uint16Array: 5123 }[Type.name];
        const bufferView = view(Buffer.from(array.buffer), target);
        accessors.push({ bufferView, componentType, count: rows.length, type, ...extra });
        return accessors.length - 1;
    };
    const bounds = (rows) => {
        const stored = rows.map((row) => row.map(Math.fround));
        return {
            min: [0, 1, 2].map((c) => Math.min(...stored.map((row) => row[c]))),
            max: [0, 1, 2].map((c) => Math.max(...stored.map((row) => row[c])))
        };
    };
    const primitives = [bark, foliage].map((mesh, material) => ({
        attributes: {
            POSITION: accessor(mesh.positions, Float32Array, 'VEC3', bounds(mesh.positions)),
            NORMAL: accessor(mesh.normals, Float32Array, 'VEC3'),
            TEXCOORD_0: accessor(mesh.uvs, Float32Array, 'VEC2'),
            COLOR_0: accessor(mesh.colors, Uint8Array, 'VEC4', { normalized: true })
        },
        indices: accessor(mesh.indices, Uint16Array, 'SCALAR', {}, 34963),
        material
    }));
    const images = [
        { name: 'corteza', mimeType: 'image/jpeg', bufferView: view(barkJpeg) },
        { name: 'ramas', mimeType: 'image/png', bufferView: view(atlasPng) }
    ];
    parts.push(Buffer.alloc((4 - (size % 4)) % 4));
    const binary = Buffer.concat(parts);
    const material = (label, index, extra) => ({
        name: label,
        pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0, roughnessFactor: 1 },
        ...extra
    });
    const json = {
        asset: { version: '2.0', generator: 'Kilómetro 17 scripts/generate-pines.mjs' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name, mesh: 0 }],
        meshes: [{ primitives }],
        materials: [
            material('Corteza', 0),
            material('Acículas', 1, { alphaMode: 'MASK', alphaCutoff: ALPHA_CUTOFF, doubleSided: true })
        ],
        textures: [
            { source: 0, sampler: 0 },
            { source: 1, sampler: 1 }
        ],
        // 10497: repetir (corteza). 33071: recortar al borde (atlas).
        samplers: [
            { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
            { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }
        ],
        images,
        buffers: [{ byteLength: binary.length }],
        bufferViews,
        accessors
    };
    let text = Buffer.from(JSON.stringify(json));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const header = (...values) => Buffer.from(Uint32Array.from(values).buffer);
    const total = 28 + text.length + binary.length;
    const file = Buffer.concat([
        header(0x46546c67, 2, total, text.length, 0x4e4f534a),
        text,
        header(binary.length, 0x004e4942),
        binary
    ]);
    const triangles = (bark.indices.length + foliage.indices.length) / 3;
    if (triangles > MAX_TRIANGLES) throw new Error(`${name}: ${triangles} triángulos superan el presupuesto.`);
    writeFileSync(new URL(`${name}.glb`, OUTPUT), file);
    process.stdout.write(`${name}.glb: ${triangles} triángulos, ${file.length} bytes\n`);
}

const sources = await readSources();
const atlas = buildAtlas(sources.branches);
for (const variant of VARIANTS) glb(variant.name, pine(variant, atlas.cards), sources.bark, atlas.png);
