import { createAmbience } from './ambience';
import { isCarrying, renderBackpack } from './backpack';
import { noteFor, objectiveFor, promptFor } from './field-notes';
import { createGame } from './game';
import { createIntro } from './intro';
import { createNotepad } from './notepad';
import { withSymbols } from './post-symbol';
import {
    act,
    addPlayTime,
    claimPlayTime,
    clearProgress,
    createProgress,
    loadProgress,
    requiredItems,
    saveProgress,
    useItem,
    visitZone
} from './progress';
import type { ItemId, Progress, TargetId } from './progress';
import { createLocalRanking } from './ranking';
import { renderRanking } from './ranking-view';
import { createReadMarks } from './read-marks';
import { createResumeScreen } from './resume-screen';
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
const renderNotepad = createNotepad();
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

// Dejar Esc apretado no debe cerrar de paso lo que aparece después: cada cierre pide una pulsación nueva.
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && event.repeat) event.preventDefault();
});

const ranking = createLocalRanking(readStorage());
document.querySelector('#open-ranking')!.addEventListener('click', () => {
    void renderRanking(document.querySelector<HTMLElement>('#ranking-body')!, ranking);
});

type Quality = Parameters<Awaited<ReturnType<typeof createGame>>['setQuality']>[0];
const qualityKey = 'km77-game.quality';
const sensitivityKey = 'km77-game.sensitivity';
const timeSaveInterval = 5000;

function readQuality(value: string | null): Quality {
    return value === 'medium' || value === 'high' ? value : 'low';
}

