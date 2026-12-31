import { Color, Entity, FOG_LINEAR } from 'playcanvas';

import type { Point } from '../common';
import type { LevelContext } from '../types';

import { hangingLamp, wallLantern } from './lamps';

export function buildLighting(ctx: LevelContext): { basementLight: Entity } {
    const { app, root, sky } = ctx;

    app.scene.fog.type = FOG_LINEAR;
    app.scene.fog.color.copy(sky);
    app.scene.fog.start = 12;
    app.scene.fog.end = 40;
    app.scene.ambientLight = new Color(0.22, 0.27, 0.35);
    const moon = new Entity('Luz de luna');
    moon.addComponent('light', { type: 'directional', color: new Color(0.55, 0.73, 0.99), intensity: 0.34 });
    moon.setEulerAngles(47, -29, 20);
    root.addChild(moon);

    // El farol va sobre la placa de la Luz; su luz sale corrida hacia la puerta para no apagar la entrada.
    ctx.pointLight('Luz del porche', new Color(1, 0.55, 0.23), [-1.6, 2.2, -5], 1.7, 7);
    wallLantern(ctx, [-2.5, 2.28, -5.76], -5.9);
    const dining: Point = [0, 2.55, -10.5];
    ctx.pointLight('Luz interior', new Color(1, 0.66, 0.35), dining, 1.7, 9);
    hangingLamp(ctx, [0, 2.52, -10.5], 2.95, 0.56);
    const shed: Point = [9, 2.26, -6.5];
    ctx.pointLight('Luz del cobertizo', new Color(0.9, 0.82, 0.56), shed, 1.35, 7);
    hangingLamp(ctx, shed, 2.77, 0.42);
    // Alcance corto: no llega a la pared trasera de la cabaña por encima del terreno.
    const basementLight = ctx.pointLight('Luz del sótano', new Color(0.75, 0.76, 1), [0, -0.75, -18.8], 1.85, 3.7);

    return { basementLight };
}
