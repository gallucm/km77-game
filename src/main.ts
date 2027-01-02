import './style.css';
import { Sound } from './audio/sound.ts';
import { Assets, bytes } from './render/assets.ts';
import type { Quality } from './render/quality.ts';
import { CAPTURE } from './render/capture.ts';
import { LampRig } from './render/lamps.ts';
import { View, createRenderer, type Pose } from './render/view.ts';
import { condition, CRAWL, RUN_AGAIN, type Condition } from './rules/body.ts';
import type { CellId } from './rules/draw.ts';
import * as R from './rules/game.ts';
import { entryOf } from './rules/online.ts';
import { newNight } from './rules/rng.ts';
import * as S from './rules/save.ts';
import { breathe, fresh } from './rules/stamina.ts';
import * as T from './rules/texts.ts';
import { burn, charge, FIRST_LIGHT, hasLight, torchPower, WEAK_LIGHT } from './rules/torch.ts';
import * as O from './online.ts';
import { loadSettings, openStore, saveSettings, type Settings } from './settings.ts';
import { el } from './ui/dom.ts';
import { playEnding, playGameOver, playIntro } from './ui/chalkboard.ts';
import { Screens, goalNode, time, type MenuState } from './ui/screens.ts';
import * as L from './world/layout.ts';
import { aim, eyeAt, obstaclesFor, rayBox, sees, walk } from './world/physics.ts';

const $ = (id: string) => document.getElementById(id)!;
const canvas = $('escena') as HTMLCanvasElement;
const hud = $('hud');
const veil = $('velo');
const { store, lasting } = openStore();
const settings = loadSettings(store);
const sound = new Sound();
const assets = new Assets();
sound.preload(bytes);

type Mode = 'menu' | 'intro' | 'juego' | 'pantalla' | 'final';
let mode: Mode = 'menu';
let game: R.Game | null = null;
let notice: string | null = null;
let suggest: Quality | null = null;
let view: View | null = null;
let loaded = 0;
let ready = false;
let walls: L.Aabb[] = [];
let spots: L.Spot[] = [];
let target: R.TargetId | null = null;
let inRun = false;
let saveWarned = false;

const body = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bob: 0, stride: 0, left: true, view: 0 };
const keys = new Set<string>();
let air = fresh();
let pantAt = 0;
/** Segundos desde que arranca el auto, o -1. */
let carTime = -1;
/** Cuenta atrás del golpe al volver al portón, o -1. */
let knockIn = -1;
const passed = new Set<string>();
/** Letras del nombre que ya se escucharon escribir. */
let written = 0;
/** Cómo está el cuerpo en este cuadro. Cambia solo en locura. */
let fit: Condition = condition('media', 0);
/** Cuántos faroles ya estallaron y segundos desde que empezó. -1: no está pasando. */
let blast = { time: -1, done: 0 };
let groanAt = 0;
let beatAt = 0;
let warned = false;
/** Segundos de la captura, o -1. */
let captureTime = -1;
/** Altura de los ojos: 0,38 m en el suelo. */
const tall = () => 0.38 + (L.EYE - 0.38) * fit.stand;

// --- Interfaz en juego ------------------------------------------------------
const cross = el('div', { class: 'mira' });
const action = el('p', { class: 'accion' });
const goalBox = el('div', { class: 'objetivo' });
const torch = el('p', { class: 'linterna' });
const toasts = el('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' });
const resume = el('p', { class: 'retomar', hidden: true });
const nameBox = el('p', { class: 'nombre-bosque', hidden: true });
const timer = el('p', { class: 'contador', role: 'timer', 'aria-label': 'Tiempo de la partida' });
const corner = el('div', { class: 'esquina' }, timer, nameBox);
const pain = el('div', { class: 'dolor', 'aria-hidden': 'true' });
const marks = new Map<R.TargetId, HTMLElement>();
const breathFill = el('i', {});
const breathBar = el('div', { class: 'aire', 'aria-hidden': 'true' }, breathFill);
hud.append(pain, corner, goalBox, cross, action, torch, toasts, resume, breathBar);

