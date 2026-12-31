import { createChalkboard, loadInks } from './chalkboard';
import type { Ink, Paragraph } from './chalkboard';

const panels: Paragraph[][] = [
    [
        { ink: 'chalk', text: '23:47.', scale: 1.35 },
        { ink: 'chalk', text: 'Te subiste a un auto que no tendrías que haber tomado.' },
        { ink: 'chalk', text: 'El camino de tierra no figura en ningún mapa.' },
        {
            ink: 'chalk',
            text: 'El conductor cruzó un portón de hierro, frenó y dijo: «Esperá acá. Ahora vuelvo».'
        }
    ],
    [
        { ink: 'chalk', text: 'Bajaste.' },
        { ink: 'chalk', text: 'El auto se alejó. El portón se cerró.' },
        { ink: 'chalk', text: 'No hay señal. No hay nadie.' },
        { ink: 'chalk', text: 'Solo una luz encendida en una cabaña, como si alguien te esperara.' }
    ],
    [
        { ink: 'blood', text: 'No sos la primera persona que dejan acá.' },
        { ink: 'chalk', text: 'Buscá, deducí y salí antes de que' },
        { ink: 'blood', text: 'el bosque aprenda tu nombre.' }
    ]
];

// Un doble clic apurado no tiene que saltearse una tanda ni entrar al juego sin leer la última.
const clickGuard = 350;

interface IntroOptions {
    onLetter(ink: Ink): void;
    /** Terminó o se saltó. Corre dentro del clic, para poder capturar el mouse. */
    onEnter(): void;
    /** Se cerró con Esc: vuelve al menú. */
    onCancel(): void;
}

export function createIntro({ onLetter, onEnter, onCancel }: IntroOptions) {
    const dialog = document.querySelector<HTMLDialogElement>('#intro')!;
    const canvas = dialog.querySelector<HTMLCanvasElement>('#intro-board')!;
    const text = dialog.querySelector<HTMLElement>('#intro-text')!;
    const next = dialog.querySelector<HTMLButtonElement>('#intro-next')!;
    const skip = dialog.querySelector<HTMLButtonElement>('#intro-skip')!;
    const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');
    const board = createChalkboard(canvas, onLetter);
    let panel = 0;
    let frame = 0;
    let previous = 0;
    let steppedAt = 0;
    let ready = false;
    let entered = false;

    const syncButton = () => {
        const last = panel === panels.length - 1;
        const label = !board.isWritten() ? 'Mostrar todo' : last ? 'Entrar al bosque' : 'Seguir';
        if (next.textContent !== label) next.textContent = label;
    };

    const tick = (now: number) => {
        // Al volver de otra pestaña sigue desde donde estaba.
        const seconds = Math.min(0.1, Math.max(0, (now - previous) / 1000));
        previous = now;
        const moving = board.advance(seconds);
        syncButton();
        frame = moving ? requestAnimationFrame(tick) : 0;
    };

    const run = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        if (stillness.matches) board.finish(true);
        else {
            previous = performance.now();
            frame = requestAnimationFrame(tick);
        }
        syncButton();
    };

    const showPanel = (index: number) => {
        panel = index;
        text.textContent = panels[index].map((paragraph) => paragraph.text).join(' ');
        board.write(panels[index]);
        run();
    };

    const fit = () => {
        const { clientWidth, clientHeight } = canvas;
        if (!clientWidth || !clientHeight) return;
        const density = Math.min(2, window.devicePixelRatio || 1);
        board.resize(Math.round(clientWidth * density), Math.round(clientHeight * density));
        // Con otro tamaño la sangre puede tener de nuevo camino por recorrer.
        if (ready) run();
    };
    new ResizeObserver(() => {
        if (dialog.open) fit();
    }).observe(canvas);

    const enter = () => {
        entered = true;
        dialog.close();
        onEnter();
    };

    const step = (fromButton: boolean) => {
        const now = performance.now();
        if (!ready || now - steppedAt < clickGuard) return;
        if (!board.isWritten()) {
            board.finish(false);
            syncButton();
        } else if (panel < panels.length - 1) showPanel(panel + 1);
        // Un clic suelto en la pizarra no entra al juego: hace falta el botón.
        else if (fromButton) enter();
        else return;
        steppedAt = now;
    };

    next.addEventListener('click', () => step(true));
    canvas.addEventListener('click', () => step(false));
    skip.addEventListener('click', enter);
    // El Enter que abrió la intro, todavía apretado, no debe pasar las tandas.
    dialog.addEventListener('keydown', (event) => {
        if (event.repeat && event.key === 'Enter') event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        cancelAnimationFrame(frame);
        frame = 0;
        ready = false;
        if (!entered) onCancel();
    });

    return {
        async open() {
            entered = false;
            ready = false;
            board.reset();
            text.textContent = '';
            next.textContent = 'Mostrar todo';
            dialog.showModal();
            next.focus();
            fit();
            await loadInks();
            // Se pudo saltar o cerrar mientras cargaban las letras.
            if (!dialog.open || ready) return;
            ready = true;
            showPanel(0);
        }
    };
}
