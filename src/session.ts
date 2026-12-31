import { addPlayTime, claimPlayTime, clearProgress, createProgress, loadProgress, saveProgress } from './progress';
import type { Progress } from './progress';

const timeSaveInterval = 5000;

interface SessionOptions {
    /** null: se juega igual, sin guardar. */
    storage: Storage | null;
    /** Si ahora mismo corre el reloj de la partida. */
    isPlaying(): boolean;
    /** Después de cada intento de guardar. */
    onStored(stored: boolean): void;
    now?: () => number;
}

/** La partida en curso: su progreso, su reloj y su guardado. No conoce la escena ni la pantalla. */
export function createSession({ storage, isPlaying, onStored, now = () => performance.now() }: SessionOptions) {
    const saved = storage ? loadProgress(storage) : null;
    let progress = saved ?? createProgress();
    let hasSave = saved !== null;
    // Reloj de la partida: desde cuándo corre, y qué tiempo quedó guardado.
    let playingSince: number | null = null;
    let savedPlayMs = progress.playMs;
    let timeSavedAt = 0;

    const store = () => {
        const stored = storage !== null && saveProgress(storage, progress);
        if (stored) {
            hasSave = true;
            savedPlayMs = progress.playMs;
        }
        onStored(stored);
    };

    const tick = () => {
        const time = now();
        if (playingSince !== null) {
            const elapsed = Math.floor(time - playingSince);
            progress = addPlayTime(progress, elapsed);
            playingSince += elapsed;
        }
        if (progress.escaped || !isPlaying()) playingSince = null;
        else playingSince ??= time;
    };

    const persistTime = () => {
        tick();
        if (progress.playMs !== savedPlayMs) store();
    };

    return {
        get progress(): Progress {
            return progress;
        },
        get hasSave(): boolean {
            return hasSave;
        },
        tick,
        persistTime,
        /** Una vez por cuadro: suma el tiempo y cada tanto lo guarda. */
        update(time: number) {
            tick();
            if (time - timeSavedAt < timeSaveInterval) return;
            timeSavedAt = time;
            persistTime();
        },
        /** Guarda el avance enseguida. false: no había nada nuevo. */
        advance(next: Progress): boolean {
            if (next === progress) return false;
            progress = next;
            store();
            return true;
        },
        /** El tiempo quedó anotado en el ranking. false: ya no había nada para anotar. */
        claimTime(): boolean {
            const claimed = claimPlayTime(progress);
            if (!claimed) return false;
            progress = claimed.progress;
            store();
            return true;
        },
        /** Descarta la partida, también la guardada, y sortea otra. */
        restart() {
            if (storage) clearProgress(storage);
            progress = createProgress();
            hasSave = false;
            playingSince = null;
            savedPlayMs = progress.playMs;
        }
    };
}

export type Session = ReturnType<typeof createSession>;
