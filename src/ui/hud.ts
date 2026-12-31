import { createReadMarks } from '../read-marks';

const feedbackDuration = 4500;

/** Lo que se ve mientras se juega: retícula, objetivo, cartel de la mira, avisos y linterna. */
export function createHud() {
    const hud = document.querySelector<HTMLElement>('#hud')!;
    const reticle = document.querySelector<HTMLElement>('#reticle')!;
    const objective = hud.querySelector<HTMLElement>('#objective')!;
    const saveStatus = hud.querySelector<HTMLElement>('#save-status')!;
    const flashlight = hud.querySelector<HTMLElement>('#flashlight')!;
    const prompt = hud.querySelector<HTMLElement>('#prompt')!;
    const feedback = hud.querySelector<HTMLElement>('#feedback')!;
    let feedbackUntil = 0;

    // Se llama en cada cuadro: solo toca la página si el texto cambió.
    const write = (node: HTMLElement, text: string) => {
        if (node.textContent !== text) node.textContent = text;
    };

    return {
        setVisible(visible: boolean) {
            reticle.hidden = !visible;
            hud.hidden = !visible;
        },
        announce(message: string) {
            feedback.textContent = message;
            feedbackUntil = performance.now() + feedbackDuration;
        },
        clearFeedback() {
            feedback.textContent = '';
        },
        expireFeedback(time: number) {
            if (feedback.textContent && time >= feedbackUntil) feedback.textContent = '';
        },
        setPrompt: (text: string) => write(prompt, text),
        setObjective: (text: string) => write(objective, text),
        setStored(stored: boolean) {
            saveStatus.textContent = stored ? '' : 'El navegador no pudo guardar el progreso.';
        },
        setFlashlight(on: boolean) {
            flashlight.textContent = on ? 'F · Linterna encendida' : 'F · Linterna apagada';
        },
        setReadMarks: createReadMarks(hud.querySelector<HTMLElement>('#read-marks')!),
        reset() {
            prompt.textContent = '';
            feedback.textContent = '';
            saveStatus.textContent = '';
        }
    };
}

export type Hud = ReturnType<typeof createHud>;
