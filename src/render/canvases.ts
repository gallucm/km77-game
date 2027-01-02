// Dibujos hechos en el momento: placas con la cifra sorteada, carteles, hoja suelta, huellas y manchas de luz.
import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import type { PostId } from '../rules/round.ts';
import { postName } from '../rules/round.ts';
import { SYMBOL } from '../symbols.ts';

type Draw = (x: CanvasRenderingContext2D, w: number, h: number) => void;
export function canvasTexture(w: number, h: number, draw: Draw, color = true): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    const t = new CanvasTexture(c);
    if (color) t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
function symbol(x: CanvasRenderingContext2D, id: PostId, cx: number, cy: number, size: number, color: string, width = 1.7) {
    x.save();
    x.translate(cx - size / 2, cy - size / 2);
    x.scale(size / 24, size / 24);
    x.strokeStyle = color;
    x.lineWidth = width;
    x.lineJoin = x.lineCap = 'round';
    x.stroke(new Path2D(SYMBOL[id]));
    x.restore();
}
function grime(x: CanvasRenderingContext2D, w: number, h: number, color: string, n: number, seed = 1) {
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
        const r = 2 + rnd() * rnd() * w * 0.12;
        const px = rnd() * w;
        const py = rnd() * h;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, color);
        g.addColorStop(1, 'transparent');
        x.fillStyle = g;
        x.fillRect(px - r, py - r, r * 2, r * 2);
    }
}

export function plateTexture(base: Texture, post: PostId, digit: number): CanvasTexture {
    return canvasTexture(384, 512, (x, w, h) => {
        const img = base.image as CanvasImageSource | undefined;
        if (img) x.drawImage(img, 0, 0, w, h);
        symbol(x, post, w / 2, 158, 150, '#27392f', 1.8);
        x.fillStyle = '#231d17';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.font = '600 250px "Barlow Condensed", "Arial Narrow", sans-serif';
        x.fillText(String(digit), w / 2, 350);
        x.globalCompositeOperation = 'source-atop';
        grime(x, w, h, 'rgba(92,52,24,.16)', 40, 7 + digit);
    });
}

export const signTexture = () =>
    canvasTexture(1024, 640, (x, w, h) => {
        x.fillStyle = '#1f3a2e';
        x.fillRect(0, 0, w, h);
        x.strokeStyle = '#d9d2bd';
        x.lineWidth = 12;
        x.strokeRect(26, 26, w - 52, h - 52);
        x.fillStyle = '#e2dbc6';
        x.textAlign = 'center';
        x.font = '600 290px "Barlow Condensed", "Arial Narrow", sans-serif';
        x.fillText('KM 77', w / 2, 340);
        x.font = '500 86px "Barlow Condensed", "Arial Narrow", sans-serif';
        x.fillText('PROPIEDAD FORESTAL', w / 2, 500);
        grime(x, w, h, 'rgba(96,54,26,.5)', 60, 11);
        grime(x, w, h, 'rgba(8,16,12,.5)', 70, 23);
    });

export const lockSignTexture = () =>
    canvasTexture(512, 350, (x, w, h) => {
        x.fillStyle = '#c9a94a';
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#1c1812';
        x.fillRect(0, 0, w, 96);
        x.textAlign = 'center';
        x.fillStyle = '#e2cd86';
        x.font = '600 62px "Barlow Condensed", "Arial Narrow", sans-serif';
        x.fillText('LIBERACIÓN MANUAL', w / 2, 70);
        x.fillStyle = '#1c1812';
        x.fillText('SI NO HAY LUZ,', w / 2, 192);
        x.fillText('A PULSO', w / 2, 274);
        grime(x, w, h, 'rgba(80,40,18,.45)', 46, 5);
    });

export const noteTexture = (mixed: readonly PostId[]) =>
    canvasTexture(384, 512, (x, w, h) => {
        x.fillStyle = '#d8c9a2';
        x.fillRect(0, 0, w, h);
        grime(x, w, h, 'rgba(110,78,40,.28)', 50, 3);
        mixed.forEach((id, i) => {
            symbol(x, id, 88, 86 + i * 112, 74, '#2c2a38', 1.7);
            x.fillStyle = '#2c2a38';
            x.font = '60px "Covered By Your Grace", cursive';
            x.fillText(postName(id), 150, 106 + i * 112);
        });
    });

