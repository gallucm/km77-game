// Reduce los GLB sin texturas pesadas: suelda vértices idénticos y guarda las normales en 8 bits
// (KHR_mesh_quantization, soportada por PlayCanvas sin decodificador). Posiciones, UV y colores no cambian.
// Uso: node scripts/optimize-glb.mjs. Volver a correrlo no modifica archivos ya optimizados;
// hay que repetirlo si un generador vuelve a escribir alguno.
import { readFileSync, writeFileSync } from 'node:fs';

const ASSETS = new URL('../public/assets/', import.meta.url);
const FILES = [
    'player/brazos.glb',
    'player/linterna.glb',
    'props/bidon-fuel.glb',
    'props/fusible.glb',
    'props/generador.glb',
    'keys/cobertizo.glb',
    'keys/sotano.glb',
    'crank/manivela.glb'
];
const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function parse(file) {
    const length = file.readUInt32LE(12);
    return {
        json: JSON.parse(file.subarray(20, 20 + length).toString()),
        binary: file.subarray(28 + length)
    };
}

// Filas de un accessor como bytes, sin el relleno del stride.
function rows({ json, binary }, index) {
    const accessor = json.accessors[index];
    const view = json.bufferViews[accessor.bufferView];
    const size = COMPONENT_BYTES[accessor.componentType] * COMPONENTS[accessor.type];
    const stride = view.byteStride ?? size;
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return Array.from({ length: accessor.count }, (_, i) =>
        binary.subarray(start + i * stride, start + i * stride + size)
    );
}

function quantizeNormal(bytes) {
    const out = Buffer.alloc(3);
    for (let c = 0; c < 3; c++) out.writeInt8(Math.round(bytes.readFloatLE(c * 4) * 127), c);
    return out;
}

function optimize(file) {
    const source = parse(file);
    const { json } = source;
    if (json.extensionsUsed?.includes('KHR_mesh_quantization')) return file;
    if (json.animations || json.skins || json.meshes.some((mesh) => mesh.primitives.some((p) => p.targets))) {
        throw new Error('El optimizador solo admite mallas estáticas.');
    }

    const parts = [];
    const bufferViews = [];
    const accessors = [];
    let size = 0;
    const view = (data, extra) => {
        const padding = (4 - (size % 4)) % 4;
        parts.push(Buffer.alloc(padding), data);
        size += padding;
        bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length, ...extra });
        size += data.length;
        return bufferViews.length - 1;
    };
    const push = (accessor) => accessors.push(accessor) - 1;

    // Las primitivas que comparten atributos siguen compartiendo el mismo buffer de vértices.
    const groups = new Map();
    for (const primitive of json.meshes.flatMap((mesh) => mesh.primitives)) {
        const key = JSON.stringify(primitive.attributes);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(primitive);
    }

    for (const primitives of groups.values()) {
        const names = Object.keys(primitives[0].attributes);
        const data = names.map((name) => {
            const values = rows(source, primitives[0].attributes[name]);
            const isFloatNormal =
                name === 'NORMAL' && json.accessors[primitives[0].attributes[name]].componentType === 5126;
            return isFloatNormal ? values.map(quantizeNormal) : values;
        });
        const unique = new Map();
        const kept = [];
        const remap = data[0].map((_, i) => {
            const key = data.map((values) => values[i].toString('latin1')).join('|');
            if (!unique.has(key)) {
                unique.set(key, kept.length);
                kept.push(i);
            }
            return unique.get(key);
        });
        if (kept.length > 65535) throw new Error('Demasiados vértices para índices de 16 bits.');

        const attributes = {};
        for (const [n, name] of names.entries()) {
            const original = json.accessors[primitives[0].attributes[name]];
            const element = data[n][0].length;
            const stride = Math.ceil(element / 4) * 4;
            const buffer = Buffer.alloc(kept.length * stride);
            for (const [to, from] of kept.entries()) data[n][from].copy(buffer, to * stride);
            const quantized = name === 'NORMAL' && original.componentType === 5126;
            attributes[name] = push({
                ...original,
                bufferView: view(buffer, { byteStride: stride, target: 34962 }),
                byteOffset: 0,
                count: kept.length,
                ...(quantized && { componentType: 5120, normalized: true })
            });
        }

        for (const primitive of primitives) {
            const indices =
                primitive.indices === undefined
                    ? remap
                    : rows(source, primitive.indices).map((row) => remap[row.readUIntLE(0, row.length)]);
            primitive.attributes = attributes;
            primitive.indices = push({
                bufferView: view(Buffer.from(Uint16Array.from(indices).buffer), { target: 34963 }),
                componentType: 5123,
                count: indices.length,
                type: 'SCALAR'
            });
        }
    }

    for (const image of json.images ?? []) {
        const { byteOffset = 0, byteLength } = json.bufferViews[image.bufferView];
        image.bufferView = view(source.binary.subarray(byteOffset, byteOffset + byteLength));
    }
    parts.push(Buffer.alloc((4 - (size % 4)) % 4));
    const binary = Buffer.concat(parts);

    Object.assign(json, { accessors, bufferViews, buffers: [{ byteLength: binary.length }] });
    for (const list of ['extensionsUsed', 'extensionsRequired']) {
        json[list] = [...(json[list] ?? []), 'KHR_mesh_quantization'];
    }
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

for (const name of FILES) {
    const url = new URL(name, ASSETS);
    const before = readFileSync(url);
    const after = optimize(before);
    if (after !== before) writeFileSync(url, after);
    process.stdout.write(`${name}: ${before.length} -> ${after.length} bytes\n`);
}
