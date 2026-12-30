// Genera el pasto de Kilómetro 17 como GLB 2.0 a partir de assets/source/ground/pasto-matas.jpeg.
// Uso: node scripts/generate-grass.mjs
// Chrome headless (@playwright/test) solo decodifica el JPEG; el resto es Node puro y determinista.
import { readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { bleedColor, blitScaled, clamp, decodeImage, encodeAtlas, keyMagenta } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/ground/pasto-matas.jpeg', import.meta.url);
const OUTPUT = new URL('../public/assets/grass/pasto-del-bosque.glb', import.meta.url);

const ATLAS_SIZE = 1024;
const CELL = ATLAS_SIZE / 2;
const PADDING = 8;
const ALPHA_CUTOFF = 0.34;
const GAIN = 1.15;
const SEGMENTS = 2;
const MAX_TRIANGLES = 200;

// Celdas del atlas, en el orden de la imagen fuente.
const [LOW, MIXED, TALL, DRY] = [0, 1, 2, 3];

// Rectángulo ocupado por la mata dentro de su cuadrante.
function measureClump({ width, rgba }, x0, y0, size) {
    const columns = new Uint32Array(size);
    const rows = new Uint32Array(size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (rgba[((y0 + y) * width + x0 + x) * 4 + 3] < 0.6) continue;
            columns[x]++;
            rows[y]++;
        }
    }
    // Al menos 2 píxeles por fila o columna: descarta ruido suelto de compresión.
    const used = (counts) => [counts.findIndex((n) => n >= 2), counts.findLastIndex((n) => n >= 2) + 1];
    const [left, right] = used(columns);
    const [top, bottom] = used(rows);
    return { x: x0 + left, y: y0 + top, width: right - left, height: bottom - top };
}

// Atlas 2x2 con color relleno bajo la transparencia.
function buildAtlas(source) {
    const keyed = keyMagenta(source);
    // El magenta del borde vira las puntas a salmón: el rojo del pasto, aun seco, apenas supera al verde.
    for (let i = 0; i < keyed.rgba.length; i += 4) keyed.rgba[i] = Math.min(keyed.rgba[i], keyed.rgba[i + 1] * 1.12);
    const half = keyed.width / 2;
    const atlas = new Float32Array(ATLAS_SIZE * ATLAS_SIZE * 4);
    const solid = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE);
    const cells = [0, 1, 2, 3].map((index) => {
        const [column, row] = [index % 2, index >> 1];
        const rect = measureClump(keyed, column * half, row * half, half);
        const scale = (CELL - PADDING * 2) / Math.max(rect.width, rect.height);
        const width = Math.round(rect.width * scale);
        const height = Math.round(rect.height * scale);
        const left = column * CELL + ((CELL - width) >> 1);
        const top = row * CELL + ((CELL - height) >> 1);
        blitScaled(keyed, rect, atlas, solid, { left, top, width, height, size: ATLAS_SIZE, gain: GAIN });
        return {
            u0: left / ATLAS_SIZE,
            u1: (left + width) / ATLAS_SIZE,
            v0: top / ATLAS_SIZE,
            v1: (top + height) / ATLAS_SIZE,
            aspect: height / width
        };
    });
    bleedColor(atlas, solid, ATLAS_SIZE);
    return { png: encodeAtlas(atlas, solid, ATLAS_SIZE), cells };
}

const unit = (v) => v.map((value) => value / Math.hypot(...v));

// Tarjeta vertical apoyada en el suelo. `angle` orienta su plano, `radius` la separa del centro
// y `lean` desplaza el borde superior hacia afuera.
function card(mesh, cell, { angle, radius, width, lean, flip }) {
    const side = [Math.cos(angle), Math.sin(angle)];
    const out = [-side[1], side[0]];
    const height = width * cell.aspect;
    const offset = mesh.positions.length;
    for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        for (const w of [0, 1]) {
            const across = (w - 0.5) * width;
            const away = radius + lean * t * t;
            const x = out[0] * away + side[0] * across;
            const z = out[1] * away + side[1] * across;
            mesh.positions.push([x, height * t, z]);
            // Normales casi verticales: la mata recibe la luna como el suelo y no queda negra.
            const reach = Math.hypot(x, z) || 1;
            mesh.normals.push(unit([(0.35 * x) / reach, 1, (0.35 * z) / reach]));
            const u = flip ? 1 - w : w;
            mesh.uvs.push([cell.u0 + (cell.u1 - cell.u0) * u, cell.v1 + (cell.v0 - cell.v1) * t]);
            const shade = Math.round(clamp(0.72 + 0.28 * t) * 255);
            mesh.colors.push([shade, shade, shade, 255]);
        }
        if (!i) continue;
        const d = offset + i * 2 + 1;
        const [a, b, c] = [d - 3, d - 2, d - 1];
        // Dos caras con geometría duplicada: sin doubleSided no se invierten las normales al dorso.
        mesh.indices.push(a, b, d, a, d, c, a, d, b, a, c, d);
    }
}

