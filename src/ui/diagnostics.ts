import type { Game } from '../game';
import type { TargetId } from '../progress';

/** Datos de desarrollo (`?diagnostics=1`): posición, mira y costo de cada cuadro. */
export function createDiagnostics(canvas: HTMLCanvasElement, game: Game) {
    const stats = document.querySelector<HTMLElement>('#render-stats')!;
    let since = performance.now();
    let frames = 0;
    stats.hidden = false;

    return (time: number, { x, y, z, yaw, pitch }: ReturnType<Game['getPose']>, target: TargetId | null) => {
        canvas.dataset.x = x.toFixed(3);
        canvas.dataset.z = z.toFixed(3);
        canvas.dataset.y = y.toFixed(3);
        canvas.dataset.pitch = pitch.toFixed(3);
        canvas.dataset.yaw = yaw.toFixed(3);
        canvas.dataset.target = target ?? '';
        const { drawCalls, width, height } = game.getDiagnostics();
        canvas.dataset.drawCalls = String(drawCalls);
        canvas.dataset.renderWidth = String(width);
        canvas.dataset.renderHeight = String(height);
        frames += 1;
        if (time - since < 500) return;
        const fps = Math.round((frames * 1000) / (time - since));
        stats.textContent = `${width}×${height} · ${drawCalls} draw calls · ${fps} FPS`;
        since = time;
        frames = 0;
    };
}
