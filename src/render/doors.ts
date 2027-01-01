// Puertas armadas tabla por tabla, con sus herrajes, y el candado del cobertizo.
import {
    BoxGeometry,
    CatmullRomCurve3,
    CylinderGeometry,
    ExtrudeGeometry,
    Group,
    Mesh,
    Shape,
    SphereGeometry,
    TorusGeometry,
    TubeGeometry,
    Vector3,
    type BufferGeometry,
    type Material
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Zone } from '../world/layout.ts';
import type { Assets } from './assets.ts';
import { merge, type Props } from './props.ts';

/** Zona de la imagen que cubre una tabla: u0, u1, v0, v1. */
type Cut = readonly [number, number, number, number];

/** Tabla vertical centrada, con la veta a lo largo. */
export function board(w: number, h: number, d: number, [u0, u1, v0, v1]: Cut): BufferGeometry {
    const g = new BoxGeometry(w, h, d);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
        const side = Math.abs(nor.getX(i)) > 0.5;
        const end = Math.abs(nor.getY(i)) > 0.5;
        // Los cantos toman una franja angosta de la misma tabla.
        const a = side ? 0.42 + (pos.getZ(i) / d + 0.5) * 0.12 : pos.getX(i) / w + 0.5;
        const b = end ? 0.5 + (pos.getZ(i) / d) * 0.01 : pos.getY(i) / h + 0.5;
        uv.setXY(i, u0 + (u1 - u0) * a, v0 + (v1 - v0) * b);
    }
    return g;
}
/** Un tablón de la textura de la valla, que trae doce por repetición. */
export const slat = (k: number, h: number): Cut => {
    const u = (((k * 5) % 12) + 0.07) / 12;
    const v = (k * 0.37) % 1;
    return [u, u + 0.86 / 12, v, v + h / 2];
};
/** Las tablas de la puerta original, sin los herrajes pintados. */
const CABIN_CUTS: Cut[] = [
    [0.118, 0.195, 0.25, 0.74],
    [0.215, 0.295, 0.25, 0.74],
    [0.315, 0.395, 0.25, 0.74],
    [0.615, 0.69, 0.25, 0.74],
    [0.705, 0.78, 0.25, 0.74],
    [0.8, 0.875, 0.25, 0.74]
];

const bolt = (x: number, y: number, z: number, r = 0.009) => new SphereGeometry(r, 8, 5).scale(1, 1, 0.55).translate(x, y, z);

/** Planchuela de bisagra con punta de lanza. Arranca en x = 0 y va hacia `s`. */
function strap(len: number, s: 1 | -1): BufferGeometry {
    const shape = new Shape();
    shape.moveTo(0, -0.026);
    shape.lineTo(len * 0.8, -0.016);
    shape.lineTo(len * 0.84, -0.03);
    shape.quadraticCurveTo(len * 0.93, -0.022, len, 0);
    shape.quadraticCurveTo(len * 0.93, 0.022, len * 0.84, 0.03);
    shape.lineTo(len * 0.8, 0.016);
    shape.lineTo(0, 0.026);
    const g = new ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 });
    const parts = [
        g,
        ...[0.14, 0.42, 0.7, 0.9].map((t) => bolt(len * t, 0, 0.0085)),
        new CylinderGeometry(0.011, 0.011, 0.075, 10).translate(-0.004, 0, 0.006)
    ];
    const out = merge(parts);
    // Media vuelta en vez de espejo, para no dar vuelta las caras.
    return s > 0 ? out : out.rotateZ(Math.PI);
}
function pull(): BufferGeometry {
    const curve = new CatmullRomCurve3(
        [
            [0, 0.125, 0.004],
            [0, 0.11, 0.034],
            [0, 0.06, 0.05],
            [0, -0.06, 0.05],
            [0, -0.11, 0.034],
            [0, -0.125, 0.004]
        ].map((p) => new Vector3(...(p as [number, number, number])))
    );
    return merge([
        new TubeGeometry(curve, 20, 0.009, 7),
        ...[-1, 1].flatMap((s) => [
            new BoxGeometry(0.036, 0.036, 0.006).rotateZ(Math.PI / 4).translate(0, s * 0.145, 0.003),
            new CylinderGeometry(0.019, 0.022, 0.007, 10).rotateX(Math.PI / 2).translate(0, s * 0.125, 0.004),
            bolt(0, s * 0.148, 0.007, 0.006)
        ])
    ]);
}

