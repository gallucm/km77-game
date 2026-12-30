// Genera los brazos enguantados y la mano con la linterna de Kilómetro 17 como GLB 2.0, sin dependencias.
// Uso: node scripts/generate-arms.mjs && node scripts/optimize-glb.mjs
// Coordenadas de la cámara de brazos: +X derecha, +Y arriba, -Z adelante; metros.
// Las UV ya están en escala real para las texturas tileables (cuero 12 cm, tela 15 cm, metal 10 cm).
import { writeFileSync } from 'node:fs';

const OUTPUT = new URL('../public/assets/player/', import.meta.url);

// Centro del agarre en la vista y giro de la linterna: apenas hacia el centro y hacia arriba.
const GRIP = [0.175, -0.172, -0.5];
const YAW = (4 * Math.PI) / 180;
const PITCH = (3 * Math.PI) / 180;
const BODY_RADIUS = 0.017;
const LENS_Z = -0.096;

const TILE = { leather: 0.12, cloth: 0.15, metal: 0.1 };
const MATERIALS = [
    { name: 'Guante de cuero', roughness: 0.72, metallic: 0 },
    { name: 'Lona de la campera', roughness: 0.9, metallic: 0 },
    { name: 'Aluminio de la linterna', roughness: 0.42, metallic: 0.35 },
    { name: 'Goma del botón', roughness: 0.8, metallic: 0 },
    { name: 'Lente', roughness: 0.15, metallic: 0 }
];
const [LEATHER, CLOTH, METAL, RUBBER, LENS] = MATERIALS.keys();

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => scale(a, 1 / Math.max(1e-10, length(a)));
const mix = (a, b, t) => add(a, scale(sub(b, a), t));
// Base perpendicular a una dirección, también cuando es casi vertical.
function basis(forward) {
    const side = unit(cross(Math.abs(forward[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], forward));
    return [side, cross(forward, side)];
}

function smoothNormals(positions, indices) {
    const normals = positions.map(() => [0, 0, 0]);
    for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
        const face = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]));
        for (const index of [a, b, c]) normals[index] = add(normals[index], face);
    }
    return normals.map(unit);
}

/* ---------- Mano: volúmenes elípticos unidos como campo de distancia ---------- */

// Tramo de hueso o palma, ahusado y con puntas redondas.
function volume(start, end, w0, h0, w1 = w0, h1 = h0) {
    const axis = sub(end, start);
    const forward = unit(axis);
    const [side, up] = basis(forward);
    const margin = Math.max(w0, h0, w1, h1) + 0.009;
    const bounds = [0, 1, 2].map((i) => [Math.min(start[i], end[i]) - margin, Math.max(start[i], end[i]) + margin]);
    return { bounds, start, forward, side, up, length: length(axis), w0, h0, w1, h1 };
}

function volumeDistance(v, point) {
    const d = sub(point, v.start);
    const along = dot(d, v.forward);
    const clamped = Math.min(v.length, Math.max(0, along));
    const t = clamped / v.length;
    const width = v.w0 + (v.w1 - v.w0) * t;
    const height = v.h0 + (v.h1 - v.h0) * t;
    const radius = Math.min(width, height);
    const tip = (along - clamped) / radius;
    return (Math.hypot(dot(d, v.side) / width, dot(d, v.up) / height, tip) - 1) * radius;
}

function field(volumes, blend) {
    return (point) => {
        let result = 0.025;
        for (const v of volumes) {
            if (v.bounds.some(([lo, hi], i) => point[i] < lo || point[i] > hi)) continue;
            const part = volumeDistance(v, point);
            const soft = Math.max(0, blend - Math.abs(result - part));
            result = Math.min(result, part) - (soft * soft) / (4 * blend);
        }
        return result;
    };
}