/** Medidas del dibujo del panel, en píxeles: las usa también la malla de las teclas. */
export const PANEL_ART = {
    w: 384,
    h: 512,
    screen: [70, 146, 244, 74] as const,
    keys: Array.from({ length: 12 }, (_, i) => [84 + (i % 3) * 76, 244 + Math.floor(i / 3) * 62, 64, 50] as const)
};
export const panelTexture = () =>
    canvasTexture(PANEL_ART.w, PANEL_ART.h, (x, w, h) => {
        x.fillStyle = '#3c4243';
        x.fillRect(0, 0, w, h);
        grime(x, w, h, 'rgba(96,50,22,.4)', 46, 17);
        x.fillStyle = '#b9ae8f';
        x.fillRect(36, 26, w - 72, 96);
        x.fillStyle = '#231d17';
        x.textAlign = 'center';
        x.font = '500 27px "Barlow Condensed", "Arial Narrow", sans-serif';
        ['La clave son los números de', 'las cuatro postas, en el', 'orden de la ronda.'].forEach((t, i) =>
            x.fillText(t, w / 2, 56 + i * 28)
        );
        const [sx, sy, sw, sh] = PANEL_ART.screen;
        x.fillStyle = '#0a0e0c';
        x.fillRect(sx, sy, sw, sh);
        // Cuatro lugares apagados, apenas visibles.
        x.fillStyle = '#1c2a22';
        x.font = '600 62px "Barlow Condensed", "Arial Narrow", sans-serif';
        for (let i = 0; i < 4; i++) x.fillText('8', sx + sw * ((i + 0.5) / 4), sy + 59);
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '‹'].forEach((t, i) => {
            const [px, py, kw, kh] = PANEL_ART.keys[i]!;
            // La tecla se pinta un poco más grande, así los cantos no muestran la chapa.
            x.fillStyle = '#1f2423';
            x.fillRect(px - 2, py - 2, kw + 4, kh + 4);
            x.fillStyle = '#c9c3b2';
            x.font = '600 36px "Barlow Condensed", "Arial Narrow", sans-serif';
            x.fillText(t, px + kw / 2, py + 38);
        });
        grime(x, w, h, 'rgba(20,14,8,.25)', 30, 61);
    });

/** Pintura gris gastada, con el óxido que asoma en manchas de borde irregular y chorrea. */
export const rustTexture = () =>
    canvasTexture(512, 512, (x, w, h) => {
        // Ruido que se repite sin costura.
        const grid = (n: number, seed: number) => {
            let s = seed;
            return Float32Array.from({ length: n * n }, () => (s = (s * 16807) % 2147483647) / 2147483647);
        };
        const layers = [6, 15, 34, 70, 140].map((n, i) => ({ n, g: grid(n, 77 + i * 131) }));
        const sample = (n: number, g: Float32Array, u: number, v: number) => {
            const fx = u * n;
            const fy = v * n;
            const [i, j] = [Math.floor(fx), Math.floor(fy)];
            const smooth = (t: number) => t * t * (3 - 2 * t);
            const [a, b] = [smooth(fx - i), smooth(fy - j)];
            const [i1, j1] = [(i + 1) % n, (j + 1) % n];
            const top = g[j * n + i]! * (1 - a) + g[j * n + i1]! * a;
            const low = g[j1 * n + i]! * (1 - a) + g[j1 * n + i1]! * a;
            return top * (1 - b) + low * b;
        };
        const img = x.createImageData(w, h);
        const mix = (a: number, b: number, t: number) => a + (b - a) * t;
        for (let y = 0; y < h; y++) {
            for (let c = 0; c < w; c++) {
                const [u, v] = [c / w, y / h];
                const l = layers.map(({ n, g }) => sample(n, g, u, v));
                const big = l[0]! * 0.34 + l[1]! * 0.3 + l[2]! * 0.2 + l[3]! * 0.16;
                const rust = Math.max(0, Math.min(1, (big - 0.53) / 0.07));
                const rim = Math.max(0, 1 - Math.abs(big - 0.54) / 0.016);
                const grain = (l[4]! - 0.5) * 0.3 + (l[3]! - 0.5) * 0.22;
                // Pintura, óxido claro y óxido viejo.
                const deep = Math.max(0, Math.min(1, (l[2]! * 0.6 + l[1]! * 0.4 - 0.42) * 4));
                const paint = [70, 78, 78];
                const red = [mix(84, 50, deep), mix(54, 34, deep), mix(38, 27, deep)];
                const at = (y * w + c) * 4;
                for (let k = 0; k < 3; k++) img.data[at + k] = mix(paint[k]!, red[k]!, rust) * (1 + grain) * (1 - rim * 0.45);
                img.data[at + 3] = 255;
            }
        }
        x.putImageData(img, 0, 0);
        for (let i = 0; i < 70; i++) {
            const px = (i * 97) % w;
            const top = (i * 53) % h;
            const g = x.createLinearGradient(0, top, 0, top + 110);
            g.addColorStop(0, 'rgba(84,42,20,.3)');
            g.addColorStop(1, 'rgba(84,42,20,0)');
            x.fillStyle = g;
            x.fillRect(px, top, 1 + (i % 3), 110);
        }
    });

