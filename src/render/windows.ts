// Vidrios y cortinas de las ventanas. El marco, la hoja y los travesaños son parte de la malla fija (layout.ts).
import {
    BackSide,
    Color,
    CylinderGeometry,
    DoubleSide,
    FrontSide,
    Group,
    Mesh,
    PlaneGeometry,
    SphereGeometry,
    type BufferGeometry
} from 'three';
import { WINDOW, WINDOWS } from '../world/layout.ts';
import { curtainTexture, glassTexture } from './canvases.ts';
import { merge, type Props } from './props.ts';

const H = WINDOW.y1 - WINDOW.y0;

/** Paño fruncido arriba y corrido hacia un costado. `s` es el lado. */
function cloth(s: 1 | -1): BufferGeometry {
    const [nx, ny] = [42, 12];
    const g = new PlaneGeometry(1, 1, nx, ny);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
        const t = pos.getX(i) + 0.5;
        const v = 0.5 - pos.getY(i);
        // Borde de adentro: cerca del centro arriba, abierto abajo.
        const inner = 0.15 + 0.17 * Math.pow(v, 0.8) + 0.012 * Math.sin(v * 9);
        const outer = WINDOW.half + 0.05 + 0.015 * v;
        const x = s > 0 ? inner + (outer - inner) * t : -outer + (outer - inner) * t;
        const k = s > 0 ? t : 1 - t;
        const wave = k * 26 + Math.sin(k * 9 + 1.3) * 1.5 + Math.sin(v * 2.6 + k * 4) * 0.45;
        const fold = Math.sin(wave) * (0.009 + 0.013 * v) * (0.65 + 0.35 * Math.sin(k * 15 + 2)) + Math.sin(k * 11 + 1) * 0.008;
        pos.setXYZ(i, x, H / 2 + 0.11 - v * (H + 0.1), fold);
        uv.setXY(i, k * 0.9 + (s > 0 ? 0 : 0.37), 1 - v);
    }
    g.computeVertexNormals();
    return g;
}

export function windows(props: Props, post: boolean): Group {
    const out = new Group();
    const map = curtainTexture();
    // De afuera la tela se ve a trasluz; de adentro, iluminada por el farol.
    const glow = new Color(0xffb265).multiplyScalar(post ? 0.42 : 0.5);
    const back = props.mat('cortina-trasluz', 'cabana', {
        map,
        emissive: glow,
        emissiveMap: map,
        lit: true,
        roughness: 1,
        side: FrontSide
    });
    const front = props.mat('cortina', 'cabana', { map, roughness: 1, side: BackSide });
    const glass = props.mat('vidrio', 'afuera', {
        map: glassTexture(),
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        roughness: 0.12
    });
    const pane = new PlaneGeometry(WINDOW.half * 2 - 0.16, H - 0.16);
    const drape = merge([cloth(1), cloth(-1)]);
    const rod = merge([
        new CylinderGeometry(0.009, 0.009, WINDOW.half * 2 + 0.3, 8).rotateZ(Math.PI / 2),
        ...[-1, 1].map((s) => new SphereGeometry(0.02, 8, 6).translate(s * (WINDOW.half + 0.15), 0, 0))
    ]);
    for (const w of WINDOWS) {
        const g = new Group();
        g.position.set(...w.p);
        // +z local mira hacia afuera.
        g.rotation.y = w.axis === 'x' ? (w.side > 0 ? 0 : Math.PI) : (w.side * Math.PI) / 2;
        const sheet = new Mesh(pane, glass);
        sheet.position.z = 0.025;
        sheet.renderOrder = 2;
        for (const m of [back, front]) {
            const c = new Mesh(drape, m);
            c.position.z = -0.185;
            c.castShadow = m === back;
            c.receiveShadow = true;
            g.add(c);
        }
        const bar = new Mesh(rod, props.iron('cabana'));
        bar.position.set(0, H / 2 + 0.115, -0.185);
        bar.castShadow = true;
        g.add(sheet, bar);
        out.add(g);
    }
    return out;
}