// Surface nets: un vértice por celda cruzada y un quad por cada arista que cambia de signo.
function surface(volumes, distance, step) {
    const lo = [0, 1, 2].map((i) => Math.min(...volumes.map((v) => v.bounds[i][0])));
    const count = [0, 1, 2].map((i) => Math.ceil((Math.max(...volumes.map((v) => v.bounds[i][1])) - lo[i]) / step) + 1);
    const [nx, ny, nz] = count;
    const slice = nx * ny;
    const point = (i) => [
        lo[0] + step * (i % nx),
        lo[1] + step * (Math.floor(i / nx) % ny),
        lo[2] + step * Math.floor(i / slice)
    ];
    const values = Float64Array.from({ length: slice * nz }, (_, i) => distance(point(i)));
    const shifts = [0, 1, nx, nx + 1, slice, slice + 1, slice + nx, slice + nx + 1];
    const edges = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7]
    ];
    const positions = [];
    const indices = [];
    const cells = new Map();
    for (let iz = 0; iz < nz - 1; iz++) {
        for (let iy = 0; iy < ny - 1; iy++) {
            for (let ix = 0; ix < nx - 1; ix++) {
                const start = iz * slice + iy * nx + ix;
                const ids = shifts.map((shift) => start + shift);
                const inside = ids.map((i) => values[i] < 0);
                if (inside.every(Boolean) || !inside.some(Boolean)) continue;
                const crossings = edges
                    .filter(([a, b]) => inside[a] !== inside[b])
                    .map(([a, b]) =>
                        mix(point(ids[a]), point(ids[b]), values[ids[a]] / (values[ids[a]] - values[ids[b]]))
                    );
                cells.set(start, positions.length);
                positions.push(scale(crossings.reduce(add), 1 / crossings.length));
            }
        }
    }
    for (const [start, a] of cells) {
        const inside = values[start] < 0;
        for (const [direction, side, depth] of [
            [1, nx, slice],
            [nx, slice, 1],
            [slice, 1, nx]
        ]) {
            if (inside === values[start + direction] < 0) continue;
            const [b, c, d] = [start - side, start - side - depth, start - depth].map((i) => cells.get(i));
            if (b === undefined || c === undefined || d === undefined) continue;
            indices.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
        }
    }
    return { positions, indices };
}

// Proyección por caja a escala real: duplica solo los vértices donde cambia el eje dominante.
function boxUv({ positions, indices }, normals, colorAt, tile) {
    const mesh = { positions: [], normals: [], colors: [], uvs: [], indices: [] };
    const seen = new Map();
    for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [positions[indices[i]], positions[indices[i + 1]], positions[indices[i + 2]]];
        const face = cross(sub(b, a), sub(c, a)).map(Math.abs);
        const axis = face.indexOf(Math.max(...face));
        for (const index of indices.slice(i, i + 3)) {
            const key = index * 3 + axis;
            if (!seen.has(key)) {
                seen.set(key, mesh.positions.length);
                const p = positions[index];
                mesh.positions.push(p);
                mesh.normals.push(normals[index]);
                mesh.colors.push(colorAt(p, normals[index]));
                mesh.uvs.push([p[(axis + 1) % 3] / tile, p[(axis + 2) % 3] / tile]);
            }
            mesh.indices.push(seen.get(key));
        }
    }
    return mesh;
}

// Mano derecha cerrada sobre un cilindro de eje Z (la linterna), pulgar arriba junto al botón.
const FINGERS = [
    { z: -0.031, radius: 0.0102, tip: -188 },
    { z: -0.01, radius: 0.0106, tip: -196 },
    { z: 0.011, radius: 0.0102, tip: -190 },
    { z: 0.03, radius: 0.0091, tip: -172 }
];
const KNUCKLE_ANGLE = 18;
const WRIST = [0.047, -0.014, 0.082];

function around(degrees, radius, z) {
    const angle = (degrees * Math.PI) / 180;
    return [radius * Math.cos(angle), radius * Math.sin(angle), z];
}

