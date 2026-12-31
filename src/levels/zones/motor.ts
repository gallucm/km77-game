// El generador en marcha: vibración, humo del escape y la aguja del medidor.
import { BLEND_NORMAL, Color, Entity, FILTER_LINEAR, PIXELFORMAT_RGBA8, Texture } from 'playcanvas';
import type { AppBase, StandardMaterial } from 'playcanvas';

import { generatorPosition, material } from '../common';
import type { LevelContext } from '../types';

import { facePanel } from './doors';

// Medidas desde el centro del generador, con el modelo y con la caja de respaldo.
const LAYOUT = {
    model: { face: 0.484, gaugeX: -0.12, exhaustX: -0.585 },
    fallback: { face: 0.52, gaugeX: -0.22, exhaustX: -0.7 }
};
const GAUGE_Y = 0.352;
const EXHAUST = { y: -0.17, z: -0.2, length: 0.14 };
// Grados de la aguja: en reposo apunta arriba a la izquierda; en marcha, a la derecha.
const NEEDLE_REST = 62;
const NEEDLE_RUNNING = -34;
// Metros de la vibración: se nota sin despegar las piezas.
const SHAKE = 0.0026;
const PUFFS = 7;
const PUFF_SECONDS = 1.8;

export interface Motor {
    /** Con `running` en falso todo queda quieto y sin humo. */
    set(running: boolean): void;
    update(dt: number): void;
    /** Gira el humo hacia quien mira desde `x`, `z`. */
    face(x: number, z: number): void;
}

/** Mancha redonda que se desvanece hacia el borde. */
function puffTexture(app: AppBase): Texture {
    const size = 32;
    const pixels = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const distance = Math.hypot(x - 15.5, y - 15.5) / 15.5;
            pixels[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - distance) ** 1.3);
        }
    }
    const texture = new Texture(app.graphicsDevice, {
        name: 'Humo del escape',
        width: size,
        height: size,
        format: PIXELFORMAT_RGBA8,
        mipmaps: false,
        minFilter: FILTER_LINEAR,
        magFilter: FILTER_LINEAR,
        levels: [pixels]
    });
    app.once('destroy', () => texture.destroy());
    return texture;
}

function puffMaterial(texture: Texture): StandardMaterial {
    const surface = material('Humo', new Color(0, 0, 0));
    surface.useLighting = false;
    surface.emissive = new Color(0.5, 0.52, 0.54);
    surface.opacityMap = texture;
    surface.opacityMapChannel = 'a';
    surface.blendType = BLEND_NORMAL;
    surface.depthWrite = false;
    surface.update();
    return surface;
}

/** `shaken` son las piezas del generador que vibran juntas; el volumen de puntería no se mueve. */
export function buildMotor(ctx: LevelContext, shaken: Entity[], generatorModel: boolean): Motor {
    const { app, root, metal, dark, ironwork, marker, primitive } = ctx;
    const { face, gaugeX, exhaustX } = generatorModel ? LAYOUT.model : LAYOUT.fallback;
    const { x, y, z } = generatorPosition;

    const kit = new Entity('Escape y medidor del generador');
    kit.setLocalPosition(x, y, z);
    root.addChild(kit);

    const pipe = primitive(
        kit,
        'Caño de escape',
        metal,
        [exhaustX, EXHAUST.y, EXHAUST.z],
        [0.085, EXHAUST.length, 0.085],
        'cylinder'
    );
    pipe.setLocalEulerAngles(0, 0, 90);
    const tipX = exhaustX - EXHAUST.length / 2;
    primitive(kit, 'Boca del escape', ironwork, [tipX - 0.003, EXHAUST.y, EXHAUST.z], [0.008, 0.05, 0.05]);

    const dial = material('Esfera del medidor', new Color(0.74, 0.7, 0.56), 0.3);
    for (const [name, surface, depth, width] of [
        ['Aro del medidor', dark, 0.012, 0.124],
        ['Esfera del medidor', dial, 0.018, 0.102]
    ] as const) {
        const disc = primitive(
            kit,
            name,
            surface,
            [gaugeX, GAUGE_Y, face + depth / 2],
            [width, depth, width],
            'cylinder'
        );
        disc.setLocalEulerAngles(90, 0, 0);
    }
    const needle = new Entity('Aguja del medidor');
    needle.setLocalPosition(gaugeX, GAUGE_Y, face + 0.021);
    kit.addChild(needle);
    primitive(needle, 'Aguja', marker, [0, 0.018, 0], [0.008, 0.046, 0.004]);
    primitive(needle, 'Eje de la aguja', ironwork, [0, 0, 0.001], [0.016, 0.016, 0.006]);

    const texture = puffTexture(app);
    const origin = { x: x + tipX - 0.04, y: y + EXHAUST.y, z: z + EXHAUST.z };
    const smoke = new Entity('Humo del generador');
    root.addChild(smoke);
    const puffs = Array.from({ length: PUFFS }, () => {
        const surface = puffMaterial(texture);
        const puff = new Entity('Bocanada');
        smoke.addChild(puff);
        const quad = facePanel(
            app,
            puff,
            surface,
            0,
            1,
            [
                [-0.5, -0.5, 0, 1],
                [0.5, -0.5, 1, 1],
                [0.5, 0.5, 1, 0],
                [-0.5, 0.5, 0, 0]
            ],
            [1, 1]
        );
        quad.render!.castShadows = false;
        return { puff, surface };
    });

    const moving = [...shaken, kit].map((entity) => ({ entity, rest: entity.getPosition().clone() }));
    let running = false;
    let time = 0;

    function pose(): void {
        const dx = running ? SHAKE * Math.sin(time * 145) : 0;
        const dy = running ? SHAKE * 0.7 * Math.sin(time * 197) : 0;
        for (const { entity, rest } of moving) entity.setPosition(rest.x + dx, rest.y + dy, rest.z);
        const angle = running ? NEEDLE_RUNNING + 4 * Math.sin(time * 11) + 2 * Math.sin(time * 29) : NEEDLE_REST;
        needle.setLocalEulerAngles(0, 0, angle);
        smoke.enabled = running;
        if (!running) return;
        for (const [index, { puff, surface }] of puffs.entries()) {
            // Cada bocanada sale desfasada, sube, se abre y se apaga.
            const age = (time / PUFF_SECONDS + index / PUFFS) % 1;
            const sway = 0.05 * age * Math.sin(age * 7 + index * 2.3);
            puff.setLocalPosition(origin.x - 0.2 * age + sway, origin.y + 0.85 * age, origin.z + sway);
            const width = 0.08 + 0.3 * age;
            puff.setLocalScale(width, width, width);
            surface.opacity = 0.42 * Math.min(1, age * 8) * (1 - age);
            surface.update();
        }
    }
    pose();

    return {
        set(next) {
            if (next === running) return;
            running = next;
            time = 0;
            pose();
        },
        update(dt) {
            if (!running) return;
            time += dt;
            pose();
        },
        face(viewerX, viewerZ) {
            const yaw = (Math.atan2(viewerX - origin.x, viewerZ - origin.z) * 180) / Math.PI;
            for (const { puff } of puffs) puff.setLocalEulerAngles(0, yaw, 0);
        }
    };
}