function say(text: string, caption = false) {
    if (caption && !settings.captions) return;
    const p = el('p', { class: caption ? 'sonido' : '' }, text);
    toasts.append(p);
    while (toasts.children.length > 3) toasts.firstElementChild!.remove();
    setTimeout(() => p.remove(), 4500);
}
let goalShown = '';
function drawGoal() {
    if (!game) return;
    const goal = R.objective(game);
    const key = JSON.stringify(goal);
    if (key === goalShown) return;
    goalShown = key;
    goalBox.replaceChildren(...goalNode(goal).childNodes);
}
/** El mismo tiempo que va al ranking: corre al jugar y al leer, no en pausa. */
function drawTimer() {
    if (!game) return;
    const text = time(game.time);
    if (timer.textContent !== text) timer.textContent = text;
}
let torchShown = '';
const gaugeFill = el('i', {});
const gaugeText = el('span', {});
const gauge = el('span', { class: 'bateria', role: 'img' }, el('span', { class: 'bateria-caja' }, gaugeFill), gaugeText);
function drawTorch() {
    const g = game && R.mad(game) ? game : null;
    const percent = g ? Math.ceil(charge(g) * 100) : -1;
    const key = `${view?.flashOn}/${percent}`;
    if (key === torchShown) return;
    torchShown = key;
    torch.classList.toggle('floja', !!g && g.battery < FIRST_LIGHT);
    torch.classList.toggle('agotandose', !!g && g.battery < WEAK_LIGHT);
    if (g) {
        gaugeFill.style.transform = `scaleX(${charge(g).toFixed(3)})`;
        gaugeText.textContent = `${percent} %`;
        gauge.setAttribute('aria-label', `Batería: ${percent} %`);
    }
    torch.replaceChildren(
        ...(g ? [gauge] : []),
        el('kbd', {}, 'F'),
        percent === 0 ? 'Linterna sin pila' : view?.flashOn ? 'Linterna encendida' : 'Linterna'
    );
}
/** En locura el nombre a medio escribir es el reloj: queda a la vista. */
function drawName() {
    nameBox.hidden = !game || !R.mad(game);
    if (game) nameBox.textContent = T.onGlass(game.name, R.letters(game));
}
const LABEL: Record<Exclude<R.TargetId, CellId>, string | ((g: R.Game) => string)> = {
    'placa-entrada': 'Leer placa',
    'placa-luz': 'Leer placa',
    'placa-maquina': 'Leer placa',
    'placa-agua': 'Leer placa',
    croquis: 'Leer croquis',
    hoja: 'Leer hoja',
    registro: 'Leer registro',
    lamina: 'Mirar lámina',
    cartel: 'Leer cartel',
    'llave-cobertizo': 'Agarrar llave',
    'llave-sotano': 'Agarrar llave',
    fusible: 'Agarrar fusible',
    bidon: 'Agarrar bidón',
    manivela: 'Agarrar manivela',
    panel: 'Usar panel',
    seguro: (g) => (g.lockFree ? 'Seguro liberado' : g.crank ? 'Girar manivela' : 'Usar seguro manual'),
    generador: (g) => (g.power ? 'Generador en marcha' : g.fuse && g.fuel ? 'Encender generador' : 'Revisar generador'),
    'puerta-cabana': 'Abrir puerta',
    'puerta-cobertizo': 'Abrir cobertizo',
    'puerta-sotano': 'Abrir compuerta'
};

// --- Pantallas --------------------------------------------------------------
const screens = new Screens($('pantalla'), {
    play: () => void play(),
    newGame: (night) => void startNew(night),
    settings: change,
    close: () => closeScreen(),
    useItem(item, at) {
        if (!game) return;
        const out = R.useItem(game, item, at);
        closeScreen();
        react(out, at);
    },
    swap(i, j) {
        if (!game) return;
        R.swapNotes(game, i, j);
        persist();
    },
    code(code) {
        if (!game) return;
        const out = R.tryCode(game, code);
        if (out.opened) closeScreen();
        react(out, 'panel');
        if (mode === 'pantalla') screens.panel(game, out.text ?? null);
    },
    key: () => sound.key(),
    reread(doc) {
        if (game) {
            sound.paper();
            screens.read(game, doc);
        }
    },
    menu: () => showMenu(),
    own: (d, lost) => O.ownRow(store, d, lost),
    top: (d, fresh) => O.readTop(d, fresh),
    suggestDone() {
        suggest = null;
        showMenu();
    }
});
screens.settingsNow = () => settings;
const menuState = (): MenuState => ({ mode: inRun ? 'pausa' : 'inicio', game, notice, suggest: inRun ? null : suggest, lasting });

function showMenu() {
    mode = 'menu';
    hud.hidden = true;
    keys.clear();
    unlock();
    if (!inRun) veil.classList.remove('puesto');
    screens.menu(menuState());
    if (inRun) sound.pause(true);
}
function openScreen() {
    mode = 'pantalla';
    document.body.classList.add('con-pantalla');
    keys.clear();
    hud.hidden = false;
    action.textContent = '';
    unlock();
}
function closeScreen() {
    if (mode !== 'pantalla') return;
    screens.hide();
    toGame();
}
function toGame() {
    mode = 'juego';
    document.body.classList.remove('con-pantalla');
    hud.hidden = false;
    drawGoal();
    drawTimer();
    drawName();
    drawTorch();
    lock();
}

