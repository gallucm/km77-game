import { Color, Entity, FOG_LINEAR } from 'playcanvas';

import type { LevelContext } from '../types';

export function buildLighting(ctx: LevelContext): { basementLight: Entity } {
    const { app, root, sky } = ctx;

    app.scene.fog.type = FOG_LINEAR;
    app.scene.fog.color.copy(sky);
    app.scene.fog.start = 12;
    app.scene.fog.end = 40;
    app.scene.ambientLight = new Color(0.12, 0.15, 0.2);
    const moon = new Entity('Luz de luna');
    moon.addComponent('light', { type: 'directional', color: new Color(0.55, 0.73, 0.99), intensity: 0.26 });
    moon.setEulerAngles(47, -29, 20);
    root.addChild(moon);

    ctx.pointLight('Luz del porche', new Color(1, 0.55, 0.23), [0, 2.2, -5], 2.0, 7);
    ctx.pointLight('Luz interior', new Color(1, 0.66, 0.35), [0, 2.55, -10.5], 2.0, 9);
    ctx.pointLight('Luz del cobertizo', new Color(0.9, 0.82, 0.56), [9, 2.26, -6.5], 1.6, 7);
    // Alcance corto: no llega a la pared trasera de la cabaña por encima del terreno.
    const basementLight = ctx.pointLight('Luz del sótano', new Color(0.75, 0.76, 1), [0, -0.75, -18.8], 2.2, 3.7);

    return { basementLight };
}
