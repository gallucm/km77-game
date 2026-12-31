import { createResumeScreen } from '../resume-screen';

import type { Menu } from './menu';

interface ControlOptions {
    canvas: HTMLCanvasElement;
    menu: Menu;
    isInspecting(): boolean;
    hasEscaped(): boolean;
    /** Se tomó o se soltó el control. */
    onChange(active: boolean): void;
    /** Ya se está jugando. `first`: por primera vez en esta partida. */
    onEnter(first: boolean): void;
    onPause(): void;
    /** Se pide el mouse, siempre desde un clic o una tecla. */
    onResume(): void;
}

/** Quién tiene el control: el juego (mouse capturado), un modal, la espera para volver o el menú. */
export function createControl({
    canvas,
    menu,
    isInspecting,
    hasEscaped,
    onChange,
    onEnter,
    onPause,
    onResume
}: ControlOptions) {
    let started = false;
    let active = false;
    // Se cerró un modal de juego o la pausa y todavía no volvió el control: el menú no corresponde.
    let returning = false;
    let escapeHeld = false;

    const resumeScreen = createResumeScreen({ onResume: () => resume(), onMenu: () => showMenu() });

    const leaveReturn = () => {
        returning = false;
        resumeScreen.hide();
    };

    const showMenu = () => {
        leaveReturn();
        menu.setVisible(true);
        menu.sync();
        if (!document.hidden) menu.focus();
    };

    const setActive = (next: boolean) => {
        if (next === active) return;
        active = next;
        canvas.dataset.active = String(next);
        menu.setVisible(!next && !isInspecting());
        onChange(next);
        if (next) {
            leaveReturn();
            onEnter(!started);
            started = true;
        } else if (!isInspecting()) {
            showMenu();
        }
    };

    const pause = () => {
        setActive(false);
        // Al cerrar una nota el menú queda oculto hasta saber si se recaptura el mouse.
        if (!isInspecting() && menu.isHidden()) showMenu();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        onPause();
    };

    const lockError = () => {
        // Un rechazo que llega tarde no debe tapar el control ni un modal recién abierto.
        if (active || isInspecting()) return;
        if (returning) {
            resumeScreen.show();
            return;
        }
        showMenu();
        menu.showLockError();
    };

    const resume = () => {
        if (hasEscaped()) return;
        onResume();
        try {
            void canvas.requestPointerLock()?.catch(lockError);
        } catch {
            lockError();
        }
    };

    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        escapeHeld = true;
        // Un modal abierto se cierra solo, y dejar Esc apretado no encadena pasos.
        if (event.repeat || document.querySelector('dialog[open]')) return;
        // Desde la espera, un Esc nuevo pide el menú.
        if (returning) showMenu();
        else if (!menu.isHidden() && started && !hasEscaped()) {
            // Como al cerrar un modal: el mouse se pide al soltar Esc y, si se niega, queda la espera.
            menu.setVisible(false);
            returning = true;
        }
    });
    window.addEventListener('keyup', (event) => {
        if (event.key !== 'Escape' || !escapeHeld) return;
        escapeHeld = false;
        if (returning && !resumeScreen.isOpen()) resume();
    });
    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === canvas) {
            if (!document.hidden && !isInspecting() && !hasEscaped()) setActive(true);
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

    return {
        isActive: () => active,
        isReturning: () => returning,
        hasStarted: () => started,
        pause,
        resume,
        /** Se cerró un modal de juego: vuelve el control, o queda la espera si se niega el mouse. */
        returnToGame() {
            returning = true;
            // Con Esc todavía apretado, su autorepetición soltaría el mouse recién capturado: se espera a que suba.
            if (!escapeHeld) resume();
        },
        restart() {
            started = false;
        }
    };
}

export type Control = ReturnType<typeof createControl>;