function change(c: Partial<Settings>) {
    Object.assign(settings, c);
    saveSettings(store, settings);
    applySettings();
    if (c.quality && ready && view?.quality !== c.quality) void buildView();
}
function applySettings() {
    document.documentElement.style.setProperty('--texto', String(settings.text));
    sound.setVolumes(settings);
    sound.setQuality(settings.quality);
    if (view) {
        view.brightness = settings.brightness;
        view.lamps.calm = settings.calm;
    }
}

// --- Mouse ------------------------------------------------------------------
let releasing = false;
let lockFails = 0;
const locked = () => document.pointerLockElement === canvas;
function lock() {
    canvas.focus({ preventScroll: true });
    if (locked()) return;
    try {
        const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        p?.catch(() => lockFails++);
    } catch {
        lockFails++;
    }
}
function unlock() {
    if (!locked()) return;
    releasing = true;
    document.exitPointerLock();
}
document.addEventListener('pointerlockchange', () => {
    if (locked()) {
        lockFails = 0;
        releasing = false;
        return;
    }
    if (!releasing && mode === 'juego') showMenu();
    releasing = false;
});
document.addEventListener('pointerlockerror', () => lockFails++);
canvas.addEventListener('pointerdown', () => {
    if (mode === 'juego' && !locked()) lock();
});
document.addEventListener('mousemove', (e) => {
    if (mode !== 'juego' || (!locked() && !(e.buttons & 1))) return;
    // Algunos navegadores mandan un salto enorme al capturar el mouse.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    const k = 0.0021 * settings.sensitivity;
    body.yaw -= e.movementX * k;
    body.pitch = Math.max(-1.45, Math.min(1.45, body.pitch - e.movementY * k));
});

// --- Teclado ----------------------------------------------------------------
document.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' && (mode === 'juego' || screens.open === 'mochila')) {
        e.preventDefault();
        if (e.repeat || !game) return;
        if (mode === 'juego') {
            openScreen();
            screens.backpack(game, null, null);
        } else closeScreen();
        return;
    }
    if (e.code === 'Escape' && !e.repeat) {
        if (mode === 'pantalla') closeScreen();
        else if (mode === 'juego') showMenu();
        else if (mode === 'menu' && !screens.back() && inRun) void play();
        return;
    }
    if (mode !== 'juego' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) {
        e.preventDefault();
        keys.add(e.code);
    } else if (e.repeat) return;
    else if (e.code === 'KeyE') use();
    else if (e.code === 'KeyF' && view) {
        view.flashOn = !view.flashOn && (!game || hasLight(game));
        if (game && !hasLight(game)) say(T.TORCH_DEAD);
        sound.click();
        drawTorch();
    }
});
document.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => {
    keys.clear();
    if (document.hidden && mode === 'juego') showMenu();
    else if (document.hidden) persist();
});
window.addEventListener('pagehide', () => persist());

// --- Partida ----------------------------------------------------------------
function persist() {
    if (!game || R.over(game) || !inRun) return;
    if (!S.save(store, game) && !saveWarned) {
        saveWarned = true;
        say('No se pudo guardar. Podés seguir jugando.');
    }
}
function refresh(instant: boolean) {
    if (!game || !view) return;
    walls = obstaclesFor(game);
    spots = L.spotsFor(game.draw);
    view.apply(game, instant);
    drawGoal();
}
function place(at: { p: L.V3; yaw: number }) {
    air = fresh();
    Object.assign(body, { x: at.p[0], y: at.p[1], z: at.p[2], view: at.p[1], yaw: at.yaw, pitch: 0 });
}

