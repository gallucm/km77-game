// Faroles y focos. Hay más lámparas que luces en tiempo real: las luces se reparten entre las más cercanas.
import {
    AdditiveBlending,
    BoxGeometry,
    Color,
    ConeGeometry,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    PointLight,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
    Vector3,
    type Scene,
    type Texture
} from 'three';
import { LAMPS, type Lamp, type Zone } from '../world/layout.ts';
import { glowTexture } from './canvases.ts';
import { MAX_GLOWS, type Glow } from './post.ts';
import type { Props } from './props.ts';
import type { Preset } from './quality.ts';

interface Live {
    lamp: Lamp;
    p: Vector3;
    color: Color;
    /** Brillo actual y buscado, de 0 a 1. */
    level: number;
    goal: number;
    seed: number;
    slot: number;
    glass: MeshBasicMaterial | null;
    sprite: Sprite | null;
    pool: Mesh<PlaneGeometry, MeshBasicMaterial> | null;
}
interface Slot {
    light: PointLight;
    owner: Live | null;
    fade: number;
}

export class LampRig {
    readonly live: Live[] = [];
    private readonly slots: Slot[] = [];
    private readonly glow: Texture = glowTexture();
    readonly glows: Glow[] = [];
    hint: string | null = null;
    calm = false;
    private pulseTime = -1;
    /** Faroles que todavía no estallaron, mientras dura el estallido de la llegada. */
    private readonly waiting = new Set<string>();
    private dark = false;

    constructor(
        private readonly scene: Scene,
        private readonly preset: Preset,
        props: Props
    ) {
        for (let i = 0; i < preset.lamps; i++) {
            const light = new PointLight(0xffffff, 0, 8, 1.8);
            if (i < preset.lampShadows) {
                light.castShadow = true;
                light.shadow.mapSize.setScalar(preset.lampShadowSize);
                light.shadow.camera.near = 0.14;
                light.shadow.bias = -0.002;
                light.shadow.normalBias = 0.03;
                light.shadow.radius = 2.5;
                light.shadow.autoUpdate = false;
            }
            scene.add(light);
            this.slots.push({ light, owner: null, fade: 0 });
        }
        const { frame, glass } = props.lantern();
        const pool = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        LAMPS.forEach((lamp, i) => {
            const p = new Vector3(...lamp.p);
            const color = new Color(lamp.color);
            let glassMat: MeshBasicMaterial | null = null;
            if (lamp.kind === 'poste' || lamp.kind === 'colgante') {
                const body = new Mesh(frame, props.iron(lamp.zone));
                body.position.copy(p);
                glassMat = new MeshBasicMaterial({ color, toneMapped: true });
                const g = new Mesh(glass, glassMat);
                g.position.copy(p);
                scene.add(body, g);
            } else if (lamp.kind === 'foco') {
                glassMat = new MeshBasicMaterial({ color });
                const g = new Mesh(new SphereGeometry(0.075, 14, 10), glassMat);
                g.position.copy(p);
                scene.add(g);
                // Pantalla de chapa y, en el portón, el caño que la separa de la hoja.
                const shade = new Mesh(new ConeGeometry(0.2, 0.14, 18, 1, true), props.iron(lamp.zone));
                shade.position.set(p.x, p.y + 0.08, p.z);
                scene.add(shade);
                if (lamp.zone === 'afuera') {
                    const arm = new Mesh(new BoxGeometry(0.045, 0.045, 9 - p.z), props.iron(lamp.zone));
                    arm.position.set(p.x, p.y + 0.16, (9 + p.z) / 2);
                    scene.add(arm);
                }
            }
            let sprite: Sprite | null = null;
            let spot: Live['pool'] = null;
            if (lamp.kind !== 'luna') {
                sprite = new Sprite(
                    new SpriteMaterial({
                        map: this.glow,
                        color,
                        blending: AdditiveBlending,
                        depthWrite: false,
                        fog: false,
                        transparent: true
                    })
                );
                sprite.position.copy(p);
                sprite.scale.setScalar(lamp.kind === 'foco' ? 2.6 : 1.5);
                scene.add(sprite);
            }
            if (lamp.zone === 'afuera') {
                spot = new Mesh(
                    pool,
                    new MeshBasicMaterial({
                        map: this.glow,
                        color,
                        blending: AdditiveBlending,
                        depthWrite: false,
                        transparent: true,
                        opacity: 0
                    })
                );
                spot.position.set(p.x, 0.03, p.z);
                spot.scale.setScalar(lamp.range * 1.1);
                scene.add(spot);
            }
            this.live.push({
                lamp,
                p,
                color,
                level: lamp.electric ? 0 : 1,
                goal: lamp.electric ? 0 : 1,
                seed: i * 17.3,
                slot: -1,
                glass: glassMat,
                sprite,
                pool: spot
            });
        });
    }

