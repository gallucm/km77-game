import { createAmbience } from './ambience';
import { renderBackpack } from './backpack';
import { noteFor, promptFor } from './field-notes';
import { createGame } from './game';
import {
    act,
    addPlayTime,
    claimPlayTime,
    clearProgress,
    createProgress,
    loadProgress,
    saveProgress,
    visitZone
} from './progress';
import type { Progress, TargetId } from './progress';
import { createLocalRanking } from './ranking';
import { renderRanking } from './ranking-view';
import { createReadMarks } from './read-marks';
import './style.css';
import { createVictory } from './victory';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const menu = document.querySelector<HTMLElement>('#menu')!;
const start = document.querySelector<HTMLButtonElement>('#start-button')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const backend = document.querySelector<HTMLParagraphElement>('#backend')!;
const renderStats = document.querySelector<HTMLParagraphElement>('#render-stats')!;
const reticle = document.querySelector<HTMLElement>('#reticle')!;
const parameters = new URLSearchParams(location.search);
const preferWebGPU = parameters.get('renderer') === 'webgpu';
const diagnostics = parameters.get('diagnostics') === '1';

canvas.dataset.active = 'false';
canvas.dataset.audioState = 'suspended';

const newGame = document.querySelector<HTMLButtonElement>('#new-game')!;
const recordTime = document.querySelector<HTMLButtonElement>('#record-time')!;
const hud = document.querySelector<HTMLElement>('#hud')!;
const objective = document.querySelector<HTMLElement>('#objective')!;
const saveStatus = document.querySelector<HTMLElement>('#save-status')!;
const prompt = document.querySelector<HTMLElement>('#prompt')!;
const feedback = document.querySelector<HTMLElement>('#feedback')!;
const inspection = document.querySelector<HTMLDialogElement>('#inspection')!;
const inspectionTitle = document.querySelector<HTMLElement>('#inspection-title')!;
const inspectionBody = document.querySelector<HTMLElement>('#inspection-body')!;
const keypad = document.querySelector<HTMLFormElement>('#keypad')!;
const code = document.querySelector<HTMLInputElement>('#code')!;
const codeResult = document.querySelector<HTMLElement>('#code-result')!;
const closeInspection = document.querySelector<HTMLButtonElement>('#close-inspection')!;
const sensitivity = document.querySelector<HTMLInputElement>('#sensitivity')!;
const settingsStatus = document.querySelector<HTMLElement>('#settings-status')!;
const settingsFields = document.querySelector<HTMLElement>('#settings-fields')!;
const qualitySelect = document.querySelector<HTMLSelectElement>('#quality')!;
const flashlight = document.querySelector<HTMLElement>('#flashlight')!;
const renderReadMarks = createReadMarks(document.querySelector<HTMLElement>('#read-marks')!);