async function startNew(night: string | null) {
    sound.start();
    sound.pause(false);
    notice = null;
    S.clear(store);
    game = R.newGame(night ?? newNight(), S.lastExit(store), {
        ...(settings.name ? { name: settings.name } : {}),
        difficulty: settings.difficulty,
        lastName: S.lastName(store)
    });
    written = 0;
    inRun = true;
    passed.clear();
    knockIn = -1;
    carTime = -1;
    blast = { time: -1, done: 0 };
    warned = false;
    groanAt = 3.5;
    view?.captureAt(null);
    captureTime = -1;
    mode = 'intro';
    hud.hidden = true;
    veil.classList.remove('puesto');
    persist();
    place(L.START);
    if (view) view.flashOn = false;
    // El bosque se termina de cargar mientras se escribe la pizarra.
    await playIntro($('pantalla'), sound, () => (ready ? 1 : Math.min(0.99, loaded)), R.mad(game) ? T.INTRO_MAD : T.INTRO);
    enter();
    R.once(game, 'auto');
    carTime = 0;
    if (R.mad(game)) {
        view?.armLamps();
        R.once(game, 'estallido');
        view?.apply(game, false);
        blast = { time: 0, done: 0 };
        sound.groan(1);
        sound.carFast([0.2, 0.8, 16]);
        say(T.HURT);
        say('El auto arranca a fondo. El portón baja.', true);
    } else {
        sound.car([0.2, 0.8, 16]);
        say('El auto se aleja. El portón baja.', true);
    }
    persist();
    sound.gateClose(GATE);
}
function enter() {
    screens.hide();
    goalShown = '';
    refresh(true);
    view?.carAt(null);
    toGame();
}
async function play() {
    sound.start();
    sound.pause(false);
    notice = null;
    if (!game || R.over(game)) return showMenu();
    if (!ready) {
        const b = document.querySelector<HTMLButtonElement>('#pantalla .principal');
        if (b) b.disabled = true;
        while (!ready) {
            if (b) b.textContent = `Cargando: ${Math.round(loaded * 100)} %`;
            await new Promise((r) => setTimeout(r, 120));
        }
    }
    if (!inRun) {
        inRun = true;
        written = R.letters(game);
        fit = condition(game.difficulty, game.time);
        warned = game.known > ALMOST;
        // Cerró antes de que estallaran: las luces ya no están.
        if (R.mad(game)) R.once(game, 'estallido');
        place(L.CHECKPOINT[game.checkpoint]);
        enter();
    } else {
        screens.hide();
        toGame();
    }
}

const GEN: L.V3 = [L.GENERATOR[0], 0.9, L.GENERATOR[2]];
const GATE: L.V3 = [0, 1.5, 9];
function react(out: R.Outcome, at: R.TargetId) {
    if (!game) return;
    const spot = spots.find((s) => s.id === at)?.p ?? GATE;
    switch (out.effect) {
        case 'puerta':
            sound.door(spot);
            break;
        case 'candado':
            sound.padlock(spot);
            break;
        case 'compuerta':
            sound.hatch(spot);
            break;
        case 'recoger':
            sound.pickup();
            break;
        case 'papel':
            sound.paper();
            break;
        case 'fusible':
            sound.fuse(GEN);
            break;
        case 'nafta':
            sound.pour(GEN);
            break;
        case 'no-arranca':
            sound.crankStart(GEN, false);
            break;
        case 'arranque':
            sound.crankStart(GEN, true);
            break;
        case 'colocar-manivela':
            sound.crankOn(L.HANDWHEEL);
            break;
        case 'girar-manivela':
            sound.ratchet(L.HANDWHEEL);
            break;
        case 'codigo-bien':
            sound.good();
            break;
        case 'codigo-mal':
            sound.bad();
            break;
        case 'apagon':
            sound.bad();
            sound.stall(GEN);
            sound.silence(6);
            break;
    }
    if (out.changed) {
        refresh(false);
        persist();
    }
    if (out.opened) {
        sound.gateOpen(GATE);
        sound.silence(8);
        sound.gust();
        say('El portón sube.', true);
    }
    if (out.text && !out.choose && mode !== 'pantalla') say(out.text);
    if (out.read) {
        openScreen();
        screens.read(game, out.read);
    } else if (out.panel) {
        openScreen();
        screens.panel(game, null);
    } else if (out.choose) {
        openScreen();
        screens.backpack(game, out.choose, out.text ?? null);
    }
}
function use() {
    if (!game || !target) return;
    react(R.interact(game, target), target);
}

/** El bosque completó el nombre: se corta todo, se ve desde arriba y se pierde. */
async function lose() {
    if (!game?.caught || mode === 'final') return;
    mode = 'final';
    const g = game;
    screens.hide();
    document.body.classList.remove('con-pantalla');
    hud.hidden = true;
    unlock();
    keys.clear();
    S.clear(store);
    S.rememberExit(store, R.clock(g.time), g.name);
    const sent = settings.publish === 'si' ? O.send(store, entryOf(g)) : null;
    const pause = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
    veil.classList.add('puesto', 'rapido');
    sound.silence(30);
    sound.whisper();
    await pause(1.5);
    if (view) view.flashOn = false;
    captureTime = 0;
    veil.classList.remove('puesto');
    sound.roots();
    await pause(CAPTURE.reach);
    sound.groan(1);
    await pause(CAPTURE.drag - CAPTURE.reach);
    sound.dragAway();
    sound.groan(1);
    await pause(CAPTURE.torchOut - CAPTURE.drag);
    sound.click();
    await pause(0.5);
    veil.classList.add('puesto');
    await pause(0.9);
    inRun = false;
    captureTime = -1;
    view?.captureAt(null);
    sound.slam();
    const root = $('pantalla');
    await playGameOver(root);
    veil.classList.remove('rapido');
    screens.lost(g, sent);
    game = null;
}

