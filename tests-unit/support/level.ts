// Construye el nivel real con un dispositivo gráfico nulo, para probar colisiones sin navegador.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
    AppBase,
    AppOptions,
    Entity,
    LightComponentSystem,
    NullGraphicsDevice,
    RenderComponentSystem
} from 'playcanvas';

import type { LevelHandle } from '../../src/levels/index.ts';

// src/ importa sin extensión (lo resuelve Vite); Node necesita que se la agreguen.
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith('.') && context.parentURL) {
            for (const suffix of ['.ts', '/index.ts']) {
                const url = new URL(specifier + suffix, context.parentURL);
                if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
            }
        }
        return nextResolve(specifier, context);
    }
});

const ignore = (): void => undefined;

/** Lienzo 2D que acepta cualquier dibujo y no dibuja nada: las texturas no importan acá. */
function fakeCanvas(): unknown {
    const pixels = (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) });
    const gradient = { addColorStop: ignore };
    const canvas = { width: 1, height: 1, getContext: (): unknown => context };
    const context: unknown = new Proxy(
        {
            canvas,
            createImageData: pixels,
            getImageData: (_x: number, _y: number, width: number, height: number) => pixels(width, height),
            createLinearGradient: () => gradient,
            createRadialGradient: () => gradient,
            createPattern: () => null,
            measureText: () => ({ width: 0 })
        },
        { get: (target, key) => Reflect.get(target, key) ?? ignore, set: () => true }
    );
    return canvas;
}

export async function createLevel(): Promise<{ level: LevelHandle; camera: Entity }> {
    const listeners = { addEventListener: ignore, removeEventListener: ignore };
    Object.assign(globalThis, {
        document: { createElement: fakeCanvas, ...listeners },
        Path2D: Object
    });
    const canvas = { width: 1, height: 1, ...listeners };
    const element = canvas as unknown as HTMLCanvasElement;
    const app = new AppBase(element);
    const options = new AppOptions();
    options.graphicsDevice = new NullGraphicsDevice(element);
    options.componentSystems = [RenderComponentSystem, LightComponentSystem];
    app.init(options);

    const { buildLevel } = await import('../../src/levels/index.ts');
    const camera = new Entity('Cámara de prueba');
    app.root.addChild(camera);
    return { level: buildLevel(app), camera };
}
