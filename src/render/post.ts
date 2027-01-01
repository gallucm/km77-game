// Efectos de pantalla de Media y Alta: niebla iluminada, oclusión, resplandor y color.
import {
    BufferGeometry,
    DepthTexture,
    Float32BufferAttribute,
    HalfFloatType,
    LinearFilter,
    Matrix4,
    Mesh,
    NoBlending,
    OrthographicCamera,
    ShaderMaterial,
    UnsignedIntType,
    Vector2,
    Vector3,
    WebGLRenderTarget,
    type PerspectiveCamera,
    type Scene,
    type Texture,
    type WebGLRenderer
} from 'three';
import type { Preset } from './quality.ts';

export const MAX_GLOWS = 10;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms'], defines = {}) =>
    new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader,
        uniforms,
        defines,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending
    });

const AIR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uInvProj, uCamera;
uniform vec3 uEye, uFlashPos, uFlashDir;
uniform vec4 uLampPos[${MAX_GLOWS}];
uniform vec3 uLampColor[${MAX_GLOWS}];
uniform float uTime, uFlash, uAir;
uniform vec2 uPixel;
vec3 viewAt(vec2 uv){
    vec4 p = uInvProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
}
float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float n3(vec3 p){ return sin(p.x * 1.1 + sin(p.y * 1.7)) * cos(p.z * 1.3 + sin(p.x * 0.8)) * 0.5 + 0.5; }
void main(){
    vec3 v = viewAt(vUv);
    float far = min(length(v), 60.0);
    vec3 dir = normalize((uCamera * vec4(normalize(v), 0.0)).xyz);
    vec3 glow = vec3(0.0);
    // Luz de cada farol dispersa en el aire, con la integral exacta a lo largo de la mirada.
    for (int i = 0; i < ${MAX_GLOWS}; i++) {
        vec3 q = uLampPos[i].xyz - uEye;
        float b = dot(q, dir);
        float h = sqrt(max(0.0025, dot(q, q) - b * b));
        float s = (atan((far - b) / h) + atan(b / h)) / h;
        glow += uLampColor[i] * max(0.0, s - 0.16) * smoothstep(uLampPos[i].w, 0.0, h);
    }
    glow *= uAir;
    float noise = hash(gl_FragCoord.xy);
#if BEAM > 0
    if (uFlash > 0.0) {
        float reach = min(far, 13.0);
        float step = reach / float(BEAM);
        float sum = 0.0;
        for (int i = 0; i < BEAM; i++) {
            vec3 p = uEye + dir * step * (float(i) + noise);
            vec3 l = p - uFlashPos;
            float d = length(l);
            float c = dot(l / d, uFlashDir);
            float cone = smoothstep(0.885, 0.975, c);
            float fog = 0.55 + 0.9 * n3(p * 1.4 + vec3(uTime * 0.25, -uTime * 0.05, uTime * 0.12));
            sum += cone * fog / (1.0 + d * d * 0.22) * step;
        }
        glow += vec3(1.0, 0.93, 0.8) * sum * 0.03 * uFlash;
    }
#endif
    float ao = 1.0;
#ifdef AO
    if (v.z > -24.0) {
        vec3 dx = dFdx(v), dy = dFdy(v);
        vec3 n = normalize(cross(dx, dy));
        float r = 0.42;
        float px = clamp(r / -v.z * 0.9, 0.004, 0.16);
        float occ = 0.0;
        float a0 = noise * 6.2831;
        for (int i = 0; i < 11; i++) {
            float f = (float(i) + 0.5) / 11.0;
            float a = a0 + float(i) * 2.39996;
            vec2 o = vec2(cos(a), sin(a) * uPixel.y / uPixel.x) * px * f;
            vec3 s = viewAt(vUv + o) - v;
            float d = length(s);
            occ += max(0.0, dot(s / max(d, 1e-4), n) - 0.16) * smoothstep(r * 1.6, 0.0, d);
        }
        ao = clamp(1.0 - occ * 0.22, 0.25, 1.0);
        ao = mix(ao, 1.0, smoothstep(14.0, 24.0, -v.z));
    }
#endif
    gl_FragColor = vec4(glow, ao);
}`;

const DOWN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uPixel;
uniform float uCut;
void main(){
    vec3 c = texture2D(tMap, vUv).rgb * 4.0;
    c += texture2D(tMap, vUv + uPixel * vec2(1, 1)).rgb + texture2D(tMap, vUv + uPixel * vec2(-1, 1)).rgb;
    c += texture2D(tMap, vUv + uPixel * vec2(1, -1)).rgb + texture2D(tMap, vUv + uPixel * vec2(-1, -1)).rgb;
    c = min(c / 8.0, vec3(12.0));
    float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * smoothstep(uCut, uCut * 2.2 + 0.001, l), 1.0);
}`;
const UP = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tAdd;
uniform vec2 uPixel;
void main(){
    vec3 c = vec3(0.0);
    for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7854;
        c += texture2D(tMap, vUv + vec2(cos(a), sin(a)) * uPixel * 1.6).rgb;
    }
    gl_FragColor = vec4(c / 8.0 + texture2D(tAdd, vUv).rgb, 1.0);
}`;
const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tAir, tBloom;
uniform vec2 uAirPixel;
uniform float uExposure, uTime, uGrain;
vec3 aces(vec3 x){
    const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    x = a * x / 0.6;
    x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
    return clamp(b * x, 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
    vec3 c = texture2D(tMap, vUv).rgb;
    vec4 air = vec4(0.0);
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) air += texture2D(tAir, vUv + (vec2(i, j) - 0.5) * uAirPixel);
    air /= 16.0;
    c = c * air.a + air.rgb;
    c += texture2D(tBloom, vUv).rgb * 0.16;
    c = aces(c * uExposure);
    // Sombras frías, luces cálidas.
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, c * vec3(0.86, 0.98, 1.16), (1.0 - smoothstep(0.0, 0.35, l)) * 0.55);
    c = mix(c, c * vec3(1.05, 1.0, 0.93), smoothstep(0.3, 0.9, l) * 0.6);
    c = mix(vec3(l), c, 1.06);
    vec2 q = vUv - 0.5;
    c *= 1.0 - smoothstep(0.32, 0.86, length(q * vec2(1.06, 1.0))) * 0.62;
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
    gl_FragColor = vec4(c, 1.0);
}`;

