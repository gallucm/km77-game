export type Ink = 'chalk' | 'blood';

export interface Paragraph {
    ink: Ink;
    text: string;
    /** Tamaño relativo al resto de la tanda. */
    scale?: number;
}

/** Una línea ya dibujada entera: escribirla es descubrirla de izquierda a derecha. */
interface Line {
    ink: Ink;
    image: HTMLCanvasElement;
    x: number;
    y: number;
    size: number;
    /** Borde derecho de cada letra dentro de `image`; `edges[0]` es donde empieza la primera. */
    edges: number[];
    letters: string[];
    start: number;
    drips: Drip[];
}

interface Drip {
    x: number;
    y: number;
    width: number;
    length: number;
    start: number;
    seconds: number;
}

interface Dust {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
}

const fonts: Record<Ink, string> = { chalk: '"K17 Tiza"', blood: '"K17 Sangre"' };
// La letra de sangre es mucho más ancha: se achica para que las dos pesen parecido.
const inkScale: Record<Ink, number> = { chalk: 1, blood: 0.72 };
const lettersPerSecond: Record<Ink, number> = { chalk: 24, blood: 11 };
const lineSpacing = 1.22;
const paragraphGap = 0.4;
const paragraphPause = 0.35;
const eraseSeconds = 0.7;

const between = (min: number, max: number) => min + Math.random() * (max - min);

function createLayer(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const layer = document.createElement('canvas');
    layer.width = Math.max(1, Math.ceil(width));
    layer.height = Math.max(1, Math.ceil(height));
    return [layer, layer.getContext('2d')!];
}

function font(ink: Ink, size: number): string {
    return `${size * inkScale[ink]}px ${fonts[ink]}, cursive`;
}

/** Carga las dos letras; si fallan, se escribe con la cursiva del sistema. */
export async function loadInks(): Promise<void> {
    await Promise.allSettled([document.fonts.load(font('chalk', 40)), document.fonts.load(font('blood', 40))]);
}