async function finish() {
    if (!game || !R.cross(game)) return;
    mode = 'final';
    hud.hidden = true;
    unlock();
    keys.clear();
    const g = game;
    const hour = R.clock(g.time);
    S.clear(store);
    const stays = R.nameLearned(g);
    S.rememberExit(store, hour, stays ? g.name : null);
    // Se manda al cruzar, por si alguien cierra durante el final.
    const sent = settings.publish === 'si' ? O.send(store, entryOf(g)) : null;
    veil.classList.add('puesto');
    sound.gust();
    await new Promise((r) => setTimeout(r, 1900));
    inRun = false;
    const root = $('pantalla');
    await playEnding(root, sound, T.logLines(g), T.exitLine(hour), stays ? T.stayed(g.name) : null);
    const book = root.firstElementChild;
    screens.end(g, sent);
    if (book) root.prepend(book);
    game = null;
}

// --- Cuadro a cuadro --------------------------------------------------------
function move(dt: number) {
    const g = game!;
    const key = (...c: string[]) => c.some((k) => keys.has(k));
    let fx = Number(key('KeyD', 'ArrowRight')) - Number(key('KeyA', 'ArrowLeft'));
    let fz = Number(key('KeyS', 'ArrowDown')) - Number(key('KeyW', 'ArrowUp'));
    const len = Math.hypot(fx, fz);
    const run = breathe(air, len > 0 && fit.canRun && key('ShiftLeft', 'ShiftRight'), dt);
    const crawling = fit.stand < 0.3;
    drawAir(dt);
    if (len) {
        fx /= len;
        fz /= len;
        const v = (run ? 4.5 : 2.75) * fit.speed * dt;
        const [s, c] = [Math.sin(body.yaw), Math.cos(body.yaw)];
        const [x, z] = [body.x, body.z];
        walk(body, (fx * c + fz * s) * v, (fz * c - fx * s) * v, walls, g.doors.includes('sotano'));
        const gone = Math.hypot(body.x - x, body.z - z);
        body.stride += gone;
        body.bob += gone * 4.2;
        if (body.stride > (run ? 0.92 : crawling ? 0.55 : 0.74 - 0.2 * fit.hurt)) {
            body.stride = 0;
            body.left = !body.left;
            const zone = L.zoneAt(body.x, body.y, body.z);
            const wood = L.onWood(body.x, body.y, body.z) || (zone === 'sotano' && body.y > -2.5);
            const ground = wood
                ? 'madera'
                : zone === 'sotano'
                  ? 'piedra'
                  : zone === 'afuera' && !L.onPath(body.x, body.z)
                    ? 'pasto'
                    : 'tierra';
            if (crawling) sound.crawl(body.left);
            else sound.step(ground, run, body.left);
            if (!crawling && zone === 'afuera' && !wood) view!.stamp(body.x, body.z, body.yaw, body.left);
        }
    }
    // El ojo sigue al piso con suavidad en escalones.
    body.view += (body.y - body.view) * Math.min(1, dt * 11);
}

function drawAir(dt: number) {
    breathBar.classList.toggle('visible', air.level < 1);
    breathBar.classList.toggle('agotado', air.spent);
    breathFill.style.transform = `scaleX(${air.level.toFixed(3)})`;
    pantAt -= dt;
    if (air.level < 0.4 && pantAt <= 0) {
        sound.pant(1 - air.level);
        pantAt = 0.75 + air.level;
    }
}

/** Cada letra nueva se escucha desde la ventana más cercana y queda escrita en todas. */
function forestWrites() {
    const g = game!;
    const now = R.letters(g);
    if (now <= written) return;
    const first = written === 0;
    written = now;
    drawName();
    const far = (w: L.Window) => Math.hypot(w.p[0] - body.x, w.p[2] - body.z);
    const near = [...L.WINDOWS].sort((a, b) => far(a) - far(b))[0]!;
    sound.squeak(near.p);
    if (g.caught) return;
    if (R.nameLearned(g)) {
        sound.silence(12);
        sound.whisper();
        sound.gust();
        say(T.NAME_DONE);
    } else if (first) say(T.LETTER_FIRST);
    else say(T.LETTER_MORE, true);
    view!.apply(g, false);
    persist();
}