// Fuera de boot: los modales del menú abren sin la escena. Cerrarlos vuelve al menú, sin capturar el mouse.
function bindMenuDialog(openSelector: string, dialogSelector: string): void {
    const opener = document.querySelector<HTMLButtonElement>(openSelector)!;
    const dialog = document.querySelector<HTMLDialogElement>(dialogSelector)!;
    const close = dialog.querySelector<HTMLButtonElement>('[data-close]')!;
    opener.addEventListener('click', () => {
        dialog.showModal();
        close.focus();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => opener.focus());
}
bindMenuDialog('#open-controls', '#controls');
bindMenuDialog('#open-settings', '#settings');
bindMenuDialog('#open-ranking', '#ranking');

const ranking = createLocalRanking(readStorage());
document.querySelector('#open-ranking')!.addEventListener('click', () => {
    void renderRanking(document.querySelector<HTMLElement>('#ranking-body')!, ranking);
});

type Quality = Parameters<Awaited<ReturnType<typeof createGame>>['setQuality']>[0];
const qualityKey = 'km77-game.quality';
const timeSaveInterval = 5000;

function readQuality(value: string | null): Quality {
    return value === 'low' || value === 'high' ? value : 'medium';
}

function readStorage(): Storage | null {
    try {
        return localStorage;
    } catch {
        return null;
    }
}

async function boot() {
    const game = await createGame(canvas, preferWebGPU);
    const storage = readStorage();
    const saved = storage ? loadProgress(storage) : null;
    let progress = saved ?? createProgress();
    let started = false;
    let active = false;
    let audio: ReturnType<typeof createAmbience> | undefined;
    let currentTarget: TargetId | null = null;
    let feedbackUntil = 0;
    let hasSave = saved !== null;
    let flashlightOn = false;
    // Resultado del código aceptado: se muestra cuando vuelve el control, con la escena a la vista.
    let acceptedMessage: string | null = null;
    // Resultado de girar la manivela: se muestra cuando termina el giro.
    let turnMessage: string | null = null;
    // Resultado de cargar combustible: se muestra cuando el bidón termina de verter.
    let pourMessage: string | null = null;
    // Reloj de la partida: desde cuándo corre, y qué tiempo quedó guardado.
    let playingSince: number | null = null;
    let savedPlayMs = progress.playMs;
    let timeSavedAt = 0;

    // Una nota, la mochila o el teclado del portón son parte del juego; el menú y la pestaña oculta, no.
    const tickClock = () => {
        const now = performance.now();
        if (playingSince !== null) {
            const elapsed = Math.floor(now - playingSince);
            progress = addPlayTime(progress, elapsed);
            playingSince += elapsed;
        }
        if (document.hidden || progress.escaped || !(active || inspection.open)) playingSince = null;
        else playingSince ??= now;
    };

    const store = () => {
        const stored = storage !== null && saveProgress(storage, progress);
        if (stored) {
            hasSave = true;
            savedPlayMs = progress.playMs;
        }
        saveStatus.textContent = stored ? '' : 'El navegador no pudo guardar el progreso.';
    };

    const persistTime = () => {
        tickClock();
        if (progress.playMs !== savedPlayMs) store();
    };

    const setFlashlight = (on: boolean) => {
        flashlightOn = on;
        game.setFlashlight(on);
        canvas.dataset.flashlight = String(on);
        flashlight.textContent = on ? 'F · Linterna encendida' : 'F · Linterna apagada';
    };

    const setQuality = (quality: Quality) => {
        game.setQuality(quality);
        qualitySelect.value = quality;
        canvas.dataset.quality = quality;
    };

    let savedQuality: string | null = null;
    try {
        savedQuality = storage?.getItem(qualityKey) ?? null;
    } catch {
        // El modo gráfico sigue disponible para esta sesión.
    }
    setQuality(readQuality(savedQuality));
    setFlashlight(false);

    backend.textContent = game.backend;
    start.disabled = false;
    settingsStatus.textContent = '';
    settingsStatus.hidden = true;
    settingsFields.hidden = false;
    game.setProgress(progress);
    game.setCheckpoint(progress.checkpoint);

    const syncMenu = () => {
        if (progress.escaped) {
            status.textContent = 'Escapaste del predio. Kilómetro 17 · 00:18.';
            start.hidden = true;
        } else {
            status.textContent = started ? 'En pausa' : 'Exploración nocturna';
            start.hidden = false;
            start.textContent = started ? 'Reanudar' : hasSave ? 'Continuar' : 'Iniciar';
        }
        newGame.hidden = !started && !hasSave && !progress.escaped;
        recordTime.hidden = !progress.escaped || progress.playMs === null;
    };
    syncMenu();

    // Con un tiempo sin anotar, el foco no cae en «Nuevo juego», que lo descartaría.
    const focusMenu = () => {
        if (!recordTime.hidden) recordTime.focus();
        else (progress.escaped ? newGame : start).focus();
    };

    const showMenu = () => {
        menu.hidden = false;
        syncMenu();
        if (!document.hidden) focusMenu();
    };

    const setActive = (next: boolean) => {
        if (next === active) return;
        active = next;
        game.setActive(next);
        canvas.dataset.active = String(next);
        menu.hidden = next || inspection.open;
        reticle.hidden = !next;
        hud.hidden = !next;
        audio?.setActive(next);
        if (!next) audio?.pour(null);
        tickClock();
        if (next) {
            if (acceptedMessage) revealAccepted(acceptedMessage);
            if (!started && diagnostics) performance.mark('km77:control');
            started = true;
        } else if (!inspection.open) {
            showMenu();
        }
    };

    const pause = () => {
        setActive(false);
        // Al cerrar una nota el menú queda oculto hasta saber si se recaptura el mouse.
        if (!inspection.open && menu.hidden) showMenu();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        persistTime();
    };

    const lockError = () => {
        showMenu();
        status.textContent = `No se pudo capturar el mouse. Presioná «${start.textContent}».`;
    };

    const resume = () => {
        if (progress.escaped) return;
        try {
            audio ??= createAmbience();
            void audio.context.resume().then(
                () => {
                    canvas.dataset.audioState = audio?.context.state ?? 'unavailable';
                },
                () => {
                    canvas.dataset.audioState = 'unavailable';
                }
            );
        } catch {
            canvas.dataset.audioState = 'unavailable';
        }
        try {
            void canvas.requestPointerLock()?.catch(lockError);
        } catch {
            lockError();
        }
    };

    const announce = (message: string) => {
        feedback.textContent = message;
        feedbackUntil = performance.now() + 4500;
    };

    const revealAccepted = (message: string) => {
        acceptedMessage = null;
        if (progress.gate.open) {
            game.setProgress(progress);
            audio?.door();
        }
        announce(message);
    };

    const commit = (next: Progress) => {
        if (next === progress) return;
        const returnEvent = next.tensionSeen && !progress.tensionSeen;
        const openedDoor =
            (next.doors.cabin && !progress.doors.cabin) ||
            (next.doors.shed && !progress.doors.shed) ||
            (next.doors.basement && !progress.doors.basement) ||
            (next.gate.open && !progress.gate.open);
        const pickedUp = next.items !== progress.items;
        const startedGenerator = next.generator.running && !progress.generator.running;
        const installedFuse = next.generator.fuseInstalled && !progress.generator.fuseInstalled;
        // El portón que se abre desde el panel espera al control: si no, se anima detrás del modal.
        const gateBehindDialog = inspection.open && next.gate.open && !progress.gate.open;
        // El portón que libera la manivela suena cuando termina el giro.
        const turningCrank = next.gate.mechanicalLockReleased && !progress.gate.mechanicalLockReleased;
        progress = next;
        if (!gateBehindDialog) game.setProgress(next);
        store();
        if (openedDoor && !gateBehindDialog && !turningCrank) audio?.door();
        if (pickedUp) audio?.pickup();
        if (installedFuse) audio?.fuse();
        if (startedGenerator) {
            audio?.button();
            audio?.startEngine();
        }
        if (returnEvent) {
            audio?.returnSound();
            announce('Un golpe seco suena a tu izquierda.');
        }
        if (next.escaped) {
            pause();
            victory.open(progress.playMs);
        }
    };

    const showInspection = (
        title: string,
        content: string | Node,
        useKeypad = false,
        look: 'plain' | 'document' | 'backpack' = 'plain'
    ) => {
        inspection.toggleAttribute('data-document', look === 'document');
        inspection.toggleAttribute('data-backpack', look === 'backpack');
        inspectionTitle.textContent = title;
        inspectionBody.replaceChildren(content);
        keypad.hidden = !useKeypad;
        keypad.reset();
        codeResult.textContent = '';
        inspection.showModal();
        pause();
        if (useKeypad) code.focus();
        else closeInspection.focus();
        inspectionBody.scrollTop = 0;
        inspection.scrollTop = 0;
    };

    const finishCrankTurn = (message: string) => {
        turnMessage = null;
        audio?.latch();
        if (progress.gate.open) audio?.door();
        announce(message);
    };

    const handleInteraction = (target: TargetId) => {
        const outcome = act(progress, target);
        const turningCrank = outcome.progress.gate.mechanicalLockReleased && !progress.gate.mechanicalLockReleased;
        const refuelling = outcome.progress.generator.fuelAdded && !progress.generator.fuelAdded;
        commit(outcome.progress);
        if (refuelling) {
            pourMessage = outcome.message;
            feedback.textContent = '';
            return;
        }
        if (turningCrank) {
            turnMessage = outcome.message;
            feedback.textContent = '';
            audio?.ratchet();
            return;
        }
        const note = noteFor(target, progress);
        if (note) {
            showInspection(note.title, note.text, false, 'document');
        } else if (target === 'gate-panel') {
            showInspection(
                'Panel del portón',
                outcome.message +
                    '\n\nPlaca fija: «La clave son los números de las cuatro postas, en el orden de la ronda.»',
                progress.generator.running && !progress.gate.codeAccepted
            );
        } else {
            announce(outcome.message);
        }
    };

    const startOver = () => {
        if (!progress.escaped && !window.confirm('¿Empezar de nuevo y reemplazar la partida guardada?')) return;
        if (storage) clearProgress(storage);
        progress = createProgress();
        audio?.stopEngine();
        acceptedMessage = null;
        turnMessage = null;
        pourMessage = null;
        audio?.pour(null);
        game.setProgress(progress);
        game.setCheckpoint('spawn');
        setFlashlight(false);
        currentTarget = null;
        prompt.textContent = '';
        feedback.textContent = '';
        saveStatus.textContent = '';
        started = false;
        hasSave = false;
        playingSince = null;
        savedPlayMs = progress.playMs;
        syncMenu();
        start.focus();
    };

    const victory = createVictory({
        ranking,
        storage,
        onSaved: () => {
            const claimed = claimPlayTime(progress);
            if (!claimed) return;
            progress = claimed.progress;
            store();
            syncMenu();
        },
        onNewGame: startOver,
        onClose: focusMenu
    });

    start.addEventListener('click', resume);
    newGame.addEventListener('click', startOver);
    recordTime.addEventListener('click', () => victory.open(progress.playMs));
    sensitivity.addEventListener('input', () => game.setSensitivity(sensitivity.valueAsNumber));
    qualitySelect.addEventListener('change', () => {
        const quality = readQuality(qualitySelect.value);
        setQuality(quality);
        try {
            storage?.setItem(qualityKey, quality);
        } catch {
            // El ajuste aplicado sigue activo aunque falle la persistencia.
        }
    });
    closeInspection.addEventListener('click', () => inspection.close());
    // Botón y Esc pasan por «close»: Chrome puede cerrar con Esc sin emitir «cancel».
    inspection.addEventListener('close', resume);
    keypad.addEventListener('submit', (event) => {
        event.preventDefault();
        const outcome = act(progress, 'gate-panel', code.value);
        commit(outcome.progress);
        audio?.button();
        if (progress.gate.codeAccepted) {
            acceptedMessage = outcome.message;
            inspection.close();
        } else {
            codeResult.textContent = outcome.message;
            code.select();
        }
    });
    keypad.addEventListener('reset', () => {
        codeResult.textContent = '';
    });
    keypad.querySelector('button[type="reset"]')?.addEventListener('click', () => audio?.button());
    window.addEventListener('keydown', (event) => {
        // La E que abre el panel (y su autorepetición) no debe escribirse en el campo recién enfocado.
        if (event.code === 'KeyE' && (active || event.repeat)) event.preventDefault();
        if (!active || event.repeat) return;
        if (event.code === 'Tab') {
            event.preventDefault();
            showInspection('Mochila y pistas', renderBackpack(progress), false, 'backpack');
        } else if (event.code === 'KeyF') {
            setFlashlight(!flashlightOn);
            audio?.flashlight();
        } else if (event.code === 'KeyE') {
            if (game.isCrankTurning() || game.isFuseSeating() || game.getRefuelSeconds() !== null) return;
            const target = game.getTarget();
            if (target) handleInteraction(target);
        }
    });

    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === canvas && !document.hidden && !inspection.open && !progress.escaped) {
            setActive(true);
        } else {
            pause();
        }
    });
    document.addEventListener('pointerlockerror', lockError);
    document.addEventListener('visibilitychange', () => {
        // pause() también corta el reloj y guarda el tiempo, incluso con una nota abierta.
        if (document.hidden) pause();
    });
    window.addEventListener('blur', pause);
    window.addEventListener('pagehide', persistTime);

    renderStats.hidden = !diagnostics;
    let statsStart = performance.now();
    let statsFrames = 0;
    const update = (time: number) => {
        // Antes de visitar la zona: al escapar el tiempo deja de sumar.
        tickClock();
        if (time - timeSavedAt >= timeSaveInterval) {
            timeSavedAt = time;
            persistTime();
        }
        if (active) {
            commit(visitZone(progress, game.getZone()));
            const turning = game.isCrankTurning();
            if (turnMessage !== null && !turning) finishCrankTurn(turnMessage);
            const refuelSeconds = game.getRefuelSeconds();
            audio?.pour(refuelSeconds);
            if (pourMessage !== null && refuelSeconds === null) {
                announce(pourMessage);
                pourMessage = null;
            }
            currentTarget = game.getTarget();
            // El cartel cambia con el progreso aunque la mira siga en el mismo lugar.
            const busy = turning || refuelSeconds !== null || game.isFuseSeating();
            const hint = currentTarget && !busy ? promptFor(currentTarget, progress) : '';
            if (prompt.textContent !== hint) prompt.textContent = hint;
            const goal = progress.gate.open && !turning ? 'Cruzá el portón.' : 'Encontrá una forma de abrir el portón.';
            if (objective.textContent !== goal) objective.textContent = goal;
            if (feedback.textContent && time >= feedbackUntil) feedback.textContent = '';
            renderReadMarks(game.getReadMarks());
        }
        const pose = diagnostics || (active && audio) ? game.getPose() : null;
        if (pose && active) audio?.update(pose, progress.generator.running);
        if (diagnostics && pose) {
            const { x, y, z, yaw, pitch } = pose;
            canvas.dataset.x = x.toFixed(3);
            canvas.dataset.z = z.toFixed(3);
            canvas.dataset.y = y.toFixed(3);
            canvas.dataset.pitch = pitch.toFixed(3);
            canvas.dataset.yaw = yaw.toFixed(3);
            canvas.dataset.target = active ? (currentTarget ?? '') : '';
            const { drawCalls, width, height } = game.getDiagnostics();
            canvas.dataset.drawCalls = String(drawCalls);
            canvas.dataset.renderWidth = String(width);
            canvas.dataset.renderHeight = String(height);
            statsFrames += 1;
            if (time - statsStart >= 500) {
                const fps = Math.round((statsFrames * 1000) / (time - statsStart));
                renderStats.textContent = `${width}×${height} · ${drawCalls} draw calls · ${fps} FPS`;
                statsStart = time;
                statsFrames = 0;
            }
        }
        requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
}

void boot().catch((error: unknown) => {
    console.error(error);
    status.textContent = 'No se pudo cargar la escena 3D. Verificá WebGL2 y recargá la página.';
    // Si la escena llegó a cargar, el mensaje ya está oculto y este texto no se ve.
    settingsStatus.textContent = 'Sin escena 3D no hay ajustes para cambiar.';
});
