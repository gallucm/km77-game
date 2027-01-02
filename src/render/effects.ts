// Huellas, bruma, polvo, polillas, humo, cielo y bosque lejano.
import {
    AdditiveBlending,
    BackSide,
    BufferAttribute,
    BufferGeometry,
    Color,
    DoubleSide,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    PlaneGeometry,
    Points,
    Quaternion,
    ShaderMaterial,
    SphereGeometry,
    Vector3,
    type Material,
    type Scene,
    type Texture
} from 'three';
import { hill } from '../world/geometry.ts';
import { FENCE, LAMPS } from '../world/layout.ts';
import { rngFrom } from '../rules/rng.ts';
import { mistTexture, printTexture } from './canvases.ts';
import type { Materials } from './materials.ts';

import type { Preset } from './quality.ts';

const UP = new Vector3(0, 1, 0);

/** Huellas de quien juega: un anillo que pisa las más viejas. */
export class Footprints {
    private readonly mesh: InstancedMesh;
    private readonly alien: InstancedMesh;
    private next = 0;

    constructor(scene: Scene, mats: Materials, preset: Preset) {
        const plane = new PlaneGeometry(0.15, 0.31).rotateX(-Math.PI / 2);
        const look = (map: Texture): Material => {
            const m = mats.make(
                {
                    color: 0x0b0806,
                    alphaMap: map,
                    transparent: true,
                    opacity: 0.72,
                    roughness: 0.3,
                    depthWrite: false,
                    polygonOffset: true,
                    polygonOffsetFactor: -2,
                    polygonOffsetUnits: -2
                },
                { ambient: new Color(0.05, 0.07, 0.1) }
            );
            return m;
        };
        this.mesh = new InstancedMesh(plane, look(printTexture(false)), preset.footprints);
        this.alien = new InstancedMesh(plane, look(printTexture(true)), ALIEN.length);
        for (const m of [this.mesh, this.alien]) {
            m.frustumCulled = false;
            m.receiveShadow = true;
            m.renderOrder = 1;
        }
        const hide = new Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < preset.footprints; i++) this.mesh.setMatrixAt(i, hide);
        ALIEN.forEach(([x, z, yaw, left], i) => this.alien.setMatrixAt(i, print(x, z, yaw, left)));
        this.alien.visible = false;
        scene.add(this.mesh, this.alien);
    }
    stamp(x: number, z: number, yaw: number, left: boolean) {
        this.mesh.setMatrixAt(this.next, print(x, z, yaw, left));
        this.mesh.instanceMatrix.needsUpdate = true;
        this.next = (this.next + 1) % this.mesh.count;
    }
    set others(on: boolean) {
        this.alien.visible = on;
    }
}
function print(x: number, z: number, yaw: number, left: boolean): Matrix4 {
    const side = left ? 1 : -1;
    return new Matrix4().compose(
        new Vector3(x - Math.cos(yaw) * 0.1 * side, 0.012, z + Math.sin(yaw) * 0.1 * side),
        new Quaternion().setFromAxisAngle(UP, yaw),
        new Vector3(left ? 1 : -1, 1, 1)
    );
}
/** El recorrido de quien no se ve: sale del bosque, espera frente al cobertizo y termina en el portón. */
const ALIEN: [number, number, number, boolean][] = (() => {
    const route: [number, number][] = [
        [-15.4, -12.6],
        [-12.6, -9.4],
        [-11.6, -6.6],
        [-8.4, -5.6],
        [-4.4, -3.4],
        [0.2, -3],
        [4.6, -3.3],
        [7.6, -3.9],
        [8.8, -4.6]
    ];
    const back: [number, number][] = [
        [8.5, -4],
        [5, -2.7],
        [1.2, -1.2],
        [0.5, 2],
        [0.1, 5],
        [-1, 6.6],
        [-1.75, 7.7]
    ];
    const out: [number, number, number, boolean][] = [];
    for (const line of [route, back]) {
        let left = true;
        let carry = 0;
        for (let i = 0; i + 1 < line.length; i++) {
            const [ax, az] = line[i]!;
            const [bx, bz] = line[i + 1]!;
            const len = Math.hypot(bx - ax, bz - az);
            const yaw = Math.atan2(-(bx - ax), -(bz - az));
            for (let d = carry; d < len; d += 0.58) {
                const wob = Math.sin((ax + d) * 2.1) * 0.05;
                out.push([ax + ((bx - ax) * d) / len + wob, az + ((bz - az) * d) / len - wob, yaw + wob * 2, left]);
                left = !left;
                carry = d + 0.58 - len;
            }
        }
        // Se queda parado, los dos pies juntos.
        const [x, z] = line[line.length - 1]!;
        const yaw = line === route ? 0 : Math.PI;
        out.push([x, z, yaw, true], [x, z, yaw, false]);
    }
    return out;
})();

