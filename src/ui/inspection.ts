interface InspectionOptions {
    /** Ya se abrió y todavía no tiene el foco. */
    onOpen(): void;
    onClose(): void;
    onSubmitCode(code: string): void;
    onClearCode(): void;
}

interface InspectionContent {
    title: string;
    content: string | Node;
    look?: 'plain' | 'document' | 'backpack';
    useKeypad?: boolean;
}

/** El modal de juego: notas, mochila y panel del portón con su teclado. */
export function createInspection({ onOpen, onClose, onSubmitCode, onClearCode }: InspectionOptions) {
    const dialog = document.querySelector<HTMLDialogElement>('#inspection')!;
    const heading = dialog.querySelector<HTMLElement>('#inspection-title')!;
    const body = dialog.querySelector<HTMLElement>('#inspection-body')!;
    const keypad = dialog.querySelector<HTMLFormElement>('#keypad')!;
    const code = dialog.querySelector<HTMLInputElement>('#code')!;
    const codeResult = dialog.querySelector<HTMLElement>('#code-result')!;
    const closeButton = dialog.querySelector<HTMLButtonElement>('#close-inspection')!;

    closeButton.addEventListener('click', () => dialog.close());
    // Botón, Tab y Esc pasan por «close»: Chrome puede cerrar con Esc sin emitir «cancel».
    dialog.addEventListener('close', onClose);
    keypad.addEventListener('submit', (event) => {
        event.preventDefault();
        onSubmitCode(code.value);
    });
    keypad.addEventListener('reset', () => {
        codeResult.textContent = '';
    });
    keypad.querySelector('button[type="reset"]')?.addEventListener('click', onClearCode);

    return {
        isOpen: () => dialog.open,
        isBackpackOpen: () => dialog.open && dialog.hasAttribute('data-backpack'),
        show({ title, content, look = 'plain', useKeypad = false }: InspectionContent) {
            dialog.toggleAttribute('data-document', look === 'document');
            dialog.toggleAttribute('data-backpack', look === 'backpack');
            heading.textContent = title;
            body.replaceChildren(content);
            keypad.hidden = !useKeypad;
            keypad.reset();
            codeResult.textContent = '';
            dialog.showModal();
            onOpen();
            if (useKeypad) code.focus();
            else closeButton.focus();
            body.scrollTop = 0;
            dialog.scrollTop = 0;
        },
        close: () => dialog.close(),
        focusFirstItem() {
            body.querySelector<HTMLButtonElement>('.slot')?.focus();
        },
        rejectCode(message: string) {
            codeResult.textContent = message;
            code.select();
        }
    };
}

export type Inspection = ReturnType<typeof createInspection>;
