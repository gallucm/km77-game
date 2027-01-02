// La pizarra de la intro y el registro que se escribe solo en el final.
import { INTRO, type IntroLine } from '../rules/texts.ts';
import type { Sound } from '../audio/sound.ts';
import { el } from './dom.ts';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Escribe letra por letra. `hurry` completa de golpe. */
async function write(p: HTMLElement, text: string, speed: number, hurry: () => boolean, each: () => void) {
    p.setAttribute('aria-label', text);
    for (let i = 0; i < text.length; i++) {
        if (hurry()) {
            p.textContent = text;
            return;
        }
        p.textContent = text.slice(0, i + 1);
        const c = text[i]!;
        if (c !== ' ') each();
        await wait('.:,»'.includes(c) ? speed * 6 : speed * (0.7 + Math.random() * 0.6));
    }
}

export function playIntro(root: HTMLElement, sound: Sound, loading: () => number, pages: IntroLine[][] = INTRO): Promise<void> {
    return new Promise((resolve) => {
        let page = 0;
        let hurry = still();
        let writing = true;
        let over = false;
        const board = el('div', { class: 'tiza' });
        const next = el('button', { class: 'principal' }, 'Mostrar todo');
        const skip = el('button', { class: 'suave' }, 'Saltar intro');
        const node = el('section', { class: 'pizarra', 'aria-label': 'Introducción' }, board, el('div', { class: 'acciones' }, next, skip));
        root.replaceChildren(node);
        root.hidden = false;
        next.focus();

        const finish = async () => {
            if (over) return;
            over = true;
            next.disabled = skip.disabled = true;
            while (loading() < 1) {
                next.textContent = `Cargando el bosque: ${Math.round(loading() * 100)} %`;
                await wait(150);
            }
            node.classList.add('se-va');
            await wait(still() ? 0 : 700);
            root.replaceChildren();
            root.hidden = true;
            resolve();
        };
        const run = async () => {
            writing = true;
            hurry = still();
            next.textContent = 'Mostrar todo';
            for (const line of pages[page]!) {
                if (over) return;
                const p = el('p', line.blood ? { class: 'sangre' } : {});
                board.append(p);
                await write(
                    p,
                    line.text,
                    line.blood ? 62 : 34,
                    () => hurry || over,
                    () => sound.chalk(!!line.blood)
                );
                if (line.blood) p.classList.add('chorrea');
                if (!hurry) await wait(320);
            }
            writing = false;
            next.textContent = page === pages.length - 1 ? 'Entrar al bosque' : 'Seguir';
        };
        next.addEventListener('click', () => {
            if (writing) {
                hurry = true;
                return;
            }
            if (page === pages.length - 1) {
                void finish();
                return;
            }
            page++;
            sound.wipe();
            board.replaceChildren();
            // La tiza borrada deja una mancha corrida.
            board.style.setProperty('--mancha', String(page));
            void run();
        });
        skip.addEventListener('click', () => void finish());
        void run();
    });
}

/** `stays` es lo que escribe el bosque cuando sabe el nombre: tacha la salida y pone otra cosa. */
export async function playEnding(root: HTMLElement, sound: Sound, before: string[], last: string, stays: string | null): Promise<void> {
    const book = el('div', { class: 'libro' }, el('h2', {}, 'Registro de guardia'), ...before.map((t) => el('p', {}, t)));
    root.replaceChildren(el('section', { class: 'cierre', 'aria-label': 'Registro de guardia' }, book));
    root.hidden = false;
    await wait(still() ? 300 : 3200);
    const p = el('p', { class: 'nueva' });
    book.append(p);
    await write(p, last, 120, still, () => sound.scratch());
    await wait(still() ? 300 : 2200);
    if (!stays) return;
    p.classList.add('tachada');
    sound.strike();
    await wait(still() ? 300 : 1500);
    const q = el('p', { class: 'sangre' });
    book.append(q);
    await write(q, stays, 170, still, () => sound.chalk(true));
    await wait(still() ? 300 : 2600);
}

/** El cierre de quien pierde: dos palabras en rojo sobre negro. */
export async function playGameOver(root: HTMLElement): Promise<void> {
    root.replaceChildren(el('section', { class: 'perdiste', 'aria-label': 'Fin de la partida' }, el('h1', { role: 'alert' }, 'GAME OVER')));
    root.hidden = false;
    await wait(3600);
}
