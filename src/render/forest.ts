// Lo que deja el bosque en la cabaña: el nombre escrito en los vidrios empañados y figuras quietas del otro lado.
import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene, type Texture, type Vector3 } from 'three';
import { WINDOW, WINDOWS, type Zone } from '../world/layout.ts';
import { figureTexture, nameTexture } from './canvases.ts';

const H = WINDOW.y1 - WINDOW.y0;
/** A menos de esto de la ventana, la figura ya no está. */
const SHY = 3.4;

interface Figure {
    mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
    at: Group;
    level: number;
}

export class Forest {
    private readonly glass: MeshBasicMaterial;
    private readonly writing = new Group();
    private readonly figures: Figure[] = [];
    private readonly shape: Texture = figureTexture();
    private drawn = '';
    private letters = 0;
    private total = 1;

    constructor(scene: Scene) {
        // Brilla apenas por su cuenta: se lee sin linterna y en las tres calidades.
        this.glass = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
        const pane = new PlaneGeometry(WINDOW.half * 2 - 0.16, H - 0.16);
        const body = new PlaneGeometry(0.72, 1.8);
        for (const w of WINDOWS) {
            const at = new Group();
            at.position.set(...w.p);
            // +z local mira hacia afuera: el nombre está escrito desde ahí, y de adentro se lee al revés.
            at.rotation.y = w.axis === 'x' ? (w.side > 0 ? 0 : Math.PI) : (w.side * Math.PI) / 2;
            const text = new Mesh(pane, this.glass);
            text.position.z = 0.032;
            text.renderOrder = 3;
            at.add(text);
            this.writing.add(at);
            const mesh = new Mesh(
                body,
                new MeshBasicMaterial({
                    map: this.shape,
                    color: 0x020202,
                    fog: false,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    side: DoubleSide
                })
            );
            mesh.renderOrder = 1;
            mesh.visible = false;
            at.add(mesh);
            this.figures.push({ mesh, at, level: 0 });
        }
        this.writing.visible = false;
        scene.add(this.writing);
    }

    set(name: string, letters: number, instant: boolean) {
        const key = `${name}/${letters}`;
        if (key === this.drawn) return;
        this.drawn = key;
        this.letters = letters;
        this.total = name.length;
        this.writing.visible = letters > 0;
        this.glass.map?.dispose();
        this.glass.map = letters ? nameTexture(name, letters) : null;
        this.glass.needsUpdate = true;
        // La letra nueva entra de a poco, junto con el vidrio que se vuelve a empañar.
        this.glass.opacity = instant ? 1 : 0.25;
    }

    /** Cuántas ventanas tienen a alguien: ninguna hasta la mitad del nombre, todas al completarlo. */
    private crowd(): number {
        if (this.letters >= this.total) return WINDOWS.length;
        return this.letters * 2 >= this.total ? 1 : 0;
    }

    update(dt: number, eye: Vector3, zone: Zone) {
        if (!this.writing.visible) return;
        this.glass.opacity = Math.min(1, this.glass.opacity + dt * 0.5);
        const crowd = this.crowd();
        const inside = zone === 'cabana';
        this.figures.forEach((f, i) => {
            // Con una sola figura, cada letra la cambia de ventana.
            const here = crowd === WINDOWS.length || (crowd > 0 && i === this.letters % WINDOWS.length);
            const d = f.at.position.distanceTo(eye);
            const goal = here && zone !== 'sotano' && d > (inside ? SHY * 0.6 : SHY) ? 1 : 0;
            // Se va más rápido de lo que llega, y nunca de golpe.
            f.level += Math.max(-dt * 2.2, Math.min(dt * 0.7, goal - f.level));
            f.mesh.visible = f.level > 0.01;
            if (!f.mesh.visible) return;
            // Siempre del otro lado del vidrio.
            // De afuera se recorta contra una cortina, corrida hacia un costado; de adentro, la luna la aclara un poco.
            if (inside) f.mesh.position.set(0.08, -0.5, 2.2);
            else f.mesh.position.set(i % 2 ? -0.17 : 0.17, -0.44, -0.12);
            f.mesh.material.color.setHex(inside ? 0x24323f : 0x020202);
            f.mesh.material.opacity = f.level;
        });
    }

    dispose() {
        this.glass.map?.dispose();
        this.glass.dispose();
        this.shape.dispose();
        for (const f of this.figures) f.mesh.material.dispose();
    }
}
