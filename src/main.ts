// Solo conecta las piezas. Las reglas están en `progress`, la partida en `session` y lo que pasa al jugar en `play`.
import { createGame } from './game';
import { createIntro } from './intro';
import { createPlay } from './play';
import { completeIntro } from './progress';
import { createLocalRanking } from './ranking';
import { createSession } from './session';
import { createSound } from './sound';
import './style.css';
import { createControl } from './ui/control';
import { createDiagnostics } from './ui/diagnostics';
import { bindGameKeys } from './ui/game-keys';
import { createHud } from './ui/hud';
import { createInspection } from './ui/inspection';
import { bindMenuDialogs, confirmNewGame, createMenu, showLoadError } from './ui/menu';
import { connectSettings, showSettingsError } from './ui/settings-panel';
import { createVictory } from './victory';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const parameters = new URLSearchParams(location.search);
const preferWebGPU = parameters.get('renderer') === 'webgpu';
const diagnosticsEnabled = parameters.get('diagnostics') === '1';

function readStorage(): Storage | null {
    try {
        return localStorage;
    } catch {
        return null;
    }
}

canvas.dataset.active = 'false';

const storage = readStorage();
const ranking = createLocalRanking(storage);
const sound = createSound(canvas);
bindMenuDialogs(ranking);

async function boot() {
    const game = await createGame(canvas, preferWebGPU);

    const hud = createHud();
    const inspection = createInspection({
        onOpen: () => control.pause(),
        onClose: () => control.returnToGame(),
        onSubmitCode: (code) => play.submitCode(code),
        onClearCode: () => sound.ambience?.button()
    });
    const session = createSession({
        storage,
        // Una nota, la mochila o el teclado del portón son parte del juego; el menú y la pestaña oculta, no.
        isPlaying: () => !document.hidden && (control.isActive() || inspection.isOpen()),
        onStored: hud.setStored
    });
    const menu = createMenu({
        getState: () => ({
            progress: session.progress,
            started: control.hasStarted(),
            hasSave: session.hasSave,
            unreadable: session.unreadable
        }),
        onStart: () => {
            // La intro abre cada partida nueva una sola vez, aunque después falle la captura del mouse.
            if (session.progress.introCompleted) control.resume();
            else openIntro();
        },
        onNewGame: () => startNewGame(),
        onRecordTime: () => victory.open(session.progress.playMs)
    });
    const control = createControl({
        canvas,
        menu,
        isInspecting: inspection.isOpen,
        hasEscaped: () => session.progress.escaped,
        onChange: (active) => {
            game.setActive(active);
            hud.setVisible(active);
            sound.setActive(active);
            session.tick();
        },
        onEnter: (first) => {
            play.reveal();
            if (first && diagnosticsEnabled) performance.mark('km77:control');
        },
        onPause: session.persistTime,
        onResume: sound.wake
    });
    connectSettings({
        storage,
        onQuality: (quality) => {
            game.setQuality(quality);
            canvas.dataset.quality = quality;
        },
        onSensitivity: game.setSensitivity
    });
    const play = createPlay({
        canvas,
        game,
        session,
        sound,
        hud,
        inspection,
        onEscape: () => {
            control.pause();
            victory.open(session.progress.playMs);
        }
    });
    const intro = createIntro({
        onLetter: (ink) => sound.ambience?.scrawl(ink),
        onEnter: () => {
            session.advance(completeIntro(session.progress));
            control.resume();
        },
        onCancel: menu.focus
    });
    const victory = createVictory({
        ranking,
        storage,
        onSaved: () => {
            if (session.claimTime()) menu.sync();
        },
        onNewGame: () => startNewGame(),
        onClose: menu.focus
    });

    const openIntro = () => {
        sound.wake();
        void intro.open();
    };

    /** false: se canceló y no se tocó nada. */
    const startNewGame = (): boolean => {
        if (!confirmNewGame(session.progress)) return false;
        session.restart();
        play.restart();
        control.restart();
        menu.sync();
        menu.focus();
        openIntro();
        return true;
    };

    bindGameKeys({
        control,
        inspection,
        onBackpack: play.openBackpack,
        onFlashlight: play.toggleFlashlight,
        onInteract: play.interact
    });
    window.addEventListener('pagehide', session.persistTime);
    document.querySelector<HTMLElement>('#backend')!.textContent = game.backend;
    menu.sync();

    const recordDiagnostics = diagnosticsEnabled ? createDiagnostics(canvas, game) : null;
    const update = (time: number) => {
        // Antes de visitar la zona: al escapar el tiempo deja de sumar.
        session.update(time);
        if (control.isActive()) play.update(time);
        // Escapar suelta el control en medio del cuadro.
        const active = control.isActive();
        if (active) sound.ambience?.update(game.getPose(), session.progress.generator.running);
        recordDiagnostics?.(time, game.getPose(), active ? play.getTarget() : null);
        requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
}

void boot().catch((error: unknown) => {
    console.error(error);
    showLoadError();
    showSettingsError();
});