/** Suela de bota, o pie descalzo para las huellas ajenas. */
export const printTexture = (bare: boolean) =>
    canvasTexture(
        64,
        128,
        (x, w, h) => {
            x.fillStyle = '#000';
            x.fillRect(0, 0, w, h);
            x.filter = 'blur(1.5px)';
            x.fillStyle = '#fff';
            const oval = (cx: number, cy: number, rx: number, ry: number) => {
                x.beginPath();
                x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                x.fill();
            };
            if (bare) {
                oval(33, 100, 13, 17);
                oval(38, 72, 9, 24);
                oval(33, 46, 17, 15);
                [
                    [18, 22, 7, 9],
                    [30, 17, 4.6, 6.5],
                    [39, 19, 4.2, 6],
                    [46, 24, 3.8, 5.4],
                    [52, 31, 3.4, 4.8]
                ].forEach(([a, b, c, d]) => oval(a!, b!, c!, d!));
            } else {
                oval(32, 40, 19, 32);
                oval(32, 102, 15, 18);
                x.fillRect(20, 60, 24, 26);
                x.filter = 'none';
                x.fillStyle = 'rgba(0,0,0,.55)';
                for (let y = 14; y < 72; y += 9) x.fillRect(12, y, 40, 3);
                for (let y = 92; y < 118; y += 8) x.fillRect(16, y, 32, 3);
            }
        },
        false
    );

export const glowTexture = () =>
    canvasTexture(128, 128, (x, w) => {
        const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.12, 'rgba(255,255,255,.55)');
        g.addColorStop(0.4, 'rgba(255,255,255,.14)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, w, w);
    });

/** Jirones de bruma. */
export const mistTexture = () =>
    canvasTexture(256, 128, (x, w, h) => {
        let s = 77;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 46; i++) {
            const px = w * (0.15 + rnd() * 0.7);
            const py = h * (0.3 + rnd() * 0.4);
            const r = 14 + rnd() * 34;
            const g = x.createRadialGradient(px, py, 0, px, py, r);
            g.addColorStop(0, 'rgba(255,255,255,.13)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.fillRect(0, 0, w, h);
        }
    });

/** Dibujo del haz: anillos irregulares del reflector. */
export const beamTexture = () =>
    canvasTexture(256, 256, (x, w) => {
        x.fillStyle = '#000';
        x.fillRect(0, 0, w, w);
        const c = w / 2;
        const g = x.createRadialGradient(c, c, 0, c, c, c);
        g.addColorStop(0, '#d6cebe');
        g.addColorStop(0.16, '#cbc2b0');
        g.addColorStop(0.32, '#a89f8f');
        g.addColorStop(0.55, '#8b8375');
        g.addColorStop(0.72, '#9a9182');
        g.addColorStop(0.84, '#3c3832');
        g.addColorStop(1, '#000');
        x.fillStyle = g;
        x.fillRect(0, 0, w, w);
        grime(x, w, w, 'rgba(0,0,0,.16)', 26, 41);
    });

/** Lienzo crudo, con la trama a la vista y alguna mancha de humedad. */
export const curtainTexture = () =>
    canvasTexture(256, 256, (x, w, h) => {
        x.fillStyle = '#9d9078';
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < w; i += 2) {
            x.fillStyle = `rgba(${i % 4 ? '60,48,32' : '235,224,200'},${0.02 + ((i * 7) % 5) * 0.006})`;
            x.fillRect(i, 0, 1, h);
            x.fillRect(0, i, w, 1);
        }
        grime(x, w, h, 'rgba(92,70,42,.22)', 30, 19);
        // Dobladillo.
        x.fillStyle = 'rgba(60,44,28,.35)';
        x.fillRect(0, h - 16, w, 2);
    });

/** Vidrio viejo: casi todo transparente, con polvo en los rincones de cada paño y chorreaduras. */
export const glassTexture = () =>
    canvasTexture(512, 512, (x, w) => {
        x.clearRect(0, 0, w, w);
        x.fillStyle = 'rgba(120,130,135,.05)';
        x.fillRect(0, 0, w, w);
        const q = w / 2;
        for (const px of [0, q]) {
            for (const py of [0, q]) {
                const g = x.createRadialGradient(px + q / 2, py + q * 0.44, q * 0.3, px + q / 2, py + q / 2, q * 0.74);
                g.addColorStop(0, 'rgba(150,140,120,0)');
                g.addColorStop(1, 'rgba(150,140,120,.3)');
                x.fillStyle = g;
                x.fillRect(px, py, q, q);
            }
        }
        grime(x, w, w, 'rgba(150,142,124,.12)', 60, 29);
        for (let i = 0; i < 22; i++) {
            const px = (i * 197) % w;
            const y0 = (i * 83) % w;
            const g = x.createLinearGradient(0, y0, 0, y0 + 90);
            g.addColorStop(0, 'rgba(160,150,130,.16)');
            g.addColorStop(1, 'rgba(160,150,130,0)');
            x.fillStyle = g;
            x.fillRect(px, y0, 1 + (i % 3), 90);
        }
    });

