// Todo el sonido se genera acá, sin archivos. Si el navegador no lo permite, el juego sigue en silencio.
import type { Zone, V3 } from '../world/layout.ts';

export interface Volumes {
    general: number;
    ambiente: number;
    efectos: number;
}
type Bus = 'ambiente' | 'efectos';

export class Sound {
    private ctx: AudioContext | null = null;
    private master!: GainNode;
    private buses!: Record<Bus, GainNode>;
    private noise!: AudioBuffer;
    private wind!: { gain: GainNode; filter: BiquadFilterNode };
    private crickets!: GainNode;
    private engine: { gain: GainNode; filter: BiquadFilterNode } | null = null;
    private volumes: Volumes = { general: 0.8, ambiente: 0.8, efectos: 0.9 };
    private chirpAt = 0;
    private hush = 0;
    private zone: Zone = 'afuera';
    private eye: V3 = [0, 1.6, 0];

    /** Hay que llamarlo desde un clic o una tecla. */
    start() {
        try {
            if (this.ctx) {
                void this.ctx.resume();
                return;
            }
            const c = new AudioContext();
            this.ctx = c;
            const limit = c.createDynamicsCompressor();
            limit.threshold.value = -10;
            limit.connect(c.destination);
            this.master = c.createGain();
            this.master.connect(limit);
            this.buses = { ambiente: c.createGain(), efectos: c.createGain() };
            this.buses.ambiente.connect(this.master);
            this.buses.efectos.connect(this.master);
            this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
            const d = this.noise.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            const gain = c.createGain();
            gain.gain.value = 0;
            const filter = c.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 420;
            const src = c.createBufferSource();
            src.buffer = this.noise;
            src.loop = true;
            src.playbackRate.value = 0.6;
            src.connect(filter).connect(gain).connect(this.buses.ambiente);
            src.start();
            this.wind = { gain, filter };
            this.crickets = c.createGain();
            this.crickets.gain.value = 0;
            this.crickets.connect(this.buses.ambiente);
            this.setVolumes(this.volumes);
        } catch {
            this.ctx = null;
        }
    }

    setVolumes(v: Volumes) {
        this.volumes = v;
        if (!this.ctx) return;
        this.master.gain.value = v.general;
        this.buses.ambiente.gain.value = v.ambiente;
        this.buses.efectos.gain.value = v.efectos;
    }
    pause(on: boolean) {
        if (!this.ctx) return;
        void (on ? this.ctx.suspend() : this.ctx.resume());
    }

    /** Los insectos callan durante unos segundos. */
    silence(seconds: number) {
        this.hush = seconds;
    }

    update(dt: number, time: number, eye: V3, yaw: number, zone: Zone, power: boolean) {
        const c = this.ctx;
        if (!c || c.state !== 'running') return;
        this.zone = zone;
        this.eye = eye;
        const now = c.currentTime;
        const l = c.listener;
        const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
        if (l.positionX) {
            l.positionX.value = eye[0];
            l.positionY.value = eye[1];
            l.positionZ.value = eye[2];
            l.forwardX.value = fx;
            l.forwardZ.value = fz;
            l.forwardY.value = 0;
        } else {
            l.setPosition(...eye);
            l.setOrientation(fx, 0, fz, 0, 1, 0);
        }
        this.hush = Math.max(0, this.hush - dt);
        const out = zone === 'afuera' ? 1 : zone === 'sotano' ? 0.12 : 0.32;
        const gust = 0.6 + 0.4 * Math.sin(time * 0.23) * Math.sin(time * 0.071 + 1);
        this.wind.gain.gain.setTargetAtTime(0.2 * out * gust * (this.hush > 0 ? 0.4 : 1), now, 0.6);
        this.wind.filter.frequency.setTargetAtTime((zone === 'afuera' ? 330 : 170) + gust * 260, now, 0.8);
        const quiet = this.hush > 0 ? 0 : zone === 'afuera' ? 1 : zone === 'sotano' ? 0 : 0.18;
        this.crickets.gain.setTargetAtTime(quiet, now, this.hush > 0 ? 0.12 : 2);
        if (quiet > 0 && time > this.chirpAt) {
            this.chirpAt = time + 0.35 + Math.random() * 1.3;
            this.chirp();
        }
        this.motor(power, now);
    }

