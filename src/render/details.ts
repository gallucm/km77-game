// Lo que cuelga de las paredes y lo que se apoya en los muebles: cuadros, chapas, panel, caja del seguro y vajilla.
import {
    BoxGeometry,
    CatmullRomCurve3,
    Color,
    CylinderGeometry,
    DoubleSide,
    ExtrudeGeometry,
    Group,
    LatheGeometry,
    Mesh,
    PlaneGeometry,
    RepeatWrapping,
    Shape,
    SphereGeometry,
    TorusGeometry,
    TubeGeometry,
    Vector2,
    Vector3,
    type BufferGeometry,
    type Material,
    type Texture
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Zone } from '../world/layout.ts';
import { PANEL_ART, blanketTexture, panelTexture, tickingTexture } from './canvases.ts';
import { board, slat } from './doors.ts';
import { merge, type Props } from './props.ts';

/** Repite una textura hecha por código. */
export const tiled = (t: Texture): Texture => {
    t.wrapS = t.wrapT = RepeatWrapping;
    return t;
};
const at = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const mesh = (g: BufferGeometry | BufferGeometry[], m: Material) => {
    const out = new Mesh(Array.isArray(g) ? merge(g) : g, m);
    out.castShadow = out.receiveShadow = true;
    return out;
};
/** Cabeza de clavo o tornillo que mira hacia +z. */
const stud = (x: number, y: number, z: number, r = 0.008) => at(new SphereGeometry(r, 8, 5).scale(1, 1, 0.5), x, y, z);

/** Papel con las puntas levantadas. `cut` es la parte de la imagen que se usa. */
export function paper(w: number, h: number, curl: number, cut: readonly [number, number, number, number] = [0, 1, 0, 1]): BufferGeometry {
    const g = new PlaneGeometry(w, h, 14, 14);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
        const a = pos.getX(i) / w;
        const b = pos.getY(i) / h;
        // Cada punta se levanta distinto.
        const corner = Math.pow(Math.max(0, Math.abs(a) + Math.abs(b) - 0.72) / 0.28, 2) * (0.55 + 0.45 * Math.sin(a * 5 + b * 9 + 2));
        const wave = Math.sin(a * 7 + b * 3) * 0.12 + Math.sin(b * 8) * 0.1;
        pos.setZ(i, curl * (corner + wave));
        uv.setXY(i, cut[0] + (cut[1] - cut[0]) * (a + 0.5), cut[2] + (cut[3] - cut[2]) * (b + 0.5));
    }
    g.computeVertexNormals();
    return g;
}

export class Details {
    constructor(private readonly props: Props) {}

    private old = (z: Zone, map: Texture) => this.props.mat('tabla-vieja', z, { map, relief: 'valla', roughness: 0.92, color: 0x8f7a66 });
    private nail = (z: Zone) => this.props.mat('clavo', z, { color: 0x3a2f29, roughness: 0.6, metalness: 0.4 });

