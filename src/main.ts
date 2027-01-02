import './style.css';
import { Sound } from './audio/sound.ts';
import { Assets, bytes } from './render/assets.ts';
import type { Quality } from './render/quality.ts';
import { View, createRenderer, type Pose } from './render/view.ts';
import * as R from './rules/game.ts';
import * as K from './rules/ranking.ts';
import { newNight } from './rules/rng.ts';
import * as S from './rules/save.ts';
import { breathe, fresh } from './rules/stamina.ts';
import * as T from './rules/texts.ts';
import * as O from './online.ts';
import { loadSettings, openStore, saveSettings, type Settings } from './settings.ts';
import { el } from './ui/dom.ts';
import { playEnding, playIntro } from './ui/chalkboard.ts';
import { Screens, goalNode, type MenuState } from './ui/screens.ts';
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
let ranking = K.loadRanking(store);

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

// --- Interfaz en juego ------------------------------------------------------
const cross = el('div', { class: 'mira' });
const action = el('p', { class: 'accion' });
const goalBox = el('div', { class: 'objetivo' });
const torch = el('p', { class: 'linterna' });
const toasts = el('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' });
const resume = el('p', { class: 'retomar', hidden: true });
const marks = new Map<R.TargetId, HTMLElement>();
const breathFill = el('i', {});
const breathBar = el('div', { class: 'aire', 'aria-hidden': 'true' }, breathFill);
hud.append(goalBox, cross, action, torch, toasts, resume, breathBar);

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
function drawTorch() {
    torch.replaceChildren(el('kbd', {}, 'F'), view?.flashOn ? 'Linterna encendida' : 'Linterna');
}
const LABEL: Record<R.TargetId, string | ((g: R.Game) => string)> = {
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
    ranking: () => ranking,
    top: (d) => O.readTop(d),
    clearRanking() {
        K.clearRanking(store);
        O.forgetPending(store);
        ranking = { entries: [], damaged: false };
    },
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
        view.flashOn = !view.flashOn;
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
    if (!game || game.escaped || !inRun) return;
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
    mode = 'intro';
    hud.hidden = true;
    veil.classList.remove('puesto');
    persist();
    place(L.START);
    if (view) view.flashOn = false;
    // El bosque se termina de cargar mientras se escribe la pizarra.
    await playIntro($('pantalla'), sound, () => (ready ? 1 : Math.min(0.99, loaded)));
    enter();
    R.once(game, 'auto');
    persist();
    carTime = 0;
    sound.car([0.2, 0.8, 16]);
    sound.gateClose(GATE);
    say('El auto se aleja. El portón baja.', true);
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
    if (!game || game.escaped) return showMenu();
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
    // Se anota al cruzar, por si alguien cierra durante el final. Se relee antes: puede haber otra pestaña abierta.
    const saved = K.loadRanking(store);
    const entry = K.entryOf(g);
    const { entries, result } = K.record(saved.entries, entry);
    ranking = { entries, damaged: ranking.damaged || saved.damaged };
    K.saveRanking(store, entries);
    const sent = settings.publish === 'si' ? O.send(store, entry) : null;
    veil.classList.add('puesto');
    sound.gust();
    await new Promise((r) => setTimeout(r, 1900));
    inRun = false;
    const root = $('pantalla');
    await playEnding(root, sound, T.logLines(g), T.exitLine(hour), stays ? T.stayed(g.name) : null);
    const book = root.firstElementChild;
    screens.end(g, result, sent);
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
    const run = breathe(air, len > 0 && key('ShiftLeft', 'ShiftRight'), dt);
    drawAir(dt);
    if (len) {
        fx /= len;
        fz /= len;
        const v = (run ? 4.5 : 2.75) * dt;
        const [s, c] = [Math.sin(body.yaw), Math.cos(body.yaw)];
        const [x, z] = [body.x, body.z];
        walk(body, (fx * c + fz * s) * v, (fz * c - fx * s) * v, walls, g.doors.includes('sotano'));
        const gone = Math.hypot(body.x - x, body.z - z);
        body.stride += gone;
        body.bob += gone * 4.2;
        if (body.stride > (run ? 0.92 : 0.74)) {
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
            sound.step(ground, run, body.left);
            if (zone === 'afuera' && !wood) view!.stamp(body.x, body.z, body.yaw, body.left);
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
    const far = (w: L.Window) => Math.hypot(w.p[0] - body.x, w.p[2] - body.z);
    const near = [...L.WINDOWS].sort((a, b) => far(a) - far(b))[0]!;
    sound.squeak(near.p);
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

function tension(dt: number) {
    const g = game!;
    if (carTime >= 0) {
        carTime += dt;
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
    const eye = eyeAt(body);
    const cp = Math.cos(body.pitch);
    const dir: L.V3 = [-Math.sin(body.yaw) * cp, Math.sin(body.pitch), -Math.cos(body.yaw) * cp];
    target = aim(g, spots, eye, dir, walls);
    cross.classList.toggle('activa', !!target);
    const name = target ? LABEL[target] : '';
    const text = typeof name === 'function' ? name(g) : name;
    if (action.dataset.t !== text) {
        action.dataset.t = text;
        action.replaceChildren(...(text ? [el('kbd', {}, 'E'), text] : []));
    }
    for (const s of spots) {
        if (!(s.id in L.SHEETS) || s.id === 'lamina' || s.id === 'cartel') continue;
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
    const eye = eyeAt(body);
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
        if (rest && g.panelRest === 0 && screens.open === 'panel') screens.panel(g, null);
        forestWrites();
        tension(dt);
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
    const pose: Pose =
        g && inRun
            ? { x: body.x, y: body.view + L.EYE, z: body.z, yaw: body.yaw, pitch: body.pitch, bob: body.bob, clear: ahead() }
            : { x: -2.9 + Math.sin(clock * 0.07) * 0.35, y: 1.75, z: 3.6, yaw: 0.16 + Math.sin(clock * 0.05) * 0.03, pitch: 0.05, bob: 0 };
    if (mode === 'menu' && inRun && clock - drawnAt < 0.25) return;
    drawnAt = clock;
    view.frame(dt, pose, !!g?.doors.includes('cabana'));
    sound.update(dt, clock, [pose.x, pose.y, pose.z], pose.yaw, L.zoneAt(pose.x, pose.y - L.EYE, pose.z), !!g?.power, g?.known ?? 0);
}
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
    if (found.kind === 'ok') game = found.game.escaped ? null : found.game;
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
                const e = eyeAt(body);
                body.yaw = Math.atan2(-(p[0] - e[0]), -(p[2] - e[2]));
                body.pitch = Math.atan2(p[1] - e[1], Math.hypot(p[0] - e[0], p[2] - e[2]));
            }
        }
    });
}
void boot();
