// Síntesis del combustible pasando del bidón al tanque. Sin Web Audio: devuelve las muestras.

const TAU = 2 * Math.PI;

interface Bubble {
    start: number;
    seconds: number;
    from: number;
    /** Cuánto sube el tono mientras suena: 1 es el doble al final. */
    sweep: number;
    decay: number;
    volume: number;
}

/** Senoide que sube de tono y se apaga: así suena una burbuja. */
function addBubble(samples: Float32Array, rate: number, bubble: Bubble): void {
    const { start, seconds, from, sweep, decay, volume } = bubble;
    const first = Math.round(start * rate);
    const length = Math.min(Math.round(seconds * rate), samples.length - first);
    let phase = 0;
    for (let i = 0; i < length; i += 1) {
        const t = i / rate;
        phase += (TAU * from * (1 + (sweep * t) / seconds)) / rate;
        const envelope = Math.min(1, t / 0.006) * Math.exp(-decay * t) * Math.min(1, (length - i) / (0.008 * rate));
        samples[first + i] += (Math.sin(phase) + 0.25 * Math.sin(2 * phase)) * envelope * volume;
    }
}

/** Chorro: ruido con una resonancia que sube a medida que el tanque se llena. */
function addStream(samples: Float32Array, rate: number): void {
    let low = 0;
    let band = 0;
    let swell = 1;
    let target = 1;
    for (let i = 0; i < samples.length; i += 1) {
        // El caudal cambia cada 45 ms: parejo sonaría a viento.
        if (i % Math.round(0.045 * rate) === 0) target = 0.35 + Math.random() * 1.3;
        swell += (target - swell) * 0.004;
        const fill = i / samples.length;
        const tuning = 2 * Math.sin((Math.PI * (380 + 620 * fill)) / rate);
        low += tuning * band;
        const high = Math.random() * 2 - 1 - low - 0.22 * band;
        band += tuning * high;
        samples[i] += band * swell * 0.035;
    }
}

/** Gorgoteo del bidón, burbujeo y chorro durante `seconds`, normalizado a ±1. */
export function pourSamples(rate: number, seconds: number): Float32Array<ArrayBuffer> {
    const samples = new Float32Array(Math.round(seconds * rate));

    // «Glu glu»: el aire entra al bidón a golpes, con compás irregular y cada vez más agudo.
    for (let start = 0.04; start < seconds - 0.15; start += 0.15 + Math.random() * 0.13) {
        const pitch = (170 + Math.random() * 90) * (1 + (0.6 * start) / seconds);
        const volume = 0.65 + Math.random() * 0.35;
        addBubble(samples, rate, { start, seconds: 0.13, from: pitch, sweep: 1.3, decay: 24, volume });
        // Segunda burbuja pegada a la primera, más corta.
        addBubble(samples, rate, {
            start: start + 0.05 + Math.random() * 0.03,
            seconds: 0.08,
            from: pitch * 1.6,
            sweep: 0.9,
            decay: 40,
            volume: volume * 0.5
        });
    }

    // Burbujas chicas donde el chorro golpea el líquido.
    for (let start = 0; start < seconds - 0.05; start += 0.004 + Math.random() * 0.018) {
        addBubble(samples, rate, {
            start,
            seconds: 0.02 + Math.random() * 0.03,
            from: (450 + Math.random() ** 2 * 1500) * (1 + (0.35 * start) / seconds),
            sweep: 0.3 + Math.random() * 0.6,
            decay: 90 + Math.random() * 110,
            volume: 0.05 + Math.random() ** 2 * 0.22
        });
    }

    addStream(samples, rate);

    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    for (let i = 0; i < samples.length; i += 1) {
        const edge = Math.min(1, i / (0.03 * rate), (samples.length - 1 - i) / (0.12 * rate));
        samples[i] *= edge / peak;
    }
    return samples;
}