/** A partir de acá se oye el corazón y los bordes laten. */
const ALMOST = 0.8;
/** Los faroles estallan del portón al fondo. El de la cabaña tarda un poco más. */
const blastAt = (i: number) => 2.4 + i * 0.34 + (i === LampRig.fuses.length - 1 ? 1.1 : 0);
function blowLamps(dt: number) {
    if (blast.time < 0) return;
    blast.time += dt;
    while (blast.done < LampRig.fuses.length && blast.time >= blastAt(blast.done)) {
        const lamp = LampRig.fuses[blast.done++]!;
        view!.burstLamp(lamp);
        sound.shatter(lamp.p);
        if (blast.done === 1) say('Los faroles estallan.', true);
    }
    if (blast.done === LampRig.fuses.length) {
        blast.time = -1;
        sound.silence(8);
    }
}
/** Lo que pasa solo en locura: el cuerpo, la pila y el corazón. */
function madness(dt: number) {
    const g = game!;
    const before = fit;
    fit = condition(g.difficulty, g.time);
    view!.flashPower = 1;
    if (!R.mad(g)) {
        pain.style.opacity = '0';
        return;
    }
    blowLamps(dt);
    if (g.time >= CRAWL && g.time - dt < CRAWL) say(T.STANDING);
    if (g.time >= RUN_AGAIN && !before.canRun) say(T.RECOVERED);
    groanAt -= dt;
    if (fit.hurt > 0 && groanAt <= 0) {
        sound.groan(0.35 + 0.65 * fit.hurt);
        groanAt = 4 + Math.random() * 4 + (1 - fit.hurt) * 16;
    }
    if (view!.flashOn) {
        if (burn(g, dt)) {
            view!.flashOn = false;
            sound.click();
            say(T.TORCH_DEAD);
        }
        let power = torchPower(g);
        // Falla de a ratos. Con destellos reducidos, solo baja.
        if (g.battery < WEAK_LIGHT && !settings.calm && Math.sin(clock * 9) * Math.sin(clock * 3.7) > 0.45) power *= 0.25;
        view!.flashPower = power;
    }
    drawTorch();
    const near = R.gateOpen(g) ? 0 : Math.max(0, (g.known - ALMOST) / (1 - ALMOST));
    beatAt -= dt;
    if (near > 0 && beatAt <= 0) {
        sound.heart(0.4 + 0.6 * near);
        beatAt = 1.15 - 0.55 * near;
        if (!warned) say(T.ALMOST_LEARNED);
        warned = true;
    }
    const throb = settings.calm ? 0.5 : Math.max(0, beatAt) / 1.15;
    pain.style.opacity = Math.min(1, fit.hurt * 0.85 + near * (0.35 + 0.5 * throb)).toFixed(3);
}

function tension(dt: number) {
    const g = game!;
    if (carTime >= 0) {
        carTime += dt * (R.mad(g) ? 1.75 : 1);
        view!.carAt(carTime < 11 ? carTime : null);
        if (carTime >= 11) carTime = -1;
    }
    if (!g.power) return;
    // Los faroles se apagan cuando ya los pasaste y quedaron a tu espalda.
    const [dx, dz] = [-Math.sin(body.yaw), -Math.cos(body.yaw)];
    for (const l of L.LAMPS) {
        if (!l.dies || g.lampsOut.includes(l.id)) continue;
        const vx = l.p[0] - body.x;
        const vz = l.p[2] - body.z;
        const d = Math.hypot(vx, vz);
        if (d < 4.5) passed.add(l.id);
        if (passed.has(l.id) && d > 2.2 && d < 12 && (vx * dx + vz * dz) / d < -0.1 && R.lampOut(g, l.id)) {
            sound.snuff(l.p);
            say('Un farol se apaga detrás de vos.', true);
            view!.apply(g, false);
            persist();
        }
    }
    if (knockIn >= 0) {
        knockIn -= dt;
        if (knockIn < 0 && R.once(g, 'regreso')) {
            // A la izquierda de quien mira, esté como esté parado.
            sound.knock([body.x - Math.cos(body.yaw) * 3.2, 1, body.z + Math.sin(body.yaw) * 3.2]);
            view!.lamps.pulse();
            say(T.KNOCK);
            persist();
        }
    } else if (!g.events.includes('regreso') && body.z > 3.2 && Math.abs(body.x) < 7) {
        knockIn = 2.4;
        sound.silence(9);
        say('Los insectos se callan.', true);
    }
}