    /** Marco con fondo de tablas para el croquis. El papel va aparte, en z = 0. */
    frame(w: number, h: number, zone: Zone, planks: Texture): Group {
        const g = new Group();
        const t = 0.075;
        const wood = [-1, 1].flatMap((s) => [
            board(t, h, 0.05, [0.1, 0.14, 0.1, 0.1 + h / 2]).translate(s * (w / 2 - t / 2), 0, -0.002),
            board(t - 0.006, w - t * 2, 0.044, [0.3, 0.34, 0.2, 0.2 + w / 2])
                .rotateZ(Math.PI / 2)
                .translate(0, s * (h / 2 - t / 2), -0.004)
        ]);
        g.add(mesh(wood, this.props.wood(zone)));
        const inner = h - t * 2 + 0.02;
        const back = Array.from({ length: 4 }, (_, i) =>
            board(inner / 4 - 0.004, w - t * 2 + 0.02, 0.014, slat(i + 3, w))
                .rotateZ(Math.PI / 2)
                .translate(0, inner * ((i + 0.5) / 4 - 0.5), -0.02)
        );
        g.add(mesh(back, this.old(zone, planks)));
        // Esquineros de hierro con sus tornillos, como en el original.
        const iron = [-1, 1].flatMap((a) =>
            [-1, 1].flatMap((b) => [
                new BoxGeometry(0.15, 0.03, 0.004).translate(a * (w / 2 - 0.08), b * (h / 2 - 0.022), 0.024),
                new BoxGeometry(0.03, 0.15, 0.004).translate(a * (w / 2 - 0.022), b * (h / 2 - 0.08), 0.024),
                stud(a * (w / 2 - 0.022), b * (h / 2 - 0.022), 0.027, 0.007),
                stud(a * (w / 2 - 0.135), b * (h / 2 - 0.022), 0.027, 0.006),
                stud(a * (w / 2 - 0.022), b * (h / 2 - 0.135), 0.027, 0.006)
            ])
        );
        g.add(mesh(iron, this.nail(zone)));
        return g;
    }
    pin(x: number, y: number, zone: Zone): Mesh {
        const g = new LatheGeometry(
            [
                new Vector2(0, 0),
                new Vector2(0.009, 0.002),
                new Vector2(0.005, 0.006),
                new Vector2(0.005, 0.014),
                new Vector2(0.009, 0.019),
                new Vector2(0, 0.022)
            ],
            12
        ).rotateX(Math.PI / 2);
        return mesh(g.translate(x, y, 0.004), this.props.mat('chinche', zone, { color: 0x9c1f14, roughness: 0.35 }));
    }
    /** Tres tablas clavadas a la pared, donde va el registro. */
    backing(w: number, h: number, zone: Zone, planks: Texture): Group {
        const g = new Group();
        g.add(
            mesh(
                [0, 1, 2].map((i) =>
                    board(h / 3 - 0.008, w - [0.02, 0, 0.035][i]!, 0.02, slat(i + 6, w))
                        .rotateZ(Math.PI / 2 + [0.004, -0.003, 0.005][i]!)
                        .translate([0.006, 0, -0.008][i]!, h * ((i + 0.5) / 3 - 0.5), -0.019)
                ),
                this.old(zone, planks)
            )
        );
        const nails = [0, 1, 2].flatMap((i) => [-1, 1].map((s) => stud(s * (w / 2 - 0.05), h * ((i + 0.5) / 3 - 0.5), -0.008, 0.007)));
        g.add(mesh(nails, this.nail(zone)));
        return g;
    }
    tacks(w: number, h: number, zone: Zone): Mesh {
        return mesh(
            [-1, 1].flatMap((a) => [-1, 1].map((b) => stud(a * w, b * h, 0.004, 0.011))),
            this.nail(zone)
        );
    }
    /** Varillas de una lámina escolar, con su hilo y su clavo. */
    rods(w: number, h: number, zone: Zone): Group {
        const g = new Group();
        const wood = [-1, 1].map((s) =>
            at(new CylinderGeometry(0.014, 0.014, w + 0.07, 10).rotateZ(Math.PI / 2), 0, s * (h / 2 - 0.006), 0.002)
        );
        g.add(mesh(wood, this.props.wood(zone)));
        const cord = (s: number) => {
            const dx = s * (w / 2 - 0.03);
            return new CylinderGeometry(0.0022, 0.0022, Math.hypot(dx, 0.13), 5)
                .rotateZ(Math.atan2(dx, 0.13))
                .translate(dx / 2, h / 2 + 0.065, -0.012);
        };
        g.add(mesh([cord(1), cord(-1)], this.props.mat('piolin', zone, { color: 0x8a7a5c, roughness: 1 })));
        g.add(mesh([stud(0, h / 2 + 0.13, -0.012, 0.01)], this.nail(zone)));
        return g;
    }
    /** Borde oxidado de una chapa esmaltada: capas con el mismo contorno, apenas corridas. */
    rim(w: number, h: number, outline: Texture): Mesh {
        const layers = [0.004, 0.008, 0.012].map((d) => new PlaneGeometry(w, h).translate(0, 0, -d));
        const m = this.props.mat('canto-chapa', 'afuera', {
            map: outline,
            color: 0x4a2f22,
            alphaTest: 0.5,
            roughness: 0.85,
            metalness: 0.2
        });
        return mesh(layers, m);
    }
    screws(w: number, h: number, zone: Zone): Mesh {
        return mesh(
            [-1, 1].flatMap((a) => [-1, 1].map((b) => stud(a * (w / 2 - 0.022), b * (h / 2 - 0.022), 0.004, 0.009))),
            this.nail(zone)
        );
    }

