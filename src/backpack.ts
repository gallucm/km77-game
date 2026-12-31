import { noteFor } from './field-notes';
import type { Progress } from './progress';

const SLOTS = 6;

/** Lo que se lleva encima: lo ya usado en el generador o en el portón deja de estar en la mochila. */
function belongings({ items, generator, gate }: Progress): { name: string; icon: string }[] {
    return [
        { carried: items.shedKey, name: 'Llave del cobertizo', icon: 'llave-cobertizo' },
        { carried: items.basementKey, name: 'Llave del sótano', icon: 'llave-sotano' },
        { carried: items.fuse && !generator.fuseInstalled, name: 'Fusible', icon: 'fusible' },
        { carried: items.fuelCan && !generator.fuelAdded, name: 'Bidón', icon: 'bidon' },
        { carried: items.gateCrank && !gate.crankInstalled, name: 'Manivela', icon: 'manivela' }
    ].filter((item) => item.carried);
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

function slot({ name, icon }: { name: string; icon: string }): HTMLButtonElement {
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

export function renderBackpack(progress: Progress): DocumentFragment {
    const carried = belongings(progress);
    const grid = element('ul', 'slots');
    grid.setAttribute('aria-label', 'Objetos');
    for (let i = 0; i < SLOTS; i++) {
        const item = carried[i];
        const cell = element('li', '');
        if (item) cell.append(slot(item));
        else cell.setAttribute('aria-hidden', 'true');
        grid.append(cell);
    }

    const content = document.createDocumentFragment();
    content.append(grid);
    if (!carried.length) content.append(element('p', 'backpack-empty', 'No llevás ningún objeto.'));
    for (const clue of progress.clues) {
        const note = noteFor(clue, progress);
        if (!note) continue;
        const paper = element('article', 'clue');
        paper.append(element('h3', '', note.title), element('p', '', note.text));
        content.append(paper);
    }
    return content;
}
