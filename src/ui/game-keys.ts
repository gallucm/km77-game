import type { Control } from './control';
import type { Inspection } from './inspection';

interface GameKeysOptions {
    control: Control;
    inspection: Inspection;
    onBackpack(): void;
    onFlashlight(): void;
    onInteract(): void;
}

/** Las teclas de juego: E, F y Tab. Esc es de `control` y el movimiento, de la escena. */
export function bindGameKeys({ control, inspection, onBackpack, onFlashlight, onInteract }: GameKeysOptions): void {
    window.addEventListener('keydown', (event) => {
        const active = control.isActive();
        // La E que abre el panel (y su autorepetición) no debe escribirse en el campo recién enfocado.
        if (event.code === 'KeyE' && (active || event.repeat)) event.preventDefault();
        if (event.key === 'Escape') return;
        // Jugando, Tab no recorre la página; tampoco su autorepetición después de cerrar la mochila.
        if (event.code === 'Tab' && (active || (control.isReturning() && event.repeat))) event.preventDefault();
        // Tab también cierra la mochila. Shift+Tab queda libre para recorrerla con el teclado.
        const modified = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
        if (inspection.isBackpackOpen() && event.code === 'Tab' && !modified) {
            event.preventDefault();
            // Dejarlo apretado no debe cerrar lo que recién se abrió.
            if (!event.repeat) inspection.close();
            return;
        }
        if (!active || event.repeat) return;
        if (event.code === 'Tab') onBackpack();
        else if (event.code === 'KeyF') onFlashlight();
        else if (event.code === 'KeyE') onInteract();
    });
}
