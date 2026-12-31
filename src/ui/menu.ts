import type { Progress } from '../progress';
import type { Ranking } from '../ranking';
import { renderRanking } from '../ranking-view';
import type { UnreadableSave } from '../session';

interface MenuOptions {
    getState(): { progress: Progress; started: boolean; hasSave: boolean; unreadable: UnreadableSave | null };
    onStart(): void;
    onNewGame(): void;
    onRecordTime(): void;
}

/** Cerrar un modal del menú vuelve al menú, sin capturar el mouse. */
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

/** Controles, ajustes y ranking. Abren aunque la escena no haya cargado. */
export function bindMenuDialogs(ranking: Ranking): void {
    bindMenuDialog('#open-controls', '#controls');
    bindMenuDialog('#open-settings', '#settings');
    bindMenuDialog('#open-ranking', '#ranking');
    document.querySelector('#open-ranking')!.addEventListener('click', () => {
        void renderRanking(document.querySelector<HTMLElement>('#ranking-body')!, ranking);
    });
    // Dejar Esc apretado no debe cerrar de paso lo que aparece después: cada cierre pide una pulsación nueva.
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && event.repeat) event.preventDefault();
    });
}

export function showLoadError(): void {
    document.querySelector<HTMLElement>('#status')!.textContent =
        'No se pudo cargar la escena 3D. Verificá WebGL2 y recargá la página.';
}

/** Pregunta antes de perder la partida o un tiempo sin anotar. */
export function confirmNewGame({ escaped, playMs }: Progress): boolean {
    if (!escaped) return window.confirm('¿Empezar de nuevo y reemplazar la partida guardada?');
    if (playMs === null) return true;
    return window.confirm('Todavía no anotaste tu tiempo y se va a perder. ¿Empezar de nuevo?');
}

/** Por qué no aparece la partida guardada y qué pasa con ella. Vacío si no hay nada que avisar. */
function unreadableNotice(unreadable: UnreadableSave | null): string {
    if (!unreadable) return '';
    const problem =
        unreadable.reason === 'corrupt'
            ? 'Tu partida guardada está dañada y no se puede continuar.'
            : 'Tu partida guardada es de una versión más nueva del juego. Recargá la página para actualizarlo y seguirla.';
    const outcome = unreadable.backedUp
        ? 'Quedó una copia en este navegador. Podés empezar otra.'
        : 'No pudimos copiarla, así que no la vamos a tocar: si empezás otra, no se va a guardar.';
    return `${problem} ${outcome}`;
}

/** El menú principal, que también es la pausa. */
export function createMenu({ getState, onStart, onNewGame, onRecordTime }: MenuOptions) {
    const menu = document.querySelector<HTMLElement>('#menu')!;
    const status = menu.querySelector<HTMLElement>('#status')!;
    const notice = menu.querySelector<HTMLElement>('#save-notice')!;
    const start = menu.querySelector<HTMLButtonElement>('#start-button')!;
    const newGame = menu.querySelector<HTMLButtonElement>('#new-game')!;
    const recordTime = menu.querySelector<HTMLButtonElement>('#record-time')!;

    start.addEventListener('click', onStart);
    newGame.addEventListener('click', onNewGame);
    recordTime.addEventListener('click', onRecordTime);
    start.disabled = false;

    return {
        isHidden: () => menu.hidden,
        setVisible(visible: boolean) {
            menu.hidden = !visible;
        },
        sync() {
            const { progress, started, hasSave, unreadable } = getState();
            notice.textContent = unreadableNotice(unreadable);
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
        },
        // Con un tiempo sin anotar, el foco no cae en «Nuevo juego», que lo descartaría.
        focus() {
            if (!recordTime.hidden) recordTime.focus();
            else (getState().progress.escaped ? newGame : start).focus();
        },
        showLockError() {
            status.textContent = `No se pudo capturar el mouse. Presioná «${start.textContent}».`;
        }
    };
}

export type Menu = ReturnType<typeof createMenu>;