// Pulgar apoyado sobre el lomo, apuntando al botón.
const TORCH_THUMB = [WRIST, [0.027, 0.022, 0.05], [0.011, 0.028, 0.022], [0.001, 0.028, -0.008]];

const TORCH_HEEL = [
    [0.042, -0.018, 0.07],
    [0.025, -0.022, 0.018]
];

// core es el radio de lo que aprietan los dedos y curl los cierra más. La muñeca, el talón y el pulgar
// dicen hacia dónde sale la mano respecto de ese eje.
function gripHand({
    core = BODY_RADIUS,
    curl = 0,
    wrist = WRIST,
    heel = TORCH_HEEL,
    thumb = TORCH_THUMB,
    plug = 0
} = {}) {
    const volumes = [];
    // Sin nada que apretar, los dedos se cierran sobre el hueco.
    if (plug) volumes.push(volume([0, 0, -0.028], [0, 0, 0.026], plug, plug));
    for (const { z, radius, tip } of FINGERS) {
        const orbit = core + radius - 0.0012;
        const points = [0, 0.34, 0.68, 1].map((t, i) =>
            around(KNUCKLE_ANGLE + (tip - curl - KNUCKLE_ANGLE) * t, orbit + (i === 0 ? 0.004 : 0), z)
        );
        const sizes = [radius * 1.16, radius, radius * 0.93, radius * 0.84];
        for (let i = 0; i < 3; i++)
            volumes.push(volume(points[i], points[i + 1], sizes[i], sizes[i], sizes[i + 1], sizes[i + 1]));
        // Metacarpiano: de la muñeca al nudillo, entre todos forman el dorso.
        volumes.push(volume(wrist, points[0], 0.022, 0.017, radius * 1.2, radius * 1.1));
    }
    // Talón de la palma, por debajo y a la derecha del cuerpo.
    volumes.push(volume(...heel, 0.019, 0.017, 0.012, 0.012));
    const sizes = [0.019, 0.0138, 0.0115, 0.0092];
    for (let i = 0; i < 3; i++)
        volumes.push(volume(thumb[i], thumb[i + 1], sizes[i], sizes[i], sizes[i + 1], sizes[i + 1]));
    return volumes;
}

// Cuero de trabajo: refuerzos más oscuros en palma y yemas, ranura entre dedos y grano suave.
function gloveColor(p, { core = BODY_RADIUS, tipReach = Infinity } = {}) {
    const orbit = Math.hypot(p[0], p[1]);
    const grain = 1 + 0.07 * Math.sin(410 * p[0] + 290 * p[2]) * Math.sin(370 * p[1] - 180 * p[2]);
    const groove = [-0.0205, 0.0005, 0.0205].some((z) => Math.abs(p[2] - z) < 0.0019) && p[2] < 0.038 ? 0.62 : 1;
    const patch = orbit < core + 0.0075 || (p[0] < -0.012 && p[1] > -0.012 && orbit < tipReach) ? 0.6 : 1;
    const stitch = Math.abs(p[2] + 0.001 - 0.9 * (p[0] - 0.034)) < 0.0017 && p[1] > 0.004 ? 1.35 : 1;
    return scale([0.21, 0.108, 0.04], grain * groove * patch * stitch);
}

/* ---------- Mangas y puños: tubos con pliegues ---------- */

