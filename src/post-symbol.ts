import { SYMBOL_SIZE, posts } from './posts';
import type { Post } from './posts';

const SVG = 'http://www.w3.org/2000/svg';

/** El símbolo como SVG del color del texto. Es decorativo: al lado siempre va el apodo. */
export function symbolIcon({ path }: Post): SVGSVGElement {
    const icon = document.createElementNS(SVG, 'svg');
    icon.setAttribute('class', 'post-symbol');
    icon.setAttribute('viewBox', `0 0 ${SYMBOL_SIZE} ${SYMBOL_SIZE}`);
    icon.setAttribute('aria-hidden', 'true');
    const shape = document.createElementNS(SVG, 'path');
    shape.setAttribute('d', path);
    shape.setAttribute('fill-rule', 'evenodd');
    icon.append(shape);
    return icon;
}

/** El texto con el símbolo de cada posta detrás de su apodo. */
export function withSymbols(text: string): DocumentFragment {
    const content = document.createDocumentFragment();
    // Solo con mayúscula: «la máquina del cobertizo» no es el apodo.
    for (const part of text.split(new RegExp(`(${posts.map(({ alias }) => alias).join('|')})`))) {
        content.append(part);
        const post = posts.find(({ alias }) => alias === part);
        if (post) content.append('\u00a0', symbolIcon(post));
    }
    return content;
}
