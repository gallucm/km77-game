// Objetos sueltos hechos por código: bidón, fusible, faroles, candado y utilería.
import {
    BoxGeometry,
    BufferGeometry,
    Color,
    CylinderGeometry,
    Group,
    LatheGeometry,
    Mesh,
    TorusGeometry,
    Vector2,
    type Material
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ItemId } from '../rules/draw.ts';
import type { Zone } from '../world/layout.ts';
import type { Assets, ModelId } from './assets.ts';
import { canvasTexture } from './canvases.ts';
import { ZONE_LIGHT, type Look, type Materials } from './materials.ts';

const at = <T extends BufferGeometry>(g: T, x: number, y: number, z: number): T => g.translate(x, y, z) as T;
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => at(new BoxGeometry(w, h, d), x, y, z);
/** Une piezas que pueden venir con o sin índices. */
export const merge = (parts: BufferGeometry[]) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;

export class Props {
    private readonly cache = new Map<string, Material>();
    constructor(
        private readonly assets: Assets,
        readonly mats: Materials
    ) {}

    mat(name: string, zone: Zone, look: Look): Material {
        const key = `${name}/${zone}`;
        let m = this.cache.get(key);
        if (!m) this.cache.set(key, (m = this.mats.make(look, { ambient: ZONE_LIGHT[zone] })));
        return m;
    }
    iron = (z: Zone) => this.mat('hierro', z, { color: 0x24272a, roughness: 0.5, metalness: 0.55 });
    steel = (z: Zone) => this.mat('acero', z, { color: 0x6f777b, roughness: 0.42, metalness: 0.6 });
    wood = (z: Zone) => this.mat('madera', z, { map: this.assets.image('marco'), relief: 'marco', roughness: 0.85 });

    private model(id: ModelId, zone: Zone, looks: (material: string) => Look): Group {
        const g = new Group();
        for (const m of this.assets.meshes(id)) {
            const look = { ...looks(m.material) };
            if (m.map) look.map = m.map;
            const mesh = new Mesh(m.geometry, this.mat(`${id}:${m.material}`, zone, look));
            mesh.name = m.name;
            g.add(mesh);
        }
        return g;
    }