/** Bancos de bruma baja que siguen a la cámara sin que se note. */
export class Mist {
    private readonly cards: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
    constructor(scene: Scene, count: number) {
        if (!count) return;
        const map = mistTexture();
        const g = new PlaneGeometry(11, 3.4);
        const rng = rngFrom('bruma');
        for (let i = 0; i < count; i++) {
            const m = new Mesh(
                g,
                new MeshBasicMaterial({
                    map,
                    color: 0x4a6484,
                    transparent: true,
                    depthWrite: false,
                    opacity: 0,
                    side: DoubleSide,
                    fog: false
                })
            );
            m.position.set(FENCE.x0 + rng() * 32, 0.7 + rng() * 0.7, FENCE.z0 + rng() * 34);
            m.renderOrder = 3;
            scene.add(m);
            this.cards.push(m);
        }
    }
    update(dt: number, time: number, eye: Vector3, outside: boolean) {
        this.cards.forEach((c, i) => {
            c.position.x += dt * (0.14 + (i % 4) * 0.05);
            if (c.position.x > FENCE.x1 + 5) c.position.x = FENCE.x0 - 5;
            c.rotation.y = Math.atan2(eye.x - c.position.x, eye.z - c.position.z);
            const d = Math.hypot(eye.x - c.position.x, eye.z - c.position.z);
            const inHouse = Math.abs(c.position.x) < 6.5 && c.position.z < -4 && c.position.z > -17;
            const inShed = c.position.x > 4 && c.position.x < 16 && c.position.z < -3 && c.position.z > -13;
            const goal =
                !outside || inHouse || inShed
                    ? 0
                    : 0.34 * Math.min(1, Math.max(0, (d - 3.5) / 5)) * (0.75 + 0.25 * Math.sin(time * 0.2 + i));
            c.material.opacity += (goal - c.material.opacity) * Math.min(1, dt * 1.5);
            c.visible = c.material.opacity > 0.004;
        });
    }
}