    private chirp() {
        const c = this.ctx!;
        const t = c.currentTime;
        const o = c.createOscillator();
        o.frequency.value = 3900 + Math.random() * 700;
        const g = c.createGain();
        g.gain.value = 0;
        const n = 3 + Math.floor(Math.random() * 3);
        const loud = 0.008 + Math.random() * 0.014;
        for (let i = 0; i < n; i++) {
            g.gain.setValueAtTime(0, t + i * 0.062);
            g.gain.linearRampToValueAtTime(loud, t + i * 0.062 + 0.012);
            g.gain.linearRampToValueAtTime(0, t + i * 0.062 + 0.045);
        }
        const p = c.createStereoPanner();
        p.pan.value = Math.random() * 1.8 - 0.9;
        o.connect(g).connect(p).connect(this.crickets);
        o.start(t);
        o.stop(t + n * 0.07 + 0.05);
        o.onended = () => p.disconnect();
    }

    private motor(on: boolean, now: number) {
        const c = this.ctx!;
        if (on && !this.engine) {
            const gain = c.createGain();
            gain.gain.value = 0;
            const filter = c.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 300;
            const p = this.panner([11.35, 0.9, -6.75], 2.2, 1.7);
            filter.connect(gain).connect(p).connect(this.buses.ambiente);
            for (const [f, a] of [
                [27, 0.5],
                [54, 0.34],
                [81.5, 0.16]
            ] as const) {
                const o = c.createOscillator();
                o.type = 'sawtooth';
                o.frequency.value = f;
                const g = c.createGain();
                g.gain.value = a;
                o.connect(g).connect(filter);
                o.start();
            }
            const n = c.createBufferSource();
            n.buffer = this.noise;
            n.loop = true;
            const chop = c.createGain();
            chop.gain.value = 0.1;
            const lfo = c.createOscillator();
            lfo.frequency.value = 27;
            const depth = c.createGain();
            depth.gain.value = 0.1;
            lfo.connect(depth).connect(chop.gain);
            n.connect(chop).connect(filter);
            n.start();
            lfo.start();
            this.engine = { gain, filter };
        }
        if (!this.engine) return;
        const near = this.zone === 'cobertizo' ? 1 : this.zone === 'afuera' ? 0.55 : 0;
        this.engine.gain.gain.setTargetAtTime(on ? near * 0.85 : 0, now, 0.5);
        this.engine.filter.frequency.setTargetAtTime(this.zone === 'cobertizo' ? 900 : 260, now, 0.4);
    }

    private around(angle: number): V3 {
        return [this.eye[0] + Math.cos(angle) * 2.5, this.eye[1], this.eye[2] + Math.sin(angle) * 2.5];
    }
    private panner(p: V3, ref = 1.5, roll = 1.2): PannerNode {
        const n = this.ctx!.createPanner();
        n.panningModel = 'equalpower';
        n.refDistance = ref;
        n.rolloffFactor = roll;
        n.positionX.value = p[0];
        n.positionY.value = p[1];
        n.positionZ.value = p[2];
        return n;
    }

