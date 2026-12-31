import { Entity } from 'playcanvas';
import type { ContainerResource } from 'playcanvas';

import { REFUEL, generatorPosition } from '../common';
import type { LevelContext } from '../types';

// El bidón en la mano, algo más chico que en el suelo: entra en la vista y libra la jaula del generador.
const SCALE = 0.8;
// Centro de la tapa en el modelo del bidón: es el eje del volcado.
const SPOUT = { x: 0.131 * SCALE, y: 0.255 * SCALE };
// Boca del tanque: la tapa del generador, medida desde su centro.
const FILLER = { x: -0.32, y: 0.602, z: -0.16 };
// Altura del pico sobre la boca al verter, lo que sube al llegar erguido y lo que entra desde un costado.
const GAP = 0.1;
const LIFT = 0.36;
const APPROACH = 0.25;
const TILT = 100;

export interface Refuel {
    /** El bidón entra por la izquierda de quien está en `x`, `z` y vierte hacia su derecha. */
    start(x: number, z: number): void;
    stop(): void;
    update(dt: number): void;
    /** Segundos desde que empezó la carga; `null` si no hay ninguna en curso. */
    seconds(): number | null;
}

function ramp(from: number, to: number, value: number): number {
    const k = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return k * k * (3 - 2 * k);
}

export function buildRefuel(ctx: LevelContext, fuelModel?: ContainerResource): Refuel {
    const mouth = {
        x: generatorPosition.x + FILLER.x,
        y: generatorPosition.y + FILLER.y,
        z: generatorPosition.z + FILLER.z
    };
    const rig = new Entity('Carga de combustible');
    rig.setLocalPosition(mouth.x, mouth.y, mouth.z);
    rig.enabled = false;
    ctx.root.addChild(rig);

    const spout = new Entity('Pico del bidón');
    rig.addChild(spout);
    const can = new Entity('Bidón volcando');
    can.setLocalPosition(-SPOUT.x, -SPOUT.y, 0);
    can.setLocalScale(SCALE, SCALE, SCALE);
    spout.addChild(can);
    if (fuelModel) can.addChild(fuelModel.instantiateRenderEntity());
    else ctx.primitive(can, 'Bidón de respaldo', ctx.marker, [0, -0.04, 0], [0.4, 0.55, 0.25]);

    const stream = ctx.primitive(rig, 'Chorro de combustible', ctx.amber, [0, GAP / 2, 0], [0, GAP, 0], 'cylinder');

    let elapsed: number | null = null;

    function pose(time: number): void {
        const tilt = ramp(REFUEL.approach, REFUEL.pourStart, time) - ramp(REFUEL.pourEnd, REFUEL.untilted, time);
        const away = 1 - ramp(0, REFUEL.approach, time) + ramp(REFUEL.untilted, REFUEL.total, time);
        spout.setLocalPosition(-APPROACH * away, GAP + LIFT * (1 - tilt * tilt), 0);
        spout.setLocalEulerAngles(0, 0, -TILT * tilt);
        stream.enabled = time >= REFUEL.pourStart && time < REFUEL.pourEnd;
        // El grosor late apenas: el líquido sale a borbotones.
        const width = 0.024 + 0.006 * Math.sin(time * 37);
        stream.setLocalScale(width, GAP, width);
    }

    return {
        start(x, z) {
            const yaw = (Math.atan2(x - mouth.x, z - mouth.z) * 180) / Math.PI;
            rig.setLocalEulerAngles(0, yaw, 0);
            elapsed = 0;
            pose(0);
            rig.enabled = true;
        },
        stop() {
            elapsed = null;
            rig.enabled = false;
        },
        update(dt) {
            if (elapsed === null) return;
            elapsed += dt;
            if (elapsed >= REFUEL.total) this.stop();
            else pose(elapsed);
        },
        seconds: () => elapsed
    };
}