const POINT_VERT = /* glsl */ `
attribute vec4 seed;
uniform float uTime, uScale;
uniform vec3 uEye;
varying float vA;
#ifdef DUST
uniform vec3 uFrom, uDir;
uniform float uOn;
#endif
void main(){
#ifdef DUST
    vec3 p = seed.xyz * 9.0 + vec3(uTime * 0.11, -uTime * 0.05, uTime * 0.07) * (0.5 + seed.w);
    p = uEye + mod(p - uEye, 9.0) - 4.5;
    vec3 l = p - uFrom;
    float d = length(l);
    vA = uOn * smoothstep(0.9, 0.97, dot(l / d, uDir)) * smoothstep(5.0, 1.0, d) * smoothstep(0.3, 0.9, d);
    float size = 1.3 + seed.w * 1.5;
#else
    float t = uTime * (1.4 + seed.w * 1.6) + seed.w * 40.0;
    vec3 p = position + vec3(sin(t * 1.3 + seed.x * 9.0), sin(t * 1.9 + seed.y * 7.0) * 0.7, cos(t * 1.1 + seed.z * 8.0)) * (0.14 + 0.24 * seed.w);
    vA = 0.75;
    float size = 2.4;
#endif
    vec4 v = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * v;
    gl_PointSize = clamp(size * uScale / max(0.3, -v.z), 1.0, 7.0);
}`;
const POINT_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main(){
    float r = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(uColor, vA * smoothstep(0.5, 0.15, r));
}`;

const SPARK_VERT = /* glsl */ `
attribute vec4 fly;
uniform float uTime, uScale;
varying float vA;
void main(){
    float t = uTime - fly.w;
    vec3 p = position + fly.xyz * t * (1.0 - 0.3 * min(t, 1.0));
    p.y = max(0.03, p.y - 4.2 * t * t);
    vA = t < 0.0 ? 0.0 : 1.0 - smoothstep(0.35, 1.1, t);
    vec4 v = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * v;
    gl_PointSize = vA <= 0.0 ? 0.0 : clamp(3.4 * uScale / max(0.3, -v.z), 1.5, 9.0);
}`;
/** Chispas y vidrio de los faroles que estallan. */
export class Sparks {
    private readonly points: Points<BufferGeometry, ShaderMaterial>;
    private next = 0;
    private last = -9;
    constructor(
        scene: Scene,
        private readonly each: number
    ) {
        const n = each * 14;
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute('fly', new BufferAttribute(new Float32Array(n * 4).fill(1e6), 4));
        const m = new ShaderMaterial({
            vertexShader: SPARK_VERT,
            fragmentShader: POINT_FRAG,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            uniforms: { uTime: { value: 0 }, uScale: { value: 6 }, uColor: { value: new Color(4, 2, 0.7) } }
        });
        this.points = new Points(g, m);
        this.points.frustumCulled = false;
        this.points.visible = false;
        scene.add(this.points);
    }
    burst(p: readonly number[], time: number) {
        const pos = this.points.geometry.getAttribute('position');
        const fly = this.points.geometry.getAttribute('fly');
        for (let i = 0; i < this.each; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 0.6 + Math.random() * 2.6;
            pos.setXYZ(this.next, p[0]!, p[1]!, p[2]!);
            fly.setXYZW(this.next, Math.cos(a) * v, Math.random() * 3 - 0.6, Math.sin(a) * v, time);
            this.next = (this.next + 1) % pos.count;
        }
        pos.needsUpdate = fly.needsUpdate = true;
        this.last = time;
    }
    update(time: number, height: number) {
        this.points.visible = time - this.last < 1.2;
        this.points.material.uniforms.uTime!.value = time;
        this.points.material.uniforms.uScale!.value = height * 0.006;
    }
    dispose() {
        this.points.geometry.dispose();
        this.points.material.dispose();
    }
}

/** Polvo en el haz de la linterna y polillas en los faroles. */
export class Motes {
    readonly dust: Points<BufferGeometry, ShaderMaterial> | null;
    private readonly moths: Points<BufferGeometry, ShaderMaterial>[] = [];
    constructor(scene: Scene, preset: Preset) {
        const rng = rngFrom('polvo');
        const cloud = (n: number, p: readonly number[], defines: Record<string, number>, color: number) => {
            const g = new BufferGeometry();
            const pos = new Float32Array(n * 3);
            const seed = new Float32Array(n * 4);
            for (let i = 0; i < n; i++) {
                pos.set(p as number[], i * 3);
                seed.set([rng(), rng(), rng(), rng()], i * 4);
            }
            g.setAttribute('position', new BufferAttribute(pos, 3));
            g.setAttribute('seed', new BufferAttribute(seed, 4));
            const m = new ShaderMaterial({
                vertexShader: POINT_VERT,
                fragmentShader: POINT_FRAG,
                defines,
                transparent: true,
                depthWrite: false,
                blending: AdditiveBlending,
                uniforms: {
                    uTime: { value: 0 },
                    uScale: { value: 6 },
                    uEye: { value: new Vector3() },
                    uFrom: { value: new Vector3() },
                    uDir: { value: new Vector3() },
                    uOn: { value: 0 },
                    uColor: { value: new Color(color) }
                }
            });
            const o = new Points(g, m);
            o.frustumCulled = false;
            scene.add(o);
            return o;
        };
        this.dust = preset.dust ? cloud(preset.dust, [0, 0, 0], { DUST: 1 }, 0xfff0d6) : null;
        if (!preset.moths) return;
        for (const l of LAMPS) {
            if (l.zone !== 'afuera' || l.electric) continue;
            const o = cloud(preset.moths, l.p, {}, 0xd9a05a);
            o.name = l.id;
            this.moths.push(o);
        }
    }
    update(time: number, height: number, eye: Vector3, from: Vector3, dir: Vector3, flash: number, lit: (id: string) => boolean) {
        for (const o of [this.dust, ...this.moths]) {
            if (!o) continue;
            const u = o.material.uniforms;
            u.uTime!.value = time;
            u.uScale!.value = height * 0.006;
            u.uEye!.value.copy(eye);
            u.uFrom!.value.copy(from);
            u.uDir!.value.copy(dir);
            u.uOn!.value = flash * 0.6;
            o.visible =
                o === this.dust
                    ? flash > 0
                    : lit(o.name) &&
                      eye.distanceTo(
                          new Vector3(...(o.geometry.getAttribute('position').array.slice(0, 3) as unknown as [number, number, number]))
                      ) < 14;
        }
    }
}

/** Humo del escape. */
export class Smoke {
    private readonly puffs: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
    constructor(
        scene: Scene,
        private readonly from: Vector3,
        count: number
    ) {
        const map = mistTexture();
        for (let i = 0; i < count; i++) {
            const m = new Mesh(
                new PlaneGeometry(0.9, 0.6),
                new MeshBasicMaterial({ map, color: 0x8a8d90, transparent: true, depthWrite: false, opacity: 0 })
            );
            m.visible = false;
            m.renderOrder = 4;
            scene.add(m);
            this.puffs.push(m);
        }
    }
    update(time: number, on: boolean, eye: Vector3) {
        this.puffs.forEach((m, i) => {
            m.visible = on;
            if (!on) return;
            const t = (time * 0.32 + i / this.puffs.length) % 1;
            m.position.set(this.from.x + t * 0.35, this.from.y + t * 1.5, this.from.z + Math.sin(i * 3 + t * 3) * 0.12);
            m.scale.setScalar(0.3 + t * 1.5);
            m.lookAt(eye);
            m.material.opacity = Math.sin(t * Math.PI) * 0.5;
        });
    }
}

export const MOON = new Vector3(-13, 17, 27).normalize();
export function sky(fog: Color): Mesh<SphereGeometry, ShaderMaterial> {
    const m = new Mesh(
        new SphereGeometry(140, 32, 20),
        new ShaderMaterial({
            side: BackSide,
            depthWrite: false,
            fog: false,
            uniforms: { uTime: { value: 0 }, uFog: { value: fog }, uMoon: { value: MOON } },
            vertexShader:
                'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
            fragmentShader: /* glsl */ `
            varying vec3 vD;
            uniform vec3 uFog, uMoon;
            uniform float uTime;
            float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
            void main(){
                vec3 d = normalize(vD);
                float up = clamp(d.y, 0.0, 1.0);
                vec3 c = mix(uFog, vec3(0.008, 0.014, 0.03), smoothstep(0.0, 0.5, up));
                vec2 q = d.xz / (d.y + 0.25) * 2.2 + uTime * 0.006;
                float cloud = n(q) * 0.5 + n(q * 2.1 + 3.0) * 0.28 + n(q * 4.3) * 0.15 + n(q * 9.0) * 0.07;
                float cover = smoothstep(0.42, 0.72, cloud);
                float m = dot(d, uMoon);
                float halo = pow(max(0.0, m), 90.0) * 0.16 + pow(max(0.0, m), 9.0) * 0.035;
                vec2 g = d.xz / (d.y + 0.4) * 90.0;
                float star = step(0.9965, h(floor(g))) * smoothstep(0.4, 0.0, length(fract(g) - 0.5));
                c += star * (1.0 - cover) * up * vec3(0.5, 0.6, 0.8);
                c += vec3(0.55, 0.7, 1.0) * halo * (1.0 + cover * 1.4);
                float disc = smoothstep(0.99962, 0.99974, m);
                c = mix(c, vec3(1.5, 1.6, 1.7) * (0.75 + 0.25 * n(d.xy * 90.0)), disc * (1.0 - cover * 0.75));
                c = mix(c, c * 0.7 + vec3(0.02, 0.028, 0.045), cover * 0.7 * smoothstep(0.02, 0.3, up));
                gl_FragColor = vec4(c, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
        })
    );
    m.renderOrder = -10;
    m.frustumCulled = false;
    return m;
}

