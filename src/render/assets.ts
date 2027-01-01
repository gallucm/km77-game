// Carga de imágenes y modelos. Si algo falla, se usa un reemplazo y la partida sigue.
import {
    BufferAttribute,
    BufferGeometry,
    CanvasTexture,
    FileLoader,
    LinearSRGBColorSpace,
    Mesh,
    RepeatWrapping,
    SRGBColorSpace,
    Texture,
    TextureLoader,
    type Object3D
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = `${import.meta.env.BASE_URL}assets/`;
export const IMAGES = {
    pared: 'surfaces/pared-tablas.webp',
    piso: 'surfaces/piso-tablas.webp',
    marco: 'surfaces/madera-marcos.webp',
    piedra: 'surfaces/piedra.webp',
    chapa: 'surfaces/techo-chapa.webp',
    valla: 'surfaces/valla-tablones.webp',
    corteza: 'surfaces/corteza.webp',
    bosque: 'ground/suelo-bosque.webp',
    camino: 'ground/suelo-camino.webp',
    ventana: 'cabin/ventana.webp',
    ventanaLuz: 'cabin/ventana-luz.webp',
    lamina: 'cabin/mapa-pared.webp',
    croquis: 'documents/croquis.webp',
    registro: 'documents/registro.webp',
    puertaCabana: 'doors/puerta-cabana.webp',
    puertaCobertizo: 'doors/puerta-cobertizo.webp',
    puertaSotano: 'doors/puerta-interior.webp',
    chapaPosta: 'signs/chapa-posta.webp',
    cuero: 'player/cuero-guante.webp',
    tela: 'player/tela-campera.webp'
} as const;
const RELIEF = {
    pared: 'relieve/pared-tablas.webp',
    piso: 'relieve/piso-tablas.webp',
    marco: 'relieve/madera-marcos.webp',
    piedra: 'relieve/piedra.webp',
    chapa: 'relieve/techo-chapa.webp',
    valla: 'relieve/valla-tablones.webp',
    corteza: 'relieve/corteza.webp',
    bosque: 'relieve/suelo-bosque.webp',
    camino: 'relieve/suelo-camino.webp'
} as const;
const MODELS = {
    pinoAlto: 'trees/pino-alto.glb',
    pinoAbierto: 'trees/pino-abierto.glb',
    pasto: 'grass/pasto-del-bosque.glb',
    llaveCobertizo: 'keys/cobertizo.glb',
    llaveSotano: 'keys/sotano.glb',
    manivela: 'crank/manivela.glb',
    generador: 'props/generador.glb',
    linterna: 'player/linterna.glb'
} as const;
export type ImageId = keyof typeof IMAGES;
export type ReliefId = keyof typeof RELIEF;
export type ModelId = keyof typeof MODELS;

export class Assets {
    readonly images = new Map<ImageId, Texture>();
    readonly reliefs = new Map<ReliefId, Texture>();
    readonly models = new Map<ModelId, Object3D>();
    light: ArrayBuffer | null = null;
    readonly failed: string[] = [];
    private done = 0;
    private total = 1;
    private reliefJob: Promise<void> | null = null;
    onProgress: (ratio: number) => void = () => {};

    private async track<T>(name: string, job: Promise<T>): Promise<T | null> {
        try {
            return await job;
        } catch {
            this.failed.push(name);
            return null;
        } finally {
            this.done++;
            this.onProgress(Math.min(1, this.done / this.total));
        }
    }

    async load(): Promise<void> {
        const textures = new TextureLoader();
        const gltf = new GLTFLoader();
        // Las imágenes de los modelos se leen con <img>, que funciona también donde fetch(blob:) está bloqueado.
        gltf.register((parser) => {
            (parser as unknown as { textureLoader: TextureLoader }).textureLoader = new TextureLoader();
            return { name: 'KM17_img' };
        });
        // Un reintento: en conexiones flojas suele alcanzar.
        const twice = <T>(run: () => Promise<T>) => run().catch(run);
        const jobs: Promise<unknown>[] = [];
        const images = Object.entries(IMAGES) as [ImageId, string][];
        const models = Object.entries(MODELS) as [ModelId, string][];
        this.total = images.length + models.length + 1;
        for (const [id, path] of images) {
            jobs.push(
                this.track(
                    path,
                    twice(() => textures.loadAsync(BASE + path))
                ).then((t) => {
                    if (t) this.images.set(id, repeat(t, SRGBColorSpace));
                })
            );
        }
        for (const [id, path] of models) {
            jobs.push(
                this.track(
                    path,
                    twice(async () => gltf.parseAsync(await bytes(path), ''))
                ).then((m) => {
                    if (m) this.models.set(id, m.scene);
                })
            );
        }
        jobs.push(
            this.track(
                'luz.bin',
                twice(() => bytes('luz.bin'))
            ).then((b) => {
                this.light = b;
            })
        );
        await Promise.all(jobs);
    }

    /** Los relieves solo hacen falta en Media y Alta. */
    loadReliefs(): Promise<void> {
        this.reliefJob ??= (async () => {
            const loader = new TextureLoader();
            await Promise.all(
                (Object.entries(RELIEF) as [ReliefId, string][]).map(async ([id, path]) => {
                    try {
                        this.reliefs.set(id, repeat(await loader.loadAsync(BASE + path), LinearSRGBColorSpace));
                    } catch {
                        this.failed.push(path);
                    }
                })
            );
        })();
        return this.reliefJob;
    }

    image(id: ImageId): Texture {
        let t = this.images.get(id);
        if (!t) {
            t = repeat(plain(), SRGBColorSpace);
            this.images.set(id, t);
        }
        return t;
    }

    /** Mallas de un modelo con su transformación ya aplicada. */
    meshes(id: ModelId): { geometry: BufferGeometry; material: string; map: Texture | null; name: string }[] {
        const root = this.models.get(id);
        if (!root) return [];
        root.updateMatrixWorld(true);
        const out: { geometry: BufferGeometry; material: string; map: Texture | null; name: string }[] = [];
        root.traverse((o) => {
            if (!(o instanceof Mesh)) return;
            const m = o.material as { name: string; map?: Texture | null };
            out.push({
                geometry: dequantize(o.geometry as BufferGeometry).applyMatrix4(o.matrixWorld),
                material: m.name,
                map: m.map ?? null,
                name: o.name || o.parent?.name || ''
            });
        });
        return out;
    }
}

let pack: Promise<Record<string, string>> | null = null;
/**
 * Modelos y luz. La vista privada no sirve archivos .glb ni .bin a cualquier visita,
 * así que `npm run build:vista` los junta en un solo JSON.
 */
async function bytes(path: string): Promise<ArrayBuffer> {
    if (import.meta.env.MODE !== 'vista') {
        return (await new FileLoader().setResponseType('arraybuffer').loadAsync(BASE + path)) as ArrayBuffer;
    }
    pack ??= new FileLoader()
        .setResponseType('json')
        .loadAsync(`${BASE}modelos.json`)
        .catch((e) => {
            pack = null;
            throw e;
        }) as unknown as Promise<Record<string, string>>;
    const text = atob((await pack)[path]!);
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out.buffer;
}

function repeat(t: Texture, space: string): Texture {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = space;
    return t;
}
function plain(): Texture {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const x = c.getContext('2d')!;
    x.fillStyle = '#6a5a4a';
    x.fillRect(0, 0, 4, 4);
    return new CanvasTexture(c);
}
/** applyMatrix4 necesita decimales: los modelos vienen con enteros comprimidos. */
function dequantize(source: BufferGeometry): BufferGeometry {
    const g = source.clone();
    for (const name of ['position', 'normal', 'uv']) {
        const a = g.getAttribute(name);
        if (!a || a.array instanceof Float32Array) continue;
        const f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
        g.setAttribute(name, new BufferAttribute(f, a.itemSize));
    }
    return g;
}
