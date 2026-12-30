// Iconos de la mochila: fotografía cada GLB real con sus materiales (PlayCanvas en Chrome) sobre
// fondo transparente. Uso: node scripts/generate-icons.mjs, después de cambiar cualquiera de esos GLB.
/* global document -- usados dentro de page.evaluate */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { chromium } from '@playwright/test';

const ENGINE = new URL('../node_modules/playcanvas/build/', import.meta.url);
const ASSETS = new URL('../public/assets/', import.meta.url);
const OUTPUT = new URL('icons/', ASSETS);
const ORIGIN = 'http://icons.local/';

const SIZE = 192;
const MARGIN = 8;

// Giro del modelo (grados) frente a una cámara que mira hacia -Z.
const ICONS = [
    { name: 'llave-cobertizo', model: 'keys/cobertizo.glb', angles: [12, -18, 45] },
    { name: 'llave-sotano', model: 'keys/sotano.glb', angles: [12, -18, 45] },
    { name: 'fusible', model: 'props/fusible.glb', angles: [20, -25, 40] },
    { name: 'bidon', model: 'props/bidon-fuel.glb', angles: [12, -24, 0] },
    { name: 'manivela', model: 'crank/manivela.glb', angles: [22, -20, 24] }
];

// Corre en el navegador: una escena por icono, recortada a lo dibujado y centrada.
async function photograph({ url, angles, size, margin }) {
    // La ruta la sirve page.route; en una variable para que el lint no la busque en disco.
    const engine = '/engine/playcanvas.mjs';
    const pc = await import(engine);
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 768;
    const app = new pc.Application(canvas, {
        graphicsDeviceOptions: { alpha: true, antialias: true, preserveDrawingBuffer: true }
    });
    app.scene.ambientLight = new pc.Color(0.5, 0.5, 0.52);

    const camera = new pc.Entity();
    camera.addComponent('camera', {
        clearColor: new pc.Color(0, 0, 0, 0),
        projection: pc.PROJECTION_ORTHOGRAPHIC,
        orthoHeight: 0.4,
        nearClip: 0.01,
        farClip: 10
    });
    camera.setPosition(0, 0, 2);
    app.root.addChild(camera);
    // La misma luz para todos: principal cálida arriba a la izquierda, relleno frío y contraluz.
    for (const [color, intensity, euler] of [
        [[1, 0.93, 0.82], 2.2, [45, -35, 0]],
        [[0.72, 0.8, 1], 0.8, [75, 55, 0]],
        [[1, 0.96, 0.9], 1.4, [-40, 160, 0]]
    ]) {
        const light = new pc.Entity();
        light.addComponent('light', { type: 'directional', color: new pc.Color(...color), intensity });
        light.setEulerAngles(...euler);
        app.root.addChild(light);
    }

    const asset = await new Promise((resolve, reject) => {
        app.assets.loadFromUrl(url, 'container', (error, loaded) => (error ? reject(error) : resolve(loaded)));
    });
    const model = asset.resource.instantiateRenderEntity();
    const pivot = new pc.Entity();
    pivot.addChild(model);
    app.root.addChild(pivot);
    const meshes = model.findComponents('render').flatMap((render) => render.meshInstances);
    const box = meshes[0].aabb.clone();
    for (const mesh of meshes.slice(1)) box.add(mesh.aabb);
    model.setLocalPosition(box.center.clone().mulScalar(-1));
    pivot.setEulerAngles(...angles);
    camera.camera.orthoHeight = box.halfExtents.length() * 1.05;
    app.start();
    await new Promise((resolve) => {
        let frames = 0;
        app.on('frameend', () => ++frames === 4 && resolve());
    });

    const full = document.createElement('canvas');
    full.width = canvas.width;
    full.height = canvas.height;
    const context = full.getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, full.width, full.height);
    let [left, top, right, bottom] = [full.width, full.height, -1, -1];
    for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 8) continue;
        const [x, y] = [((i - 3) / 4) % full.width, Math.floor((i - 3) / 4 / full.width)];
        [left, top] = [Math.min(left, x), Math.min(top, y)];
        [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];
    }
    app.destroy();
    if (right < 0) throw new Error(`${url} no dibujó nada.`);

    const icon = document.createElement('canvas');
    icon.width = size;
    icon.height = size;
    const [width, height] = [right - left + 1, bottom - top + 1];
    const scale = (size - margin * 2) / Math.max(width, height);
    const target = icon.getContext('2d');
    target.imageSmoothingQuality = 'high';
    target.drawImage(
        full,
        left,
        top,
        width,
        height,
        (size - width * scale) / 2,
        (size - height * scale) / 2,
        width * scale,
        height * scale
    );
    return icon.toDataURL('image/webp', 0.9).split(',')[1];
}

mkdirSync(OUTPUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    const page = await browser.newPage();
    await page.route(`${ORIGIN}**`, (route) => {
        const path = new URL(route.request().url()).pathname.slice(1);
        if (!path) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        const [root, file] = path.startsWith('engine/') ? [ENGINE, path.slice(7)] : [ASSETS, path];
        const contentType = /\.m?js$/.test(file) ? 'text/javascript' : 'application/octet-stream';
        return route.fulfill({ contentType, body: readFileSync(new URL(file, root)) });
    });
    await page.goto(ORIGIN);
    for (const { name, model, angles } of ICONS) {
        const data = await page.evaluate(photograph, { url: ORIGIN + model, angles, size: SIZE, margin: MARGIN });
        const image = Buffer.from(data, 'base64');
        writeFileSync(new URL(`${name}.webp`, OUTPUT), image);
        process.stdout.write(`${name}.webp: ${image.length} bytes\n`);
    }
} finally {
    await browser.close();
}