export class Doors {
    constructor(
        private readonly props: Props,
        private readonly assets: Assets
    ) {}

    private grey = (z: Zone): Material =>
        this.props.mat('tablones', z, { map: this.assets.image('valla'), relief: 'valla', roughness: 0.9, color: 0xd9cdbb });
    private forged = (z: Zone): Material => this.props.mat('herraje', z, { color: 0x322f2d, roughness: 0.55, metalness: 0.45 });
    private rusty = (z: Zone): Material => this.props.mat('herrumbre', z, { color: 0x4a2f22, roughness: 0.85, metalness: 0.25 });

    private build(parts: [BufferGeometry[], Material][]): Group {
        const g = new Group();
        for (const [i, [list, mat]] of parts.entries()) {
            const m = new Mesh(merge(list), mat);
            // Los herrajes van pegados a la madera: su sombra no se nota.
            m.castShadow = i === 0;
            m.receiveShadow = true;
            g.add(m);
        }
        return g;
    }

    /** Tablas de una hoja, desde la bisagra (x = 0) hacia `s`. */
    private planks(n: number, w: number, h: number, s: 1 | -1, cut: (i: number) => Cut): BufferGeometry[] {
        const each = w / n;
        return Array.from({ length: n }, (_, i) =>
            board(each - 0.005, h - ((i * 3) % 4) * 0.003, 0.034, cut(i)).translate(
                s * each * (i + 0.5),
                h / 2,
                // Ninguna tabla queda perfectamente al ras.
                (((i * 7) % 5) - 2) * 0.0012
            )
        );
    }
    private rail(len: number, high: number, x: number, y: number, z: number, cut: Cut, turn = 0): BufferGeometry {
        return board(high, len, 0.026, cut)
            .rotateZ(Math.PI / 2 + turn)
            .translate(x, y, z);
    }

    /** Hoja de la cabaña: madera pintada, planchuelas de hierro y manijas de los dos lados. */
    cabin(w: number, h: number, s: 1 | -1): Group {
        const cut = (i: number) => CABIN_CUTS[(i + (s > 0 ? 0 : 3)) % 6]!;
        const long = (i: number): Cut => {
            const c = cut(i);
            return [c[0], c[1], 0.3, 0.55];
        };
        const wood = [
            ...this.planks(5, w, h, s, cut),
            this.rail(w - 0.01, 0.13, (s * w) / 2, h - 0.075, 0.028, long(1)),
            this.rail(w - 0.01, 0.13, (s * w) / 2, 0.075, 0.028, long(2)),
            // Del lado de adentro, travesaños y una riostra.
            this.rail(w - 0.04, 0.12, (s * w) / 2, h - 0.3, -0.028, long(0)),
            this.rail(w - 0.04, 0.12, (s * w) / 2, 0.3, -0.028, long(1)),
            this.rail(Math.hypot(w - 0.16, h - 0.74), 0.11, (s * w) / 2, h / 2, -0.028, cut(2), s * Math.atan2(h - 0.74, w - 0.16))
        ];
        const iron = [
            ...[h - 0.38, 0.38].map((y) => strap(0.44, s).translate(0, y, 0.018)),
            pull().translate(s * (w - 0.075), 1.02, 0.018),
            pull()
                .rotateY(Math.PI)
                .translate(s * (w - 0.075), 1.02, -0.018)
        ];
        return this.build([
            [wood, this.props.mat('hoja-cabana', 'afuera', { map: this.assets.image('puertaCabana'), roughness: 0.82 })],
            [iron, this.forged('afuera')]
        ]);
    }