    /** Panel del portón. +z mira a quien lo usa y z = -0.04 es la pared. */
    panel(rust: Texture): Group {
        const g = new Group();
        const paint = this.props.mat('caja-panel', 'afuera', { map: rust, color: 0xaab0ad, roughness: 0.6, metalness: 0.3 });
        const art = this.props.mat('teclado', 'afuera', { map: panelTexture(), roughness: 0.55 });
        const [W, H] = [0.38, 0.507];
        g.add(
            mesh(
                [
                    at(new RoundedBoxGeometry(0.46, 0.6, 0.11, 2, 0.014), 0, 0, 0.012),
                    // Alero contra la lluvia, con sus dos cachetes.
                    new BoxGeometry(0.52, 0.01, 0.19).rotateX(0.3).translate(0, 0.325, 0.055),
                    ...[-1, 1].map((s) => new BoxGeometry(0.008, 0.07, 0.13).translate(s * 0.235, 0.29, 0.04)),
                    // Bisagras.
                    ...[-0.18, 0.18].map((y) => at(new CylinderGeometry(0.011, 0.011, 0.08, 10), -0.236, y, 0.055))
                ],
                paint
            )
        );
        g.add(mesh(new PlaneGeometry(W, H).translate(0, 0, 0.0685), art));
        // Las teclas repiten el dibujo de la chapa: cada una toma su propia cifra.
        const px = (x: number) => (x / PANEL_ART.w - 0.5) * W;
        const py = (y: number) => (0.5 - y / PANEL_ART.h) * H;
        const keys = PANEL_ART.keys.map(([x, y, w, h]) => {
            const k = at(
                new RoundedBoxGeometry((w / PANEL_ART.w) * W, (h / PANEL_ART.h) * H, 0.016, 2, 0.004),
                px(x + w / 2),
                py(y + h / 2),
                0.075
            );
            const pos = k.getAttribute('position');
            const uv = k.getAttribute('uv');
            for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getY(i) / H + 0.5);
            return k;
        });
        g.add(mesh(keys, art));
        // Visor hundido: un marco y el vidrio oscuro detrás.
        const [sx, sy, sw, sh] = PANEL_ART.screen;
        const [cx, cy, w, h] = [px(sx + sw / 2), py(sy + sh / 2), (sw / PANEL_ART.w) * W, (sh / PANEL_ART.h) * H];
        const iron = this.props.iron('afuera');
        g.add(
            mesh(
                [
                    ...[-1, 1].map((s) => new BoxGeometry(w + 0.02, 0.01, 0.018).translate(cx, cy + s * (h / 2 + 0.005), 0.076)),
                    ...[-1, 1].map((s) => new BoxGeometry(0.01, h, 0.018).translate(cx + s * (w / 2 + 0.005), cy, 0.076)),
                    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => stud(a * 0.208, b * 0.276, 0.067, 0.009))),
                    // Caño de los cables, hasta el suelo.
                    at(new CylinderGeometry(0.016, 0.016, 1.16, 10), 0.12, -0.87, -0.018),
                    at(new CylinderGeometry(0.023, 0.023, 0.04, 10), 0.12, -0.31, -0.018),
                    ...[-0.6, -1.1].map((y) => new BoxGeometry(0.07, 0.022, 0.008).translate(0.12, y, 0))
                ],
                iron
            )
        );
        return g;
    }

    /** Caja del seguro: puerta con bisagras, buje y el cuadrado donde encastra la manivela. +z mira a quien la usa. */
    lockBox(rust: Texture): Group {
        const g = new Group();
        const body = this.props.mat('caja-seguro', 'afuera', { map: rust, roughness: 0.62, metalness: 0.35 });
        g.add(
            mesh(
                [
                    at(new RoundedBoxGeometry(0.36, 0.42, 0.12, 2, 0.012), 0, 0, -0.02),
                    at(new RoundedBoxGeometry(0.3, 0.36, 0.014, 2, 0.005), 0.006, 0, 0.043),
                    ...[-0.11, 0.11].map((y) => at(new CylinderGeometry(0.01, 0.01, 0.07, 10), -0.156, y, 0.048))
                ],
                body
            )
        );
        g.add(
            mesh(
                [
                    at(new CylinderGeometry(0.052, 0.058, 0.016, 20).rotateX(Math.PI / 2), 0, 0, 0.056),
                    at(new CylinderGeometry(0.03, 0.03, 0.022, 16).rotateX(Math.PI / 2), 0, 0, 0.068),
                    ...[0, 1, 2, 3].map((i) =>
                        stud(Math.cos(i * 1.571 + 0.785) * 0.043, Math.sin(i * 1.571 + 0.785) * 0.043, 0.065, 0.006)
                    ),
                    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => stud(a * 0.165, b * 0.192, 0.041, 0.008))),
                    // Pestillo de la tapa.
                    at(new RoundedBoxGeometry(0.03, 0.055, 0.014, 1, 0.004), 0.128, 0, 0.055)
                ],
                this.props.iron('afuera')
            )
        );
        g.add(mesh(new BoxGeometry(0.03, 0.03, 0.07).translate(0, 0, 0.105), this.props.steel('afuera')));
        return g;
    }

    /** Tablita con la llave colgada. */
    hook(stands: boolean, zone: Zone, wood: Texture): Group {
        const g = new Group();
        const m = this.props.mat('tablita', zone, {
            map: wood,
            relief: 'marco',
            color: 0xd8b48a,
            emissive: new Color(0x171008),
            roughness: 0.8
        });
        const top = board(0.17, 0.33, 0.02, [0.2, 0.29, 0.3, 0.465]);
        const parts = [
            top,
            board(0.19, 0.022, 0.026, [0.5, 0.52, 0.1, 0.2]).translate(0, 0.16, 0),
            board(0.19, 0.022, 0.026, [0.5, 0.52, 0.3, 0.4]).translate(0, -0.16, 0)
        ];
        if (stands) parts.push(board(0.24, 0.022, 0.13, [0.6, 0.7, 0.1, 0.2]).translate(0, -0.172, 0));
        g.add(mesh(parts, m));
        // Gancho curvo.
        const curve = new CatmullRomCurve3(
            [
                [0, 0.13, 0.01],
                [0, 0.127, 0.04],
                [0, 0.116, 0.053],
                [0, 0.122, 0.064],
                [0, 0.134, 0.066]
            ].map((p) => new Vector3(...(p as [number, number, number])))
        );
        g.add(
            mesh(
                [
                    new TubeGeometry(curve, 12, 0.0042, 6),
                    at(new CylinderGeometry(0.014, 0.014, 0.004, 12).rotateX(Math.PI / 2), 0, 0.13, 0.012),
                    ...[-1, 1].map((s) => stud(s * 0.065, 0.16, 0.014, 0.005))
                ],
                this.props.iron(zone)
            )
        );
        return g;
    }

    /** Jarro, botella con vela, pava y libros. */
    crockery(): Group {
        const g = new Group();
        const turned = (pts: [number, number][], n = 20) =>
            new LatheGeometry(
                pts.map(([x, y]) => new Vector2(x, y)),
                n
            );
        const mug = (x: number, y: number, z: number, yaw: number) =>
            merge([
                turned([
                    [0, 0.002],
                    [0.038, 0],
                    [0.041, 0.006],
                    [0.042, 0.084],
                    [0.045, 0.088],
                    [0.042, 0.089],
                    [0.039, 0.084],
                    [0.038, 0.012],
                    [0, 0.01]
                ]),
                new TorusGeometry(0.025, 0.0048, 7, 14, Math.PI).rotateZ(-Math.PI / 2).translate(0.04, 0.046, 0)
            ])
                .rotateY(yaw)
                .translate(x, y, z);
        const F = 0.12;
        g.add(
            mesh(
                [mug(3.62, F + 0.95, -9.42, 2.3), mug(-0.5, F + 0.78, -10.4, 0.6), mug(-0.18, F + 0.78, -10.78, -1.1)],
                this.props.mat('enlozado', 'cabana', { color: 0x8c8a80, roughness: 0.28 })
            )
        );
        const bottle = turned([
            [0, 0.003],
            [0.034, 0],
            [0.037, 0.008],
            [0.037, 0.13],
            [0.03, 0.155],
            [0.014, 0.18],
            [0.013, 0.225],
            [0.016, 0.228],
            [0.016, 0.238],
            [0, 0.238]
        ]);
        g.add(mesh(bottle.translate(3.77, F + 0.95, -9.62), this.props.mat('botella', 'cabana', { color: 0x1d2a1a, roughness: 0.12 })));
        const candle = merge([
            new CylinderGeometry(0.0105, 0.012, 0.07, 10).translate(0, 0.27, 0),
            new SphereGeometry(0.015, 8, 6).scale(1, 1.3, 1).translate(0.009, 0.232, 0.004),
            new SphereGeometry(0.009, 8, 6).scale(1, 2.2, 1).translate(-0.01, 0.222, -0.006)
        ]);
        g.add(mesh(candle.translate(3.77, F + 0.95, -9.62), this.props.mat('cera', 'cabana', { color: 0xa39778, roughness: 0.6 })));
        // Pava sobre la cocina.
        const spout = new TubeGeometry(
            new CatmullRomCurve3([
                new Vector3(0.075, 0.05, 0),
                new Vector3(0.115, 0.075, 0),
                new Vector3(0.125, 0.125, 0),
                new Vector3(0.15, 0.14, 0)
            ]),
            12,
            0.012,
            8
        );
        const kettle = merge([
            turned(
                [
                    [0, 0],
                    [0.088, 0],
                    [0.096, 0.012],
                    [0.092, 0.07],
                    [0.07, 0.115],
                    [0.046, 0.13],
                    [0.046, 0.136],
                    [0.02, 0.146],
                    [0, 0.148]
                ],
                24
            ),
            spout,
            new SphereGeometry(0.012, 10, 7).translate(0, 0.158, 0),
            new TorusGeometry(0.08, 0.006, 7, 20, Math.PI).translate(0, 0.118, 0)
        ]);
        g.add(
            mesh(
                kettle.rotateY(-0.7).translate(-0.47, F + 0.892, -14.62),
                this.props.mat('pava', 'cabana', { color: 0x4d5557, roughness: 0.35, metalness: 0.55 })
            )
        );
        // Libros: tapas y hojas.
        const book = (w: number, d: number, h: number, y: number, yaw: number, x: number, z: number) => {
            const put = (p: BufferGeometry) => p.rotateY(yaw).translate(x, y, z);
            return {
                cover: merge([
                    new BoxGeometry(w, 0.004, d).translate(0, 0.002, 0),
                    new BoxGeometry(w, 0.004, d).translate(0, h - 0.002, 0),
                    new BoxGeometry(0.006, h, d).translate(-w / 2 + 0.003, h / 2, 0)
                ]),
                pages: put(new BoxGeometry(w - 0.012, h - 0.008, d - 0.012).translate(0, h / 2, 0)),
                put
            };
        };
        const a = book(0.17, 0.235, 0.034, F + 0.8, 0.25, -3.7, -10.2);
        const b = book(0.15, 0.21, 0.026, F + 0.834, -0.2, -3.69, -10.21);
        g.add(mesh(a.put(a.cover), this.props.mat('tapa-a', 'cabana', { color: 0x4a2018, roughness: 0.85 })));
        g.add(mesh(b.put(b.cover), this.props.mat('tapa-b', 'cabana', { color: 0x23332c, roughness: 0.85 })));
        g.add(mesh([a.pages, b.pages], this.props.mat('hojas', 'cabana', { color: 0x9a8c6c, roughness: 0.95 })));
        return g;
    }

    /** Colchón a rayas, almohada y frazada tendida a medias. */
    bed(): Group {
        const g = new Group();
        const top = 0.12 + 0.36;
        const soft = (w: number, h: number, d: number, r: number, sag: number) => {
            const b = new RoundedBoxGeometry(w, h, d, 5, r);
            const pos = b.getAttribute('position');
            const uv = b.getAttribute('uv');
            for (let i = 0; i < pos.count; i++) {
                const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
                if (y > 0) pos.setY(i, y - sag * (Math.sin(x * 9 + z * 4) * 0.5 + Math.sin(z * 7 - x * 3) * 0.5));
                uv.setXY(i, x * 1.6 + 0.5, z * 1.6 + y);
            }
            b.computeVertexNormals();
            return b;
        };
        const cloth = this.props.mat('cuti', 'cabana', { map: tiled(tickingTexture()), roughness: 1, color: 0xd8d0c0 });
        g.add(mesh(at(soft(0.88, 0.14, 1.88, 0.05, 0.008), -3.52, top + 0.07, -13.95), cloth));
        g.add(mesh(at(soft(0.58, 0.13, 0.36, 0.06, 0.02), -3.5, top + 0.19, -14.64), cloth));
        // La frazada cae por el costado que da a la pieza.
        const [nx, nz] = [26, 22];
        const sheet = new PlaneGeometry(1, 1, nx, nz);
        const pos = sheet.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
            const a = pos.getX(i) + 0.5;
            const b = pos.getY(i) + 0.5;
            const run = a * 1.2;
            const flat = 0.87;
            const over = Math.max(0, run - flat);
            const bend = Math.min(1, over / 0.06);
            const fold = Math.sin(b * 17 + a * 2) * 0.014 * Math.min(1, over * 6);
            const x = -3.95 + Math.min(run, flat) + bend * 0.066 + fold;
            const y = top + 0.152 - Math.max(0, over - 0.02) + 0.006 * Math.sin(a * 11 + b * 6) * (1 - bend);
            pos.setXYZ(i, x, y, -12.99 - b * 1.18 - 0.05 * Math.sin(a * 5));
        }
        sheet.computeVertexNormals();
        g.add(mesh(sheet, this.props.mat('frazada', 'cabana', { map: blanketTexture(), roughness: 1, side: DoubleSide })));
        return g;
    }

    /** Pala, hacha, serrucho y soga colgados en el cobertizo. */
    tools(): Group {
        const g = new Group();
        const z = -10.76;
        const wood: BufferGeometry[] = [];
        const iron: BufferGeometry[] = [];
        const slab = (pts: [number, number][], depth: number, bevel = 0.002) => {
            const s = new Shape();
            pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
            return new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
        };
        const stick = (x: number, y0: number, y1: number, r: number) =>
            at(new CylinderGeometry(r, r * 1.08, y1 - y0, 10), x, (y0 + y1) / 2, z);
        // Listón con ganchos.
        wood.push(new BoxGeometry(2.7, 0.07, 0.035).translate(10.3, 2.05, z - 0.018));
        for (const x of [9.5, 10.3, 11.02, 11.6])
            iron.push(new CylinderGeometry(0.005, 0.005, 0.09, 6).rotateX(Math.PI / 2 - 0.3).translate(x, 2.05, z + 0.04));
        // Pala de punta: hoja cóncava, cuello y mango con empuñadura.
        wood.push(stick(10.3, 1.34, 2.0, 0.016), new CylinderGeometry(0.014, 0.014, 0.12, 8).rotateZ(Math.PI / 2).translate(10.3, 2.0, z));
        const blade = new PlaneGeometry(1, 1, 10, 12);
        const pos = blade.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
            const a = pos.getX(i) * 2;
            const b = 0.5 - pos.getY(i);
            const half = 0.105 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, b - 0.45) / 0.56, 2.4)));
            pos.setXYZ(i, 10.3 + a * half, 1.27 - b * 0.3, z - 0.012 + 0.028 * a * a);
        }
        blade.computeVertexNormals();
        g.add(mesh(blade, this.props.mat('pala', 'cobertizo', { color: 0x565a5b, roughness: 0.5, metalness: 0.5, side: DoubleSide })));
        iron.push(new CylinderGeometry(0.018, 0.022, 0.16, 10).translate(10.3, 1.3, z));
        // Hacha.
        wood.push(stick(9.5, 1.28, 1.98, 0.015));
        iron.push(
            slab(
                [
                    [-0.035, -0.03],
                    [0.03, -0.028],
                    [0.13, -0.075],
                    [0.145, -0.01],
                    [0.135, 0.06],
                    [0.03, 0.03],
                    [-0.035, 0.032]
                ],
                0.022,
                0.004
            ).translate(9.5, 1.9, z - 0.011)
        );
        // Serrucho.
        const teeth = Array.from({ length: 27 }, (_, i): [number, number] => [0.52 - i * 0.02, i % 2 ? -0.052 : -0.042]);
        iron.push(
            slab([[0, 0.05], [0.52, 0.01], ...teeth], 0.003, 0)
                .rotateZ(-1.35)
                .translate(11.02, 1.84, z)
        );
        wood.push(at(new TorusGeometry(0.045, 0.017, 7, 14).scale(1, 1.25, 1), 11.0, 1.92, z));
        // Soga enrollada.
        const coil = [0, 1, 2, 3].map((i) =>
            new TorusGeometry(0.15 + (i % 2) * 0.012, 0.011, 6, 28)
                .scale(0.86, 1.12, 1)
                .rotateY((i - 1.5) * 0.07)
                .translate(11.6, 1.84 - i * 0.006, z + 0.008 + i * 0.013)
        );
        g.add(mesh(coil, this.props.mat('soga', 'cobertizo', { color: 0x7d6a48, roughness: 1 })));
        // Lata y caja de herramientas sobre el banco.
        iron.push(
            new CylinderGeometry(0.09, 0.09, 0.2, 18).translate(9.35, 1, -10.5),
            new TorusGeometry(0.09, 0.005, 5, 18).rotateX(Math.PI / 2).translate(9.35, 1.1, -10.5)
        );
        g.add(
            mesh(wood, this.props.wood('cobertizo')),
            mesh(iron, this.props.mat('herramientas', 'cobertizo', { color: 0x4c4f50, roughness: 0.5, metalness: 0.5 }))
        );
        g.add(
            mesh(
                [
                    at(new RoundedBoxGeometry(0.42, 0.13, 0.2, 2, 0.008), 10.6, 0.966, -10.5),
                    at(new RoundedBoxGeometry(0.43, 0.04, 0.21, 2, 0.012), 10.6, 1.05, -10.5),
                    new TorusGeometry(0.06, 0.008, 6, 14, Math.PI).translate(10.6, 1.065, -10.5)
                ],
                this.props.mat('caja-herramientas', 'cobertizo', { color: 0x3f5148, roughness: 0.5, metalness: 0.3 })
            )
        );
        return g;
    }

    /** Frascos de conserva del sótano, con tapa. */
    jars(): Group {
        const g = new Group();
        const glass: BufferGeometry[] = [];
        const lids: BufferGeometry[] = [];
        for (const [x, y, z, r, h] of [
            [-1.1, -1.7, -17.1, 0.06, 0.16],
            [-1.05, -1.7, -17.35, 0.05, 0.13],
            [-1.12, -1.7, -17.9, 0.06, 0.18],
            [-1.08, -1.1, -18.5, 0.05, 0.14],
            [-1.1, -1.1, -18.25, 0.06, 0.17],
            [-1.06, -2.3, -17.5, 0.08, 0.2],
            [-1.1, -2.3, -18.3, 0.07, 0.22]
        ] as const) {
            const pts: [number, number][] = [
                [0, 0],
                [r * 0.94, 0],
                [r, h * 0.05],
                [r, h * 0.74],
                [r * 0.78, h * 0.86],
                [r * 0.78, h * 0.9]
            ];
            glass.push(
                at(
                    new LatheGeometry(
                        pts.map(([a, b]) => new Vector2(a, b)),
                        16
                    ),
                    x,
                    y,
                    z
                )
            );
            lids.push(at(new CylinderGeometry(r * 0.84, r * 0.84, h * 0.13, 16), x, y + h * 0.935, z));
        }
        g.add(mesh(glass, this.props.mat('frascos', 'sotano', { color: 0x46544a, roughness: 0.14 })));
        g.add(mesh(lids, this.props.mat('tapas', 'sotano', { color: 0x5a4a34, roughness: 0.5, metalness: 0.45 })));
        return g;
    }
}