    /** Cada objeto, con el origen donde apoya (las llaves, en su centro). */
    item(id: ItemId, zone: Zone): Group {
        const out = new Group();
        switch (id) {
            case 'llave-cobertizo':
            case 'llave-sotano': {
                const key = this.model(id === 'llave-sotano' ? 'llaveSotano' : 'llaveCobertizo', zone, () => ({
                    roughness: 0.35,
                    metalness: 0.5
                }));
                if (!key.children.length)
                    key.add(
                        new Mesh(
                            merge([box(0, 0, 0, 0.2, 0.02, 0.02), at(new TorusGeometry(0.04, 0.01, 6, 12), -0.1, 0, 0)]),
                            this.steel(zone)
                        )
                    );
                out.add(key);
                break;
            }
            case 'manivela': {
                const c = this.model('manivela', zone, (m) => (m === 'Goma' ? { roughness: 0.8 } : { roughness: 0.5, metalness: 0.35 }));
                if (!c.children.length)
                    c.add(
                        new Mesh(
                            merge([
                                box(0.1, 0, 0, 0.22, 0.03, 0.03),
                                box(0.2, 0.05, 0, 0.03, 0.1, 0.03),
                                box(0, -0.05, 0, 0.03, 0.1, 0.03)
                            ]),
                            this.iron(zone)
                        )
                    );
                // Recostada, con el mango hacia arriba.
                c.rotation.set(0, 0, 0);
                c.position.set(-0.09, 0.075, 0);
                c.scale.setScalar(1.35);
                out.add(c);
                break;
            }
            case 'bidon': {
                const red = this.mat('bidon', zone, { color: 0x8e2a1a, roughness: 0.48, metalness: 0.25 });
                const body = merge([
                    at(new RoundedBoxGeometry(0.34, 0.4, 0.16, 3, 0.035), 0, 0.2, 0),
                    // Las dos diagonales estampadas de los bidones de chapa.
                    ...[-1, 1].flatMap((s) =>
                        [0.082, -0.082].map((z) => at(new BoxGeometry(0.34, 0.022, 0.012).rotateZ(s * 0.82), 0, 0.17, z))
                    ),
                    ...[-0.045, 0, 0.045].map((z) => at(new RoundedBoxGeometry(0.17, 0.018, 0.018, 2, 0.008), -0.03, 0.462, z)),
                    ...[-0.11, 0.05].map((x) => at(new RoundedBoxGeometry(0.02, 0.07, 0.11, 2, 0.008), x, 0.43, 0))
                ]);
                out.add(new Mesh(body, red));
                out.add(
                    new Mesh(
                        merge([
                            at(new CylinderGeometry(0.03, 0.034, 0.05, 14).rotateZ(-0.35), 0.13, 0.42, 0),
                            at(new CylinderGeometry(0.038, 0.038, 0.022, 14).rotateZ(-0.35), 0.139, 0.447, 0)
                        ]),
                        this.steel(zone)
                    )
                );
                const label = this.mat('bidon-rotulo', zone, {
                    map: canvasTexture(256, 96, (x, w, h) => {
                        x.fillStyle = '#d8ccab';
                        x.fillRect(0, 0, w, h);
                        x.fillStyle = '#2a1712';
                        x.textAlign = 'center';
                        x.font = '600 74px "Barlow Condensed", "Arial Narrow", sans-serif';
                        x.fillText('NAFTA', w / 2, 74);
                    }),
                    roughness: 0.7
                });
                out.add(new Mesh(box(0, 0.3, 0.0825, 0.17, 0.062, 0.004), label));
                break;
            }
            case 'fusible': {
                const body = at(new CylinderGeometry(0.03, 0.03, 0.13, 18).rotateZ(Math.PI / 2), 0, 0.036, 0);
                out.add(new Mesh(body, this.mat('ceramica', zone, { color: 0xd9d2be, roughness: 0.35 })));
                const caps = [-1, 1].flatMap((s) => [
                    at(new CylinderGeometry(0.036, 0.036, 0.04, 18).rotateZ(Math.PI / 2), s * 0.075, 0.036, 0),
                    box(s * 0.115, 0.036, 0, 0.045, 0.03, 0.008)
                ]);
                out.add(new Mesh(merge(caps), this.mat('cobre', zone, { color: 0xa9683a, roughness: 0.36, metalness: 0.6 })));
                out.add(
                    new Mesh(
                        at(new CylinderGeometry(0.0306, 0.0306, 0.03, 18).rotateZ(Math.PI / 2), 0, 0.036, 0),
                        this.mat('banda', zone, { color: 0x8a2f1d, roughness: 0.6 })
                    )
                );
                out.scale.setScalar(1.25);
                break;
            }
        }
        out.traverse((o) => {
            o.castShadow = o.receiveShadow = true;
        });
        return out;
    }

    /** Farol a querosén. Devuelve el cuerpo y el vidrio, que cambia de brillo. */
    lantern(): { frame: BufferGeometry; glass: BufferGeometry } {
        const p = (...xy: [number, number][]) => xy.map(([x, y]) => new Vector2(x, y));
        const frame = merge([
            new LatheGeometry(
                p([0, -0.17], [0.075, -0.17], [0.08, -0.15], [0.078, -0.115], [0.045, -0.1], [0.04, -0.085], [0, -0.085]),
                14
            ),
            new LatheGeometry(p([0.05, 0.085], [0.062, 0.09], [0.05, 0.125], [0.03, 0.14], [0.03, 0.165], [0, 0.17]), 14),
            ...[0, Math.PI].map((a) => at(new BoxGeometry(0.008, 0.26, 0.012), Math.cos(a) * 0.076, 0, Math.sin(a) * 0.076)),
            at(new TorusGeometry(0.07, 0.004, 5, 18, Math.PI), 0, 0.14, 0)
        ]);
        const glass = new LatheGeometry(p([0.038, -0.085], [0.056, -0.04], [0.057, 0.01], [0.042, 0.085]), 14);
        return { frame, glass };
    }

