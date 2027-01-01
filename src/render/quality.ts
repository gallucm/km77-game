export type Quality = 'baja' | 'media' | 'alta';
export interface Preset {
    /** Píxeles internos por píxel de pantalla, y tope. */
    scale: number;
    maxRatio: number;
    /** Luces de farol en tiempo real a la vez, y cuántas con sombra. */
    lamps: number;
    lampShadows: number;
    lampShadowSize: number;
    flashShadow: number;
    moonShadow: number;
    /** Materiales con relieve y brillo, o simples. */
    pbr: boolean;
    post: boolean;
    samples: number;
    ao: boolean;
    /** Pasos del haz de la linterna en la niebla. */
    beam: number;
    bloom: boolean;
    grass: number;
    outerTrees: number;
    mist: number;
    footprints: number;
    dust: number;
    moths: number;
    anisotropy: number;
}
export const PRESETS: Record<Quality, Preset> = {
    baja: {
        scale: 0.65,
        maxRatio: 1,
        lamps: 3,
        lampShadows: 0,
        lampShadowSize: 256,
        flashShadow: 512,
        moonShadow: 1024,
        pbr: false,
        post: false,
        samples: 0,
        ao: false,
        beam: 0,
        bloom: false,
        grass: 500,
        outerTrees: 12,
        mist: 0,
        footprints: 60,
        dust: 0,
        moths: 0,
        anisotropy: 1
    },
    media: {
        scale: 1,
        maxRatio: 1,
        lamps: 5,
        lampShadows: 1,
        lampShadowSize: 512,
        flashShadow: 1024,
        moonShadow: 2048,
        pbr: true,
        post: true,
        samples: 2,
        ao: false,
        beam: 0,
        bloom: true,
        grass: 1900,
        outerTrees: 28,
        mist: 7,
        footprints: 200,
        dust: 90,
        moths: 6,
        anisotropy: 4
    },
    alta: {
        scale: 1,
        maxRatio: 1.5,
        lamps: 7,
        lampShadows: 3,
        lampShadowSize: 1024,
        flashShadow: 2048,
        moonShadow: 4096,
        pbr: true,
        post: true,
        samples: 4,
        ao: true,
        beam: 14,
        bloom: true,
        grass: 4200,
        outerTrees: 48,
        mist: 16,
        footprints: 420,
        dust: 260,
        moths: 12,
        anisotropy: 8
    }
};
