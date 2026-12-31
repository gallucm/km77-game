// Síntesis del fusible entrando en el portafusible. Sin Web Audio: devuelve las muestras.

const TAU = 2 * Math.PI;

/** Segundos desde el roce de los contactos hasta el golpe del tope. */
export const FUSE_HIT = 0.07;

/** Senoide que se apaga: un modo de vibración de la cerámica o del metal. */
function addRing(
    samples: Float32Array,
    rate: number,
    start: number,
    from: number,
    decay: number,
    volume: number
): void {
    const first = Math.round(start * rate);
    for (let i = 0; first + i < samples.length; i += 1) {
        const t = i / rate;
        samples[first + i] += Math.sin(TAU * from * t) * Math.exp(-decay * t) * Math.min(1, t / 0.0005) * volume;
    }
}

function addBurst(samples: Float32Array, rate: number, start: number, decay: number, volume: number): void {
    const first = Math.round(start * rate);
    for (let i = 0; first + i < samples.length; i += 1) {
        samples[first + i] += (Math.random() * 2 - 1) * Math.exp((-decay * i) / rate) * volume;
    }
}

/** Clic de las mordazas, golpe seco de la cerámica y un chasquido eléctrico leve, normalizado a ±1. */
export function fuseSamples(rate: number): Float32Array<ArrayBuffer> {
    const samples = new Float32Array(Math.round(0.34 * rate));

    // Las mordazas se abren: clic agudo y metálico.
    addBurst(samples, rate, 0, 700, 0.5);
    addRing(samples, rate, 0, 1850, 60, 0.3);
    addRing(samples, rate, 0, 3150, 80, 0.2);

    // Tope: cuerpo grave, cerámica y resorte de los contactos.
    addBurst(samples, rate, FUSE_HIT, 260, 0.9);
    addRing(samples, rate, FUSE_HIT, 145, 38, 1);
    addRing(samples, rate, FUSE_HIT, 1120, 75, 0.45);
    addRing(samples, rate, FUSE_HIT, 2470, 95, 0.35);
    addRing(samples, rate, FUSE_HIT + 0.004, 4230, 28, 0.1);

    // Chisporroteo: chispas sueltas e irregulares que se van apagando.
    for (let start = FUSE_HIT + 0.035; start < 0.25; start += 0.008 + Math.random() * 0.022) {
        addBurst(samples, rate, start, 1400, 0.35 * (1 - (start - FUSE_HIT) / 0.2));
    }

    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    for (let i = 0; i < samples.length; i += 1) {
        samples[i] *= Math.min(1, (samples.length - 1 - i) / (0.03 * rate)) / peak;
    }
    return samples;
}