/** Pizarra que se escribe sola. El tamaño es en píxeles reales del canvas. */
export function createChalkboard(canvas: HTMLCanvasElement, onLetter: (ink: Ink) => void) {
    const context = canvas.getContext('2d')!;
    let slate = createLayer(1, 1)[0];
    let ghost: HTMLCanvasElement | null = null;
    let erased: HTMLCanvasElement | null = null;
    let eraseTime = eraseSeconds;
    let paragraphs: Paragraph[] = [];
    let lines: Line[] = [];
    let dust: Dust[] = [];
    let time = 0;
    let writtenAt = 0;
    let settledAt = 0;
    let lettersHeard = 0;

    function drawSlate(): void {
        const { width, height } = canvas;
        const [layer, paint] = createLayer(width, height);
        paint.fillStyle = '#141b19';
        paint.fillRect(0, 0, width, height);
        const unit = Math.hypot(width, height);
        // Nubes de tiza mal borrada.
        for (let i = 0; i < 26; i += 1) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const radius = unit * between(0.08, 0.24);
            const cloud = paint.createRadialGradient(x, y, 0, x, y, radius);
            cloud.addColorStop(0, `rgb(205 215 205 / ${between(0.015, 0.045)})`);
            cloud.addColorStop(1, 'rgb(205 215 205 / 0)');
            paint.fillStyle = cloud;
            paint.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
        // Pasadas del borrador.
        paint.lineCap = 'round';
        for (let i = 0; i < 60; i += 1) {
            const x = between(-0.1, 1) * width;
            const y = Math.random() * height;
            const reach = unit * between(0.08, 0.3);
            paint.lineWidth = unit * between(0.002, 0.022);
            paint.strokeStyle = `rgb(215 222 212 / ${between(0.005, 0.02)})`;
            paint.beginPath();
            paint.moveTo(x, y);
            paint.quadraticCurveTo(x + reach / 2, y - reach * 0.22, x + reach, y + reach * between(-0.1, 0.1));
            paint.stroke();
        }
        // Rayas de quienes estuvieron antes, casi borradas.
        const mark = Math.min(width, height) * 0.07;
        paint.strokeStyle = 'rgb(220 226 216 / 0.09)';
        paint.lineWidth = mark * 0.07;
        for (let group = 0; group < 3; group += 1) {
            const left = width - mark * (6 - group * 1.7);
            const top = mark * 0.8;
            paint.beginPath();
            for (let stroke = 0; stroke < 4; stroke += 1) {
                const x = left + stroke * mark * 0.28;
                paint.moveTo(x + between(-2, 2), top);
                paint.lineTo(x + between(-3, 3), top + mark);
            }
            paint.moveTo(left - mark * 0.2, top + mark * 0.8);
            paint.lineTo(left + mark * 1.1, top + mark * 0.2);
            paint.stroke();
        }
        for (let i = 0; i < (width * height) / 900; i += 1) {
            paint.fillStyle = Math.random() < 0.5 ? 'rgb(0 0 0 / 0.16)' : 'rgb(225 230 220 / 0.05)';
            paint.fillRect(Math.random() * width, Math.random() * height, between(1, 2.5), between(1, 2.5));
        }
        slate = layer;
    }

    /** Parte los párrafos en líneas; `null` si no entran a lo alto. */
    function wrap(size: number): { paragraph: Paragraph; text: string; size: number; y: number }[] | null {
        const margin = size * 0.9;
        const available = canvas.width - margin * 2;
        const result: { paragraph: Paragraph; text: string; size: number; y: number }[] = [];
        let y = margin * 0.7;
        for (const paragraph of paragraphs) {
            const own = size * (paragraph.scale ?? 1);
            context.font = font(paragraph.ink, own);
            const push = (text: string) => {
                result.push({ paragraph, text, size: own, y });
                y += own * lineSpacing;
            };
            let line = '';
            for (const word of paragraph.text.split(' ')) {
                const longer = line ? `${line} ${word}` : word;
                if (line && context.measureText(longer).width > available) {
                    push(line);
                    line = word;
                } else line = longer;
                if (context.measureText(line).width > available) return null;
            }
            push(line);
            y += size * paragraphGap;
        }
        // Abajo queda aire para que la sangre chorree.
        return y + size * 0.5 <= canvas.height ? result : null;
    }

    function drawChalk(paint: CanvasRenderingContext2D, width: number, height: number, size: number): void {
        // El grano de la pizarra se come el trazo.
        paint.globalCompositeOperation = 'destination-out';
        const grain = Math.max(1, size / 34);
        for (let i = 0; i < (width * height) / (grain * grain * 5); i += 1) {
            paint.fillStyle = `rgb(0 0 0 / ${between(0.15, 0.75)})`;
            paint.fillRect(Math.random() * width, Math.random() * height, grain * between(0.5, 1.6), grain);
        }
        paint.globalCompositeOperation = 'source-over';
    }

    /** Zonas donde la sangre quedó más espesa o más seca, solo dentro del trazo. */
    function drawClots(paint: CanvasRenderingContext2D, width: number, height: number, size: number): void {
        paint.globalCompositeOperation = 'source-atop';
        for (let i = 0; i < (width / size) * 9; i += 1) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const radius = size * between(0.08, 0.32);
            const clot = paint.createRadialGradient(x, y, 0, x, y, radius);
            const tone = Math.random() < 0.75 ? '60 0 4' : '235 60 48';
            clot.addColorStop(0, `rgb(${tone} / 0.55)`);
            clot.addColorStop(1, `rgb(${tone} / 0)`);
            paint.fillStyle = clot;
            paint.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
        paint.globalCompositeOperation = 'source-over';
    }

    /** Salpicaduras. Van después de buscar las gotas, para que ninguna chorree desde un punto suelto. */
    function drawSpatter(paint: CanvasRenderingContext2D, line: Line): void {
        const { size, edges } = line;
        paint.fillStyle = '#a80e13';
        for (let i = 0; i < 14; i += 1) {
            const x = edges[0] + Math.random() ** 2 * (edges.at(-1)! - edges[0]);
            paint.beginPath();
            paint.arc(x, size * between(0.5, 1.7), size * between(0.008, 0.035), 0, Math.PI * 2);
            paint.fill();
        }
    }

    function findDrips(paint: CanvasRenderingContext2D, line: Line, size: number): Drip[] {
        const { width, height } = line.image;
        const alpha = paint.getImageData(0, 0, width, height).data;
        const drips: Drip[] = [];
        const step = size * 1.15;
        for (let near = line.edges[0] + step / 2; near < line.edges.at(-1)!; near += step * between(0.6, 2.4)) {
            // El punto más bajo de la zona: ahí se junta la gota.
            let lowest = { x: 0, y: -1 };
            for (let x = Math.floor(near - size * 0.3); x < near + size * 0.3; x += 1) {
                for (let y = height - 1; y > lowest.y; y -= 1) {
                    if (alpha[(y * width + x) * 4 + 3] > 200) {
                        lowest = { x, y };
                        break;
                    }
                }
            }
            if (lowest.y < 0) continue;
            const reached = line.edges.findIndex((edge) => edge >= lowest.x);
            drips.push({
                x: line.x + lowest.x,
                y: line.y + lowest.y - size * 0.04,
                width: size * between(0.035, 0.095),
                length: size * between(0.15, 0.85) * (Math.random() < 0.25 ? 1.5 : 1),
                start: line.start + reached / lettersPerSecond.blood + between(0.2, 0.9),
                seconds: between(1.8, 4)
            });
        }
        return drips;
    }

    function drawLine(text: string, ink: Ink, size: number): Omit<Line, 'x' | 'y' | 'start' | 'drips'> {
        const pad = size * 0.6;
        context.font = font(ink, size);
        const measured = context.measureText(text).width;
        const [image, paint] = createLayer(measured + pad * 2, size * lineSpacing + pad * 2);
        const letters = Array.from(text);
        const edges = [pad];
        const blood = paint.createLinearGradient(0, pad, 0, pad + size);
        blood.addColorStop(0, '#d41d1d');
        blood.addColorStop(1, '#a00c11');
        paint.font = font(ink, size);
        paint.lineJoin = 'round';
        paint.fillStyle = paint.strokeStyle = ink === 'blood' ? blood : '#f1f1e6';
        let written = '';
        for (const letter of letters) {
            const left = pad + paint.measureText(written).width;
            written += letter;
            edges.push(pad + paint.measureText(written).width);
            paint.save();
            paint.translate(left, pad + size * 0.85 + size * between(-0.02, 0.02));
            paint.rotate(between(-0.03, 0.03));
            paint.lineWidth = size * (ink === 'blood' ? between(0.03, 0.07) : 0.012);
            paint.strokeText(letter, 0, 0);
            paint.fillText(letter, 0, 0);
            paint.restore();
        }
        if (ink === 'chalk') drawChalk(paint, image.width, image.height, size);
        else drawClots(paint, image.width, image.height, size);
        return { ink, image, size, edges, letters };
    }

    function layout(): void {
        lines = [];
        const { width, height } = canvas;
        // En pantallas altas y angostas la letra crece aunque parta más líneas.
        let size = Math.min(height / 7, Math.max(width / 13, Math.min(width / 9.5, height / 12)));
        let fitted = wrap(size);
        while (!fitted && size > 8) {
            size *= 0.96;
            fitted = wrap(size);
        }
        let start = 0;
        let previous: Paragraph | undefined;
        for (const { paragraph, text, size: own, y } of fitted ?? []) {
            if (previous && previous !== paragraph) start += paragraphPause * (paragraph.ink === 'blood' ? 2.5 : 1);
            previous = paragraph;
            const pad = own * 0.6;
            const line: Line = {
                ...drawLine(text, paragraph.ink, own),
                x: size * 0.9 - pad,
                y: y - pad,
                start,
                drips: []
            };
            if (line.ink === 'blood') {
                const paint = line.image.getContext('2d')!;
                line.drips = findDrips(paint, line, own);
                drawSpatter(paint, line);
            }
            start += line.letters.length / lettersPerSecond[line.ink];
            lines.push(line);
        }
        writtenAt = start;
        settledAt = Math.max(start, ...lines.flatMap((line) => line.drips.map((drip) => drip.start + drip.seconds)));
    }

    function drawDrip(drip: Drip): void {
        const progress = Math.min(1, (time - drip.start) / drip.seconds);
        if (progress <= 0) return;
        const length = drip.length * (1 - (1 - progress) ** 2);
        context.strokeStyle = context.fillStyle = '#9c0c11';
        context.lineCap = 'round';
        context.lineWidth = drip.width;
        context.beginPath();
        context.moveTo(drip.x, drip.y);
        context.lineTo(drip.x, drip.y + length);
        context.stroke();
        context.beginPath();
        context.ellipse(drip.x, drip.y + length, drip.width * 0.85, drip.width * 1.25, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgb(255 170 160 / 0.45)';
        context.fillRect(drip.x - drip.width * 0.35, drip.y + length - drip.width * 0.5, drip.width * 0.25, drip.width);
    }

    function drawDust(seconds: number): void {
        dust = dust.filter((speck) => speck.life > 0);
        for (const speck of dust) {
            speck.life -= seconds;
            speck.x += speck.vx * seconds;
            speck.y += speck.vy * seconds;
            speck.vy += canvas.height * 0.25 * seconds;
            context.fillStyle = `rgb(240 240 228 / ${Math.max(0, speck.life) * 0.7})`;
            const grain = canvas.height / 450;
            context.fillRect(speck.x, speck.y, grain, grain);
        }
    }

    function draw(seconds = 0): void {
        const { width, height } = canvas;
        context.drawImage(slate, 0, 0);
        const wiped = width * 1.1 * Math.min(1, eraseTime / eraseSeconds);
        if (ghost) {
            context.save();
            context.beginPath();
            context.rect(0, 0, wiped, height);
            context.clip();
            context.globalAlpha = 0.1;
            context.drawImage(ghost, 0, 0, width, height);
            context.restore();
        }
        if (erased && eraseTime < eraseSeconds) {
            context.save();
            context.beginPath();
            context.moveTo(wiped, 0);
            context.lineTo(width, 0);
            context.lineTo(width, height);
            context.lineTo(wiped - width * 0.1, height);
            context.clip();
            context.drawImage(erased, 0, 0);
            context.restore();
            return;
        }
        drawLines(seconds);
        for (const line of lines) line.drips.forEach(drawDrip);
        drawDust(seconds);
    }

    function drawLines(seconds: number): void {
        for (const line of lines) {
            const written = (time - line.start) * lettersPerSecond[line.ink];
            if (written <= 0) return;
            if (written >= line.letters.length) {
                context.drawImage(line.image, line.x, line.y);
                continue;
            }
            const index = Math.floor(written);
            const front = line.edges[index] + (line.edges[index + 1] - line.edges[index]) * (written - index);
            const slant = line.size * 0.12;
            context.save();
            context.beginPath();
            context.moveTo(line.x, line.y);
            context.lineTo(line.x + front + slant, line.y);
            context.lineTo(line.x + front - slant, line.y + line.image.height);
            context.lineTo(line.x, line.y + line.image.height);
            context.clip();
            context.drawImage(line.image, line.x, line.y);
            context.restore();
            if (line.ink === 'chalk' && seconds > 0 && line.letters[index] !== ' ') {
                const tip = line.y + line.size * (1.05 + 0.3 * Math.sin(written * 5));
                dust.push({
                    x: line.x + front,
                    y: tip,
                    vx: between(-0.4, 0.7) * line.size,
                    vy: between(-0.3, 0.3) * line.size,
                    life: between(0.3, 0.9)
                });
            }
        }
    }

    /** Avisa cada letra nueva una vez, aunque un cuadro lento traiga varias. */
    function hearLetters(): void {
        let count = 0;
        let last: { letter: string; ink: Ink } | null = null;
        for (const line of lines) {
            const begun = Math.ceil((time - line.start) * lettersPerSecond[line.ink]);
            const written = Math.min(line.letters.length, Math.max(0, begun));
            count += written;
            if (written > 0) last = { letter: line.letters[written - 1], ink: line.ink };
        }
        if (count > lettersHeard && last && last.letter !== ' ') onLetter(last.ink);
        lettersHeard = count;
    }

    return {
        /** Borra lo que haya y empieza a escribir otra tanda. */
        write(next: Paragraph[]) {
            if (paragraphs.length > 0) {
                const [board] = createLayer(canvas.width, canvas.height);
                const [ink, paint] = createLayer(canvas.width, canvas.height);
                board.getContext('2d')!.drawImage(canvas, 0, 0);
                for (const line of lines) paint.drawImage(line.image, line.x, line.y);
                erased = board;
                eraseTime = 0;
                // Reducido y vuelto a estirar queda como tiza corrida.
                const [smear, smudge] = createLayer(canvas.width / 40, canvas.height / 14);
                smudge.drawImage(ink, 0, 0, smear.width, smear.height);
                ghost = smear;
            }
            paragraphs = next;
            time = 0;
            lettersHeard = 0;
            dust = [];
            layout();
        },
        /** Muestra la tanda entera; con `settle`, también la sangre ya escurrida. */
        finish(settle: boolean) {
            eraseTime = eraseSeconds;
            time = Math.max(time, settle ? settledAt : writtenAt);
            draw();
        },
        isWritten: () => time >= writtenAt,
        /** Limpia la pizarra para una intro nueva. */
        reset() {
            paragraphs = [];
            lines = [];
            dust = [];
            ghost = erased = null;
            eraseTime = eraseSeconds;
        },
        resize(width: number, height: number) {
            canvas.width = width;
            canvas.height = height;
            erased = null;
            eraseTime = eraseSeconds;
            const written = time >= writtenAt;
            drawSlate();
            layout();
            // Otro tamaño parte las líneas distinto: lo que ya estaba escrito sigue escrito.
            if (written) time = Math.max(time, writtenAt);
            draw();
        },
        /** Avanza y dibuja. false: ya no queda nada por moverse. */
        advance(seconds: number): boolean {
            if (eraseTime < eraseSeconds) eraseTime += seconds;
            else {
                time += seconds;
                hearLetters();
            }
            draw(seconds);
            return time < settledAt || dust.length > 0;
        }
    };
}
