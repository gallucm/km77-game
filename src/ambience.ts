import { FUSE_HIT, fuseSamples } from './fuse-sound';
import { CAMERA_HEIGHT, FUSE_SECONDS, REFUEL, generatorPosition, isInCabin, isIndoors } from './levels';
import { pourSamples } from './pour-sound';

interface ListenerPose {
    x: number;
    y: number;
    z: number;
    yaw: number;
}

// Motor monocilíndrico chico: una explosión por pulso.
const ENGINE = { seconds: 4, pulsesPerSecond: 29, level: 0.4 };
// Metros desde el generador: fuera del cobertizo suena pleno hasta `full` y se apaga en `silent`.
const ENGINE_REACH = { full: 4, silent: 7.5 };

/** Bucle de explosiones con fuerza y compás apenas irregulares; las colas dan la vuelta. */
function engineBuffer(context: BaseAudioContext): AudioBuffer {
    const rate = context.sampleRate;
    const length = ENGINE.seconds * rate;
    const buffer = context.createBuffer(1, length, rate);
    const samples = buffer.getChannelData(0);
    const pulses = ENGINE.seconds * ENGINE.pulsesPerSecond;
    for (let pulse = 0; pulse < pulses; pulse += 1) {
        const start = Math.round(((pulse + (Math.random() - 0.5) * 0.08) * length) / pulses);
        const strength = 0.8 + Math.random() * 0.35;
        for (let i = 0; i < 0.06 * rate; i += 1) {
            const t = i / rate;
            // Los modos de 230 y 640 Hz y el chasquido se oyen en parlantes chicos.
            const value =
                0.7 * Math.sin(2 * Math.PI * 95 * t) * Math.exp(-55 * t) +
                0.5 * Math.sin(2 * Math.PI * 230 * t) * Math.exp(-80 * t) +
                0.3 * Math.sin(2 * Math.PI * 640 * t) * Math.exp(-140 * t) +
                0.7 * (Math.random() * 2 - 1) * Math.exp(-110 * t);
            samples[(start + i + length) % length] += value * strength * Math.min(1, t / 0.001);
        }
    }
    let peak = 0;
    for (let i = 0; i < length; i += 1) {
        samples[i] += (Math.random() - 0.5) * 0.08;
        peak = Math.max(peak, Math.abs(samples[i]));
    }
    for (let i = 0; i < length; i += 1) samples[i] /= peak;
    return buffer;
}