function tube(rings, color, tile, { ridges = 0, ribs = 0, sides = 28 } = {}) {
    const mesh = { positions: [], normals: [], colors: [], uvs: [], indices: [] };
    let distance = 0;
    const girth = (2 * Math.PI * Math.max(...rings.map((ring) => ring.radius))) / tile;
    rings.forEach(({ center, radius }, i) => {
        const along = unit(sub(rings[Math.min(i + 1, rings.length - 1)].center, rings[Math.max(0, i - 1)].center));
        const [side, up] = basis(along);
        if (i > 0) distance += length(sub(center, rings[i - 1].center));
        const t = i / (rings.length - 1);
        for (let j = 0; j <= sides; j++) {
            const a = (j % sides) * ((2 * Math.PI) / sides);
            const fold = 0.56 * Math.sin(4 * a + 7 * t) + 0.3 * Math.cos(7 * a - 14 * t);
            const rib = ribs ? Math.cos(ribs * a) : 0;
            const r = radius * (1 + ridges * fold + 0.05 * rib);
            mesh.positions.push(add(center, add(scale(side, r * Math.cos(a)), scale(up, r * Math.sin(a)))));
            mesh.colors.push(scale(color, 1 + fold * 0.14 + rib * 0.09));
            mesh.uvs.push([(j / sides) * girth, distance / tile]);
        }
    });
    const stride = sides + 1;
    for (let i = 0; i < rings.length - 1; i++) {
        for (let j = 0; j < sides; j++) {
            const a = i * stride + j;
            mesh.indices.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
        }
    }
    mesh.normals = smoothNormals(mesh.positions, mesh.indices);
    for (let i = 0; i < rings.length; i++) {
        const start = i * stride;
        const merged = unit(add(mesh.normals[start], mesh.normals[start + sides]));
        mesh.normals[start] = mesh.normals[start + sides] = merged;
    }
    return mesh;
}

// Punto a una distancia del comienzo de la línea; fuera de ella sigue el tramo del extremo.
function along(points) {
    return (distance) => {
        let rest = distance;
        let i = 0;
        while (i < points.length - 2 && rest > length(sub(points[i + 1], points[i]))) {
            rest -= length(sub(points[i + 1], points[i]));
            i++;
        }
        return add(points[i], scale(unit(sub(points[i + 1], points[i])), rest));
    };
}

// Puño del guante, puño de la campera y manga, siguiendo el antebrazo desde la muñeca hacia el codo.
function sleeve(forearm, extra = []) {
    const rings = (spec) => spec.map(([d, radius]) => ({ center: forearm(d), radius }));
    return [
        {
            material: LEATHER,
            ...tube(
                rings([
                    [-0.012, 0.027],
                    [0.008, 0.029],
                    [0.03, 0.033],
                    [0.052, 0.036]
                ]),
                [0.12, 0.058, 0.022],
                TILE.leather
            )
        },
        {
            material: CLOTH,
            ...tube(
                rings([
                    [0.042, 0.037],
                    [0.047, 0.041],
                    [0.07, 0.04],
                    [0.078, 0.043]
                ]),
                [0.042, 0.056, 0.05],
                TILE.cloth,
                { ribs: 14, sides: 56 }
            )
        },
        {
            material: CLOTH,
            ...tube(
                rings([
                    [0.072, 0.043],
                    [0.092, 0.05],
                    [0.12, 0.049],
                    [0.15, 0.054],
                    [0.19, 0.057],
                    [0.24, 0.064],
                    [0.3, 0.069],
                    [0.37, 0.076],
                    ...extra
                ]),
                [0.105, 0.138, 0.123],
                TILE.cloth,
                { ridges: 0.09 }
            )
        }
    ];
}

/* ---------- Linterna: perfil de revolución con aristas vivas ---------- */

