// Genera la manivela del portón como GLB desde la foto de assets/source/crank/ (fondo magenta).
// Uso: node scripts/generate-crank.mjs && node scripts/optimize-glb.mjs
// Cubo, eje y mango van torneados; la punta es un prisma y el brazo, una planta extruida. La foto se
// proyecta como textura. Ejes: origen en el cubo a la altura del brazo, +X hacia el mango, +Y hacia
// donde sale el mango y -Y hacia la punta cuadrada.
/* global document, ImageData -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

import { bleedColor, clamp, decodeImage } from './lib/texture.mjs';

const SOURCE = new URL('../assets/source/crank/manivela.jpeg', import.meta.url);
const OUTPUT = new URL('../public/assets/crank/', import.meta.url);

// Las medidas están en píxeles de la foto a este ancho.
const REFERENCE = 2576;
const HUB_X = 495;
const GRIP_X = 2112;
const ARM_Y = 764;
const METERS = 0.196 / (GRIP_X - HUB_X); // distancia entre ejes igual a la del seguro del portón
const ARM = { start: 560, end: 2238, halfHeight: 41, halfDepth: 75 };
const CROP = { x: 334, y: 76, width: 1908, height: 1296 };
const TEXTURE = { size: 512, quality: 0.86 };
const EDGE = 2; // px del borde cuyo color se descarta por estar contaminado de magenta
const SIDES = 24;

const unit = (vector) => {
    const length = Math.hypot(...vector) || 1;
    return vector.map((value) => value / length);
};

function createMesh() {
    const positions = [];
    const normals = [];
    const uvs = [];
    // Punto en píxeles de la foto (y hacia abajo); z también en píxeles.
    const vertex = ({ at: [x, y, z], normal, uv: [u, v] }) => {
        positions.push((x - HUB_X) * METERS, (ARM_Y - y) * METERS, z * METERS);
        normals.push(...unit(normal));
        uvs.push((u - CROP.x) / CROP.width, (v - CROP.y) / CROP.height);
    };
    // El orden de cada triángulo sale de sus normales: la cara visible mira hacia afuera.
    const triangle = (a, b, c) => {
        const world = ([x, y, z]) => [x, -y, z];
        const [p, q] = [b, c].map((corner) => world(corner.at).map((value, i) => value - world(a.at)[i]));
        const face = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
        if (Math.hypot(...face) < 1e-6) return;
        const facing = face.reduce((sum, value, i) => sum + value * (a.normal[i] + b.normal[i] + c.normal[i]), 0);
        for (const corner of facing >= 0 ? [a, b, c] : [a, c, b]) vertex(corner);
    };
    const quad = (a, b, c, d) => {
        triangle(a, b, c);
        triangle(a, c, d);
    };
    return { positions, normals, uvs, triangle, quad };
}

// Torneado alrededor de un eje vertical. El perfil es [y, radio] de arriba hacia abajo.
function lathe(mesh, center, profile) {
    const widest = Math.max(...profile.map(([, radius]) => radius));
    for (let i = 0; i < profile.length - 1; i++) {
        const [[y0, r0], [y1, r1]] = [profile[i], profile[i + 1]];
        const [out, up] = unit([y1 - y0, r1 - r0]);
        const corner = (y, radius, turn) => {
            const angle = (turn / SIDES) * Math.PI * 2;
            // La foto se recorre ida y vuelta: frente y dorso iguales, sin estirar los costados.
            const across = (2 / Math.PI) * Math.asin(Math.sin(angle));
            // Las tapas toman un parche del cuerpo en vez de una sola fila de píxeles.
            const flat = Math.abs(up) > 0.9;
            return {
                at: [center + Math.sin(angle) * radius, y, Math.cos(angle) * radius],
                normal: [Math.sin(angle) * out, up, Math.cos(angle) * out],
                uv: [center + across * radius * 0.9, flat ? y + 40 + Math.cos(angle) * radius * 0.35 : y]
            };
        };
        if (widest === 0) continue;
        for (let turn = 0; turn < SIDES; turn++) {
            mesh.quad(corner(y0, r0, turn), corner(y0, r0, turn + 1), corner(y1, r1, turn + 1), corner(y1, r1, turn));
        }
    }
}

// Punta de encastre: cuadrado de esquinas achaflanadas, con el extremo biselado.
function squareTip(mesh) {
    const outline = (half, cut) => [
        [-half + cut, half],
        [half - cut, half],
        [half, half - cut],
        [half, -half + cut],
        [half - cut, -half],
        [-half + cut, -half],
        [-half, -half + cut],
        [-half, half - cut]
    ];
    const rings = [
        [1186, outline(78, 14)],
        [1350, outline(78, 14)],
        [1366, outline(62, 12)]
    ];
    const point = ([x, z], y, normal, u) => ({ at: [HUB_X + x, y, z], normal, uv: [u, Math.min(y, 1358)] });
    for (let ring = 0; ring < rings.length - 1; ring++) {
        const [[y0, a], [y1, b]] = [rings[ring], rings[ring + 1]];
        for (let i = 0; i < 8; i++) {
            const j = (i + 1) % 8;
            const [nx, nz] = unit([a[i][0] + a[j][0], a[i][1] + a[j][1]]);
            const normal = [nx, ring === 0 ? 0 : -0.7, nz];
            const width = Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]);
            const [left, right] = [HUB_X - width * 0.45, HUB_X + width * 0.45];
            mesh.quad(
                point(a[i], y0, normal, left),
                point(a[j], y0, normal, right),
                point(b[j], y1, normal, right),
                point(b[i], y1, normal, left)
            );
        }
    }
    const [y, end] = rings.at(-1);
    for (let i = 1; i < 7; i++) {
        const [a, b, c] = [end[0], end[i], end[i + 1]].map(([x, z]) => ({
            at: [HUB_X + x, y, z],
            normal: [0, -1, 0],
            uv: [HUB_X + x * 0.8, 1280 + z * 0.8]
        }));
        mesh.triangle(a, b, c);
    }
}

// Brazo: planta redondeada en la punta del mango, extruida en altura.
function arm(mesh) {
    const { start, end, halfHeight, halfDepth } = ARM;
    const corner = 46;
    const plan = [[start, halfDepth]];
    for (const [cz, from] of [
        [halfDepth - corner, 0],
        [-halfDepth + corner, 1]
    ]) {
        for (let step = 0; step <= 4; step++) {
            const angle = ((from + step / 4) * Math.PI) / 2;
            plan.push([end - corner + Math.sin(angle) * corner, cz + Math.cos(angle) * corner]);
        }
    }
    plan.push([start, -halfDepth]);
    const [top, bottom] = [ARM_Y - halfHeight, ARM_Y + halfHeight];
    // En las caras anchas, la profundidad recorre la franja pintada de la foto.
    const strip = (z) => ARM_Y + (z / halfDepth) * (halfHeight - 6);
    for (let i = 0; i < plan.length - 1; i++) {
        const [[x0, z0], [x1, z1]] = [plan[i], plan[i + 1]];
        const normal = [z0 - z1, 0, x1 - x0];
        const front = Math.abs(z1 - z0) < 1;
        const side = (x, z, y) => ({ at: [x, y, z], normal, uv: [front ? x : x0 - (z - z0) * 0.5, y] });
        mesh.quad(side(x0, z0, top), side(x1, z1, top), side(x1, z1, bottom), side(x0, z0, bottom));
    }
    for (const [y, up] of [
        [top, 1],
        [bottom, -1]
    ]) {
        const face = ([x, z]) => ({ at: [x, y, z], normal: [0, up, 0], uv: [x, strip(z)] });
        for (let i = 1; i < plan.length - 1; i++) mesh.triangle(face(plan[0]), face(plan[i]), face(plan[i + 1]));
    }
}

// Nervio que ensancha el brazo al entrar en el cubo.
function neck(mesh) {
    const rings = [
        [560, 92, 120],
        [635, 84, 100],
        [705, ARM.halfHeight, ARM.halfDepth]
    ];
    const outline = ([x, height, depth]) => [
        [x, ARM_Y - height, depth],
        [x, ARM_Y - height, -depth],
        [x, ARM_Y + height, -depth],
        [x, ARM_Y + height, depth]
    ];
    const normals = [
        [0.3, 1, 0],
        [0.3, 0, -1],
        [0.3, -1, 0],
        [0.3, 0, 1]
    ];
    for (let ring = 0; ring < rings.length - 1; ring++) {
        const [a, b] = [outline(rings[ring]), outline(rings[ring + 1])];
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            const point = (at) => ({
                at,
                normal: normals[i],
                uv: [at[0], i % 2 ? at[1] : ARM_Y + (at[2] / 120) * 60]
            });
            mesh.quad(point(a[i]), point(a[j]), point(b[j]), point(b[i]));
        }
    }
}

function buildMeshes() {
    const metal = createMesh();
    lathe(metal, HUB_X, [
        [663, 0],
        [663, 146],
        [673, 159],
        [848, 159],
        [862, 148],
        [876, 110],
        [897, 91],
        [1180, 91],
        [1188, 83],
        [1188, 0]
    ]);
    squareTip(metal);
    neck(metal);
    arm(metal);
    // Perno del mango, arandela y tuerca.
    lathe(metal, GRIP_X, [
        [704, 58],
        [724, 58]
    ]);
    lathe(metal, GRIP_X, [
        [804, 62],
        [810, 62],
        [810, 101],
        [824, 101],
        [824, 58],
        [848, 58],
        [854, 46],
        [854, 0]
    ]);
    lathe(metal, GRIP_X, [
        [82, 0],
        [82, 60],
        [93, 66]
    ]);

    const rubber = createMesh();
    const ribs = [];
    const [first, last, count] = [214, 562, 19];
    const barrel = (y) => 102 + 11 * Math.sin((Math.PI * (y - first)) / (last - first));
    for (let i = 0; i < count; i++) {
        const y = first + ((last - first) * i) / count;
        const pitch = (last - first) / count;
        ribs.push([y, barrel(y) - 6], [y + pitch * 0.3, barrel(y)], [y + pitch * 0.75, barrel(y)]);
    }
    lathe(rubber, GRIP_X, [
        [93, 0],
        [93, 92],
        [103, 108],
        [122, 109],
        [150, 102],
        [204, 103],
        ...ribs,
        [last, barrel(last)],
        [572, 101],
        [655, 102],
        [688, 111],
        [704, 107],
        [709, 92],
        [709, 0]
    ]);
    return [metal, rubber];
}

// Recorte de la foto sin fondo: lo que no es objeto se rellena con el color vecino.
function bakeTexture({ width, height, pixels }) {
    const scale = width / REFERENCE;
    const excess = (i) => Math.min(pixels[i * 4], pixels[i * 4 + 2]) - pixels[i * 4 + 1];
    const inner = (x, y) => {
        for (let v = -EDGE; v <= EDGE; v++) {
            for (let u = -EDGE; u <= EDGE; u++) {
                const i = (y + v) * width + x + u;
                if (x + u < 0 || x + u >= width || y + v < 0 || y + v >= height || excess(i) > 30) return false;
            }
        }
        return true;
    };
    const { size } = TEXTURE;
    const atlas = new Float32Array(size * size * 4);
    const solid = new Uint8Array(size * size);
    const span = (from, length, n) => [n, n + 1].map((edge) => Math.round((from + (edge / size) * length) * scale));
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const sum = [0, 0, 0];
            let count = 0;
            const [left, right] = span(CROP.x, CROP.width, x);
            const [top, bottom] = span(CROP.y, CROP.height, y);
            for (let v = top; v < bottom; v++) {
                for (let u = left; u < right; u++) {
                    if (!inner(u, v)) continue;
                    const i = v * width + u;
                    // El reflejo magenta que quede se quita de rojo y azul.
                    const spill = clamp(excess(i), 0, 255);
                    for (let c = 0; c < 3; c++) sum[c] += pixels[i * 4 + c] - (c === 1 ? 0 : spill);
                    count++;
                }
            }
            if (!count) continue;
            const at = y * size + x;
            solid[at] = 1;
            for (let c = 0; c < 3; c++) atlas[at * 4 + c] = sum[c] / count;
        }
    }
    bleedColor(atlas, solid, size);
    const result = new Uint8ClampedArray(atlas);
    for (let i = 3; i < result.length; i += 4) result[i] = 255;
    return result;
}

async function encodeJpeg(page, pixels) {
    const data = await page.evaluate(
        ([base64, { size, quality }]) => {
            const bytes = Uint8ClampedArray.from(atob(base64), (char) => char.charCodeAt(0));
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
            return canvas.toDataURL('image/jpeg', quality).split(',')[1];
        },
        [Buffer.from(pixels.buffer).toString('base64'), TEXTURE]
    );
    return Buffer.from(data, 'base64');
}

// Una primitiva por material: acero pintado y goma, con la misma textura.
function encodeGlb(meshes, image) {
    const bufferViews = [];
    const accessors = [];
    const parts = [];
    let offset = 0;
    const view = (data, extra) => {
        parts.push(data);
        bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, ...extra });
        offset += data.length;
        return bufferViews.length - 1;
    };
    const attribute = (values, size, bounded) => {
        const column = (axis) => values.filter((_, i) => i % size === axis);
        accessors.push({
            bufferView: view(Buffer.from(Float32Array.from(values).buffer), { target: 34962 }),
            componentType: 5126,
            count: values.length / size,
            type: `VEC${size}`,
            ...(bounded && {
                min: [0, 1, 2].map((axis) => Math.min(...column(axis))),
                max: [0, 1, 2].map((axis) => Math.max(...column(axis)))
            })
        });
        return accessors.length - 1;
    };
    const primitives = meshes.map((mesh, material) => ({
        attributes: {
            POSITION: attribute(mesh.positions, 3, true),
            NORMAL: attribute(mesh.normals, 3),
            TEXCOORD_0: attribute(mesh.uvs, 2)
        },
        material
    }));
    const imageView = view(image);
    const binary = Buffer.concat([...parts, Buffer.alloc((4 - (offset % 4)) % 4)]);
    const material = (name, metallicFactor, roughnessFactor) => ({
        name,
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor, roughnessFactor },
        // Un brillo propio mínimo evita que se pierda de noche.
        emissiveTexture: { index: 0 },
        emissiveFactor: [0.07, 0.07, 0.07]
    });
    const json = {
        asset: { version: '2.0', generator: 'Kilómetro 17 generate-crank.mjs' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name: 'Manivela', mesh: 0 }],
        meshes: [{ primitives }],
        materials: [material('Acero pintado', 0.35, 0.48), material('Goma', 0, 0.62)],
        textures: [{ source: 0, sampler: 0 }],
        samplers: [{ wrapS: 33071, wrapT: 33071 }],
        images: [{ bufferView: imageView, mimeType: 'image/jpeg' }],
        buffers: [{ byteLength: binary.length }],
        bufferViews,
        accessors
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
    const source = await decodeImage(page, readFileSync(SOURCE));
    const meshes = buildMeshes();
    const glb = encodeGlb(meshes, await encodeJpeg(page, bakeTexture(source)));
    writeFileSync(new URL('manivela.glb', OUTPUT), glb);
    const triangles = meshes.reduce((sum, mesh) => sum + mesh.positions.length / 9, 0);
    process.stdout.write(`manivela.glb: ${triangles} triángulos, ${glb.length} bytes\n`);
} finally {
    await browser.close();
}