    private glintLook: SpriteMaterial | null = null;
    /** Un destello chico para lo que hay que encontrar en el pasto. */
    glint(): Sprite {
        this.glintLook ??= new SpriteMaterial({
            map: this.glow,
            color: 0xffb765,
            blending: AdditiveBlending,
            depthWrite: false,
            transparent: true,
            opacity: 0.4
        });
        const s = new Sprite(this.glintLook);
        s.scale.setScalar(0.3);
        s.position.y = 0.05;
        return s;
    }

    /** Una luz que se mueve, como las del auto. */
    addMoving(id: string, color: number, power: number, range: number): Live {
        const l: Live = {
            lamp: { id, p: [0, 0, 0], color, power, range, zone: 'afuera', kind: 'luna' },
            p: new Vector3(0, -50, 0),
            color: new Color(color),
            level: 0,
            goal: 0,
            seed: 0,
            slot: -1,
            glass: null,
            sprite: null,
            pool: null
        };
        this.live.push(l);
        return l;
    }

    /** Los faroles que pueden estallar, del portón hacia el fondo. El de la cabaña, al final. */
    static readonly fuses: readonly Lamp[] = LAMPS.filter((l) => !l.electric && l.kind !== 'luna').sort(
        (a, b) => Number(a.zone === 'cabana') - Number(b.zone === 'cabana') || b.p[2] - a.p[2]
    );
    /** Deja todos listos para estallar de a uno. */
    arm() {
        for (const l of LampRig.fuses) this.waiting.add(l.id);
    }
    /** Un golpe de luz y nunca más. Con destellos reducidos, solo se apaga. */
    burst(id: string) {
        this.waiting.delete(id);
        const l = this.live.find((x) => x.lamp.id === id);
        if (!l) return;
        l.level = this.calm ? Math.min(l.level, 0.6) : 4.5;
        l.goal = 0;
    }
    /** Parte de los faroles que ya no está, de 0 a 1. */
    get gone(): number {
        return this.dark ? 1 - this.waiting.size / LampRig.fuses.length : 0;
    }

    set(power: boolean, out: readonly string[], instant: boolean, dark = false) {
        this.dark = dark;
        for (const l of this.live) {
            if (l.lamp.electric) l.goal = power ? 1 : 0;
            else if (dark && l.lamp.kind !== 'luna') l.goal = this.waiting.has(l.lamp.id) ? 1 : 0;
            else if (l.lamp.kind !== 'luna') l.goal = out.includes(l.lamp.id) ? 0 : 1;
            if (instant) l.level = l.goal;
        }
    }
    pulse() {
        this.pulseTime = 0;
    }
    refreshShadows() {
        for (const s of this.slots) if (s.light.castShadow) s.light.shadow.needsUpdate = true;
    }

    private flicker(l: Live, t: number): number {
        if (l.lamp.kind === 'luna') return 1;
        const k = t + l.seed;
        let f = 1;
        if (!l.lamp.electric) f = 0.95 + 0.035 * Math.sin(k * 7.3) + 0.025 * Math.sin(k * 13.7 + Math.sin(k * 3.1));
        if (this.hint === l.lamp.id) {
            const wave = Math.sin(k * 5) * Math.sin(k * 2.3);
            f *= this.calm ? 0.7 + 0.3 * Math.sin(k * 1.6) : wave > 0.25 ? 0.25 : 1;
        }
        if (l.lamp.id === 'foco-porton' && this.pulseTime >= 0) {
            const u = this.pulseTime;
            f *= this.calm
                ? 1 - 0.5 * Math.sin(Math.min(1, u / 2.4) * Math.PI)
                : 1 - 0.85 * Math.abs(Math.sin(u * 5.2)) * Math.max(0, 1 - u / 2.4);
        }
        return f;
    }