    generator(): Group {
        const g = this.model('generador', 'cobertizo', (m) => {
            if (m.includes('oliva')) return { color: 0x454a2c, roughness: 0.55, metalness: 0.25 };
            if (m.includes('Goma')) return { color: 0x141414, roughness: 0.9 };
            if (m.includes('Aluminio')) return { color: 0x83868a, roughness: 0.45, metalness: 0.6 };
            if (m.includes('xido')) return { color: 0x5b3220, roughness: 0.9 };
            if (m.includes('señal')) return { color: 0xb08a2a, roughness: 0.6 };
            return { color: 0x2a2d30, roughness: 0.5, metalness: 0.5 };
        });
        if (!g.children.length) g.add(new Mesh(new BoxGeometry(1.2, 1.2, 0.95), this.steel('cobertizo')));
        return g;
    }

    /** Mano con linterna, ya ubicada respecto de la cámara. */
    hand(): Group {
        const g = this.model('linterna', 'afuera', (m) => {
            if (m.includes('cuero')) return { map: this.assets.image('cuero'), roughness: 0.75 };
            if (m.includes('Lona')) return { map: this.assets.image('tela'), roughness: 0.95 };
            if (m.includes('Lente')) return { color: 0xffffff, emissive: new Color(0xfff2d8), emissiveIntensity: 3 };
            return { color: 0x1b1c1e, roughness: 0.4, metalness: 0.5 };
        });
        return g;
    }

    /** Herramientas, frascos y tablero viejo: solo decoración. */
    clutter(): Group {
        const out = new Group();
        const add = (g: BufferGeometry, m: Material) => {
            const mesh = new Mesh(g, m);
            mesh.castShadow = mesh.receiveShadow = true;
            out.add(mesh);
        };
        const z = -10.76;
        add(
            merge([
                box(9.5, 1.6, z, 0.03, 0.75, 0.03),
                box(10.35, 1.55, z, 0.035, 0.85, 0.03),
                box(11.1, 1.72, z, 0.03, 0.5, 0.03),
                box(10.2, 2.05, z - 0.01, 2.4, 0.06, 0.04)
            ]),
            this.wood('cobertizo')
        );
        add(
            merge([
                box(9.56, 1.92, z, 0.17, 0.12, 0.03),
                box(10.35, 1.14, z, 0.24, 0.3, 0.02),
                box(11.1, 1.94, z, 0.2, 0.07, 0.06),
                at(new TorusGeometry(0.16, 0.014, 6, 20), 11.9, 1.6, z + 0.02),
                at(new CylinderGeometry(0.1, 0.1, 0.2, 14), 9.35, 1, -10.5),
                box(10.6, 0.97, -10.5, 0.4, 0.14, 0.2)
            ]),
            this.iron('cobertizo')
        );
        const jar = (x: number, y: number, zz: number, r: number, h: number) => at(new CylinderGeometry(r, r, h, 12), x, y + h / 2, zz);
        add(
            merge([
                jar(-1.1, -1.7, -17.1, 0.06, 0.16),
                jar(-1.05, -1.7, -17.35, 0.05, 0.13),
                jar(-1.12, -1.7, -17.9, 0.06, 0.18),
                jar(-1.08, -1.1, -18.5, 0.05, 0.14),
                jar(-1.1, -1.1, -18.25, 0.06, 0.17),
                jar(-1.06, -2.3, -17.5, 0.08, 0.2),
                jar(-1.1, -2.3, -18.3, 0.07, 0.22)
            ]),
            this.mat('frascos', 'sotano', { color: 0x46544a, roughness: 0.18 })
        );
        add(
            merge([
                jar(3.75, 1.07, -9.6, 0.045, 0.2),
                jar(3.6, 1.07, -9.45, 0.04, 0.1),
                jar(-0.5, 0.9, -10.4, 0.045, 0.1),
                jar(-0.65, 0.97, -14.7, 0.1, 0.16)
            ]),
            this.mat('loza', 'cabana', { color: 0x7d776a, roughness: 0.4 })
        );
        add(
            merge([box(-3.7, 0.935, -10.2, 0.3, 0.03, 0.22), box(-3.68, 0.965, -10.21, 0.26, 0.03, 0.2)]),
            this.mat('libros', 'cabana', { color: 0x4a2a20, roughness: 0.9 })
        );
        return out;
    }
}