// Cada tramo del perfil tiene sus propios anillos para conservar los cantos.
function lathe(profile, color, material, { sides = 28, knurl = 0, place = (p) => p } = {}) {
    const mesh = { material, positions: [], normals: [], colors: [], uvs: [], indices: [] };
    for (let s = 0; s < profile.length - 1; s++) {
        const [[z0, r0], [z1, r1]] = [profile[s], profile[s + 1]];
        const offset = mesh.positions.length;
        // El perfil se recorre de atrás hacia adelante: así la normal apunta hacia afuera.
        const slope = unit([z0 - z1, r1 - r0, 0]);
        for (const [z, r] of [profile[s], profile[s + 1]]) {
            for (let j = 0; j <= sides; j++) {
                const a = ((j % sides) * 2 * Math.PI) / sides;
                const bump = knurl && j % 2 ? 1 - knurl : 1;
                const position = place([r * bump * Math.cos(a), r * bump * Math.sin(a), z]);
                const normal = sub(place([slope[0] * Math.cos(a), slope[0] * Math.sin(a), slope[1]]), place([0, 0, 0]));
                mesh.positions.push(position);
                mesh.normals.push(unit(normal));
                mesh.colors.push(scale(color, knurl && j % 2 ? 0.7 : 1));
                mesh.uvs.push([(j * 2 * Math.PI * r) / sides / TILE.metal, z / TILE.metal]);
            }
        }
        for (let j = 0; j < sides; j++) {
            const a = offset + j;
            const b = a + sides + 1;
            mesh.indices.push(a, a + 1, b + 1, a, b + 1, b);
        }
    }
    return mesh;
}

function flashlight() {
    const anodized = [0.035, 0.038, 0.043];
    const bare = [0.3, 0.29, 0.26];
    const R = BODY_RADIUS;
    const body = [
        lathe(
            [
                [0.076, 0],
                [0.076, 0.016],
                [0.072, 0.0195],
                [0.056, 0.0195],
                [0.054, R]
            ],
            anodized,
            METAL
        ),
        lathe(
            [
                [0.054, R],
                [0.008, R]
            ],
            anodized,
            METAL,
            { knurl: 0.07, sides: 40 }
        ),
        lathe(
            [
                [0.008, R],
                [-0.047, R],
                [-0.062, 0.025],
                [-0.083, 0.025]
            ],
            anodized,
            METAL
        ),
        lathe(
            [
                [-0.083, 0.025],
                [-0.085, 0.027],
                [-0.096, 0.027],
                [-0.098, 0.025],
                [-0.098, 0.022],
                [LENS_Z + 0.002, 0.021]
            ],
            bare,
            METAL
        ),
        // Botón sobre el lomo: el perfil gira alrededor del eje vertical.
        lathe(
            [
                [R + 0.0045, 0],
                [R + 0.004, 0.0045],
                [R + 0.0025, 0.007],
                [R - 0.002, 0.0075]
            ],
            [0.22, 0.05, 0.02],
            RUBBER,
            { sides: 16, place: ([x, y, z]) => [y, z, x - 0.027] }
        )
    ];
    const lens = lathe(
        [
            [LENS_Z, 0.0215],
            [LENS_Z - 0.0015, 0]
        ],
        [1, 0.93, 0.78],
        LENS
    );
    return { body, lens };
}

/* ---------- Ensamblado y GLB ---------- */

// Gira la malla según la pose de la linterna (primero la elevación y después el giro).
function orient(p) {
    const [x, y, z] = p;
    const tilted = [x, y * Math.cos(PITCH) - z * Math.sin(PITCH), y * Math.sin(PITCH) + z * Math.cos(PITCH)];
    return [
        tilted[0] * Math.cos(YAW) + tilted[2] * Math.sin(YAW),
        tilted[1],
        tilted[2] * Math.cos(YAW) - tilted[0] * Math.sin(YAW)
    ];
}

// Alinea el orden de los índices con las normales para que las caras miren hacia afuera.
function outward(part) {
    for (let i = 0; i < part.indices.length; i += 3) {
        const [a, b, c] = part.indices.slice(i, i + 3);
        const [pa, pb, pc] = [part.positions[a], part.positions[b], part.positions[c]];
        const normal = add(part.normals[a], add(part.normals[b], part.normals[c]));
        if (dot(cross(sub(pb, pa), sub(pc, pa)), normal) < 0) {
            [part.indices[i + 1], part.indices[i + 2]] = [c, b];
        }
    }
    return part;
}