/** Textura de siluetas de pino para el bosque lejano, dibujada desde el modelo. */
export function treeLine(scene: Scene, texture: Texture, count: number) {
    const a = new PlaneGeometry(0.62, 1).translate(0, 0.5, 0);
    const g = new BufferGeometry();
    const b = a.clone().rotateY(Math.PI / 2);
    const join = (n: string, size: number) => {
        const p = a.getAttribute(n).array;
        const q = b.getAttribute(n).array;
        g.setAttribute(n, new BufferAttribute(new Float32Array([...p, ...q]), size));
    };
    join('position', 3);
    join('uv', 2);
    const idx = [...a.index!.array];
    g.setIndex([...idx, ...idx.map((i) => i + 4)]);
    const mesh = new InstancedMesh(g, new MeshBasicMaterial({ map: texture, alphaTest: 0.35, side: DoubleSide, color: 0xffffff }), count);
    const rng = rngFrom('lejos');
    const o = new Object3D();
    for (let i = 0; i < count; i++) {
        const t = (i + rng() * 0.8) / count;
        const around = ringPoint(t, 7 + rng() * 17);
        if (Math.abs(around[0]) < 5 && around[1] > 0) around[0] = Math.sign(around[0] || 1) * (5 + rng() * 5);
        o.position.set(around[0], hill(around[0], around[1]) - 0.3, around[1]);
        o.rotation.y = rng() * 3;
        o.scale.setScalar(10 + rng() * 6);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        const shade = 0.55 + rng() * 0.5;
        mesh.setColorAt(i, new Color(shade, shade, shade));
    }
    mesh.computeBoundingSphere();
    scene.add(mesh);
}
/** Punto a `out` metros por fuera de la valla; `t` recorre el perímetro. */
export function ringPoint(t: number, out: number): [number, number] {
    const w = FENCE.x1 - FENCE.x0;
    const h = FENCE.z1 - FENCE.z0;
    let d = (t % 1) * 2 * (w + h);
    const k = 1 + out / 16;
    const cx = 0;
    const cz = (FENCE.z0 + FENCE.z1) / 2;
    let x: number;
    let z: number;
    if (d < w) [x, z] = [FENCE.x0 + d, FENCE.z0];
    else if ((d -= w) < h) [x, z] = [FENCE.x1, FENCE.z0 + d];
    else if ((d -= h) < w) [x, z] = [FENCE.x1 - d, FENCE.z1];
    else [x, z] = [FENCE.x0, FENCE.z1 - (d - w)];
    return [cx + (x - cx) * k, cz + (z - cz) * k];
}
