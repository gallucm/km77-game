import type { noteFor } from '../field-notes';
import { withSymbols } from '../post-symbol';

type Note = NonNullable<ReturnType<typeof noteFor>>;

/** Una nota o papel, con su imagen si tiene. */
export function renderNote({ text, image }: Note): DocumentFragment {
    const content = withSymbols(text);
    if (image) {
        const picture = document.createElement('img');
        picture.className = 'note-image';
        picture.src = `${import.meta.env.BASE_URL}assets/${image.path}`;
        picture.alt = image.alt;
        content.prepend(picture);
    }
    return content;
}

/** El panel del portón. Cuando pide el código, lleva también el anotador. */
export function renderGatePanel(message: string, notepad: HTMLElement | null): DocumentFragment {
    const content = document.createDocumentFragment();
    content.append(
        `${message}\n\nPlaca fija: «La clave son los números de las cuatro postas, en el orden de la ronda.»`
    );
    if (notepad) content.append(notepad);
    return content;
}