function aimAndMark() {
    const g = game!;
    const eye = eyeAt(body, tall());
    const cp = Math.cos(body.pitch);
    const dir: L.V3 = [-Math.sin(body.yaw) * cp, Math.sin(body.pitch), -Math.cos(body.yaw) * cp];
    target = aim(g, spots, eye, dir, walls, tall());
    cross.classList.toggle('activa', !!target);
    const name = target ? (R.isCell(target) ? 'Agarrar pila' : LABEL[target]) : '';
    const text = typeof name === 'function' ? name(g) : name;
    if (action.dataset.t !== text) {
        action.dataset.t = text;
        action.replaceChildren(...(text ? [el('kbd', {}, 'E'), text] : []));
    }
    for (const s of spots) {
        if (!R.isCell(s.id) && (!(s.id in L.SHEETS) || s.id === 'lamina' || s.id === 'cartel')) continue;
        let m = marks.get(s.id);
        const near =
            s.id !== target &&
            Math.hypot(s.p[0] - eye[0], s.p[1] - eye[1], s.p[2] - eye[2]) < 3 &&
            R.reachable(g, s.id) &&
            sees(eye, s.p, walls);
        const at = near ? view!.project(s.p) : null;
        if (!at) {
            if (m) m.hidden = true;
            continue;
        }
        if (!m) {
            m = el('span', { class: 'marca' }, 'E');
            marks.set(s.id, m);
            hud.append(m);
        }
        m.hidden = false;
        m.style.left = `${at[0] * 100}%`;
        m.style.top = `${at[1] * 100}%`;
    }
}

function ahead(): number {
    if (!view?.flashOn) return 9;
    const c = Math.cos(body.pitch);
    const dir: L.V3 = [-Math.sin(body.yaw) * c, Math.sin(body.pitch), -Math.cos(body.yaw) * c];
    const eye = eyeAt(body, tall());
    // Lo que se apunta puede no chocar: una llave, una placa, el generador.
    const p = target && spots.find((s) => s.id === target)?.p;
    const near = p ? Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) : 9;
    return walls.reduce((d, w) => Math.min(d, rayBox(eye, dir, w)), near);
}

let last = 0;
let clock = 0;
let saveAt = 0;
let slow = 0;
let slowSaid = false;
function frame(now: number) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const dt = Math.min(0.1, Math.max(0, raw));
    last = now;
    if (!view || !ready) return;
    clock += dt;
    const g = game;
    if (g && inRun && (mode === 'juego' || mode === 'pantalla')) {
        const rest = g.panelRest > 0;
        R.tick(g, dt);
        drawTimer();
        if (rest && g.panelRest === 0 && screens.open === 'panel') screens.panel(g, null);
        forestWrites();
        madness(dt);
        tension(dt);
        if (g.caught) void lose();
        if (mode === 'juego') {
            move(dt);
            aimAndMark();
            const free = !locked();
            resume.hidden = !free;
            if (free) resume.textContent = lockFails > 1 ? 'Arrastrá con el mouse para mirar' : 'Hacé clic para mirar';
            if (body.z > L.EXIT_Z) void finish();
        }
        if ((saveAt += dt) > 10) {
            saveAt = 0;
            persist();
        }
        const need = settings.help ? R.helpNeed(g) : null;
        view.lamps.hint = need ? L.lampNear(g, need) : null;
        watchSpeed(raw);
    }
    if (mode === 'intro' || document.hidden) return;
    if (captureTime >= 0) view.captureAt((captureTime += Math.min(1, raw)));
    const pose: Pose =
        g && inRun
            ? {
                  x: body.x,
                  y: body.view + tall(),
                  z: body.z,
                  yaw: body.yaw,
                  pitch: body.pitch,
                  bob: body.bob,
                  // En el suelo la cabeza queda ladeada, y al arrastrarse va de un lado al otro.
                  roll: R.mad(g) ? lean(g.time) : 0,
                  tall: tall(),
                  clear: ahead()
              }
            : { x: -2.9 + Math.sin(clock * 0.07) * 0.35, y: 1.75, z: 3.6, yaw: 0.16 + Math.sin(clock * 0.05) * 0.03, pitch: 0.05, bob: 0 };
    if (mode === 'menu' && inRun && clock - drawnAt < 0.25) return;
    drawnAt = clock;
    view.frame(dt, pose, !!g?.doors.includes('cabana'));
    sound.update(
        dt,
        clock,
        [pose.x, pose.y, pose.z],
        pose.yaw,
        L.zoneAt(pose.x, pose.y - (pose.tall ?? L.EYE), pose.z),
        !!g?.power,
        g?.known ?? 0
    );
}
/** Cuánto se ladea la cabeza, en radianes. */
const lean = (time: number) => 0.5 * Math.max(0, 1 - time / 5) ** 2 + Math.sin(body.bob * 0.55) * 0.05 * fit.hurt;
let drawnAt = -1;
/** Avisa una vez si la calidad elegida va lenta. */
function watchSpeed(raw: number) {
    if (slowSaid || settings.quality === 'baja' || raw > 0.5) return;
    slow = raw > 1 / 27 ? slow + raw : Math.max(0, slow - raw * 2);
    if (slow > 6) {
        slowSaid = true;
        say('El juego va lento. Podés bajar la calidad en Ajustes.');
    }
}

