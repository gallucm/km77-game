import { createAmbience } from './ambience';

/** El audio del juego. Hasta el primer clic o tecla no existe: antes, el navegador no deja sonar nada. */
export function createSound(canvas: HTMLCanvasElement) {
    let ambience: ReturnType<typeof createAmbience> | undefined;
    canvas.dataset.audioState = 'suspended';

    return {
        /** Los sonidos, o `undefined` si todavía no se despertó o el navegador no tiene audio. */
        get ambience() {
            return ambience;
        },
        /** Hay que llamarla desde un clic o una tecla. */
        wake() {
            try {
                ambience ??= createAmbience();
                void ambience.context.resume().then(
                    () => {
                        canvas.dataset.audioState = ambience?.context.state ?? 'unavailable';
                    },
                    () => {
                        canvas.dataset.audioState = 'unavailable';
                    }
                );
            } catch {
                canvas.dataset.audioState = 'unavailable';
            }
        },
        setActive(active: boolean) {
            ambience?.setActive(active);
            if (!active) ambience?.pour(null);
        }
    };
}

export type Sound = ReturnType<typeof createSound>;
