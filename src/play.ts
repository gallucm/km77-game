import { isCarrying, renderBackpack } from './backpack';
import { noteFor, objectiveFor, promptFor } from './field-notes';
import type { Game } from './game';
import { createNotepad } from './notepad';
import { act, hasTriggered, requiredItems, useItem, visitZone } from './progress';
import type { ItemId, Progress, TargetId } from './progress';
import type { Session } from './session';
import type { Sound } from './sound';
import { renderGatePanel, renderNote } from './ui/documents';
import type { Hud } from './ui/hud';
import type { Inspection } from './ui/inspection';

interface PlayOptions {
    canvas: HTMLCanvasElement;
    game: Game;
    session: Session;
    sound: Sound;
    hud: Hud;
    inspection: Inspection;
    onEscape(): void;
}

/** Lo que pasa al jugar: aplica las reglas de `progress` y las muestra en la escena, el sonido y la pantalla. */
export function createPlay({ canvas, game, session, sound, hud, inspection, onEscape }: PlayOptions) {
    const renderNotepad = createNotepad();
    let currentTarget: TargetId | null = null;
    let flashlightOn = false;
    // Lo resuelto con un modal abierto (código, objeto usado) se ve y se oye cuando vuelve el control.
    let pendingReveal: (() => void) | null = null;
    // Resultado de girar la manivela: se muestra cuando termina el giro.
    let turnMessage: string | null = null;
    // Resultado de cargar combustible: se muestra cuando el bidón termina de verter.
    let pourMessage: string | null = null;

    const setFlashlight = (on: boolean) => {
        flashlightOn = on;
        game.setFlashlight(on);
        canvas.dataset.flashlight = String(on);
        hud.setFlashlight(on);
    };

    /** La escena y el sonido del paso de `previous` a `next`. */
    const present = (previous: Progress, next: Progress) => {
        const audio = sound.ambience;
        const returnEvent = hasTriggered(next, 'E05') && !hasTriggered(previous, 'E05');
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
        game.setProgress(session.progress);
        if (openedDoor && !turningCrank) audio?.door();
        if (pickedUp) audio?.pickup();
        if (installedFuse) audio?.fuse();
        if (startedGenerator) {
            audio?.button();
            audio?.startEngine();
        }
        if (returnEvent) {
            audio?.returnSound();
            hud.announce('Un golpe seco suena a tu izquierda.');
        }
        if (next.escaped) onEscape();
    };

    /** Guarda el avance enseguida y devuelve cómo mostrarlo, para quien tenga que esperar al control. */
    const apply = (next: Progress): (() => void) => {
        const previous = session.progress;
        return session.advance(next) ? () => present(previous, next) : () => undefined;
    };

    const commit = (next: Progress) => apply(next)();

    /** `null` si el objeto se usó; si no, por qué no. */
    const applyItem = (target: TargetId, item: ItemId): string | null => {
        const outcome = useItem(session.progress, target, item);
        if (!outcome.used) return outcome.message;
        const refuelling = outcome.progress.generator.fuelAdded && !session.progress.generator.fuelAdded;
        const show = apply(outcome.progress);
        pendingReveal = () => {
            show();
            if (refuelling) {
                pourMessage = outcome.message;
                hud.clearFeedback();
            } else {
                hud.announce(outcome.message);
            }
        };
        inspection.close();
        return null;
    };

    /** Con `need` se abrió desde un objetivo: muestra lo que falta y deja usar los objetos. */
    const openBackpack = (need?: { target: TargetId; message: string }) => {
        const content = renderBackpack(
            session.progress,
            objectiveFor(session.progress, game.isCrankTurning()),
            renderNotepad,
            need && { message: need.message, onUse: (item) => applyItem(need.target, item) }
        );
        inspection.show({ title: 'Mochila y pistas', content, look: 'backpack' });
        if (need) inspection.focusFirstItem();
    };

    const interactWith = (target: TargetId) => {
        const previous = session.progress;
        const outcome = act(previous, target);
        if (requiredItems(previous, target).length > 0) {
            if (isCarrying(previous)) openBackpack({ target, message: outcome.message });
            else hud.announce(outcome.message);
            return;
        }
        const turningCrank = outcome.progress.gate.mechanicalLockReleased && !previous.gate.mechanicalLockReleased;
        commit(outcome.progress);
        if (turningCrank) {
            turnMessage = outcome.message;
            hud.clearFeedback();
            sound.ambience?.ratchet();
            return;
        }
        const { progress } = session;
        const note = noteFor(target, progress);
        if (note) {
            inspection.show({ title: note.title, content: renderNote(note), look: 'document' });
        } else if (target === 'gate-panel') {
            const askCode = progress.generator.running && !progress.gate.codeAccepted;
            const content = renderGatePanel(outcome.message, askCode ? renderNotepad(progress) : null);
            inspection.show({ title: 'Panel del portón', content, useKeypad: askCode });
        } else {
            hud.announce(outcome.message);
        }
    };

    const finishCrankTurn = (message: string) => {
        turnMessage = null;
        sound.ambience?.latch();
        if (session.progress.gate.open) sound.ambience?.door();
        hud.announce(message);
    };

    setFlashlight(false);
    game.setProgress(session.progress);
    game.setCheckpoint(session.progress.checkpoint);

    return {
        getTarget: () => currentTarget,
        openBackpack: () => openBackpack(),
        toggleFlashlight() {
            setFlashlight(!flashlightOn);
            sound.ambience?.flashlight();
        },
        /** E: actúa sobre lo que está en la mira, salvo que haya una animación en curso. */
        interact() {
            if (game.isCrankTurning() || game.isFuseSeating() || game.getRefuelSeconds() !== null) return;
            const target = game.getTarget();
            if (target) interactWith(target);
        },
        submitCode(code: string) {
            const outcome = act(session.progress, 'gate-panel', code);
            const show = apply(outcome.progress);
            sound.ambience?.button();
            if (session.progress.gate.codeAccepted) {
                pendingReveal = () => {
                    show();
                    hud.announce(outcome.message);
                };
                inspection.close();
            } else {
                inspection.rejectCode(outcome.message);
            }
        },
        /** Volvió el control: muestra lo que se resolvió con el modal abierto. */
        reveal() {
            const show = pendingReveal;
            pendingReveal = null;
            show?.();
        },
        /** Una vez por cuadro, solo jugando. */
        update(time: number) {
            commit(visitZone(session.progress, game.getZone()));
            const turning = game.isCrankTurning();
            if (turnMessage !== null && !turning) finishCrankTurn(turnMessage);
            const refuelSeconds = game.getRefuelSeconds();
            sound.ambience?.pour(refuelSeconds);
            if (pourMessage !== null && refuelSeconds === null) {
                hud.announce(pourMessage);
                pourMessage = null;
            }
            currentTarget = game.getTarget();
            // El cartel cambia con el progreso aunque la mira siga en el mismo lugar.
            const busy = turning || refuelSeconds !== null || game.isFuseSeating();
            hud.setPrompt(currentTarget && !busy ? promptFor(currentTarget, session.progress) : '');
            hud.setObjective(objectiveFor(session.progress, turning));
            hud.expireFeedback(time);
            hud.setReadMarks(game.getReadMarks());
        },
        /** La sesión ya es otra: la escena vuelve al principio. */
        restart() {
            sound.ambience?.stopEngine();
            sound.ambience?.pour(null);
            pendingReveal = null;
            turnMessage = null;
            pourMessage = null;
            currentTarget = null;
            game.setProgress(session.progress);
            game.setCheckpoint('spawn');
            setFlashlight(false);
            hud.reset();
        }
    };
}
