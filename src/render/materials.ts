// Materiales del juego: luz precalculada, suelo con barro y viento en las plantas.
import {
    Color,
    DataTexture,
    LinearFilter,
    MeshLambertMaterial,
    MeshStandardMaterial,
    RGBAFormat,
    ShaderChunk,
    Vector2,
    type Material,
    type MeshStandardMaterialParameters,
    type Texture
} from 'three';
import { BAKE_MAX } from '../world/geometry.ts';
import { PATHS, SHED, type Zone } from '../world/layout.ts';
import type { Assets, ReliefId } from './assets.ts';
import type { Preset } from './quality.ts';

export const shared = {
    time: { value: 0 },
    /** Sube o baja toda la luz ambiente. */
    ambient: { value: 1 },
    /** De 0 a 1: cuánto se apagaron los faroles de verdad, para quitar también la luz que rebotaba de ellos. */
    dark: { value: 0 }
};
/** Luz ambiente de los objetos sueltos, según dónde están. */
export const ZONE_LIGHT: Record<Zone, Color> = {
    afuera: new Color(0.16, 0.22, 0.34),
    cabana: new Color(1.0, 0.66, 0.4),
    cobertizo: new Color(0.14, 0.15, 0.19),
    sotano: new Color(0.16, 0.22, 0.34)
};

interface Patch {
    /** Usa el atributo `luz` de la malla fija. */
    baked?: boolean;
    ambient?: Color;
    wind?: number;
    /** Lo que brilla gracias al farol de adentro: se apaga con él. */
    lit?: boolean;
    ground?: { path: Texture; pathRelief: Texture | null; mask: Texture };
}
export function patch<T extends Material>(mat: T, o: Patch): T {
    mat.onBeforeCompile = (s) => {
        s.uniforms.uTime = shared.time;
        s.uniforms.uAmbient = shared.ambient;
        s.uniforms.uDark = shared.dark;
        s.uniforms.uZone = { value: o.ambient ?? new Color(0, 0, 0) };
        let v = s.vertexShader;
        let f = s.fragmentShader;
        f = f.replace('#include <common>', '#include <common>\nuniform float uAmbient, uDark;\nuniform vec3 uZone;\nvarying vec3 vLuz;');
        v = v.replace(
            '#include <common>',
            `#include <common>\nvarying vec3 vLuz;\nuniform float uTime;\n${o.baked ? 'attribute vec3 luz;' : ''}`
        );
        v = v.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>\nvLuz = ${o.baked ? `luz * luz * ${BAKE_MAX.toFixed(1)}` : 'vec3(0.0)'};`
        );
        f = f.replace(
            '#include <lights_fragment_begin>',
            // Sin faroles queda la parte azul, que es la del cielo.
            `#include <lights_fragment_begin>
            #if defined( RE_IndirectDiffuse )
            vec3 still = vLuz + uZone;
            irradiance += mix(still, still.b * vec3(0.3, 0.42, 0.62) + dot(still, vec3(0.08)) * vec3(0.7, 0.9, 1.25), uDark) * uAmbient;
            #endif`
        );
        if (o.lit) {
            f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - uDark;');
        }
        if (o.wind) {
            v = v.replace(
                '#include <project_vertex>',
                `#ifdef USE_INSTANCING
                vec3 root = instanceMatrix[3].xyz;
                float sway = sin(uTime * 1.3 + root.x * 0.7 + root.z * 0.5) + 0.5 * sin(uTime * 2.9 + root.x * 1.9);
                transformed.xz += vec2(0.8, 0.5) * sway * ${o.wind.toFixed(3)} * transformed.y * transformed.y;
                #endif
                #include <project_vertex>`
            );
        }
        if (o.ground) {
            s.uniforms.tPath = { value: o.ground.path };
            s.uniforms.tMask = { value: o.ground.mask };
            s.uniforms.tPathRelief = { value: o.ground.pathRelief };
            v = v
                .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
            f = f
                .replace(
                    '#include <common>',
                    '#include <common>\nvarying vec2 vGround;\nuniform sampler2D tPath, tMask, tPathRelief;\nfloat wet;\nfloat pathMix;'
                )
                .replace(
                    '#include <map_fragment>',
                    `vec3 m = texture2D(tMask, vGround / 48.0 + 0.5).rgb;
                    vec3 forest = texture2D(map, vMapUv).rgb;
                    forest = mix(forest, texture2D(map, vMapUv * 0.37 + 0.31).rgb, 0.4);
                    vec3 dirt = texture2D(tPath, vMapUv).rgb;
                    dirt = mix(dirt, texture2D(tPath, vMapUv.yx * 0.43 + 0.17).rgb, 0.35);
                    float edge = dot(forest, vec3(0.9));
                    pathMix = smoothstep(0.38, 0.62, m.r + (edge - 0.28) * 0.55);
                    wet = smoothstep(0.45, 0.8, m.g) * pathMix;
                    vec3 soil = mix(forest * vec3(0.82, 0.92, 0.86), dirt * vec3(0.8, 0.72, 0.64), pathMix);
                    diffuseColor.rgb *= soil * mix(1.0, 0.42, wet) * (0.75 + 0.5 * m.b);`
                )
                .replace(
                    '#include <roughnessmap_fragment>',
                    '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, wet);'
                )
                .replace(
                    '#include <normal_fragment_maps>',
                    ShaderChunk.normal_fragment_maps.replace(
                        'texture2D( normalMap, vNormalMapUv )',
                        'mix(mix(texture2D(normalMap, vNormalMapUv), texture2D(tPathRelief, vNormalMapUv), pathMix), vec4(0.5, 0.5, 1.0, 1.0), wet * 0.9)'
                    )
                );
        }
        s.vertexShader = v;
        s.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => `km17-${!!o.baked}-${o.wind ?? 0}-${!!o.ground}-${!!o.lit}`;
    return mat;
}