/** Hierro fundido: gris oscuro, con grano y algo de óxido. */
export const castIron = () =>
    canvasTexture(256, 256, (x, w, h) => {
        x.fillStyle = '#4a4b4b';
        x.fillRect(0, 0, w, h);
        let s = 43;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 5200; i++) {
            x.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(190,190,185,.09)';
            x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
        }
        grime(x, w, h, 'rgba(92,52,30,.3)', 26, 37);
    });

/** Cutí a rayas del colchón. */
export const tickingTexture = () =>
    canvasTexture(256, 256, (x, w, h) => {
        x.fillStyle = '#8f8873';
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < w; i += 32) {
            x.fillStyle = 'rgba(38,48,62,.55)';
            x.fillRect(i + 6, 0, 7, h);
            x.fillRect(i + 16, 0, 2, h);
        }
        grime(x, w, h, 'rgba(70,48,24,.3)', 34, 51);
    });
/** Frazada de lana con una guarda. */
export const blanketTexture = () =>
    canvasTexture(256, 256, (x, w, h) => {
        x.fillStyle = '#5c4038';
        x.fillRect(0, 0, w, h);
        for (const [y, t, c] of [
            [24, 26, '#8a7f68'],
            [58, 8, '#8a7f68'],
            [190, 8, '#8a7f68'],
            [206, 26, '#8a7f68']
        ] as const) {
            x.fillStyle = c;
            x.fillRect(0, y, w, t);
        }
        let s = 91;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 9000; i++) {
            x.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,240,215,.07)';
            x.fillRect(rnd() * w, rnd() * h, 1, 2 + rnd() * 3);
        }
    });

/** El nombre escrito con el dedo en un vidrio empañado. Los nombres largos van en dos renglones. */
export const nameTexture = (name: string, letters: number) =>
    canvasTexture(512, 528, (x, w, h) => {
        // Vaho: más espeso en el medio, con bordes irregulares.
        grime(x, w, h, 'rgba(150,172,184,.14)', 90, 17);
        const fog = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.62);
        fog.addColorStop(0, 'rgba(140,162,174,.15)');
        fog.addColorStop(1, 'rgba(120,142,156,.08)');
        x.fillStyle = fog;
        x.fillRect(0, 0, w, h);
        const perRow = name.length > 6 ? Math.ceil(name.length / 2) : name.length;
        const rows = name.length > 6 ? [name.slice(0, perRow), name.slice(perRow)] : [name];
        const cell = (w - 50) / Math.max(4, perRow);
        const size = Math.min(150, cell * 1.02);
        x.font = `${size}px "Rock Salt", cursive`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.lineCap = 'round';
        rows.forEach((row, r) => {
            const y = h / 2 + (r - (rows.length - 1) / 2) * 190;
            [...row].forEach((c, i) => {
                if (r * perRow + i >= letters) return;
                const px = w / 2 + (i - (row.length - 1) / 2) * cell;
                const tilt = Math.sin((r * perRow + i) * 2.7 + 1);
                x.save();
                x.translate(px, y + tilt * 9);
                x.rotate(tilt * 0.09);
                // El dedo saca el vaho y queda el trazo oscuro, con un borde de agua.
                x.strokeStyle = 'rgba(214,230,238,.85)';
                x.lineWidth = size * 0.13;
                x.strokeText(c, 0, 0);
                x.fillStyle = x.strokeStyle = '#0a1014';
                x.lineWidth = size * 0.05;
                x.strokeText(c, 0, 0);
                x.fillText(c, 0, 0);
                x.restore();
                // Gotas que corren desde la letra.
                x.fillStyle = 'rgba(10,16,20,.75)';
                x.fillRect(px + tilt * cell * 0.22, y + size * 0.35, 4, 26 + Math.abs(tilt) * 70);
            });
        });
    });

/** Alguien de pie, sin rasgos. */
export const figureTexture = () =>
    canvasTexture(256, 640, (x, w) => {
        x.filter = 'blur(5px)';
        x.fillStyle = '#fff';
        x.beginPath();
        x.ellipse(w / 2, 92, 42, 56, 0, 0, Math.PI * 2);
        x.fill();
        x.fillRect(w / 2 - 19, 130, 38, 50);
        x.beginPath();
        x.moveTo(w / 2 - 20, 160);
        x.bezierCurveTo(w / 2 - 70, 180, 30, 184, 26, 260);
        x.lineTo(34, 640);
        x.lineTo(w - 34, 640);
        x.lineTo(w - 26, 260);
        x.bezierCurveTo(w - 30, 184, w / 2 + 70, 180, w / 2 + 20, 160);
        x.fill();
    });
