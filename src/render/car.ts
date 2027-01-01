// El auto del conductor: un sedán viejo, hecho por código. Casi siempre se lo ve de atrás.
import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    CircleGeometry,
    Color,
    CylinderGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    SphereGeometry,
    TorusGeometry,
    Vector3
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './canvases.ts';
import { merge, type Props } from './props.ts';

const LEN = 4.44;
const WHEEL = { y: 0.32, r: 0.32, arch: 0.395, front: 1.36, back: -1.3 };
type Point = [number, number];

/** Une cortes transversales. Cada corte va de izquierda a derecha por arriba. */
function loft(stations: { z: number; cut: Point[] }[], caps: boolean): BufferGeometry {
    const n = stations[0]!.cut.length;
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const push = (x: number, y: number, z: number) => {
        pos.push(x, y, z);
        uv.push(z / LEN + 0.5, y);
        return pos.length / 3 - 1;
    };
    for (const s of stations) for (const [x, y] of s.cut) push(x, y, s.z);
    for (let i = 0; i + 1 < stations.length; i++) {
        for (let k = 0; k + 1 < n; k++) {
            const a = i * n + k;
            index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        }
    }
    if (caps) {
        // Vértices propios, para que la cola y la trompa tengan un borde definido.
        for (const [s, back] of [
            [stations[0]!, true],
            [stations.at(-1)!, false]
        ] as const) {
            const mid = s.cut.reduce((t, p) => t + p[1], 0) / n;
            const c = push(0, mid, s.z);
            const ring = s.cut.map(([x, y]) => push(x, y, s.z));
            for (let k = 0; k < n; k++) {
                const [a, b] = [ring[k]!, ring[(k + 1) % n]!];
                if (back) index.push(c, a, b);
                else index.push(c, b, a);
            }
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
}

/** Interpola una lista de [z, valor] con curvas suaves. */
const along = (list: Point[]) => (z: number) => {
    let i = 0;
    while (i + 2 < list.length && z > list[i + 1]![0]) i++;
    const [a, b] = [list[i]!, list[i + 1]!];
    const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
    return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
};
const half = along([[-2.22, 0.76], [-1.9, 0.835], [-0.8, 0.86], [0.9, 0.86], [1.85, 0.82], [2.22, 0.73]]); // prettier-ignore
const top = along([[-2.22, 0.86], [-2.05, 0.915], [-1.2, 0.93], [0.95, 0.915], [1.95, 0.83], [2.22, 0.74]]); // prettier-ignore
const floor = along([[-2.22, 0.36], [-1.75, 0.25], [1.75, 0.25], [2.22, 0.34]]); // prettier-ignore
const roof = along([[-1.34, 0.9], [-0.72, 1.355], [-0.1, 1.4], [0.3, 1.37], [1.02, 0.9]]); // prettier-ignore

const mirrored = (side: Point[]): Point[] => [...side, ...side.map(([x, y]): Point => [-x, y]).reverse()];
const spread = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

function lower(): BufferGeometry {
    return loft(
        spread(-2.22, 2.22, 36).map((z) => {
            const [w, t, f] = [half(z), top(z), floor(z)];
            const waist = f + (t - f) * 0.68;
            return {
                z,
                cut: mirrored([
                    [-w * 0.9, f],
                    [-w * 0.97, f + 0.05],
                    [-w * 0.99, f + (waist - f) * 0.5],
                    // Nervio que recorre todo el costado.
                    [-w * 1.005, waist - 0.02],
                    [-w * 0.985, waist + 0.015],
                    [-w * 0.95, t - 0.045],
                    [-w * 0.9, t - 0.012],
                    [-w * 0.8, t],
                    [-w * 0.35, t + 0.018]
                ])
            };
        }),
        true
    );
}
/** Ancho de la cabina a una altura: se cierra hacia el techo. */
const cabin = (y: number) => 0.755 - Math.max(0, y - 0.9) * 0.36;
function glasshouse(): BufferGeometry {
    return loft(
        spread(-1.34, 1.02, 28).map((z) => {
            const t = roof(z);
            return {
                z,
                cut: mirrored([
                    [-cabin(0.88), 0.88],
                    [-cabin((0.88 + t) / 2), (0.88 + t) / 2],
                    [-cabin(t) * 0.985, t - 0.012],
                    [-cabin(t) * 0.5, t + 0.006]
                ])
            };
        }),
        false
    );
}
function roofPanel(): BufferGeometry {
    return loft(
        spread(-0.74, 0.34, 12).map((z) => {
            const t = roof(z) + 0.012;
            const w = cabin(t);
            return {
                z,
                cut: mirrored([
                    [-w - 0.022, t - 0.075],
                    [-w - 0.008, t - 0.028],
                    [-w * 0.9, t + 0.002],
                    [-w * 0.45, t + 0.016]
                ])
            };
        }),
        true
    );
}
/** Barra entre dos puntos. */
function bar(a: Vector3, b: Vector3, w: number, d: number): BufferGeometry {
    const dir = b.clone().sub(a);
    const g = new BoxGeometry(w, d, dir.length());
    const o = new Group();
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.lookAt(b);
    o.updateMatrix();
    return g.applyMatrix4(o.matrix);
}
const at = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const slab = (x: number, y: number, z: number, w: number, h: number, d: number, r = 0.02) =>
    at(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), x, y, z);

/** Chapa con juntas, polvo y barro. Horizontal: largo del auto. Vertical: altura. */
const paint = () =>
    canvasTexture(1024, 256, (x, w, h) => {
        const px = (z: number) => (z / LEN + 0.5) * w;
        const py = (y: number) => (1 - y) * h;
        x.fillStyle = '#33474d';
        x.fillRect(0, 0, w, h);
        const dust = x.createLinearGradient(0, py(0.95), 0, py(0.25));
        dust.addColorStop(0, 'rgba(120,104,80,.1)');
        dust.addColorStop(0.55, 'rgba(112,92,66,.28)');
        dust.addColorStop(1, 'rgba(84,64,42,.92)');
        x.fillStyle = dust;
        x.fillRect(0, 0, w, h);
        // Salpicaduras detrás de cada rueda.
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (const z of [WHEEL.front, WHEEL.back]) {
            for (let i = 0; i < 260; i++) {
                const d = rnd() ** 1.7 * 0.85;
                x.fillStyle = `rgba(${70 + rnd() * 30},${52 + rnd() * 20},${32 + rnd() * 14},${0.25 + rnd() * 0.5})`;
                x.beginPath();
                x.arc(px(z - 0.3 - d), py(0.24 + rnd() * (0.5 - d * 0.35)), 0.8 + rnd() * 2.6, 0, 7);
                x.fill();
            }
        }
        x.strokeStyle = 'rgba(4,6,7,.9)';
        x.lineWidth = 2.2;
        for (const z of [0.92, 0.02, -0.86]) {
            x.beginPath();
            x.moveTo(px(z), py(0.95));
            x.lineTo(px(z - 0.02), py(0.3));
            x.stroke();
        }
        x.beginPath();
        x.moveTo(px(-0.88), py(0.31));
        x.lineTo(px(0.9), py(0.31));
        x.stroke();
        // Óxido en los zócalos.
        for (let i = 0; i < 40; i++) {
            x.fillStyle = `rgba(104,48,20,${0.2 + rnd() * 0.4})`;
            x.fillRect(px(-0.9 + rnd() * 1.9), py(0.34 + rnd() * 0.04), 3 + rnd() * 12, 2 + rnd() * 4);
        }
    });
const plate = () =>
    canvasTexture(256, 96, (x, w, h) => {
        x.fillStyle = '#101214';
        x.fillRect(0, 0, w, h);
        x.strokeStyle = x.fillStyle = '#c9c6ba';
        x.lineWidth = 5;
        x.strokeRect(6, 6, w - 12, h - 12);
        x.textAlign = 'center';
        x.font = '600 72px "Barlow Condensed", "Arial Narrow", sans-serif';
        x.fillText('KMT 017', w / 2, 73);
        x.fillStyle = 'rgba(90,70,46,.45)';
        x.fillRect(0, h * 0.6, w, h);
    });
const shade = () =>
    canvasTexture(128, 128, (x, w) => {
        const g = x.createRadialGradient(w / 2, w / 2, w * 0.18, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(0,0,0,.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.clearRect(0, 0, w, w);
        x.fillStyle = g;
        x.fillRect(0, 0, w, w);
    });

/** `glow` multiplica las luces cuando hay resplandor. */
export function buildCar(props: Props, glow: boolean): { car: Group; wheels: Mesh[]; radius: number } {
    const car = new Group();
    const skin = props.mat('auto-chapa', 'afuera', { map: paint(), roughness: 0.34, metalness: 0.15 });
    const dark = props.mat('auto-goma', 'afuera', { color: 0x08090a, roughness: 0.85 });
    const chrome = props.mat('auto-cromo', 'afuera', { color: 0x70777a, roughness: 0.26, metalness: 0.5 });
    const glass = props.mat('auto-vidrio', 'afuera', {
        color: 0x0b1114,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.62,
        depthWrite: false
    });
    const add = (g: BufferGeometry, m: Mesh['material']) => {
        const mesh = new Mesh(g, m);
        car.add(mesh);
        return mesh;
    };
    const p = (x: number, y: number, z: number) => new Vector3(x, y, z);

    const shell: BufferGeometry[] = [lower(), roofPanel()];
    const trim: BufferGeometry[] = [];
    const rubber: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
        const edge = (y: number) => s * (cabin(y) + 0.004);
        // Parantes: trasero ancho, central y delantero.
        shell.push(
            bar(p(edge(0.9), 0.9, -1.27), p(edge(1.36), 1.36, -0.7), 0.05, 0.13),
            bar(p(edge(0.9), 0.9, 0.0), p(edge(1.37), 1.37, -0.05), 0.03, 0.07),
            bar(p(edge(0.9), 0.9, 0.98), p(edge(1.36), 1.36, 0.32), 0.045, 0.055)
        );
        // Espejo, manijas y moldura.
        shell.push(slab(s * 0.93, 0.97, 0.72, 0.17, 0.11, 0.07, 0.03));
        for (const z of [0.14, -0.72]) trim.push(slab(s * 0.862, 0.79, z, 0.03, 0.025, 0.15, 0.01));
        trim.push(slab(s * 0.866, 0.545, 0.03, 0.014, 0.028, 1.9, 0.006));
        trim.push(bar(p(edge(0.9), 0.905, -1.25), p(edge(0.9), 0.905, 0.95), 0.018, 0.018));
        for (const z of [WHEEL.front, WHEEL.back]) {
            const x = s * (half(z) * 1.005 + 0.003);
            rubber.push(new CircleGeometry(WHEEL.arch, 26, -0.18, Math.PI + 0.36).rotateY((s * Math.PI) / 2).translate(x, WHEEL.y, z));
            shell.push(
                new TorusGeometry(WHEEL.arch, 0.02, 6, 24, Math.PI + 0.3)
                    .rotateZ(-0.15)
                    .rotateY(Math.PI / 2)
                    .translate(x, WHEEL.y, z)
            );
        }
        rubber.push(slab(s * 0.6, 0.27, -1.78, 0.24, 0.24, 0.02, 0.005));
    }
    add(merge(shell), skin);

    // Paragolpes, marcos de vidrio, escape y tapa del baúl.
    trim.push(
        slab(0, 0.46, -2.27, 1.62, 0.12, 0.13, 0.04),
        slab(0, 0.45, 2.27, 1.56, 0.12, 0.13, 0.04),
        slab(0, 0.79, -2.235, 0.62, 0.022, 0.025, 0.008),
        bar(p(-0.7, 0.956, -1.3), p(0.7, 0.956, -1.3), 0.018, 0.018),
        bar(p(-0.58, 1.352, -0.755), p(0.58, 1.352, -0.755), 0.02, 0.02),
        at(new CylinderGeometry(0.028, 0.028, 0.3, 12, 1, true).rotateX(Math.PI / 2), 0.48, 0.25, -2.12)
    );
    for (const s of [-1, 1]) trim.push(slab(s * 0.42, 0.46, -2.345, 0.055, 0.17, 0.04, 0.015));
    add(merge(trim), chrome);
    rubber.push(
        slab(0, 0.46, -2.342, 1.5, 0.035, 0.012, 0.004),
        slab(0, 0.3, 0, 1.3, 0.16, 4, 0.03),
        // Junta del baúl, y hueco donde va la patente.
        slab(0, 0.885, -2.212, 1.34, 0.012, 0.03, 0.003),
        slab(0, 0.665, -2.221, 0.62, 0.19, 0.016, 0.006),
        slab(0, 0.6, 2.222, 1.34, 0.17, 0.02, 0.008),
        // Limpiaparabrisas y antena.
        bar(p(0.5, 0.94, 1), p(0.05, 1.03, 0.89), 0.012, 0.012),
        bar(p(-0.74, 0.9, 1.1), p(-0.8, 1.66, 0.9), 0.007, 0.007)
    );
    // Adentro: asientos y quien maneja, apenas una silueta.
    rubber.push(slab(0, 0.98, -0.78, 1.2, 0.34, 0.16, 0.05), slab(0, 0.95, 0.72, 1.3, 0.14, 0.3, 0.04));
    for (const s of [-1, 1]) {
        rubber.push(slab(s * 0.34, 1, -0.02, 0.48, 0.46, 0.14, 0.05), slab(s * 0.34, 1.255, -0.02, 0.24, 0.13, 0.09, 0.035));
    }
    rubber.push(
        new SphereGeometry(0.1, 14, 10).scale(0.85, 1.15, 1).translate(-0.34, 1.235, 0.16),
        slab(-0.34, 1.0, 0.16, 0.44, 0.26, 0.2, 0.09),
        new TorusGeometry(0.17, 0.014, 6, 20).rotateX(-0.4).translate(-0.34, 1.02, 0.5)
    );
    add(merge(rubber), dark);
    add(glasshouse(), glass).renderOrder = 2;

    // Luces de atrás: posición roja, giro ámbar y marcha atrás apagados.
    const lens = (color: number, k: number) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) });
    const red: BufferGeometry[] = [];
    const deep: BufferGeometry[] = [];
    const amber: BufferGeometry[] = [];
    const white: BufferGeometry[] = [];
    const frame: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
        frame.push(slab(s * 0.545, 0.69, -2.222, 0.43, 0.2, 0.035, 0.015));
        red.push(slab(s * 0.47, 0.725, -2.24, 0.24, 0.085, 0.025, 0.01));
        deep.push(slab(s * 0.47, 0.64, -2.24, 0.24, 0.07, 0.022, 0.01));
        amber.push(slab(s * 0.675, 0.725, -2.24, 0.14, 0.085, 0.022, 0.01));
        white.push(slab(s * 0.675, 0.64, -2.24, 0.14, 0.07, 0.022, 0.01));
    }
    add(merge(frame), dark);
    add(merge(red), lens(0xff1408, glow ? 5 : 1));
    add(merge(deep), lens(0x5a0804, glow ? 1.2 : 1));
    add(merge(amber), props.mat('auto-ambar', 'afuera', { color: 0x8a3c08, roughness: 0.25 }));
    add(merge(white), props.mat('auto-blanco', 'afuera', { color: 0x8f8b82, roughness: 0.25 }));
    // La patente, con su lucecita.
    add(
        new PlaneGeometry(0.42, 0.155).rotateY(Math.PI).translate(0, 0.665, -2.232),
        new MeshBasicMaterial({ map: plate(), color: 0x8a8478 })
    );
    add(merge([-1, 1].map((s) => new CircleGeometry(0.085, 20).translate(s * 0.56, 0.6, 2.236))), lens(0xffe6bc, glow ? 7 : 1.2));
    const ground = add(
        new PlaneGeometry(2.5, 5.3).rotateX(-Math.PI / 2).translate(0, 0.025, 0),
        new MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false, toneMapped: false })
    );
    ground.renderOrder = 1;

    // Ruedas con llanta de chapa y taza cromada; giran al avanzar.
    const tire = merge([
        new CylinderGeometry(WHEEL.r, WHEEL.r, 0.15, 30).rotateZ(Math.PI / 2),
        ...[-0.075, 0.075].map((x) => new TorusGeometry(WHEEL.r - 0.045, 0.045, 8, 30).rotateY(Math.PI / 2).translate(x, 0, 0))
    ]);
    const rim = merge(
        [-1, 1].flatMap((s) => [
            new CylinderGeometry(0.2, 0.2, 0.01, 24).rotateZ(Math.PI / 2).translate(s * 0.083, 0, 0),
            new SphereGeometry(0.095, 16, 8).scale(0.35, 1, 1).translate(s * 0.088, 0, 0),
            ...spread(0, 7, 7).map((i) => {
                const a = (i * Math.PI) / 4;
                return new BoxGeometry(0.012, 0.035, 0.05).rotateX(-a).translate(s * 0.09, Math.sin(a) * 0.15, Math.cos(a) * 0.15);
            })
        ])
    );
    const wheels: Mesh[] = [];
    for (const s of [-1, 1]) {
        for (const z of [WHEEL.front, WHEEL.back]) {
            const w = add(tire, dark);
            w.position.set(s * (half(z) - 0.07), WHEEL.y, z);
            w.add(new Mesh(rim, chrome));
            wheels.push(w);
        }
    }
    return { car, wheels, radius: WHEEL.r };
}
