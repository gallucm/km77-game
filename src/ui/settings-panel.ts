import type { Quality } from '../game';

const qualityKey = 'km77-game.quality';
const sensitivityKey = 'km77-game.sensitivity';

interface SettingsOptions {
    storage: Storage | null;
    onQuality(quality: Quality): void;
    onSensitivity(value: number): void;
}

function readQuality(value: string | null): Quality {
    return value === 'medium' || value === 'high' ? value : 'low';
}

export function showSettingsError(): void {
    // Si la escena llegó a cargar, el mensaje ya está oculto y este texto no se ve.
    document.querySelector<HTMLElement>('#settings-status')!.textContent = 'Sin escena 3D no hay ajustes para cambiar.';
}

/** Aplica los ajustes guardados y habilita el modal. */
export function connectSettings({ storage, onQuality, onSensitivity }: SettingsOptions): void {
    const status = document.querySelector<HTMLElement>('#settings-status')!;
    const fields = document.querySelector<HTMLElement>('#settings-fields')!;
    const quality = fields.querySelector<HTMLSelectElement>('#quality')!;
    const sensitivity = fields.querySelector<HTMLInputElement>('#sensitivity')!;

    // Sin storage, los ajustes siguen disponibles para esta sesión.
    const read = (key: string): string | null => {
        try {
            return storage?.getItem(key) ?? null;
        } catch {
            return null;
        }
    };
    const store = (key: string, value: string) => {
        try {
            storage?.setItem(key, value);
        } catch {
            // El ajuste aplicado sigue activo aunque falle la persistencia.
        }
    };
    const readSensitivity = (value: string | null): number => {
        const parsed = Number(value);
        return parsed >= Number(sensitivity.min) && parsed <= Number(sensitivity.max) ? parsed : 1;
    };

    quality.value = readQuality(read(qualityKey));
    onQuality(readQuality(quality.value));
    sensitivity.value = String(readSensitivity(read(sensitivityKey)));
    onSensitivity(sensitivity.valueAsNumber);

    quality.addEventListener('change', () => {
        const value = readQuality(quality.value);
        onQuality(value);
        store(qualityKey, value);
    });
    sensitivity.addEventListener('input', () => {
        onSensitivity(sensitivity.valueAsNumber);
        store(sensitivityKey, sensitivity.value);
    });
    status.textContent = '';
    status.hidden = true;
    fields.hidden = false;
}
