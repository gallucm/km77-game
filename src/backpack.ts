import { noteFor } from './field-notes';
import { hasNotes } from './notepad';
import { withSymbols } from './post-symbol';
import { isPlate } from './progress';
import type { ItemId, Progress } from './progress';

const SLOTS = 6;

interface Belonging {
    id: ItemId;
    name: string;
    icon: string;
}

/** La mochila abierta desde un objetivo al que le falta algo. */
interface ItemUse {
    message: string;
    /** `null` si el objeto se usó; si no, por qué no. */
    onUse(item: ItemId): string | null;
}

type Notepad = (progress: Progress) => HTMLElement;

/** Lo que se lleva encima: lo ya usado en una puerta, en el generador o en el portón deja de estar en la mochila. */
function belongings({ items, doors, generator, gate }: Progress): Belonging[] {
    const all: (Belonging & { carried: boolean })[] = [
        { id: 'shedKey', carried: items.shedKey && !doors.shed, name: 'Llave del cobertizo', icon: 'llave-cobertizo' },
        {
            id: 'basementKey',
            carried: items.basementKey && !doors.basement,
            name: 'Llave del sótano',
            icon: 'llave-sotano'
        },
        { id: 'fuse', carried: items.fuse && !generator.fuseInstalled, name: 'Fusible', icon: 'fusible' },
        { id: 'fuelCan', carried: items.fuelCan && !generator.fuelAdded, name: 'Bidón', icon: 'bidon' },
        { id: 'gateCrank', carried: items.gateCrank && !gate.crankInstalled, name: 'Manivela', icon: 'manivela' }
    ];
    return all.filter((item) => item.carried);
}

export function isCarrying(progress: Progress): boolean {
    return belongings(progress).length > 0;
}

function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text = ''
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

function slot({ name, icon }: Belonging): HTMLButtonElement {
    // Es un botón para que el nombre también aparezca con teclado o tocando.
    const button = element('button', 'slot');
    button.type = 'button';
    button.setAttribute('aria-label', name);
    const image = element('img', '');
    image.src = `${import.meta.env.BASE_URL}assets/icons/${icon}.webp`;
    image.alt = '';
    const label = element('span', 'slot-name', name);
    label.setAttribute('aria-hidden', 'true');
    button.append(image, label);
    return button;
}

function onActivate(button: HTMLButtonElement, activate: () => void): void {
    button.addEventListener('dblclick', activate);
    // Enter y la barra espaciadora emiten un clic sin pulsaciones de mouse; el clic simple solo muestra el nombre.
    button.addEventListener('click', (event) => {
        if (event.detail === 0) activate();
    });
}

export function renderBackpack(
    progress: Progress,
    objective: string,
    notepad: Notepad,
    use?: ItemUse
): DocumentFragment {
    const carried = belongings(progress);
    const grid = element('ul', 'slots');
    grid.setAttribute('aria-label', 'Objetos');
    grid.toggleAttribute('data-usable', use !== undefined);
    const result = element('p', 'backpack-result');
    result.setAttribute('role', 'status');
    for (let i = 0; i < SLOTS; i++) {
        const item = carried[i];
        const cell = element('li', '');
        if (item) {
            const button = slot(item);
            if (use) {
                onActivate(button, () => {
                    result.textContent = use.onUse(item.id) ?? '';
                });
            }
            cell.append(button);
        } else {
            cell.setAttribute('aria-hidden', 'true');
        }
        grid.append(cell);
    }

    const content = document.createDocumentFragment();
    content.append(element('p', 'backpack-goal', objective));
    if (use) content.append(element('p', 'backpack-need', use.message));
    content.append(grid);
    if (use) content.append(element('p', 'backpack-hint', 'Doble clic en un objeto para usarlo'), result);
    if (!carried.length) content.append(element('p', 'backpack-empty', 'No llevás ningún objeto.'));
    if (hasNotes(progress)) content.append(notepad(progress));
    for (const clue of progress.clues) {
        // Las placas ya están en el anotador.
        if (isPlate(clue)) continue;
        const note = noteFor(clue, progress);
        if (!note) continue;
        const paper = element('article', 'clue');
        const text = element('p', '');
        text.append(withSymbols(note.text));
        paper.append(element('h3', '', note.title), text);
        content.append(paper);
    }
    return content;
}