// --- Arranque ---------------------------------------------------------------
const renderer = (() => {
    try {
        return createRenderer(canvas);
    } catch {
        return null;
    }
})();

async function buildView() {
    if (!renderer) return;
    const quality = settings.quality;
    if (quality !== 'baja') await assets.loadReliefs();
    if (quality !== settings.quality) return;
    const flash = view?.flashOn ?? false;
    view?.dispose();
    view = new View(renderer, assets, quality);
    view.flashOn = flash;
    document.body.classList.toggle('con-efectos', quality !== 'baja');
    applySettings();
    resize();
    refresh(true);
    if (!game) view.apply(R.newGame('KM1723'), true);
}
function resize() {
    view?.resize(innerWidth, innerHeight, devicePixelRatio || 1);
}
window.addEventListener('resize', resize);

/** Mide cuánto tarda un cuadro para sugerir una calidad. Solo la primera vez. */
function measure(): Quality | null {
    if (!view || settings.chosen || settings.quality !== 'baja' || !renderer) return null;
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const pose = { x: 0, y: 1.6, z: 2.5, yaw: 0, pitch: 0, bob: 0 };
    const shot = () => {
        view!.frame(0.016, pose, false);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    };
    for (let i = 0; i < 4; i++) shot();
    const t = performance.now();
    for (let i = 0; i < 6; i++) shot();
    const ms = (performance.now() - t) / 6;
    return ms < 2.6 ? 'alta' : ms < 7 ? 'media' : null;
}

async function boot() {
    if (!renderer) {
        screens.failure(
            'Este navegador no puede mostrar el juego',
            'Hace falta WebGL 2. Probá con una versión actual de Chrome, Edge o Firefox, y revisá que la aceleración por hardware esté activada.'
        );
        return;
    }
    const found = S.load(store);
    if (found.kind === 'ok') game = R.over(found.game) ? null : found.game;
    if (found.kind === 'ilegible') {
        const why = found.reason === 'mas-nueva' ? 'Tu partida es de una versión más nueva del juego.' : 'Tu partida guardada está dañada.';
        notice = `${why} ${found.backedUp ? 'Guardamos una copia y podés empezar otra.' : 'No se pudo copiar, y se pisa recién si empezás otra.'}`;
    }
    applySettings();
    showMenu();
    if (settings.publish === 'si') void O.sendPending(store);
    last = performance.now();
    requestAnimationFrame(frame);
    assets.onProgress = (k) => (loaded = k * 0.95);
    await Promise.all(
        [
            assets.load(),
            document.fonts.load('600 20px "Barlow Condensed"'),
            document.fonts.load('20px "Covered By Your Grace"'),
            document.fonts.load('20px "Rock Salt"')
        ].map((p) => p.catch(() => null))
    );
    await buildView();
    screens.icons = view!.icons();
    ready = true;
    loaded = 1;
    refresh(true);
    suggest = measure();
    if (mode === 'menu' && screens.open === 'menu' && suggest) showMenu();
    if (assets.failed.length) console.warn('No cargaron:', assets.failed);
}
canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    persist();
    screens.failure('Se cortó la imagen', 'La placa de video dejó de responder. Tu partida está guardada.');
    mode = 'menu';
});

if (import.meta.env.DEV) {
    Object.assign(window, {
        km17: {
            body,
            keys,
            settings,
            change,
            get game() {
                return game;
            },
            get view() {
                return view;
            },
            get ready() {
                return ready;
            },
            get mode() {
                return mode;
            },
            get target() {
                return target;
            },
            refresh,
            react,
            R,
            L,
            set lookAt(p: L.V3) {
                const e = eyeAt(body, tall());
                body.yaw = Math.atan2(-(p[0] - e[0]), -(p[2] - e[2]));
                body.pitch = Math.atan2(p[1] - e[1], Math.hypot(p[0] - e[0], p[2] - e[2]));
            }
        }
    });
}
void boot();
