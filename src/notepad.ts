// El anotador: lo que ya se sabe de cada posta y un lugar para probar el orden. No dice si está bien.
import { symbolIcon, withSymbols } from './post-symbol';
import { posts } from './posts';
import type { Post } from './posts';
import { plateDigits } from './progress';
import type { Progress } from './progress';

/** Lo mismo que dice el registro, regla por regla. */
const rules = [
    'La Entrada va antes que la Luz.',
    'Enseguida después de la Luz viene la Máquina.',
    'El Agua es la última.'
] as const;

/** Hay algo que anotar: alguna placa o papel de la ronda ya leído. */
export function hasNotes({ clues }: Progress): boolean {
    return clues.length > 0;
}

export function createNotepad(): (progress: Progress) => HTMLElement {
    let order: Post[] = [...posts];
    let code = '';

    return (progress) => {
        // Otra partida, otro sorteo: el orden armado antes no se arrastra.
        if (progress.code !== code) {
            code = progress.code;
            order = [...posts];
        }
        const digits = plateDigits(progress);
        let picked: number | null = null;

        const pad = document.createElement('section');
        pad.className = 'notepad';
        const title = document.createElement('h3');
        title.textContent = 'Anotador';
        const hint = document.createElement('p');
        hint.className = 'notepad-hint';
        hint.textContent = 'Elegí dos postas para cambiarlas de lugar.';
        const row = document.createElement('ol');
        row.className = 'notepad-row';

        const cells = order.map((_, index) => {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.addEventListener('click', () => {
                if (picked === null) picked = index;
                else {
                    [order[picked], order[index]] = [order[index], order[picked]];
                    picked = null;
                }
                draw();
            });
            item.append(button);
            row.append(item);
            return button;
        });

        const draw = () => {
            for (const [index, button] of cells.entries()) {
                const post = order[index];
                const known = progress.clues.includes(post.plate);
                const place = document.createElement('small');
                place.textContent = `${index + 1}.º`;
                const digit = document.createElement('strong');
                digit.textContent = known ? String(digits[post.plate]) : '?';
                const alias = document.createElement('span');
                alias.textContent = post.alias;
                button.replaceChildren(place, symbolIcon(post), alias, digit);
                button.setAttribute(
                    'aria-label',
                    `${index + 1}.º: ${post.alias}, ${known ? `número ${digits[post.plate]}` : 'número sin encontrar'}`
                );
                button.setAttribute('aria-pressed', String(picked === index));
            }
        };
        draw();

        pad.append(title, row, hint);
        if (progress.clues.includes('log')) {
            const list = document.createElement('ul');
            list.className = 'notepad-rules';
            for (const rule of rules) {
                const line = document.createElement('li');
                line.append(withSymbols(rule));
                list.append(line);
            }
            pad.append(list);
        } else {
            const missing = document.createElement('p');
            missing.className = 'notepad-missing';
            missing.textContent = 'Falta saber en qué orden se hacía la ronda. El guardia tiene que haberlo anotado.';
            pad.append(missing);
        }
        return pad;
    };
}
