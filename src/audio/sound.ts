// Grabaciones reales, colocadas en el lugar. Ninguna nota ni ruido se fabrica acá. Si algo no carga, el juego sigue en silencio.
import type { Quality } from '../render/quality.ts';
import { zoneAt, type Zone, type V3 } from '../world/layout.ts';

export interface Volumes {
    general: number;
    ambiente: number;
    efectos: number;
}
export type Surface = 'tierra' | 'pasto' | 'madera' | 'piedra';
type Bus = 'ambiente' | 'efectos';

const five = (name: string) => [0, 1, 2, 3, 4].map((i) => `${name}-${i}`);
const STEPS: Record<Surface, string[]> = {
    tierra: five('tierra'),
    pasto: five('pasto'),
    madera: five('madera'),
    piedra: five('piedra')
};
/** Archivos de assets/sonidos/. Los arma `scripts/sonidos.py`. */
export const SOUNDS: readonly string[] = [
    ...['viento', 'grillos', 'motor', 'rafaga', 'buho', 'rama-1', 'rama-2', 'hojas-1', 'hojas-2', 'gota-1', 'gota-2'],
    ...['porton-abre', 'porton-cierra', 'puerta', 'candado', 'compuerta', 'fusible', 'nafta', 'arranca', 'no-arranca'],
    ...['manivela', 'trinquete', 'auto', 'recoger', 'papel-1', 'papel-2', 'papel-3', 'linterna', 'tecla', 'clave-bien'],
    ...['clave-mal', 'aire-1', 'aire-2', 'golpe', 'soplo', 'vidrio', 'voces', 'tiza', 'trapo'],
    ...['quejido-1', 'quejido-2', 'quejido-3', 'arrastre-1', 'arrastre-2', 'arrastre-3', 'estalla-1', 'estalla-2', 'estalla-3'],
    ...['auto-rapido', 'corazon', 'raices', 'se-lo-llevan'],
    ...Object.values(STEPS).flat()
];
/** Los tramos que se repiten traen 0,2 s de más en cada punta, para que el corte no se oiga. */
const LOOP_PAD = 0.2;
type Room = 'bosque' | 'madera' | 'sotano';
const ROOM: Record<Zone, Room> = { afuera: 'bosque', cabana: 'madera', cobertizo: 'madera', sotano: 'sotano' };
/** Eco de cada lugar: segundos, cuánto se oye y qué tan apagado suena. */
const ECHO: Record<Room, { len: number; wet: number; dull: number }> = {
    bosque: { len: 1.5, wet: 0.07, dull: 0.8 },
    madera: { len: 0.3, wet: 0.14, dull: 0.55 },
    sotano: { len: 1.2, wet: 0.28, dull: 0.7 }
};