/** Barro de los caminos (rojo), charcos (verde) y manchas grandes (azul). */
function groundMask(): Texture {
    const n = 384;
    const data = new Uint8Array(n * n * 4);
    const noise = (x: number, y: number) => {
        let sum = 0;
        let amp = 0.5;
        for (let o = 0; o < 4; o++) {
            sum += amp * (Math.sin(x * 1.7 + Math.sin(y * 1.3 + o * 2.1) * 1.6) * Math.cos(y * 1.9 + Math.sin(x * 1.1 - o) * 1.4));
            x = x * 1.93 + 5.2;
            y = y * 2.07 - 3.1;
            amp *= 0.5;
        }
        return sum * 0.5 + 0.5;
    };
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const x = (i / n - 0.5) * 48;
            const z = (j / n - 0.5) * 48;
            let d = Infinity;
            for (const [ax, az, bx, bz, w] of PATHS) {
                const dx = bx - ax;
                const dz = bz - az;
                const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
                d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t) - w);
            }
            const shed = Math.hypot(Math.max(0, SHED.x0 - x, x - SHED.x1), Math.max(0, SHED.z0 - z, z - SHED.z1));
            d = Math.min(d, shed - 0.4);
            const wob = (noise(x * 0.9, z * 0.9) - 0.5) * 0.9;
            const at = (j * n + i) * 4;
            data[at] = Math.max(0, Math.min(1, 0.5 - (d + wob) * 0.7)) * 255;
            data[at + 1] = Math.max(0, Math.min(1, noise(x * 0.62 + 9, z * 0.62) * 1.25 - 0.05)) * 255;
            data[at + 2] = noise(x * 0.22, z * 0.22 + 4) * 255;
            data[at + 3] = 255;
        }
    }
    const t = new DataTexture(data, n, n, RGBAFormat);
    t.magFilter = t.minFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
}

export type Look = MeshStandardMaterialParameters & { relief?: ReliefId; bump?: number; lit?: boolean };

export class Materials {
    private readonly list: Material[] = [];
    private mask: Texture | null = null;

    constructor(
        private readonly assets: Assets,
        readonly preset: Preset
    ) {}

    make(look: Look, o: Patch): Material {
        const { relief, bump = 1, lit = false, ...p } = look;
        let mat: Material;
        if (this.preset.pbr) {
            const normalMap = relief ? (this.assets.reliefs.get(relief) ?? null) : (p.normalMap ?? null);
            mat = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...p, normalMap, normalScale: new Vector2(bump, bump) });
        } else {
            const { roughness: _r, metalness: _m, normalMap: _n, ...simple } = p;
            mat = new MeshLambertMaterial(simple);
        }
        this.list.push(mat);
        return patch(mat, { ...o, lit });
    }

    ground(): Material {
        this.mask ??= groundMask();
        return this.make(
            { map: this.assets.image('bosque'), relief: 'bosque', bump: 1.1, roughness: 0.93 },
            {
                baked: true,
                ground: {
                    path: this.assets.image('camino'),
                    pathRelief: this.assets.reliefs.get('camino') ?? null,
                    mask: this.mask
                }
            }
        );
    }

    dispose() {
        this.list.forEach((m) => m.dispose());
        this.mask?.dispose();
    }
}