export function createAmbience() {
    const context = new AudioContext();
    const length = 3 * context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let wind = 0;
    for (let i = 0; i < length; i += 1) {
        wind = wind * 0.99 + (Math.random() - 0.5) * 0.02;
        samples[i] = wind * Math.min(1, i / 600, (length - i - 1) / 600);
    }

    // Ruido de amplitud completa para transitorios audibles tras el filtro.
    const effectsBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const effectsSamples = effectsBuffer.getChannelData(0);
    for (let i = 0; i < effectsSamples.length; i += 1) {
        effectsSamples[i] = Math.random() * 2 - 1;
    }

    const pourSeconds = REFUEL.pourEnd - REFUEL.pourStart;
    const pourSound = context.createBuffer(1, Math.round(pourSeconds * context.sampleRate), context.sampleRate);
    pourSound.copyToChannel(pourSamples(context.sampleRate, pourSeconds), 0);
    let stopCurrentPour: (() => void) | undefined;

    const fuseWave = fuseSamples(context.sampleRate);
    const fuseSound = context.createBuffer(1, fuseWave.length, context.sampleRate);
    fuseSound.copyToChannel(fuseWave, 0);

    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    const windSource = context.createBufferSource();
    const windGain = context.createGain();
    windGain.gain.value = 0.45;
    windSource.buffer = buffer;
    windSource.loop = true;
    windSource.connect(windGain).connect(master);
    windSource.start();

    // Posición del oyente respecto del generador: brillo, volumen y paneo del motor.
    const engineSound = engineBuffer(context);
    const engineFilter = context.createBiquadFilter();
    const engineGain = context.createGain();
    const enginePan = context.createStereoPanner();
    engineGain.gain.value = 0;
    engineFilter.connect(engineGain).connect(enginePan).connect(master);
    let stopCurrentEngine: (() => void) | undefined;

    let lastPose: ListenerPose | undefined;
    let stepDistance = 0;
    let indoors = false;

    function noise(
        frequency: number,
        volume: number,
        duration: number,
        output: AudioNode = master,
        delay = 0,
        soundBuffer: AudioBuffer = buffer
    ) {
        const now = context.currentTime + delay;
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        source.buffer = soundBuffer;
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter).connect(gain).connect(output);
        source.start(now, Math.random() * (soundBuffer.duration - duration), duration);
        source.onended = () => {
            source.disconnect();
            filter.disconnect();
            gain.disconnect();
        };
    }

    function door() {
        if (context.state !== 'running') return;
        noise(950, 0.9, 0.045, context.destination, 0, effectsBuffer);
        noise(190, 0.95, 0.32, context.destination, 0.055, effectsBuffer);
        noise(360, 0.7, 0.18, context.destination, 0.13, effectsBuffer);
    }

    function pickup() {
        if (context.state !== 'running') return;
        noise(430, 0.85, 0.09, context.destination, 0, effectsBuffer);
        noise(1280, 0.95, 0.08, context.destination, 0.035, effectsBuffer);
    }

    function button() {
        if (context.state !== 'running') return;
        // El panel pausa la mezcla ambiental mientras el jugador usa el formulario.
        noise(1050, 1.4, 0.055, context.destination, 0, effectsBuffer);
        noise(520, 0.8, 0.045, context.destination, 0.018, effectsBuffer);
    }

    function flashlight() {
        if (context.state !== 'running') return;
        // Clic seco del interruptor: golpe y rebote.
        noise(2300, 0.9, 0.025, context.destination, 0, effectsBuffer);
        noise(900, 0.5, 0.03, context.destination, 0.03, effectsBuffer);
    }

    /** Una letra de la intro: raspón de tiza, o dedo mojado arrastrando sangre. */
    function scrawl(ink: 'chalk' | 'blood') {
        if (context.state !== 'running') return;
        const vary = 0.75 + Math.random() * 0.5;
        if (ink === 'chalk') {
            noise(3400 * vary, 0.16 * vary, 0.05, context.destination, 0, effectsBuffer);
            noise(1100 * vary, 0.1, 0.018, context.destination, 0, effectsBuffer);
        } else {
            noise(420 * vary, 0.3 * vary, 0.13, context.destination, 0, effectsBuffer);
        }
    }

    /** Trinquete mientras gira la manivela: dura lo que el giro. */
    function ratchet() {
        if (context.state !== 'running') return;
        for (let tooth = 0; tooth < 7; tooth += 1) {
            noise(1700, 0.7, 0.03, context.destination, tooth * 0.13, effectsBuffer);
            noise(420, 0.5, 0.05, context.destination, tooth * 0.13 + 0.012, effectsBuffer);
        }
    }

    /** Golpe metálico de la traba al soltarse. */
    function latch() {
        if (context.state !== 'running') return;
        noise(1400, 1.1, 0.05, context.destination, 0, effectsBuffer);
        noise(240, 1.2, 0.22, context.destination, 0.02, effectsBuffer);
    }

    /**
     * Sigue a la animación: `seconds` es el momento de la carga, o `null` si no hay ninguna o el juego
     * está en pausa. Al reanudar retoma el líquido desde donde estaba.
     */
    function pour(seconds: number | null) {
        if (seconds === null || seconds < REFUEL.pourStart || seconds >= REFUEL.pourEnd) {
            stopCurrentPour?.();
            stopCurrentPour = undefined;
            return;
        }
        if (stopCurrentPour || context.state !== 'running') return;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = pourSound;
        gain.gain.value = 0.85;
        source.connect(gain).connect(context.destination);
        source.start(context.currentTime, seconds - REFUEL.pourStart);
        source.onended = () => {
            source.disconnect();
            gain.disconnect();
        };
        stopCurrentPour = () => {
            gain.gain.setTargetAtTime(0, context.currentTime, 0.01);
            source.stop(context.currentTime + 0.05);
        };
    }

    /** El golpe del tope coincide con el final del encastre. */
    function fuse() {
        if (context.state !== 'running') return;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = fuseSound;
        gain.gain.value = 0.9;
        source.connect(gain).connect(context.destination);
        source.start(context.currentTime + FUSE_SECONDS - FUSE_HIT);
        source.onended = () => {
            source.disconnect();
            gain.disconnect();
        };
    }

    function returnSound() {
        if (context.state !== 'running') return;
        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const pan = context.createStereoPanner();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(122, now);
        oscillator.frequency.exponentialRampToValueAtTime(49, now + 0.45);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.16, now + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        pan.pan.value = -0.7;
        oscillator.connect(gain).connect(pan).connect(master);
        oscillator.start(now);
        oscillator.stop(now + 0.67);
        oscillator.onended = () => {
            oscillator.disconnect();
            gain.disconnect();
            pan.disconnect();
        };
    }

    /** Sin efecto si ya está en marcha. Con `cranking` arranca a tirones antes de agarrar. */
    function startEngine(cranking: boolean) {
        if (stopCurrentEngine || context.state !== 'running') return;
        const now = context.currentTime;
        const source = context.createBufferSource();
        const envelope = context.createGain();
        const wobble = context.createOscillator();
        const wobbleDepth = context.createGain();
        source.buffer = engineSound;
        source.loop = true;
        wobble.frequency.value = 1.7;
        wobbleDepth.gain.value = 0.015;
        wobble.connect(wobbleDepth).connect(source.playbackRate);
        source.connect(envelope).connect(engineFilter);
        envelope.gain.setValueAtTime(0, now);
        if (cranking) {
            // [segundos, velocidad, volumen]: dos tirones que no agarran, el tercero acelera y asienta.
            const steps: [number, number, number][] = [
                [0.06, 0.3, 0.5],
                [0.35, 0.44, 0.55],
                [0.58, 0.2, 0.03],
                [0.75, 0.3, 0.6],
                [1.05, 0.5, 0.65],
                [1.27, 0.24, 0.05],
                [1.4, 0.4, 0.75],
                [1.85, 1.28, 1.2],
                [2.35, 1, 1]
            ];
            source.playbackRate.setValueAtTime(0.28, now);
            for (const [time, speed, volume] of steps) {
                source.playbackRate.linearRampToValueAtTime(speed, now + time);
                envelope.gain.linearRampToValueAtTime(volume, now + time);
            }
            // Roce de la cuerda de arranque en cada tirón.
            for (const delay of [0, 0.68, 1.33]) noise(1500, 0.12, 0.22, engineFilter, delay, effectsBuffer);
        } else {
            envelope.gain.linearRampToValueAtTime(1, now + 0.3);
        }
        source.start(now);
        wobble.start(now);
        source.onended = () => {
            source.disconnect();
            envelope.disconnect();
            wobble.disconnect();
            wobbleDepth.disconnect();
        };
        stopCurrentEngine = () => {
            source.stop();
            wobble.stop();
        };
    }

    function stopEngine() {
        stopCurrentEngine?.();
        stopCurrentEngine = undefined;
    }

    function update(pose: ListenerPose, running: boolean) {
        if (context.state !== 'running') return;
        const now = context.currentTime;
        const inside = isIndoors(pose.x, pose.z, pose.y - CAMERA_HEIGHT);
        if (!lastPose || inside !== indoors) {
            indoors = inside;
            windGain.gain.setTargetAtTime(indoors ? 0.15 : 0.45, now, 0.18);
        }
        if (lastPose) {
            const distance = Math.hypot(pose.x - lastPose.x, pose.z - lastPose.z);
            if (distance < 1) stepDistance += distance;
            if (stepDistance >= 0.9) {
                stepDistance -= 0.9;
                noise(indoors ? 290 : 620, indoors ? 0.64 : 0.54, indoors ? 0.13 : 0.21);
            }
        }
        lastPose = pose;

        const dx = generatorPosition.x - pose.x;
        const dz = generatorPosition.z - pose.z;
        const distance = Math.hypot(dx, dz);
        const heading = (pose.yaw * Math.PI) / 180;
        const pan = (dx * Math.cos(heading) - dz * Math.sin(heading)) / Math.max(1, distance);
        // Pleno en el cobertizo; la cabaña y el sótano lo tapan aunque estén cerca.
        const feet = pose.y - CAMERA_HEIGHT;
        const inCabin = isInCabin(pose.x, pose.z, feet);
        const far = (distance - ENGINE_REACH.full) / (ENGINE_REACH.silent - ENGINE_REACH.full);
        const fade = Math.min(1, Math.max(0, 1 - far));
        const reach = inCabin ? 0 : inside ? 1 : fade * fade * (3 - 2 * fade);
        enginePan.pan.setTargetAtTime(pan, now, 0.08);
        engineGain.gain.setTargetAtTime(ENGINE.level * reach, now, 0.12);
        engineFilter.frequency.setTargetAtTime(450 + 3050 * reach * reach, now, 0.12);
        if (running) startEngine(false);
        else stopEngine();
    }

    return {
        context,
        button,
        door,
        flashlight,
        fuse,
        latch,
        pickup,
        pour,
        ratchet,
        returnSound,
        scrawl,
        startEngine() {
            startEngine(true);
        },
        stopEngine,
        update,
        setActive(active: boolean) {
            master.gain.setTargetAtTime(active ? 1 : 0, context.currentTime, 0.04);
            lastPose = undefined;
            stepDistance = 0;
        }
    };
}