    update(dt: number, time: number, eye: Vector3, zone: Zone, cabinOpen: boolean) {
        if (this.pulseTime >= 0 && (this.pulseTime += dt) > 2.4) this.pulseTime = -1;
        const score = new Map<Live, number>();
        for (const l of this.live) {
            // Un estallido dura un parpadeo.
            const speed = l.level > 1 ? 16 : l.lamp.electric ? 5 : 2.2;
            // Un farol apagado que sirve de ayuda vuelve a prender bajito.
            const goal = this.hint === l.lamp.id ? Math.max(0.6, l.goal) : l.goal;
            l.level += Math.max(-dt * speed, Math.min(dt * speed, goal - l.level));
            if (l.level < 0.004) continue;
            let d = l.p.distanceTo(eye) / Math.max(1, l.lamp.range / 8);
            const z = l.lamp.zone;
            if (z !== zone) {
                if (z === 'sotano' || zone === 'sotano') continue;
                // La cabaña se ve por las ventanas, y de más lejos con la puerta abierta.
                if (z === 'cabana' && (zone === 'cobertizo' || eye.distanceTo(l.p) > (cabinOpen ? 13 : 10))) continue;
                if (z === 'cobertizo' && zone === 'cabana') continue;
                if (zone !== 'afuera') d += 5;
            } else if (z !== 'afuera') d = 0;
            score.set(l, d);
        }
        const wanted = [...score.keys()].sort((a, b) => score.get(a)! - score.get(b)!).slice(0, this.slots.length);
        const rank = (s: Slot) => (s.owner ? (score.get(s.owner) ?? 99) : 99);
        // La cabaña vista desde afuera necesita una luz con sombra, para no atravesar las paredes: se la cede otra.
        const inside = (l: Live) => l.lamp.zone !== 'afuera' && l.lamp.zone !== zone;
        const waiting = this.preset.lampShadows > 0 && wanted.some((l) => inside(l) && l.slot < 0);
        const yields = waiting
            ? this.slots.filter((s) => s.light.castShadow && !(s.owner && inside(s.owner))).sort((a, b) => rank(b) - rank(a))[0]
            : undefined;
        for (const s of this.slots) {
            if (s.owner && (!wanted.includes(s.owner) || s === yields)) {
                s.fade -= dt * 3;
                if (s.fade <= 0) {
                    s.owner.slot = -1;
                    s.owner = null;
                }
            } else if (s.owner) s.fade = Math.min(1, s.fade + dt * 3);
        }
        for (const l of [...wanted.filter(inside), ...wanted.filter((w) => !inside(w))]) {
            if (l.slot >= 0) continue;
            const i = this.slots.findIndex((s) => !s.owner && (!inside(l) || s.light.castShadow || !this.preset.lampShadows));
            if (i < 0) continue;
            const s = this.slots[i]!;
            l.slot = i;
            s.owner = l;
            s.fade = 0;
            s.light.position.copy(l.p);
            s.light.color.copy(l.color);
            s.light.distance = l.lamp.range;
            if (s.light.castShadow) s.light.shadow.needsUpdate = true;
        }
        for (const s of this.slots) s.light.intensity = 0;
        this.glows.length = 0;
        const near: [number, Glow][] = [];
        for (const l of this.live) {
            const f = l.level * this.flicker(l, time);
            const s = l.slot >= 0 ? this.slots[l.slot]! : null;
            if (s) {
                s.light.position.copy(l.p);
                s.light.intensity = l.lamp.power * f * s.fade;
            }
            l.glass?.color.copy(l.color).multiplyScalar(0.03 + f * (this.preset.post ? 5 : 1.6));
            if (l.sprite) {
                l.sprite.material.opacity = f * (this.preset.post ? 0.16 : 0.5);
                l.sprite.visible = f > 0.01;
            }
            if (l.pool) {
                l.pool.material.opacity = f * (1 - (s?.fade ?? 0)) * 0.16;
                l.pool.visible = l.pool.material.opacity > 0.004;
            }
            if (f > 0.01 && l.lamp.kind !== 'luna') {
                const k = l.lamp.power * f;
                near.push([l.p.distanceTo(eye), { p: l.p, r: l.color.r * k, g: l.color.g * k, b: l.color.b * k, reach: l.lamp.range }]);
            }
        }
        near.sort((a, b) => a[0] - b[0]);
        for (const [, g] of near.slice(0, MAX_GLOWS)) this.glows.push(g);
    }

    level(id: string): number {
        return this.live.find((l) => l.lamp.id === id)?.level ?? 0;
    }
    dispose() {
        this.glow.dispose();
        this.glintLook?.dispose();
        for (const l of this.live) {
            l.glass?.dispose();
            l.sprite?.material.dispose();
            l.pool?.material.dispose();
        }
        for (const s of this.slots) {
            s.light.dispose();
            this.scene.remove(s.light);
        }
    }
}