    /** Hoja rústica con travesaños y riostra al frente, como la original. */
    private braced(w: number, h: number, s: 1 | -1, n: number, seed: number, low: number, high: number): BufferGeometry[] {
        const run = w - 0.1;
        const rise = high - low - 0.13;
        return [
            ...this.planks(n, w, h, s, (i) => slat(i + seed, h)),
            this.rail(w - 0.02, 0.13, (s * w) / 2, high, 0.03, slat(seed + 7, w)),
            this.rail(w - 0.02, 0.13, (s * w) / 2, low, 0.03, slat(seed + 9, w)),
            // De abajo en la bisagra a arriba en el encuentro: así trabaja a la compresión.
            this.rail(Math.hypot(run, rise), 0.1, (s * w) / 2, (low + high) / 2, 0.029, slat(seed + 8, rise), s * Math.atan2(rise, run))
        ];
    }
    shed(w: number, h: number, s: 1 | -1): Group {
        const low = 0.36;
        const high = h - 0.34;
        return this.build([
            [this.braced(w, h, s, 5, s > 0 ? 0 : 4, low, high), this.grey('afuera')],
            [[high, low].map((y) => strap(0.4, s).translate(0, y, 0.043)), this.rusty('afuera')]
        ]);
    }
    /** Tapa de la compuerta: se ve de arriba. La argolla va cerca del encuentro. */
    hatch(w: number, h: number, s: 1 | -1): Group {
        const ring = [
            new TorusGeometry(0.045, 0.0065, 7, 22).translate(s * (w - 0.1), h * 0.5, 0.027),
            new RoundedBoxGeometry(0.05, 0.085, 0.008, 1, 0.003).translate(s * (w - 0.1), h * 0.5 + 0.05, 0.02),
            new TorusGeometry(0.012, 0.005, 6, 12).rotateY(Math.PI / 2).translate(s * (w - 0.1), h * 0.5 + 0.045, 0.026),
            bolt(s * (w - 0.1), h * 0.5 + 0.078, 0.025, 0.006)
        ];
        return this.build([
            [this.braced(w, h, s, 4, s > 0 ? 2 : 9, 0.16, h - 0.16), this.grey('cabana')],
            [[...ring, ...[0.16, h - 0.16].map((y) => strap(0.26, s).translate(0, y, 0.043))], this.forged('cabana')]
        ]);
    }

    /** Pasador y candado. Cuelga del encuentro de las dos hojas; +z mira a quien llega. */
    padlock(): Group {
        const x = 0.055;
        const hasp = [
            new RoundedBoxGeometry(0.2, 0.05, 0.007, 1, 0.002).translate(-0.055, 0, 0.004),
            new RoundedBoxGeometry(0.1, 0.07, 0.006, 1, 0.002).translate(0.095, 0, 0.003),
            new TorusGeometry(0.018, 0.0055, 7, 16).rotateY(Math.PI / 2).translate(x, 0, 0.018),
            ...[-0.14, -0.1, -0.045].map((a) => bolt(a, 0, 0.008, 0.007)),
            ...[-0.022, 0.022].map((b) => bolt(0.13, b, 0.007, 0.006))
        ];
        const shackle = merge([
            new TorusGeometry(0.023, 0.0055, 8, 18, Math.PI).translate(x, -0.012, 0.026),
            ...[-1, 1].map((k) => new CylinderGeometry(0.0055, 0.0055, 0.035, 8).translate(x + k * 0.023, -0.028, 0.026))
        ]);
        const body = [
            new RoundedBoxGeometry(0.078, 0.066, 0.03, 3, 0.008).translate(x, -0.077, 0.026),
            new RoundedBoxGeometry(0.066, 0.01, 0.033, 1, 0.003).translate(x, -0.056, 0.026),
            new CylinderGeometry(0.013, 0.013, 0.004, 14).rotateX(Math.PI / 2).translate(x, -0.08, 0.042)
        ];
        const hole = [
            new CylinderGeometry(0.0045, 0.0045, 0.002, 10).rotateX(Math.PI / 2).translate(x, -0.077, 0.0445),
            new BoxGeometry(0.004, 0.013, 0.002).translate(x, -0.084, 0.0445)
        ];
        return this.build([
            [hasp, this.rusty('afuera')],
            [[shackle], this.props.steel('afuera')],
            [body, this.props.mat('candado', 'afuera', { color: 0x7a5f34, roughness: 0.45, metalness: 0.5 })],
            [hole, this.props.mat('negro', 'afuera', { color: 0x070605, roughness: 1 })]
        ]);
    }
}