interface Loop {
    gain: AudioParam;
    filter: AudioParam;
}
interface Play {
    at?: number;
    rate?: number;
    /** Segundos de un pedacito elegido al azar. */
    slice?: number;
}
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
    private raw = new Map<string, Promise<ArrayBuffer | null>>();
    private clips = new Map<string, AudioBuffer>();
    private wind: Loop | null = null;
    private crickets: Loop | null = null;
    private engine: Loop | null = null;
    private volumes: Volumes = { general: 0.8, ambiente: 0.8, efectos: 0.9 };
    private quality: Quality = 'baja';
    private last = '';
    private detailAt = 0;
    private hush = 0;
    private zone: Zone = 'afuera';
    private eye: V3 = [0, 1.6, 0];

    /** Pide los archivos antes de que haga falta. Se decodifican al arrancar el audio. */
    preload(read: (path: string) => Promise<ArrayBuffer>) {
        for (const name of SOUNDS) {
            this.raw.set(
                name,
                read(`sonidos/${name}.mp3`).catch(() => null)
            );
        }
    }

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
            this.rooms = { bosque: c.createConvolver(), madera: c.createConvolver(), sotano: c.createConvolver() };
            for (const room of Object.values(this.rooms)) room.connect(this.buses.efectos);
            this.buildEchoes();
            this.setVolumes(this.volumes);
            void this.decode(c);
        } catch {
            this.ctx = null;
        }
    }

    private async decode(c: AudioContext) {
        await Promise.all(
            [...this.raw].map(async ([name, job]) => {
                try {
                    const data = await job;
                    if (data) this.clips.set(name, await c.decodeAudioData(data));
                } catch {
                    // Un sonido que no se entiende no suena, y el resto sigue.
                }
            })
        );
        this.raw.clear();
    }

    /** Un tramo que se repite, en silencio hasta que le suban el volumen. */
    private loop(name: string, pos?: V3): Loop | null {
        const c = this.ctx!;
        const clip = this.clips.get(name);
        if (!clip) return null;
        const src = c.createBufferSource();
        src.buffer = clip;
        src.loop = true;
        src.loopStart = LOOP_PAD;
        src.loopEnd = clip.duration - LOOP_PAD;
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 400;
        const gain = c.createGain();
        gain.gain.value = 0;
        const end = src.connect(filter).connect(gain);
        (pos ? end.connect(this.panner(pos, 2.2, 1.5)) : end).connect(this.buses.ambiente);
        src.start(0, LOOP_PAD + Math.random() * 4);
        return { gain: gain.gain, filter: filter.frequency };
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
        const out = outside ? 1 : zone === 'sotano' ? 0.35 : 0.9;
        const gust = 0.6 + 0.4 * Math.sin(time * 0.23) * Math.sin(time * 0.071 + 1);
        this.wind ??= this.loop('viento');
        this.wind?.gain.setTargetAtTime(0.065 * out * gust * (calm ? 0.4 : 1), now, 0.6);
        this.wind?.filter.setTargetAtTime(outside ? 900 + gust * 1800 : 480, now, 0.8);
        this.crickets ??= this.loop('grillos');
        const quiet = calm ? 0 : outside ? 1 - 0.85 * known : zone === 'sotano' ? 0 : 0.12;
        this.crickets?.gain.setTargetAtTime(0.035 * quiet, now, calm ? 0.12 : 2);
        this.crickets?.filter.setTargetAtTime(outside ? 9000 : 2500, now, 0.8);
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
            this.play(this.place(this.around(a), { gain: 0.16, bus: 'ambiente' }), ['gota-1', 'gota-2'], {
                rate: 0.9 + Math.random() * 0.25
            });
            return;
        }
        if (this.zone !== 'afuera') {
            // La madera que se acomoda.
            this.play(this.place(this.around(a), { gain: 0.05, bus: 'ambiente' }), STEPS.madera, { rate: 0.6 + Math.random() * 0.15 });
            return;
        }
        // Del otro lado de la valla. Cuanto más sabe, más cerca.
        const far = 17 - 9 * known;
        const at: V3 = [this.eye[0] + Math.cos(a) * far, 2, this.eye[2] + Math.sin(a) * far];
        const luck = Math.random();
        // El búho se calla a mitad del nombre.
        if (known < 0.5 && luck < 0.35) this.play(this.place(at, { gain: 0.16, ref: 5, bus: 'ambiente' }), ['buho']);
        else if (luck < 0.65) this.play(this.place(at, { gain: 0.3, ref: 5, bus: 'ambiente' }), ['rama-1', 'rama-2']);
        else this.play(this.place(at, { gain: 0.3, ref: 5, bus: 'ambiente' }), ['hojas-1', 'hojas-2']);
    }

    private motor(on: boolean, now: number) {
        if (on) this.engine ??= this.loop('motor', [11.35, 0.9, -6.75]);
        if (!this.engine) return;
        // Adentro de la cabaña queda apenas el temblor.
        const near = this.zone === 'cobertizo' ? 0.2 : this.zone === 'afuera' ? 0.17 : this.zone === 'cabana' ? 0.24 : 0;
        this.engine.gain.setTargetAtTime(on ? near : 0, now, on ? 0.9 : 0.25);
        this.engine.filter.setTargetAtTime(this.zone === 'cobertizo' ? 6000 : this.zone === 'afuera' ? 900 : 220, now, 0.4);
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

    /** Toca una grabación. Con varias elige otra que la última vez, para que no se note la repetición. */
    private play(out: AudioNode | null, names: readonly string[], o: Play = {}) {
        const c = this.ctx;
        if (!c || !out) return;
        const fresh = names.length > 1 ? names.filter((n) => n !== this.last) : names;
        const name = fresh[Math.floor(Math.random() * fresh.length)]!;
        this.last = name;
        const clip = this.clips.get(name);
        if (!clip) return;
        const s = c.createBufferSource();
        s.buffer = clip;
        const rate = o.rate ?? 1;
        s.playbackRate.value = rate;
        const t = c.currentTime + (o.at ?? 0);
        if (o.slice) {
            // Un pedacito de una grabación larga, con los bordes suavizados.
            const g = c.createGain();
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(1, t + o.slice * 0.2);
            g.gain.setValueAtTime(1, t + o.slice * 0.6);
            g.gain.linearRampToValueAtTime(0, t + o.slice);
            s.connect(g).connect(out);
            s.start(t, Math.random() * Math.max(0, clip.duration - o.slice * rate), o.slice * rate);
            return;
        }
        s.connect(out);
        s.start(t);
    }

    /** Jadeo. `k` de 0 a 1, cuánto falta. */
    pant(k: number) {
        this.play(this.place(null, { gain: 0.08 * k }), ['aire-1', 'aire-2'], { rate: 0.95 + Math.random() * 0.1 });
    }
    /** Quien juega se queja. `k` de 0 a 1, cuánto duele. */
    groan(k: number) {
        this.play(this.place(null, { gain: 0.42 * k }), ['quejido-1', 'quejido-2', 'quejido-3'], { rate: 0.94 + Math.random() * 0.1 });
    }
    /** Un brazo que tira del cuerpo por el suelo. */
    crawl(left: boolean) {
        this.play(this.place(null, { gain: 0.42, pan: left ? -0.2 : 0.2 }), ['arrastre-1', 'arrastre-2', 'arrastre-3'], {
            rate: 0.92 + Math.random() * 0.14
        });
    }
    /** Un farol que estalla. Se oye desde cualquier lado. */
    shatter = (p: V3) =>
        this.play(this.place(p, { gain: 0.85, ref: 5, roll: 0.9, through: true }), ['estalla-1', 'estalla-2', 'estalla-3'], {
            rate: 0.9 + Math.random() * 0.2
        });
    heart = (k: number) => this.play(this.place(null, { gain: 0.6 * k }), ['corazon']);
    roots = () => this.play(this.place(null, { gain: 0.6 }), ['raices']);
    dragAway = () => this.play(this.place(null, { gain: 0.8 }), ['se-lo-llevan']);
    slam = () => this.play(this.place(null, { gain: 1 }), ['golpe'], { rate: 0.8 });
    /** El suelo cambia la grabación, y cada pie suena de su lado. */
    step(surface: Surface, run: boolean, left = true) {
        const gain = STEP_GAIN[surface] * (run ? 1.4 : 1) * (0.85 + Math.random() * 0.3);
        this.play(this.place(null, { gain, pan: left ? -0.14 : 0.14 }), STEPS[surface], {
            rate: (run ? 1.04 : 0.94) + Math.random() * 0.1
        });
    }

    door = (p: V3) => this.play(this.place(p, { gain: 0.4 }), ['puerta']);
    padlock = (p: V3) => this.play(this.place(p, { gain: 0.5 }), ['candado']);
    hatch = (p: V3) => this.play(this.place(p, { gain: 0.6 }), ['compuerta']);
    pickup = () => this.play(this.place(null, { gain: 0.45 }), ['recoger']);
    paper = () => this.play(this.place(null, { gain: 0.6 }), ['papel-1', 'papel-2', 'papel-3']);
    click = () => this.play(this.place(null, { gain: 0.75 }), ['linterna']);
    key = () => this.play(this.place(null, { gain: 0.7 }), ['tecla'], { rate: 0.95 + Math.random() * 0.1 });
    fuse = (p: V3) => this.play(this.place(p, { gain: 0.5 }), ['fusible']);
    pour = (p: V3) => this.play(this.place(p, { gain: 0.5 }), ['nafta']);
    crankStart = (p: V3, works: boolean) => this.play(this.place(p, { gain: 0.28, ref: 3 }), [works ? 'arranca' : 'no-arranca']);
    crankOn = (p: V3) => this.play(this.place(p, { gain: 0.5 }), ['manivela']);
    ratchet = (p: V3) => this.play(this.place(p, { gain: 0.32 }), ['trinquete']);
    good = () => this.play(this.place(null, { gain: 0.3 }), ['clave-bien']);
    bad = () => this.play(this.place(null, { gain: 0.5 }), ['clave-mal']);
    gateOpen = (p: V3) => this.play(this.place(p, { gain: 0.7, ref: 4 }), ['porton-abre']);
    gateClose = (p: V3) => this.play(this.place(p, { gain: 0.9, ref: 4 }), ['porton-cierra']);
    car = (p: V3) => this.play(this.place(p, { gain: 0.9, ref: 4 }), ['auto']);
    carFast = (p: V3) => this.play(this.place(p, { gain: 1, ref: 5 }), ['auto-rapido']);
    /** El golpe al volver al portón. */
    knock = (p: V3) => {
        this.duck(1.2);
        this.play(this.place(p, { gain: 1, ref: 2.5 }), ['golpe']);
    };
    /** Alguien sopla el farol. */
    snuff = (p: V3) => this.play(this.place(p, { gain: 0.75, ref: 2.5 }), ['soplo']);
    chalk = (blood: boolean) =>
        blood
            ? this.play(this.place(null, { gain: 0.5 }), ['trapo'], { slice: 0.1, rate: 0.6 + Math.random() * 0.15 })
            : this.play(this.place(null, { gain: 0.55 }), ['tiza'], { slice: 0.07, rate: 0.95 + Math.random() * 0.25 });
    wipe = () => this.play(this.place(null, { gain: 0.3 }), ['trapo']);
    scratch = () => this.play(this.place(null, { gain: 0.6 }), ['tiza'], { slice: 0.1, rate: 0.75 });
    /** Un trazo largo que tacha un renglón. */
    strike = () => this.play(this.place(null, { gain: 0.3 }), ['tiza'], { slice: 0.8, rate: 0.8 });
    /** Un dedo que raspa un vidrio. */
    squeak = (p: V3) => {
        this.duck(1.3);
        this.play(this.place(p, { gain: 0.34, ref: 7, roll: 0.9, through: true }), ['vidrio'], { rate: 0.94 + Math.random() * 0.12 });
    };
    /** Alguien respira cerca: a un lado y al otro. */
    whisper = () => {
        this.play(this.place(this.around(0), { gain: 0.25 }), ['voces']);
        this.play(this.place(this.around(Math.PI), { gain: 0.25 }), ['voces'], { at: 1.1, rate: 0.9 });
    };
    /** El generador que se ahoga: la misma grabación del motor, que se frena. */
    stall = (p: V3) => {
        const c = this.ctx;
        const clip = this.clips.get('motor');
        const out = this.place(p, { gain: 0.5, ref: 8, roll: 0.8, through: true });
        if (!c || !clip || !out) return;
        this.duck(2.4);
        const t = c.currentTime;
        const s = c.createBufferSource();
        s.buffer = clip;
        s.playbackRate.setValueAtTime(1, t);
        s.playbackRate.linearRampToValueAtTime(0.75, t + 0.5);
        s.playbackRate.linearRampToValueAtTime(0.95, t + 0.8);
        s.playbackRate.linearRampToValueAtTime(0.25, t + 2.3);
        const g = c.createGain();
        g.gain.setValueAtTime(1, t);
        g.gain.setValueAtTime(1, t + 1.2);
        g.gain.linearRampToValueAtTime(0, t + 2.3);
        s.connect(g).connect(out);
        s.start(t, 1);
        s.stop(t + 2.4);
    };
    /** Una ráfaga que llega y pasa. */
    gust = () => this.play(this.place(null, { gain: 0.1 }), ['rafaga']);
}
/** Volumen de cada suelo, medido para que pesen parecido. */
const STEP_GAIN: Record<Surface, number> = { tierra: 0.38, pasto: 1.8, madera: 1.3, piedra: 2 };