function writeGlb(name, nodes) {
    const url = new URL(name, OUTPUT);
    const chunks = [];
    const bufferViews = [];
    const accessors = [];
    const meshes = [];
    let size = 0;
    let triangles = 0;

    const store = (array, dimension, componentType, target, extra = {}) => {
        const data = Buffer.from(array.buffer);
        const padding = (4 - (size % 4)) % 4;
        chunks.push(Buffer.alloc(padding), data);
        size += padding;
        bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length, target });
        size += data.length;
        accessors.push({
            bufferView: bufferViews.length - 1,
            componentType,
            count: array.length / dimension,
            type: ['SCALAR', 'VEC2', 'VEC3', 'VEC4'][dimension - 1],
            ...extra
        });
        return accessors.length - 1;
    };

    const json = nodes.map(({ name, translation, children, parts }) => {
        const grouped = new Map();
        for (const part of parts) {
            const group = grouped.get(part.material) ?? {
                positions: [],
                normals: [],
                colors: [],
                uvs: [],
                indices: []
            };
            const offset = group.positions.length;
            group.indices.push(...part.indices.map((i) => i + offset));
            for (const key of ['positions', 'normals', 'colors', 'uvs']) group[key].push(...part[key]);
            grouped.set(part.material, group);
        }
        const primitives = [...grouped].map(([material, group]) => {
            const { positions } = group;
            if (positions.length > 65535) throw new Error('Demasiados vértices para índices de 16 bits.');
            triangles += group.indices.length / 3;
            const bounds = {
                min: [0, 1, 2].map((i) => Math.fround(Math.min(...positions.map((p) => p[i])))),
                max: [0, 1, 2].map((i) => Math.fround(Math.max(...positions.map((p) => p[i]))))
            };
            const colors = group.colors.flatMap((c) => [
                ...c.map((v) => Math.round(255 * Math.max(0, Math.min(1, v)))),
                255
            ]);
            return {
                material,
                attributes: {
                    POSITION: store(new Float32Array(positions.flat()), 3, 5126, 34962, bounds),
                    NORMAL: store(new Float32Array(group.normals.flat()), 3, 5126, 34962),
                    COLOR_0: store(new Uint8Array(colors), 4, 5121, 34962, { normalized: true }),
                    TEXCOORD_0: store(new Float32Array(group.uvs.flat()), 2, 5126, 34962)
                },
                indices: store(new Uint16Array(group.indices), 1, 5123, 34963)
            };
        });
        meshes.push({ name, primitives });
        return { name, translation, mesh: meshes.length - 1, ...(children && { children }) };
    });

    chunks.push(Buffer.alloc((4 - (size % 4)) % 4));
    const binary = Buffer.concat(chunks);
    const childIndices = new Set(json.flatMap((node) => node.children ?? []));
    const document = {
        asset: { version: '2.0', generator: 'Kilómetro 17 · Mr. Games' },
        scene: 0,
        scenes: [{ nodes: [...json.keys()].filter((i) => !childIndices.has(i)) }],
        nodes: json,
        meshes,
        materials: MATERIALS.map(({ name, roughness, metallic }) => ({
            name,
            pbrMetallicRoughness: { metallicFactor: metallic, roughnessFactor: roughness }
        })),
        buffers: [{ byteLength: binary.length }],
        bufferViews,
        accessors
    };
    let text = Buffer.from(JSON.stringify(document));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const header = (...values) => Buffer.from(Uint32Array.from(values).buffer);
    const file = Buffer.concat([
        header(0x46546c67, 2, 28 + text.length + binary.length, text.length, 0x4e4f534a),
        text,
        header(binary.length, 0x004e4942),
        binary
    ]);
    writeFileSync(url, file);
    process.stdout.write(`${name}: ${file.length} bytes, ${triangles} triángulos\n`);
}

function glovePart(volumes, colorAt, step) {
    const shape = surface(volumes, field(volumes, 0.0036), step);
    return {
        material: LEATHER,
        ...boxUv(shape, smoothNormals(shape.positions, shape.indices), colorAt, TILE.leather)
    };
}

