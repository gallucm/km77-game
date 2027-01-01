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

export const panelTexture = () =>
    canvasTexture(384, 512, (x, w, h) => {
        x.fillStyle = '#3c4243';
        x.fillRect(0, 0, w, h);
        grime(x, w, h, 'rgba(96,50,22,.5)', 46, 17);
        x.fillStyle = '#cabf9f';
        x.fillRect(36, 26, w - 72, 96);
        x.fillStyle = '#231d17';
        x.textAlign = 'center';
        x.font = '500 27px "Barlow Condensed", "Arial Narrow", sans-serif';
        ['La clave son los números de', 'las cuatro postas, en el', 'orden de la ronda.'].forEach((t, i) =>
            x.fillText(t, w / 2, 56 + i * 28)
        );
        x.fillStyle = '#0d1211';
        x.fillRect(70, 146, w - 140, 74);
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', ''].forEach((t, i) => {
            const px = 84 + (i % 3) * 76;
            const py = 244 + Math.floor(i / 3) * 62;
            x.fillStyle = '#1f2423';
            x.fillRect(px, py, 64, 50);
            x.fillStyle = '#c9c3b2';
            x.font = '600 36px "Barlow Condensed", "Arial Narrow", sans-serif';
            x.fillText(t, px + 32, py + 38);
        });
    });

/** Óxido y pintura gastada para el portón. */
export const rustTexture = () =>
    canvasTexture(512, 512, (x, w, h) => {
        x.fillStyle = '#4b5254';
        x.fillRect(0, 0, w, h);
        for (let s = 1; s < 5; s++) {
            grime(x, w, h, 'rgba(104,54,26,.6)', 70, s * 31);
            grime(x, w, h, 'rgba(52,28,16,.55)', 50, s * 57);
            grime(x, w, h, 'rgba(120,128,128,.35)', 40, s * 91);
        }
        x.globalAlpha = 0.35;
        for (let i = 0; i < 90; i++) {
            const px = (i * 97) % w;
            const g = x.createLinearGradient(0, (i * 53) % h, 0, ((i * 53) % h) + 130);
            g.addColorStop(0, 'rgba(98,46,20,.9)');
            g.addColorStop(1, 'rgba(98,46,20,0)');
            x.fillStyle = g;
            x.fillRect(px, (i * 53) % h, 2 + (i % 5), 130);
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
