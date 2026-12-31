// Imagen recortada (con transparencia) colgada de una pared, mirando hacia `yaw`.
import { Color, Entity } from 'playcanvas';
import type { AppBase, Texture } from 'playcanvas';

import { material } from '../common';
import type { Point } from '../common';

import { facePanel } from './doors';

export interface Cutout {
    name: string;
    texture: Texture;
    position: Point;
    /** Grados sobre el eje vertical: con 0 mira hacia +z. */
    yaw: number;
    width: number;
    height: number;
    /** Cuánto responde a la luz de la escena. */
    tint: number;
    /** Cuánto se ve sin luz. */
    glow: number;
    /** Mapa de lo que brilla; sin él, la imagen entera. */
    glowMap?: Texture;
}

export function hangCutout(app: AppBase, parent: Entity, options: Cutout): void {
    const { name, texture, position, yaw, width, height, tint, glow, glowMap = texture } = options;
    const surface = material(name, new Color(tint, tint, tint));
    surface.diffuseMap = texture;
    surface.emissive = new Color(1, 1, 1);
    surface.emissiveMap = glowMap;
    surface.emissiveIntensity = glow;
    surface.opacityMap = texture;
    surface.opacityMapChannel = 'a';
    surface.alphaTest = 0.5;
    surface.update();
    const mount = new Entity(name);
    mount.setLocalPosition(...position);
    mount.setLocalEulerAngles(0, yaw, 0);
    parent.addChild(mount);
    const x = width / 2;
    const y = height / 2;
    facePanel(
        app,
        mount,
        surface,
        0,
        1,
        [
            [-x, -y, 0, 1],
            [x, -y, 1, 1],
            [x, y, 1, 0],
            [-x, y, 0, 0]
        ],
        [1, 1]
    );
}
