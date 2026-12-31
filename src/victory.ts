import { formatTime, maxNameLength } from './ranking';
import type { Ranking } from './ranking';
import { renderRanking } from './ranking-view';

const playerKey = 'km77-game.player';

interface VictoryOptions {
    ranking: Ranking;
    storage: Storage | null;
    /** El tiempo quedó anotado: la partida ya no lo tiene que ofrecer. */
    onSaved(): void;
    /** false: se canceló y la partida ganada sigue como estaba. */
    onNewGame(): boolean;
    onClose(): void;
}

export function createVictory({ ranking, storage, onSaved, onNewGame, onClose }: VictoryOptions) {
    const dialog = document.querySelector<HTMLDialogElement>('#victory')!;
    const title = dialog.querySelector<HTMLElement>('#victory-title')!;
    const body = dialog.querySelector<HTMLElement>('.dialog-body')!;
    const time = dialog.querySelector<HTMLElement>('#victory-time')!;
    const timeValue = dialog.querySelector<HTMLElement>('#victory-time strong')!;
    const form = dialog.querySelector<HTMLFormElement>('#victory-form')!;
    const input = dialog.querySelector<HTMLInputElement>('#victory-name')!;
    const save = form.querySelector<HTMLButtonElement>('button')!;
    const error = dialog.querySelector<HTMLElement>('#victory-error')!;
    const result = dialog.querySelector<HTMLElement>('#victory-result')!;
    const list = dialog.querySelector<HTMLElement>('#victory-ranking')!;
    const restart = dialog.querySelector<HTMLButtonElement>('#victory-new-game')!;
    const close = dialog.querySelector<HTMLButtonElement>('[data-close]')!;
    let timeMs: number | null = null;

    input.maxLength = maxNameLength;

    const readPlayer = (): string => {
        try {
            return storage?.getItem(playerKey) ?? '';
        } catch {
            return '';
        }
    };

    const fail = (text: string) => {
        error.textContent = text;
        input.focus();
    };

    const submit = async () => {
        if (timeMs === null || save.disabled) return;
        const submitted = timeMs;
        const name = input.value.trim().replace(/\s+/g, ' ');
        input.removeAttribute('aria-invalid');
        error.textContent = '';
        if (!name) {
            input.setAttribute('aria-invalid', 'true');
            fail('Escribí un nombre para anotar tu tiempo.');
            return;
        }
        save.disabled = true;
        save.textContent = 'Guardando…';
        const saved = await ranking.submit(name, submitted).catch(() => false);
        save.disabled = false;
        save.textContent = 'Guardar mi tiempo';
        if (!saved) {
            fail('No se pudo guardar tu tiempo. Probá de nuevo.');
            return;
        }
        try {
            storage?.setItem(playerKey, name);
        } catch {
            // Sin almacenamiento, la próxima vez se vuelve a escribir el nombre.
        }
        onSaved();
        form.hidden = true;
        const own = await renderRanking(list, ranking, name);
        if (own === null) result.textContent = 'Tiempo anotado.';
        else if (own === 'absent') result.textContent = 'Tu tiempo no entró entre los mejores del ranking.';
        else if (own.timeMs < submitted)
            result.textContent = `Ya tenías un tiempo mejor: seguís en el puesto ${own.position}.`;
        else result.textContent = `Tiempo anotado. Quedaste en el puesto ${own.position}.`;
        if (dialog.open) close.focus();
        list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    };

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        void submit();
    });
    restart.addEventListener('click', () => {
        // Si se cancela, el modal queda abierto con lo que se haya escrito.
        if (onNewGame()) dialog.close();
    });
    close.addEventListener('click', () => dialog.close());
    // Cerrar vuelve al menú: no se recaptura el mouse.
    dialog.addEventListener('close', onClose);

    return {
        /** null: la partida no tiene tiempo para anotar. */
        open(playedMs: number | null) {
            timeMs = playedMs;
            time.hidden = playedMs === null;
            form.hidden = playedMs === null;
            timeValue.textContent = playedMs === null ? '' : formatTime(playedMs);
            input.value = readPlayer();
            input.removeAttribute('aria-invalid');
            error.textContent = '';
            result.textContent = '';
            list.replaceChildren();
            dialog.showModal();
            // El foco va al título: al escapar puede haber teclas de movimiento apretadas.
            title.focus();
            body.scrollTop = 0;
            dialog.scrollTop = 0;
        }
    };
}
