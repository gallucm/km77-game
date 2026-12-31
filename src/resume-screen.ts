interface ResumeScreenOptions {
    onResume(): void;
    onMenu(): void;
}

/**
 * La espera entre cerrar un modal de juego (o la pausa) y recuperar el mouse: la escena a la vista, un clic (o Enter)
 * para seguir y la salida al menú.
 */
export function createResumeScreen({ onResume, onMenu }: ResumeScreenOptions) {
    const screen = document.querySelector<HTMLElement>('#resume-screen')!;
    const resume = screen.querySelector<HTMLButtonElement>('#resume-button')!;
    const menu = screen.querySelector<HTMLButtonElement>('#resume-menu')!;
    const note = screen.querySelector<HTMLElement>('#resume-note')!;
    // Solo un reintento fallido necesita explicación: el primer rechazo ya se ve como la pantalla misma.
    let retried = false;

    resume.addEventListener('click', () => {
        retried = true;
        note.textContent = '';
        onResume();
    });
    menu.addEventListener('click', onMenu);

    return {
        isOpen: () => !screen.hidden,
        show() {
            screen.hidden = false;
            resume.focus();
            if (retried) note.textContent = 'No se pudo capturar el mouse. Probá de nuevo en un instante.';
        },
        hide() {
            screen.hidden = true;
            note.textContent = '';
            retried = false;
        }
    };
}
