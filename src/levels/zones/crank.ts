import { Entity } from 'playcanvas';
import type { ContainerResource } from 'playcanvas';

/**
 * Copia del modelo de la manivela. En el GLB el brazo va hacia +X, el mango sale hacia +Y y la punta
 * cuadrada hacia -Y; el giro en X la acuesta, con el mango hacia -Z y la punta hacia +Z.
 */
export function createCrank(model: ContainerResource, name: string): Entity {
    const crank = new Entity(name);
    const mesh = model.instantiateRenderEntity();
    mesh.setLocalEulerAngles(-90, 0, 0);
    crank.addChild(mesh);
    return crank;
}
