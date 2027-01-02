// Todo el sonido se genera acá, sin archivos. Si el navegador no lo permite, el juego sigue en silencio.
import type { Quality } from '../render/quality.ts';
import { PANEL, zoneAt, type Zone, type V3 } from '../world/layout.ts';

export interface Volumes {
    general: number;
    ambiente: number;
    efectos: number;
}
export type Surface = 'tierra' | 'pasto' | 'madera' | 'piedra';
type Bus = 'ambiente' | 'efectos';
type Room = 'bosque' | 'madera' | 'sotano';
const ROOM: Record<Zone, Room> = { afuera: 'bosque', cabana: 'madera', cobertizo: 'madera', sotano: 'sotano' };
/** Eco de cada lugar: segundos, cuánto se oye y qué tan apagado suena. */
const ECHO: Record<Room, { len: number; wet: number; dull: number }> = {
    bosque: { len: 1.5, wet: 0.14, dull: 0.8 },
    madera: { len: 0.3, wet: 0.3, dull: 0.55 },
    sotano: { len: 1.2, wet: 0.5, dull: 0.7 }
};

/** De dónde sale un sonido. */
interface Place {
    gain?: number;
    /** Metros a los que empieza a perder volumen. Más alto, llega más lejos. */
    ref?: number;
    roll?: number;
    /** Atraviesa las paredes: avisos que tienen que oírse desde cualquier lado. */
    through?: true;
    bus?: Bus;
    /** Paneo de -1 a 1 para lo que no tiene un punto en el lugar. */
    pan?: number;
}