export interface Glow {
    p: Vector3;
    r: number;
    g: number;
    b: number;
    reach: number;
}

export class Post {
    private readonly quad: Mesh<BufferGeometry, ShaderMaterial>;
    private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    private readonly main: WebGLRenderTarget;
    private readonly air: WebGLRenderTarget;
    private readonly chain: WebGLRenderTarget[] = [];
    private readonly ups: WebGLRenderTarget[] = [];
    private readonly airMat: ShaderMaterial;
    private readonly downMat: ShaderMaterial;
    private readonly upMat: ShaderMaterial;
    private readonly finalMat: ShaderMaterial;

    constructor(private readonly preset: Preset) {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
        this.main = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: preset.samples });
        this.main.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
        const soft = { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter };
        this.air = new WebGLRenderTarget(4, 4, soft);
        for (let i = 0; i < 5; i++) {
            this.chain.push(new WebGLRenderTarget(4, 4, soft));
            this.ups.push(new WebGLRenderTarget(4, 4, soft));
        }
        this.airMat = pass(
            AIR,
            {
                tDepth: { value: this.main.depthTexture },
                uInvProj: { value: new Matrix4() },
                uCamera: { value: new Matrix4() },
                uEye: { value: new Vector3() },
                uFlashPos: { value: new Vector3() },
                uFlashDir: { value: new Vector3() },
                uLampPos: { value: new Float32Array(MAX_GLOWS * 4) },
                uLampColor: { value: new Float32Array(MAX_GLOWS * 3) },
                uTime: { value: 0 },
                uFlash: { value: 0 },
                uAir: { value: 0.0023 },
                uPixel: { value: new Vector2() }
            },
            { BEAM: preset.beam, ...(preset.ao ? { AO: 1 } : {}) }
        );
        this.downMat = pass(DOWN, { tMap: { value: null }, uPixel: { value: new Vector2() }, uCut: { value: 0 } });
        this.upMat = pass(UP, { tMap: { value: null }, tAdd: { value: null }, uPixel: { value: new Vector2() } });
        this.finalMat = pass(FINAL, {
            tMap: { value: this.main.texture },
            tAir: { value: this.air.texture },
            tBloom: { value: this.ups[0]!.texture },
            uAirPixel: { value: new Vector2() },
            uExposure: { value: 1 },
            uTime: { value: 0 },
            uGrain: { value: 0.03 }
        });
        this.quad = new Mesh(g, this.finalMat);
        this.quad.frustumCulled = false;
    }

    resize(w: number, h: number) {
        this.main.setSize(w, h);
        const aw = Math.max(2, w >> 1);
        const ah = Math.max(2, h >> 1);
        this.air.setSize(aw, ah);
        this.airMat.uniforms.uPixel!.value.set(1 / aw, 1 / ah);
        this.finalMat.uniforms.uAirPixel!.value.set(1 / aw, 1 / ah);
        this.chain.forEach((t, i) => {
            t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)));
            this.ups[i]!.setSize(t.width, t.height);
        });
    }

    private draw(r: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null) {
        this.quad.material = m;
        r.setRenderTarget(to);
        r.render(this.quad, this.camera);
    }

    render(
        r: WebGLRenderer,
        scene: Scene,
        camera: PerspectiveCamera,
        o: { glows: Glow[]; flash: number; flashPos: Vector3; flashDir: Vector3; time: number; exposure: number }
    ) {
        r.setRenderTarget(this.main);
        r.render(scene, camera);
        const u = this.airMat.uniforms;
        u.uInvProj!.value.copy(camera.projectionMatrixInverse);
        u.uCamera!.value.copy(camera.matrixWorld);
        u.uEye!.value.setFromMatrixPosition(camera.matrixWorld);
        u.uFlashPos!.value.copy(o.flashPos);
        u.uFlashDir!.value.copy(o.flashDir);
        u.uFlash!.value = o.flash;
        u.uTime!.value = o.time;
        const pos = u.uLampPos!.value as Float32Array;
        const col = u.uLampColor!.value as Float32Array;
        for (let i = 0; i < MAX_GLOWS; i++) {
            const g = o.glows[i];
            pos.set(g ? [g.p.x, g.p.y, g.p.z, g.reach] : [0, -99, 0, 1], i * 4);
            col.set(g ? [g.r, g.g, g.b] : [0, 0, 0], i * 3);
        }
        this.draw(r, this.airMat, this.air);
        if (this.preset.bloom) {
            let from: { texture: Texture; width: number; height: number } = this.main;
            this.chain.forEach((t, i) => {
                const d = this.downMat.uniforms;
                d.tMap!.value = from.texture;
                d.uPixel!.value.set(1 / from.width, 1 / from.height);
                d.uCut!.value = i === 0 ? 0.55 : 0;
                this.draw(r, this.downMat, t);
                from = t;
            });
            for (let i = this.chain.length - 2; i >= 0; i--) {
                const src = i === this.chain.length - 2 ? this.chain[i + 1]! : this.ups[i + 1]!;
                const q = this.upMat.uniforms;
                q.tMap!.value = src.texture;
                q.tAdd!.value = this.chain[i]!.texture;
                q.uPixel!.value.set(1 / src.width, 1 / src.height);
                this.draw(r, this.upMat, this.ups[i]!);
            }
        }
        this.finalMat.uniforms.uTime!.value = o.time;
        this.finalMat.uniforms.uExposure!.value = o.exposure;
        this.draw(r, this.finalMat, null);
    }

    dispose() {
        this.main.depthTexture?.dispose();
        [this.main, this.air, ...this.chain, ...this.ups].forEach((t) => t.dispose());
        [this.airMat, this.downMat, this.upMat, this.finalMat].forEach((m) => m.dispose());
        this.quad.geometry.dispose();
    }
}