    /** Ráfaga de ruido filtrado: base de casi todos los golpes y roces. */
    private burst(o: {
        at?: number;
        len: number;
        freq: number;
        to?: number;
        q?: number;
        vol: number;
        type?: BiquadFilterType;
        attack?: number;
        pos?: V3 | undefined;
        rate?: number;
    }) {
        const c = this.ctx;
        if (!c) return;
        const t = c.currentTime + (o.at ?? 0);
        const s = c.createBufferSource();
        s.buffer = this.noise;
        s.playbackRate.value = o.rate ?? 1;
        const f = c.createBiquadFilter();
        f.type = o.type ?? 'bandpass';
        f.frequency.setValueAtTime(o.freq, t);
        if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.len);
        f.Q.value = o.q ?? 1;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(o.vol, t + (o.attack ?? 0.004));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
        const end = s.connect(f).connect(g);
        if (o.pos) end.connect(this.panner(o.pos)).connect(this.buses.efectos);
        else end.connect(this.buses.efectos);
        s.start(t, Math.random() * 2);
        s.stop(t + o.len + 0.02);
    }
    private tone(o: {
        at?: number;
        len: number;
        freq: number;
        to?: number;
        vol: number;
        type?: OscillatorType;
        pos?: V3 | undefined;
        attack?: number;
    }) {
        const c = this.ctx;
        if (!c) return;
        const t = c.currentTime + (o.at ?? 0);
        const s = c.createOscillator();
        s.type = o.type ?? 'sine';
        s.frequency.setValueAtTime(o.freq, t);
        if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + o.len);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(o.vol, t + (o.attack ?? 0.004));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
        const end = s.connect(g);
        if (o.pos) end.connect(this.panner(o.pos)).connect(this.buses.efectos);
        else end.connect(this.buses.efectos);
        s.start(t);
        s.stop(t + o.len + 0.02);
    }
    private clank(pos: V3 | undefined, vol = 0.3, base = 420, at = 0) {
        for (const [k, v] of [
            [1, 1],
            [2.76, 0.6],
            [5.4, 0.35]
        ] as const)
            this.tone({ at, len: 0.5 / k + 0.1, freq: base * k, vol: vol * v * 0.4, pos });
        this.burst({ at, len: 0.07, freq: 2200, vol: vol * 0.8, pos });
    }
    private creak(pos: V3, len: number, vol: number) {
        for (let i = 0; i < len * 16; i++) {
            const k = i / (len * 16);
            this.tone({
                at: i / 16 + Math.random() * 0.03,
                len: 0.07,
                freq: 190 + 150 * Math.sin(k * 5) + Math.random() * 40,
                vol: vol * (0.4 + Math.random() * 0.6),
                type: 'sawtooth',
                pos
            });
        }
    }

    /** Jadeo: entra y sale el aire. `k` de 0 a 1, cuánto falta. */
    pant(k: number) {
        this.burst({ len: 0.26, freq: 1250, to: 1700, vol: 0.035 * k, q: 1.1 });
        this.burst({ at: 0.36, len: 0.34, freq: 950, to: 560, vol: 0.05 * k, q: 1 });
    }
    step(surface: 'tierra' | 'madera' | 'piedra', run: boolean) {
        const v = run ? 1.25 : 1;
        const r = 0.9 + Math.random() * 0.25;
        if (surface === 'madera') {
            this.tone({ len: 0.11, freq: 96 * r, to: 60, vol: 0.2 * v });
            this.burst({ len: 0.06, freq: 900 * r, vol: 0.09 * v });
            if (Math.random() < 0.08) this.tone({ at: 0.05, len: 0.16, freq: 260 * r, to: 210, vol: 0.02, type: 'sawtooth' });
        } else if (surface === 'piedra') {
            this.burst({ len: 0.07, freq: 1500 * r, vol: 0.1 * v });
            this.tone({ len: 0.07, freq: 130 * r, to: 90, vol: 0.09 * v });
        } else {
            this.burst({ len: 0.13, freq: 520 * r, to: 260, vol: 0.2 * v, q: 0.7 });
            this.burst({ at: 0.03, len: 0.09, freq: 2600 * r, vol: 0.035 * v, q: 0.6 });
        }
    }

    door = (p: V3) => {
        this.clank(p, 0.14, 700);
        this.creak(p, 1.1, 0.045);
    };
    padlock = (p: V3) => {
        this.clank(p, 0.3, 900);
        this.clank(p, 0.22, 640, 0.35);
        this.creak(p, 1.4, 0.05);
    };
    hatch = (p: V3) => {
        this.clank(p, 0.25, 520);
        this.creak(p, 1.6, 0.06);
        this.tone({ at: 1.65, len: 0.3, freq: 70, to: 40, vol: 0.5, pos: p });
    };
    pickup = () => {
        this.burst({ len: 0.12, freq: 1700, to: 900, vol: 0.12 });
        this.tone({ at: 0.03, len: 0.12, freq: 620, vol: 0.03 });
    };
    paper = () => {
        this.burst({ len: 0.2, freq: 3200, to: 1800, vol: 0.1, attack: 0.05 });
        this.burst({ at: 0.14, len: 0.16, freq: 4200, vol: 0.06, attack: 0.03 });
    };
    click = () => {
        this.burst({ len: 0.025, freq: 3600, vol: 0.2 });
        this.burst({ at: 0.05, len: 0.02, freq: 2400, vol: 0.1 });
    };
    key = () => this.tone({ len: 0.07, freq: 880, vol: 0.05, type: 'square' });
    fuse = (p: V3) => this.clank(p, 0.5, 330);
    pour = (p: V3) => {
        for (let i = 0; i < 26; i++) {
            this.tone({
                at: i * 0.1 + Math.random() * 0.05,
                len: 0.13,
                freq: 190 + i * 9 + Math.random() * 130,
                to: 330 + i * 10,
                vol: 0.09,
                pos: p
            });
        }
        this.burst({ len: 2.8, freq: 700, to: 1100, vol: 0.06, attack: 0.3, pos: p });
    };
    crankStart = (p: V3, works: boolean) => {
        const pulls = works ? 3 : 2;
        for (let i = 0; i < pulls; i++) {
            const at = i * 0.5;
            for (let k = 0; k < 5; k++)
                this.tone({ at: at + k * 0.06, len: 0.07, freq: 62 - k * (works ? 1 : 6), vol: 0.34, type: 'sawtooth', pos: p });
            this.burst({ at, len: 0.3, freq: 500, to: 200, vol: 0.14, pos: p });
        }
        if (works) this.tone({ at: 1.5, len: 1.4, freq: 34, to: 54, vol: 0.4, type: 'sawtooth', pos: p });
    };
    crankOn = (p: V3) => this.clank(p, 0.4, 480);
    ratchet = (p: V3) => {
        for (let i = 0; i < 11; i++) this.burst({ at: i * 0.1, len: 0.035, freq: 2100 + (i % 2) * 500, vol: 0.34, q: 3, pos: p });
        this.tone({ at: 1.2, len: 0.35, freq: 90, to: 44, vol: 0.8, pos: p });
        this.clank(p, 0.5, 260, 1.2);
    };
    good = () => {
        this.tone({ len: 0.13, freq: 660, vol: 0.06, type: 'square' });
        this.tone({ at: 0.15, len: 0.28, freq: 990, vol: 0.06, type: 'square' });
    };
    bad = () => {
        this.tone({ len: 0.4, freq: 140, vol: 0.09, type: 'square' });
        this.tone({ at: 0.5, len: 0.7, freq: 300, to: 40, vol: 0.05, type: 'sawtooth' });
    };
    gate = (p: V3, len: number, slam: boolean) => {
        for (let i = 0; i < len * 9; i++) this.clank(p, 0.1 + Math.random() * 0.06, 170 + Math.random() * 60, i / 9);
        this.burst({ len, freq: 240, vol: 0.34, attack: 0.3, pos: p, rate: 0.5 });
        if (slam) {
            this.tone({ at: len, len: 0.9, freq: 62, to: 34, vol: 0.9, pos: p });
            this.clank(p, 0.7, 150, len);
        }
    };
    car = (p: V3) => {
        this.burst({ len: 8, freq: 300, to: 90, vol: 0.9, attack: 0.8, pos: p, rate: 0.5, type: 'lowpass' });
        this.tone({ len: 7.5, freq: 74, to: 46, vol: 0.3, type: 'sawtooth', pos: p, attack: 0.5 });
    };
    /** El golpe al volver al portón. */
    knock = (p: V3) => {
        this.tone({ len: 0.5, freq: 78, to: 38, vol: 1.6, pos: p });
        this.burst({ len: 0.16, freq: 340, to: 120, vol: 1.1, pos: p });
    };
    snuff = (p: V3) => {
        this.burst({ len: 0.5, freq: 1500, to: 300, vol: 0.22, pos: p, attack: 0.02 });
        this.tone({ at: 0.05, len: 0.9, freq: 52, vol: 0.16, pos: p, attack: 0.2 });
    };
    chalk = (blood: boolean) => {
        if (blood) this.burst({ len: 0.07, freq: 520 + Math.random() * 200, to: 260, vol: 0.13, q: 2 });
        else this.burst({ len: 0.045, freq: 3400 + Math.random() * 1500, vol: 0.1, q: 1.6 });
    };
    wipe = () => this.burst({ len: 0.5, freq: 900, to: 1700, vol: 0.14, attack: 0.15 });
    scratch = () => this.burst({ len: 0.05, freq: 5200 + Math.random() * 900, vol: 0.045, q: 1.2 });
    /** Un trazo largo que tacha un renglón. */
    strike = () => this.burst({ len: 0.7, freq: 2600, to: 900, vol: 0.16, q: 1.4, attack: 0.05 });
    /** Un dedo que escribe sobre un vidrio. */
    squeak = (p: V3) => {
        for (const [at, len, freq, to] of [
            [0, 0.34, 1150, 1720],
            [0.46, 0.2, 1680, 1240],
            [0.74, 0.42, 1080, 1560]
        ] as const) {
            this.tone({ at, len, freq, to, vol: 0.05, type: 'triangle', attack: 0.05, pos: p });
            this.burst({ at, len, freq: freq * 2, to: to * 2, vol: 0.12, q: 9, attack: 0.05, pos: p });
        }
    };
    /** Voces sin palabras, alrededor. */
    whisper = () => {
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            this.burst({
                at: i * 0.32,
                len: 0.55,
                freq: 1900 + (i % 3) * 700,
                to: 1300,
                vol: 0.06,
                q: 2.5,
                attack: 0.18,
                pos: this.around(a)
            });
        }
    };
    /** El generador que se ahoga. */
    stall = (p: V3) => {
        this.tone({ len: 2.2, freq: 54, to: 16, vol: 0.5, type: 'sawtooth', pos: p });
        for (let i = 0; i < 4; i++) this.burst({ at: 0.3 + i * i * 0.16, len: 0.12, freq: 320, to: 120, vol: 0.4, pos: p });
    };
    drone = (len: number) => {
        this.tone({ len, freq: 41, vol: 0.28, attack: len * 0.4 });
        this.tone({ len, freq: 61.7, vol: 0.14, attack: len * 0.5 });
    };
}