function readSensitivity(value: string | null): number {
    const parsed = Number(value);
    return parsed >= Number(sensitivity.min) && parsed <= Number(sensitivity.max) ? parsed : 1;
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
    // Se cerró un modal de juego o la pausa y todavía no volvió el control: el menú no corresponde.
    let returning = false;
    let escapeHeld = false;
    // Lo resuelto con un modal abierto (código, objeto usado) se ve y se oye cuando vuelve el control.
    let pendingReveal: (() => void) | null = null;
    // Resultado de girar la manivela: se muestra cuando termina el giro.
    let turnMessage: string | null = null;
    // Resultado de cargar combustible: se muestra cuando el bidón termina de verter.
    let pourMessage: string | null = null;
    // Reloj de la partida: desde cuándo corre, y qué tiempo quedó guardado.
    let playingSince: number | null = null;
    // La intro abre cada partida nueva una sola vez, aunque después falle la captura del mouse.
    let introSeen = false;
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

    // Sin storage, los ajustes siguen disponibles para esta sesión.
    const readSetting = (key: string): string | null => {
        try {
            return storage?.getItem(key) ?? null;
        } catch {
            return null;
        }
    };
    const storeSetting = (key: string, value: string) => {
        try {
            storage?.setItem(key, value);
        } catch {
            // El ajuste aplicado sigue activo aunque falle la persistencia.
        }
    };

    setQuality(readQuality(readSetting(qualityKey)));
    sensitivity.value = String(readSensitivity(readSetting(sensitivityKey)));
    game.setSensitivity(sensitivity.valueAsNumber);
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

    const resumeScreen = createResumeScreen({ onResume: () => resume(), onMenu: () => showMenu() });

    const leaveReturn = () => {
        returning = false;
        resumeScreen.hide();
    };

    const showMenu = () => {
        leaveReturn();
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
            leaveReturn();
            const reveal = pendingReveal;
            pendingReveal = null;
            reveal?.();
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
        // Un rechazo que llega tarde no debe tapar el control ni un modal recién abierto.
        if (active || inspection.open) return;
        if (returning) {
            resumeScreen.show();
            return;
        }
        showMenu();
        status.textContent = `No se pudo capturar el mouse. Presioná «${start.textContent}».`;
    };

    /** Hay que llamarla desde un clic o una tecla: antes, el navegador no deja sonar nada. */
    const wakeAudio = () => {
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
    };

    const resume = () => {
        if (progress.escaped) return;
        wakeAudio();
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

    /** La escena y el sonido del paso de `previous` a `next`. */
    const present = (previous: Progress, next: Progress) => {
        const returnEvent = next.tensionSeen && !previous.tensionSeen;
        const openedDoor =
            (next.doors.cabin && !previous.doors.cabin) ||
            (next.doors.shed && !previous.doors.shed) ||
            (next.doors.basement && !previous.doors.basement) ||
            (next.gate.open && !previous.gate.open);
        const pickedUp = next.items !== previous.items;
        const startedGenerator = next.generator.running && !previous.generator.running;
        const installedFuse = next.generator.fuseInstalled && !previous.generator.fuseInstalled;
        // El portón que libera la manivela suena cuando termina el giro.
        const turningCrank = next.gate.mechanicalLockReleased && !previous.gate.mechanicalLockReleased;
        game.setProgress(progress);
        if (openedDoor && !turningCrank) audio?.door();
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

    /** Guarda el avance enseguida y devuelve cómo mostrarlo, para quien tenga que esperar al control. */
    const apply = (next: Progress): (() => void) => {
        const previous = progress;
        if (next === previous) return () => undefined;
        progress = next;
        store();
        return () => present(previous, next);
    };

    const commit = (next: Progress) => apply(next)();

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

    /** `null` si el objeto se usó; si no, por qué no. */
    const applyItem = (target: TargetId, item: ItemId): string | null => {
        const outcome = useItem(progress, target, item);
        if (!outcome.used) return outcome.message;
        const refuelling = outcome.progress.generator.fuelAdded && !progress.generator.fuelAdded;
        const show = apply(outcome.progress);
        pendingReveal = () => {
            show();
            if (refuelling) {
                pourMessage = outcome.message;
                feedback.textContent = '';
            } else {
                announce(outcome.message);
            }
        };
        inspection.close();
        return null;
    };

    /** Con `need` se abrió desde un objetivo: muestra lo que falta y deja usar los objetos. */
    const openBackpack = (need?: { target: TargetId; message: string }) => {
        const content = renderBackpack(
            progress,
            objectiveFor(progress, game.isCrankTurning()),
            renderNotepad,
            need && { message: need.message, onUse: (item) => applyItem(need.target, item) }
        );
        showInspection('Mochila y pistas', content, false, 'backpack');
        if (need) inspectionBody.querySelector<HTMLButtonElement>('.slot')?.focus();
    };

    const handleInteraction = (target: TargetId) => {
        const outcome = act(progress, target);
        if (requiredItems(progress, target).length > 0) {
            if (isCarrying(progress)) openBackpack({ target, message: outcome.message });
            else announce(outcome.message);
            return;
        }
        const turningCrank = outcome.progress.gate.mechanicalLockReleased && !progress.gate.mechanicalLockReleased;
        commit(outcome.progress);
        if (turningCrank) {
            turnMessage = outcome.message;
            feedback.textContent = '';
            audio?.ratchet();
            return;
        }
        const note = noteFor(target, progress);
        if (note) {
            const content = withSymbols(note.text);
            if (note.image) {
                const picture = document.createElement('img');
                picture.className = 'note-image';
                picture.src = `${import.meta.env.BASE_URL}assets/${note.image.path}`;
                picture.alt = note.image.alt;
                content.prepend(picture);
            }
            showInspection(note.title, content, false, 'document');
        } else if (target === 'gate-panel') {
            const askCode = progress.generator.running && !progress.gate.codeAccepted;
            const content = document.createDocumentFragment();
            content.append(
                outcome.message +
                    '\n\nPlaca fija: «La clave son los números de las cuatro postas, en el orden de la ronda.»'
            );
            if (askCode) content.append(renderNotepad(progress));
            showInspection('Panel del portón', content, askCode);
        } else {
            announce(outcome.message);
        }
    };

    /** false: se canceló y no se tocó nada. */
    const startOver = (): boolean => {
        let question: string | null = null;
        if (!progress.escaped) question = '¿Empezar de nuevo y reemplazar la partida guardada?';
        else if (progress.playMs !== null)
            question = 'Todavía no anotaste tu tiempo y se va a perder. ¿Empezar de nuevo?';
        if (question && !window.confirm(question)) return false;
        if (storage) clearProgress(storage);
        progress = createProgress();
        audio?.stopEngine();
        pendingReveal = null;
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
        introSeen = false;
        hasSave = false;
        playingSince = null;
        savedPlayMs = progress.playMs;
        syncMenu();
        start.focus();
        return true;
    };

    const intro = createIntro({
        onLetter: (ink) => audio?.scrawl(ink),
        onEnter: () => {
            introSeen = true;
            resume();
        },
        onCancel: focusMenu
    });

    const openIntro = () => {
        wakeAudio();
        void intro.open();
    };

    const startNewGame = (): boolean => {
        if (!startOver()) return false;
        openIntro();
        return true;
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
        onNewGame: startNewGame,
        onClose: focusMenu
    });

    start.addEventListener('click', () => {
        if (started || hasSave || introSeen) resume();
        else openIntro();
    });
    newGame.addEventListener('click', startNewGame);
    recordTime.addEventListener('click', () => victory.open(progress.playMs));
    sensitivity.addEventListener('input', () => {
        game.setSensitivity(sensitivity.valueAsNumber);
        storeSetting(sensitivityKey, sensitivity.value);
    });
    qualitySelect.addEventListener('change', () => {
        const quality = readQuality(qualitySelect.value);
        setQuality(quality);
        storeSetting(qualityKey, quality);
    });
    closeInspection.addEventListener('click', () => inspection.close());
    // Botón, Tab y Esc pasan por «close»: Chrome puede cerrar con Esc sin emitir «cancel».
    inspection.addEventListener('close', () => {
        returning = true;
        // Con Esc todavía apretado, su autorepetición soltaría el mouse recién capturado: se espera a que suba.
        if (!escapeHeld) resume();
    });
    window.addEventListener('keyup', (event) => {
        if (event.key !== 'Escape' || !escapeHeld) return;
        escapeHeld = false;
        if (returning && !resumeScreen.isOpen()) resume();
    });
    keypad.addEventListener('submit', (event) => {
        event.preventDefault();
        const outcome = act(progress, 'gate-panel', code.value);
        const show = apply(outcome.progress);
        audio?.button();
        if (progress.gate.codeAccepted) {
            pendingReveal = () => {
                show();
                announce(outcome.message);
            };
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
        if (event.key === 'Escape') {
            escapeHeld = true;
            // Un modal abierto se cierra solo, y dejar Esc apretado no encadena pasos.
            if (event.repeat || document.querySelector('dialog[open]')) return;
            // Desde la espera, un Esc nuevo pide el menú.
            if (returning) showMenu();
            else if (!menu.hidden && started && !progress.escaped) {
                // Como al cerrar un modal: el mouse se pide al soltar Esc y, si se niega, queda la espera.
                menu.hidden = true;
                returning = true;
            }
            return;
        }
        // Jugando, Tab no recorre la página; tampoco su autorepetición después de cerrar la mochila.
        if (event.code === 'Tab' && (active || (returning && event.repeat))) event.preventDefault();
        // Tab también cierra la mochila. Shift+Tab queda libre para recorrerla con el teclado.
        const backpackOpen = inspection.open && inspection.hasAttribute('data-backpack');
        const modified = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
        if (backpackOpen && event.code === 'Tab' && !modified) {
            event.preventDefault();
            // Dejarlo apretado no debe cerrar lo que recién se abrió.
            if (!event.repeat) inspection.close();
            return;
        }
        if (!active || event.repeat) return;
        if (event.code === 'Tab') {
            openBackpack();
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
        if (document.pointerLockElement === canvas) {
            if (!document.hidden && !inspection.open && !progress.escaped) setActive(true);
            else pause();
        } else if (active) {
            pause();
        } else if (returning && !escapeHeld) {
            // La liberación pedida al abrir el modal llegó después de cerrarlo.
            resumeScreen.show();
        }
    });
    document.addEventListener('pointerlockerror', lockError);
    document.addEventListener('visibilitychange', () => {
        // pause() también corta el reloj y guarda el tiempo, incluso con una nota abierta.
        if (document.hidden) pause();
    });
    window.addEventListener('blur', () => {
        // Sin foco no llega el «keyup».
        escapeHeld = false;
        pause();
    });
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
            const goal = objectiveFor(progress, turning);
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