/* ---------- Brazos libres: puño flojo, pulgar arriba y palmas enfrentadas ---------- */

// Cada nodo tiene el origen en el codo y el antebrazo hacia -Z; player-arms.ts lo ubica y lo gira.
const FOREARM = 0.27;
// Puño: el hueco que rodean los dedos queda vertical y la muñeca sale de costado respecto de él.
const FIST_WRIST = around(118, 0.075, 0);
const FIST = {
    core: 0.012,
    curl: 24,
    plug: 0.017,
    wrist: FIST_WRIST,
    heel: [mix(FIST_WRIST, around(150, 0.022, 0.014), 0.2), around(150, 0.022, 0.014)],
    thumb: [FIST_WRIST, around(128, 0.042, -0.032), around(165, 0.031, -0.043), around(207, 0.028, -0.038)],
    tipReach: 0.035
};
// Del eje de agarre al antebrazo: pulgar arriba y apenas adelante, muñeca hacia atrás.
const WRIST_TURN = (28 * Math.PI) / 180;
const FIST_TILT = (-20 * Math.PI) / 180;

function uprightFist([x, y, z]) {
    const turned = [
        x * Math.cos(WRIST_TURN) + y * Math.sin(WRIST_TURN),
        -z,
        -x * Math.sin(WRIST_TURN) + y * Math.cos(WRIST_TURN)
    ];
    return [
        turned[0],
        turned[1] * Math.cos(FIST_TILT) - turned[2] * Math.sin(FIST_TILT),
        turned[1] * Math.sin(FIST_TILT) + turned[2] * Math.cos(FIST_TILT)
    ];
}

function arm(side, name) {
    const wrist = [0, 0, -FOREARM];
    const glove = glovePart(gripHand(FIST), (p) => gloveColor(p, { core: 0, tipReach: FIST.tipReach }), 0.0048);
    glove.positions = glove.positions.map((p) => add(wrist, uprightFist(sub(p, FIST_WRIST))));
    glove.normals = glove.normals.map(uprightFist);
    const forearm = along([wrist, [0, 0, 0.25]]);
    // La manga sigue pasando el codo y termina cerrada: nunca se ve un tubo hueco.
    const end = [
        [0.47, 0.078],
        [0.5, 0.055],
        [0.512, 0.001]
    ];
    const mirror = (p) => [side * p[0], p[1], p[2]];
    const parts = [glove, ...sleeve(forearm, end)].map((part) =>
        outward({ ...part, positions: part.positions.map(mirror), normals: part.normals.map(mirror) })
    );
    return { name, translation: [side * 0.29, -0.52, -0.04], parts };
}

function exportArms() {
    writeGlb('brazos.glb', [arm(-1, 'brazo_izquierdo'), arm(1, 'brazo_derecho')]);
}

function exportFlashlightHand() {
    const forearm = along([WRIST, add(WRIST, [0.3, -0.42, 0.86])]);
    const hand = [glovePart(gripHand(), (p) => gloveColor(p), 0.0043), ...sleeve(forearm)];
    const { body, lens } = flashlight();
    const posed = (part) =>
        outward({ ...part, positions: part.positions.map(orient), normals: part.normals.map(orient) });
    // El nodo de la lente queda en el centro del vidrio: de ahí salen el halo y el haz.
    const lensCenter = orient([0, 0, LENS_Z]);
    const lensPart = posed(lens);
    lensPart.positions = lensPart.positions.map((p) => sub(p, lensCenter));

    writeGlb('linterna.glb', [
        { name: 'mano_linterna', translation: GRIP, children: [1, 2], parts: hand.map(posed) },
        { name: 'linterna', translation: [0, 0, 0], parts: body.map(posed) },
        { name: 'lente', translation: lensCenter, parts: [lensPart] }
    ]);
}

exportArms();
exportFlashlightHand();