export class Sound {
    private ctx: AudioContext | null = null;
    private master!: GainNode;
    private buses!: Record<Bus, GainNode>;
    /** Baja el ambiente un momento para que se oiga lo importante. */
    private bed!: GainNode;
    private rooms!: Record<Room, ConvolverNode>;
    private noise!: AudioBuffer;
    private wind!: { gain: GainNode; filter: BiquadFilterNode; pines: GainNode; tone: BiquadFilterNode };
    private crickets!: GainNode;
    private presence!: GainNode;
    private engine: { gain: GainNode; filter: BiquadFilterNode; hum: GainNode } | null = null;
    private volumes: Volumes = { general: 0.8, ambiente: 0.8, efectos: 0.9 };
    private quality: Quality = 'baja';
    private chirpAt = 0;
    private detailAt = 0;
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
            limit.threshold.value = -12;
            limit.knee.value = 8;
            limit.ratio.value = 8;
            limit.connect(c.destination);
            this.master = c.createGain();
            this.master.connect(limit);
            this.buses = { ambiente: c.createGain(), efectos: c.createGain() };
            this.bed = c.createGain();
            this.buses.ambiente.connect(this.bed).connect(this.master);
            this.buses.efectos.connect(this.master);
            this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
            const d = this.noise.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            this.rooms = { bosque: c.createConvolver(), madera: c.createConvolver(), sotano: c.createConvolver() };
            for (const room of Object.values(this.rooms)) room.connect(this.buses.efectos);
            this.buildEchoes();
            this.startWind(c);
            this.crickets = c.createGain();
            this.crickets.gain.value = 0;
            this.crickets.connect(this.buses.ambiente);
            this.startPresence(c);
            this.setVolumes(this.volumes);
        } catch {
            this.ctx = null;
        }
    }

    /** Cuerpo grave del viento y, arriba, el roce en los pinos. */
    private startWind(c: AudioContext) {
        const loop = (rate: number, type: BiquadFilterType, freq: number) => {
            const src = c.createBufferSource();
            src.buffer = this.noise;
            src.loop = true;
            src.playbackRate.value = rate;
            const filter = c.createBiquadFilter();
            filter.type = type;
            filter.frequency.value = freq;
            const gain = c.createGain();
            gain.gain.value = 0;
            src.connect(filter).connect(gain).connect(this.buses.ambiente);
            src.start();
            return { gain, filter };
        };
        const body = loop(0.6, 'lowpass', 420);
        const pines = loop(0.83, 'bandpass', 1400);
        pines.filter.Q.value = 0.6;
        this.wind = { ...body, pines: pines.gain, tone: pines.filter };
    }

    /** Una nota grave y desafinada que crece a medida que el bosque sabe más. */
    private startPresence(c: AudioContext) {
        this.presence = c.createGain();
        this.presence.gain.value = 0;
        this.presence.connect(this.buses.ambiente);
        // Los graves solos no salen por los parlantes de una notebook: van con armónicos.
        for (const [f, a] of [
            [55, 0.5],
            [56.3, 0.4],
            [164.6, 0.2],
            [233.5, 0.14]
        ] as const) {
            const o = c.createOscillator();
            o.frequency.value = f;
            const g = c.createGain();
            g.gain.value = a;
            o.connect(g).connect(this.presence);
            o.start();
        }
    }

    /** En Baja el eco es corto y de un solo canal. */
    setQuality(q: Quality) {
        if (q === this.quality) return;
        this.quality = q;
        if (this.ctx) this.buildEchoes();
    }
    private buildEchoes() {
        const c = this.ctx!;
        const low = this.quality === 'baja';
        for (const room of Object.keys(ECHO) as Room[]) {
            const { len, dull } = ECHO[room];
            const seconds = low ? Math.min(0.5, len) : len;
            const b = c.createBuffer(low ? 1 : 2, Math.ceil(seconds * c.sampleRate), c.sampleRate);
            for (let k = 0; k < b.numberOfChannels; k++) {
                const d = b.getChannelData(k);
                let soft = 0;
                for (let i = 0; i < d.length; i++) {
                    soft += (Math.random() * 2 - 1 - soft) * (1 - dull);
                    d[i] = soft * (1 - i / d.length) ** 3;
                }
            }
            this.rooms[room].buffer = b;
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
        this.hush = Math.max(this.hush, seconds);
    }
    private duck(seconds: number) {
        const c = this.ctx;
        if (!c) return;
        this.bed.gain.cancelScheduledValues(c.currentTime);
        this.bed.gain.setTargetAtTime(0.4, c.currentTime, 0.05);
        this.bed.gain.setTargetAtTime(1, c.currentTime + seconds, 0.7);
    }

    /** `known` de 0 a 1: cuánto sabe el bosque. Cuanto más sabe, menos insectos y más cerca se oye. */
    update(dt: number, time: number, eye: V3, yaw: number, zone: Zone, power: boolean, known = 0) {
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
        const calm = this.hush > 0;
        const outside = zone === 'afuera';
        const out = outside ? 1 : zone === 'sotano' ? 0.3 : 0.6;
        const gust = 0.6 + 0.4 * Math.sin(time * 0.23) * Math.sin(time * 0.071 + 1);
        this.wind.gain.gain.setTargetAtTime(0.055 * out * gust * (calm ? 0.4 : 1), now, 0.6);
        this.wind.filter.frequency.setTargetAtTime((outside ? 330 : 190) + gust * 260, now, 0.8);
        // El roce de los pinos entra solo en las ráfagas.
        this.wind.pines.gain.setTargetAtTime(outside && !calm ? 0.04 * Math.max(0, gust - 0.5) : 0, now, 0.9);
        this.wind.tone.frequency.setTargetAtTime(1000 + gust * 900, now, 1.2);
        this.presence.gain.setTargetAtTime(0.03 * Math.max(0, (known - 0.25) / 0.75) * (outside ? 1 : 0.7), now, 2);
        const quiet = calm ? 0 : outside ? 1 : zone === 'sotano' ? 0 : 0.18;
        this.crickets.gain.setTargetAtTime(quiet, now, calm ? 0.12 : 2);
        if (quiet > 0 && time > this.chirpAt) {
            this.chirpAt = time + (0.35 + Math.random() * 1.3) * (1 + 4 * known * known);
            this.chirp();
        }
        if (!calm && time > this.detailAt) {
            // El primero se hace esperar: la llegada ya trae el auto y el portón.
            if (this.detailAt > 0) this.detail(known);
            this.detailAt = time + (zone === 'sotano' ? 2.5 + Math.random() * 5 : 16 + Math.random() * 26);
        }
        this.motor(power, now);
    }

    /** Sonidos sueltos del lugar. No son pistas ni avisos: por eso no llevan subtítulo. */
    private detail(known: number) {
        const a = Math.random() * Math.PI * 2;
        if (this.zone === 'sotano') {
            const o = this.place(this.around(a), { gain: 0.5, bus: 'ambiente' });
            const f = 900 + Math.random() * 700;
            this.tone(o, { len: 0.09, freq: f, to: f * 1.7, vol: 0.14 });
            return;
        }
        if (this.zone !== 'afuera') {
            // La madera o la chapa que se acomodan.
            const o = this.place(this.around(a), { gain: 1.1, bus: 'ambiente' });
            if (this.zone === 'cabana') this.creak(o, 0.35, 0.05);
            else this.clank(o, 0.1, 510);
            return;
        }
        // Del otro lado de la valla. Cuanto más sabe, más cerca.
        const far = 17 - 9 * known;
        const o = this.place([this.eye[0] + Math.cos(a) * far, 2, this.eye[2] + Math.sin(a) * far], { ref: 5, bus: 'ambiente' });
        if (known < 0.5 && Math.random() < 0.5) {
            // Un búho, que también se calla a mitad del nombre.
            for (const [at, len, f] of [
                [0, 0.32, 345],
                [0.55, 0.2, 340],
                [0.8, 0.6, 330]
            ] as const)
                this.tone(o, { at, len, freq: f, to: f * 0.93, vol: 0.13, attack: 0.06 });
        } else {
            // Una rama.
            for (let i = 0; i < 4; i++)
                this.burst(o, {
                    at: i * 0.05 + Math.random() * 0.05,
                    len: 0.05,
                    freq: 900 + Math.random() * 1400,
                    vol: 0.7 / (i + 1),
                    q: 1.4
                });
            this.burst(o, { at: 0.25, len: 0.5, freq: 2300, to: 1100, vol: 0.12, q: 0.6, attack: 0.1 });
        }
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
            const p = this.panner([11.35, 0.9, -6.75], 2.2, 1.5);
            filter.connect(gain).connect(p).connect(this.buses.ambiente);
            for (const [f, a] of [
                [27, 0.42],
                [54, 0.34],
                [81.5, 0.2],
                [163, 0.1]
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
            // El zumbido del panel: con corriente, el portón se oye distinto.
            const hum = c.createGain();
            hum.gain.value = 0;
            hum.connect(this.panner(PANEL, 1.2, 1.8)).connect(this.buses.ambiente);
            for (const [f, a] of [
                [100, 0.6],
                [200, 0.3],
                [300, 0.2]
            ] as const) {
                const o = c.createOscillator();
                o.frequency.value = f;
                const g = c.createGain();
                g.gain.value = a;
                o.connect(g).connect(hum);
                o.start();
            }
            this.engine = { gain, filter, hum };
        }
        if (!this.engine) return;
        // Adentro de la cabaña queda apenas el temblor.
        const near = this.zone === 'cobertizo' ? 0.26 : this.zone === 'afuera' ? 0.26 : this.zone === 'cabana' ? 0.22 : 0;
        this.engine.gain.gain.setTargetAtTime(on ? near : 0, now, 0.5);
        this.engine.filter.frequency.setTargetAtTime(this.zone === 'cobertizo' ? 900 : this.zone === 'afuera' ? 330 : 150, now, 0.4);
        this.engine.hum.gain.setTargetAtTime(on && this.zone === 'afuera' ? 0.05 : 0, now, 0.3);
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

    /**
     * Arma la salida de un sonido: volumen, pared en el medio, posición y eco del lugar donde está quien escucha.
     * Todos los golpes de un mismo sonido comparten una, así no se crea un nodo de posición por golpe.
     */
    private place(pos: V3 | null, { gain = 1, ref = 1.5, roll = 1.2, through, bus = 'efectos', pan = 0 }: Place = {}): AudioNode | null {
        const c = this.ctx;
        if (!c) return null;
        const head = c.createGain();
        head.gain.value = gain;
        let end: AudioNode = head;
        if (pos) {
            const near = Math.hypot(pos[0] - this.eye[0], pos[2] - this.eye[2]) < 3;
            if (!near && zoneAt(...pos) !== this.zone) {
                const wall = c.createBiquadFilter();
                wall.type = 'lowpass';
                wall.frequency.value = through ? 2200 : 650;
                if (!through) head.gain.value = gain * 0.7;
                end = end.connect(wall);
            }
            end = end.connect(this.panner(pos, ref, roll));
        } else if (pan) {
            const p = c.createStereoPanner();
            p.pan.value = pan;
            end = end.connect(p);
        }
        end.connect(this.buses[bus]);
        const room = ROOM[this.zone];
        const send = c.createGain();
        send.gain.value = ECHO[room].wet * (bus === 'ambiente' ? this.volumes.ambiente : 1);
        end.connect(send).connect(this.rooms[room]);
        return head;
    }

    /** Ráfaga de ruido filtrado: base de casi todos los golpes y roces. */
    private burst(
        out: AudioNode | null,
        o: {
            at?: number;
            len: number;
            freq: number;
            to?: number;
            q?: number;
            vol: number;
            type?: BiquadFilterType;
            attack?: number;
            rate?: number;
        }
    ) {
        const c = this.ctx;
        if (!c || !out) return;
        const t = c.currentTime + (o.at ?? 0);
        const s = c.createBufferSource();
        s.buffer = this.noise;
        // Un sonido largo o acelerado puede pasarse del final del ruido.
        s.loop = true;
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
        s.connect(f).connect(g).connect(out);
        s.start(t, Math.random() * 2);
        s.stop(t + o.len + 0.02);
    }
    private tone(
        out: AudioNode | null,
        o: { at?: number; len: number; freq: number; to?: number; vol: number; type?: OscillatorType; attack?: number }
    ) {
        const c = this.ctx;
        if (!c || !out) return;
        const t = c.currentTime + (o.at ?? 0);
        const s = c.createOscillator();
        s.type = o.type ?? 'sine';
        s.frequency.setValueAtTime(o.freq, t);
        if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + o.len);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(o.vol, t + (o.attack ?? 0.004));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
        s.connect(g).connect(out);
        s.start(t);
        s.stop(t + o.len + 0.02);
    }
    private clank(out: AudioNode | null, vol = 0.3, base = 420, at = 0) {
        for (const [k, v] of [
            [1, 1],
            [2.76, 0.6],
            [5.4, 0.35]
        ] as const)
            this.tone(out, { at, len: 0.5 / k + 0.1, freq: base * k, vol: vol * v * 0.4 });
        this.burst(out, { at, len: 0.07, freq: 2200, vol: vol * 0.8 });
    }
    private creak(out: AudioNode | null, len: number, vol: number) {
        for (let i = 0; i < len * 16; i++) {
            const k = i / (len * 16);
            this.tone(out, {
                at: i / 16 + Math.random() * 0.03,
                len: 0.07,
                freq: 190 + 150 * Math.sin(k * 5) + Math.random() * 40,
                vol: vol * (0.4 + Math.random() * 0.6),
                type: 'sawtooth'
            });
        }
    }

    /** Jadeo: entra y sale el aire. `k` de 0 a 1, cuánto falta. */
    pant(k: number) {
        const o = this.place(null, { gain: 5 * k });
        this.burst(o, { len: 0.26, freq: 1250, to: 1700, vol: 0.035, q: 1.1 });
        this.burst(o, { at: 0.36, len: 0.34, freq: 950, to: 560, vol: 0.05, q: 1 });
    }
    /** Talón y punta. El suelo cambia el timbre, y cada pie suena de su lado. */
    step(surface: Surface, run: boolean, left = true) {
        const o = this.place(null, { gain: STEP_GAIN[surface] * (run ? 1.4 : 1) * (0.85 + Math.random() * 0.3), pan: left ? -0.14 : 0.14 });
        const r = 0.88 + Math.random() * 0.26;
        const toe = run ? 0.05 : 0.085;
        switch (surface) {
            case 'madera':
                this.tone(o, { len: 0.13, freq: 118 * r, to: 74, vol: 0.34 });
                this.tone(o, { len: 0.07, freq: 290 * r, to: 210, vol: 0.12 });
                this.burst(o, { len: 0.05, freq: 900 * r, vol: 0.3 });
                this.burst(o, { at: toe, len: 0.05, freq: 600 * r, vol: 0.2 });
                if (Math.random() < 0.08) this.creak(o, 0.2, 0.03);
                break;
            case 'piedra':
                this.burst(o, { len: 0.06, freq: 1700 * r, vol: 0.4 });
                this.tone(o, { len: 0.07, freq: 170 * r, to: 110, vol: 0.14 });
                this.burst(o, { at: toe, len: 0.07, freq: 2600 * r, vol: 0.2, q: 0.7 });
                break;
            case 'pasto':
                this.burst(o, { len: 0.16, freq: 2100 * r, to: 1300, vol: 0.2, q: 0.5, attack: 0.03 });
                this.burst(o, { len: 0.1, freq: 320 * r, to: 190, vol: 0.4, q: 0.8 });
                this.burst(o, { at: toe, len: 0.14, freq: 3200 * r, to: 2000, vol: 0.13, q: 0.6, attack: 0.04 });
                break;
            case 'tierra':
                this.burst(o, { len: 0.12, freq: 420 * r, to: 230, vol: 0.5, q: 0.7 });
                // Piedritas.
                for (let i = 0; i < 3; i++)
                    this.burst(o, {
                        at: 0.02 + i * toe * 0.5 + Math.random() * 0.02,
                        len: 0.03,
                        freq: 2400 * r + i * 500,
                        vol: 0.17,
                        q: 1
                    });
        }
    }

    door = (p: V3) => {
        const o = this.place(p, { gain: 4 });
        this.clank(o, 0.14, 700);
        this.creak(o, 1.1, 0.045);
    };
    padlock = (p: V3) => {
        const o = this.place(p, { gain: 1.8 });
        this.clank(o, 0.3, 900);
        this.clank(o, 0.22, 640, 0.35);
        this.creak(o, 1.4, 0.05);
    };
    hatch = (p: V3) => {
        const o = this.place(p, { gain: 1.5 });
        this.clank(o, 0.25, 520);
        this.creak(o, 1.6, 0.06);
        this.tone(o, { at: 1.65, len: 0.3, freq: 70, to: 40, vol: 0.5 });
        this.burst(o, { at: 1.65, len: 0.14, freq: 420, to: 220, vol: 0.9 });
    };
    pickup = () => {
        const o = this.place(null, { gain: 9 });
        this.burst(o, { len: 0.12, freq: 1700, to: 900, vol: 0.12 });
        this.tone(o, { at: 0.03, len: 0.12, freq: 620, vol: 0.03 });
    };
    paper = () => {
        const o = this.place(null, { gain: 3.6 });
        this.burst(o, { len: 0.2, freq: 3200, to: 1800, vol: 0.1, attack: 0.05 });
        this.burst(o, { at: 0.14, len: 0.16, freq: 4200, vol: 0.06, attack: 0.03 });
    };
    click = () => {
        const o = this.place(null, { gain: 5 });
        this.burst(o, { len: 0.025, freq: 3600, vol: 0.2 });
        this.burst(o, { at: 0.05, len: 0.02, freq: 2400, vol: 0.1 });
    };
    key = () => {
        const o = this.place(null, { gain: 6 });
        this.tone(o, { len: 0.07, freq: 880, vol: 0.05, type: 'square' });
    };
    fuse = (p: V3) => {
        const o = this.place(p, { gain: 2 });
        this.clank(o, 0.5, 330);
    };
    pour = (p: V3) => {
        const o = this.place(p, { gain: 2 });
        for (let i = 0; i < 26; i++) {
            this.tone(o, {
                at: i * 0.1 + Math.random() * 0.05,
                len: 0.13,
                freq: 190 + i * 9 + Math.random() * 130,
                to: 330 + i * 10,
                vol: 0.09
            });
        }
        this.burst(o, { len: 2.8, freq: 700, to: 1100, vol: 0.06, attack: 0.3 });
    };
    crankStart = (p: V3, works: boolean) => {
        const o = this.place(p, { gain: 1.2, ref: 3 });
        const pulls = works ? 3 : 2;
        for (let i = 0; i < pulls; i++) {
            const at = i * 0.5;
            for (let k = 0; k < 5; k++)
                this.tone(o, { at: at + k * 0.06, len: 0.07, freq: 62 - k * (works ? 1 : 6), vol: 0.34, type: 'sawtooth' });
            this.burst(o, { at, len: 0.3, freq: 500, to: 200, vol: 0.14 });
        }
        if (works) this.tone(o, { at: 1.5, len: 1.4, freq: 34, to: 54, vol: 0.4, type: 'sawtooth' });
    };
    crankOn = (p: V3) => {
        const o = this.place(p, { gain: 1.8 });
        this.clank(o, 0.4, 480);
    };
    ratchet = (p: V3) => {
        const o = this.place(p, { gain: 0.75 });
        for (let i = 0; i < 11; i++) this.burst(o, { at: i * 0.1, len: 0.035, freq: 2100 + (i % 2) * 500, vol: 0.34, q: 3 });
        this.tone(o, { at: 1.2, len: 0.35, freq: 90, to: 44, vol: 0.8 });
        this.clank(o, 0.5, 260, 1.2);
    };
    good = () => {
        const o = this.place(null, { gain: 1.6 });
        this.tone(o, { len: 0.13, freq: 660, vol: 0.06, type: 'square' });
        this.tone(o, { at: 0.15, len: 0.28, freq: 990, vol: 0.06, type: 'square' });
    };
    bad = () => {
        const o = this.place(null, { gain: 2.6 });
        this.tone(o, { len: 0.4, freq: 140, vol: 0.09, type: 'square' });
        this.tone(o, { at: 0.5, len: 0.7, freq: 300, to: 40, vol: 0.05, type: 'sawtooth' });
    };
    gate = (p: V3, len: number, slam: boolean) => {
        const o = this.place(p, { gain: 1.3, ref: 3 });
        for (let i = 0; i < len * 9; i++) this.clank(o, 0.1 + Math.random() * 0.06, 170 + Math.random() * 60, i / 9);
        this.burst(o, { len, freq: 240, vol: 0.34, attack: 0.3, rate: 0.5 });
        if (slam) {
            this.tone(o, { at: len, len: 0.9, freq: 62, to: 34, vol: 0.9 });
            this.tone(o, { at: len, len: 0.3, freq: 230, to: 150, vol: 0.5 });
            this.burst(o, { at: len, len: 0.2, freq: 600, to: 250, vol: 1.2 });
            this.clank(o, 0.7, 150, len);
        }
    };
    car = (p: V3) => {
        const o = this.place(p, { gain: 2.2, ref: 4 });
        this.burst(o, { len: 8, freq: 300, to: 90, vol: 0.9, attack: 0.8, rate: 0.5, type: 'lowpass' });
        this.tone(o, { len: 7.5, freq: 74, to: 46, vol: 0.3, type: 'sawtooth', attack: 0.5 });
    };
    /** El golpe al volver al portón. */
    knock = (p: V3) => {
        const o = this.place(p, { gain: 1.5, ref: 2.5 });
        this.duck(1.2);
        this.tone(o, { len: 0.5, freq: 78, to: 38, vol: 1.4 });
        // El cuerpo de la madera: sin esto no sale por los parlantes de una notebook.
        this.tone(o, { len: 0.22, freq: 236, to: 180, vol: 0.9 });
        this.tone(o, { len: 0.12, freq: 410, to: 330, vol: 0.45 });
        this.burst(o, { len: 0.09, freq: 700, to: 300, vol: 1.6 });
    };
    snuff = (p: V3) => {
        const o = this.place(p, { gain: 1.6, ref: 2.5 });
        this.burst(o, { len: 0.5, freq: 1500, to: 300, vol: 0.22, attack: 0.02 });
        this.tone(o, { at: 0.05, len: 0.9, freq: 52, vol: 0.16, attack: 0.2 });
        this.tone(o, { at: 0.05, len: 0.7, freq: 210, to: 150, vol: 0.05, attack: 0.15 });
    };
    chalk = (blood: boolean) => {
        const o = this.place(null, { gain: 6 });
        if (blood) this.burst(o, { len: 0.07, freq: 520 + Math.random() * 200, to: 260, vol: 0.13, q: 2 });
        else this.burst(o, { len: 0.045, freq: 3400 + Math.random() * 1500, vol: 0.1, q: 1.6 });
    };
    wipe = () => {
        const o = this.place(null, { gain: 2.5 });
        this.burst(o, { len: 0.5, freq: 900, to: 1700, vol: 0.14, attack: 0.15 });
    };
    scratch = () => {
        const o = this.place(null, { gain: 8 });
        this.burst(o, { len: 0.05, freq: 5200 + Math.random() * 900, vol: 0.045, q: 1.2 });
    };
    /** Un trazo largo que tacha un renglón. */
    strike = () => {
        const o = this.place(null, { gain: 2.4 });
        this.burst(o, { len: 0.7, freq: 2600, to: 900, vol: 0.16, q: 1.4, attack: 0.05 });
    };
    /** Un dedo que escribe sobre un vidrio. */
    squeak = (p: V3) => {
        const o = this.place(p, { gain: 2.2, ref: 7, roll: 0.9, through: true });
        this.duck(1.3);
        for (const [at, len, freq, to] of [
            [0, 0.34, 1150, 1720],
            [0.46, 0.2, 1680, 1240],
            [0.74, 0.42, 1080, 1560]
        ] as const) {
            this.tone(o, { at, len, freq, to, vol: 0.05, type: 'triangle', attack: 0.05 });
            this.burst(o, { at, len, freq: freq * 2, to: to * 2, vol: 0.12, q: 9, attack: 0.05 });
        }
    };
    /** Voces sin palabras, alrededor. */
    whisper = () => {
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            this.burst(this.place(this.around(a), { gain: 4 }), {
                at: i * 0.32,
                len: 0.55,
                freq: 1900 + (i % 3) * 700,
                to: 1300,
                vol: 0.06,
                q: 2.5,
                attack: 0.18
            });
        }
    };
    /** El generador que se ahoga. */
    stall = (p: V3) => {
        const o = this.place(p, { gain: 1.6, ref: 8, roll: 0.8, through: true });
        this.duck(2.4);
        this.tone(o, { len: 2.2, freq: 54, to: 16, vol: 0.5, type: 'sawtooth' });
        this.tone(o, { len: 1.8, freq: 260, to: 70, vol: 0.16, type: 'sawtooth' });
        for (let i = 0; i < 4; i++) this.burst(o, { at: 0.3 + i * i * 0.16, len: 0.12, freq: 320, to: 120, vol: 0.4 });
    };
    drone = (len: number) => {
        const o = this.place(null, { gain: 0.5 });
        for (const [freq, vol] of [
            [41, 0.16],
            [61.7, 0.11],
            [123, 0.05],
            [246, 0.022],
            [261, 0.018]
        ] as const)
            this.tone(o, { len, freq, vol, attack: len * 0.45 });
    };
}
/** Pareja de volumen entre suelos: el ruido del pasto pesa menos que el golpe de la madera. */
const STEP_GAIN: Record<Surface, number> = { tierra: 2.2, pasto: 1.2, madera: 1.7, piedra: 1.9 };