// Tres planos cruzados dan el volumen; las tarjetas exteriores rompen la silueta en estrella.
function clump(cells, { main, width, extras }) {
    const mesh = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
    for (let i = 0; i < 3; i++) {
        card(mesh, cells[main], {
            angle: (i * Math.PI) / 3,
            radius: (i - 1) * 0.035,
            width: width * (1 - i * 0.07),
            lean: i === 1 ? -0.035 : 0.035,
            flip: i === 1
        });
    }
    for (const [i, [cell, size]] of extras.entries()) {
        card(mesh, cells[cell], {
            angle: 0.5 + (i * 2 * Math.PI) / extras.length,
            radius: 0.14,
            width: width * size,
            lean: 0.06,
            flip: i % 2 === 1
        });
    }
    return mesh;
}

const VARIETIES = [
    {
        name: 'pasto_rastrero',
        main: LOW,
        width: 0.54,
        extras: [
            [LOW, 0.55],
            [LOW, 0.48],
            [LOW, 0.6]
        ]
    },
    {
        name: 'pasto_mixto',
        main: MIXED,
        width: 0.54,
        extras: [
            [DRY, 0.55],
            [LOW, 0.62],
            [LOW, 0.5]
        ]
    },
    {
        name: 'pasto_espigado',
        main: TALL,
        width: 0.42,
        extras: [
            [DRY, 0.7],
            [LOW, 0.7],
            [MIXED, 0.6]
        ]
    }
];

// Un GLB con un nodo por variedad y un único material recortado.
function glb(varieties, atlasPng) {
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
    const meshes = varieties.map(({ name, mesh }) => ({
        name,
        primitives: [
            {
                attributes: {
                    POSITION: accessor(mesh.positions, Float32Array, 'VEC3', bounds(mesh.positions)),
                    NORMAL: accessor(mesh.normals, Float32Array, 'VEC3'),
                    TEXCOORD_0: accessor(mesh.uvs, Float32Array, 'VEC2'),
                    COLOR_0: accessor(mesh.colors, Uint8Array, 'VEC4', { normalized: true })
                },
                indices: accessor(
                    mesh.indices.map((index) => [index]),
                    Uint16Array,
                    'SCALAR',
                    {},
                    34963
                ),
                material: 0
            }
        ]
    }));
    const images = [{ name: 'matas', mimeType: 'image/png', bufferView: view(atlasPng) }];
    parts.push(Buffer.alloc((4 - (size % 4)) % 4));
    const binary = Buffer.concat(parts);
    const json = {
        asset: { version: '2.0', generator: 'Kilómetro 17 scripts/generate-grass.mjs' },
        scene: 0,
        scenes: [{ nodes: varieties.map((_, index) => index) }],
        nodes: varieties.map(({ name }, index) => ({ name, mesh: index })),
        meshes,
        materials: [
            {
                name: 'Matas de pasto',
                pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 },
                alphaMode: 'MASK',
                alphaCutoff: ALPHA_CUTOFF
            }
        ],
        textures: [{ source: 0, sampler: 0 }],
        // 33071: recortar al borde.
        samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
        images,
        buffers: [{ byteLength: binary.length }],
        bufferViews,
        accessors
    };
    let text = Buffer.from(JSON.stringify(json));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const header = (...values) => Buffer.from(Uint32Array.from(values).buffer);
    const total = 28 + text.length + binary.length;
    return Buffer.concat([
        header(0x46546c67, 2, total, text.length, 0x4e4f534a),
        text,
        header(binary.length, 0x004e4942),
        binary
    ]);
}

async function readSource() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        return await decodeImage(await browser.newPage(), readFileSync(SOURCE));
    } finally {
        await browser.close();
    }
}

const atlas = buildAtlas(await readSource());
const varieties = VARIETIES.map((variety) => ({ name: variety.name, mesh: clump(atlas.cells, variety) }));
for (const { name, mesh } of varieties) {
    const triangles = mesh.indices.length / 3;
    if (triangles > MAX_TRIANGLES) throw new Error(`${name}: ${triangles} triángulos superan el presupuesto.`);
    process.stdout.write(`${name}: ${triangles} triángulos\n`);
}
const file = glb(varieties, atlas.png);
writeFileSync(OUTPUT, file);
process.stdout.write(`pasto-del-bosque.glb: ${file.length} bytes\n`);
