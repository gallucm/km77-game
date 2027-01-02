// Pantallas sobre el juego: menú, lectura, mochila, panel, ajustes y final.
import { DIFFICULTIES, ITEMS, type Difficulty, type ItemId } from '../rules/draw.ts';
import { CAUGHT_AFTER, cleanName, NAME_MAX } from '../rules/forest.ts';
import * as R from '../rules/game.ts';
import { SHOWN, type Board, type Row } from '../rules/online.ts';
import { NIGHT_LENGTH, parseNight } from '../rules/rng.ts';
import { noteLine, postName, type PostId } from '../rules/round.ts';
import * as T from '../rules/texts.ts';
import type { Sent } from '../online.ts';
import type { Settings } from '../settings.ts';
import { symbolSvg } from '../symbols.ts';
import type { Quality } from '../render/quality.ts';
import { el, svg } from './dom.ts';

const SYMBOL_LABEL: Record<PostId, string> = { entrada: 'portón', luz: 'farol', maquina: 'engranaje', agua: 'gota' };
const symbol = (p: PostId) => svg(symbolSvg(p, SYMBOL_LABEL[p]));
const ASSETS = `${import.meta.env.BASE_URL}assets/`;
export const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface MenuState {
    mode: 'inicio' | 'pausa';
    game: R.Game | null;
    notice: string | null;
    suggest: Quality | null;
    lasting: boolean;
}
export interface Handlers {
    play(): void;
    /** `night` en null sortea una. Nombre y dificultad salen de los ajustes. */
    newGame(night: string | null): void;
    settings(change: Partial<Settings>): void;
    close(): void;
    useItem(item: ItemId, target: R.TargetId): void;
    swap(i: number, j: number): void;
    code(code: string): void;
    key(): void;
    reread(doc: R.DocId): void;
    menu(): void;
    suggestDone(): void;
    /** La tabla online, o null si no se pudo leer. */
    top(difficulty: Difficulty, fresh?: boolean): Promise<Board | null>;
    /** Lo que publicó este navegador en esa dificultad. `lost` pide la derrota. */
    own(difficulty: Difficulty, lost?: boolean): Row | null;
}

export class Screens {
    private readonly root: HTMLElement;
    private current = '';
    icons: Partial<Record<ItemId, string>> = {};

    constructor(
        root: HTMLElement,
        private readonly on: Handlers
    ) {
        this.root = root;
        // Con una pantalla abierta, Tab recorre solo sus botones.
        root.addEventListener('keydown', (e) => {
            if (e.key !== 'Tab' || this.current === 'mochila') return;
            const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, summary')].filter(
                (x) => x.offsetParent
            );
            if (!all.length) return;
            const i = all.indexOf(document.activeElement as HTMLElement);
            const next = all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length];
            e.preventDefault();
            next?.focus();
        });
    }

    get open(): string {
        return this.current;
    }
    hide() {
        this.current = '';
        this.root.replaceChildren();
        this.root.hidden = true;
    }
    private show(name: string, node: HTMLElement, focus = true) {
        this.current = name;
        this.root.hidden = false;
        this.root.replaceChildren(node);
        if (focus)
            (node.querySelector<HTMLElement>('[data-focus]') ?? node.querySelector<HTMLElement>('button, input'))?.focus({
                preventScroll: true
            });
    }

    menu(s: MenuState) {
        const g = s.game;
        const pause = s.mode === 'pausa';
        const main = pause ? 'Reanudar' : g ? 'Continuar' : 'Empezar';
        const known = g && !pause ? summary(g) : [];
        this.show(
            'menu',
            el(
                'section',
                { class: `menu ${pause ? 'menu-pausa' : ''}`, 'aria-label': pause ? 'Pausa' : 'Menú principal' },
                el('p', { class: 'menu-hora' }, pause ? 'En pausa' : '23:47 · Propiedad forestal'),
                el('h1', {}, 'Kilómetro 77', el('span', {}, 'El Portón')),
                s.notice && el('p', { class: 'aviso-fijo', role: 'alert' }, s.notice),
                !s.lasting &&
                    el('p', { class: 'aviso-fijo' }, 'Este navegador no deja guardar. Podés jugar, pero la partida se pierde al cerrar.'),
                el(
                    'nav',
                    {},
                    el('button', { class: 'principal', 'data-focus': '', onclick: () => (g ? this.on.play() : this.confirmNew(s)) }, main),
                    g && el('button', { onclick: () => this.confirmNew(s) }, 'Nueva noche'),
                    el('button', { onclick: () => this.ranking(() => this.menu(s), this.settingsNow().difficulty) }, 'Mejores tiempos'),
                    el('button', { onclick: () => this.controls(s) }, 'Controles'),
                    el('button', { onclick: () => this.settingsPage(s) }, 'Ajustes'),
                    el('button', { onclick: () => this.credits(s) }, 'Créditos')
                ),
                known.length > 0 &&
                    el('div', { class: 'resumen' }, el('h2', {}, 'Lo que ya sabés'), el('ul', {}, ...known.map((k) => el('li', {}, k)))),
                s.suggest &&
                    el(
                        'div',
                        { class: 'sugerencia' },
                        el('p', {}, `Tu computadora parece poder con la calidad ${label(s.suggest)}.`),
                        el(
                            'button',
                            {
                                onclick: () => {
                                    this.on.settings({ quality: s.suggest!, chosen: true });
                                    this.on.suggestDone();
                                }
                            },
                            `Usar ${label(s.suggest)}`
                        ),
                        el(
                            'button',
                            {
                                class: 'suave',
                                onclick: () => {
                                    this.on.settings({ chosen: true });
                                    this.on.suggestDone();
                                }
                            },
                            'Seguir en Baja'
                        )
                    ),
                g && el('p', { class: 'menu-pie' }, `Noche ${g.night} · ${LEVEL[g.difficulty].name} · ${time(g.time)}`)
            )
        );
    }

    private page(name: string, title: string, back: () => void, ...body: (Node | string | false | null)[]) {
        this.show(
            name,
            el(
                'section',
                { class: 'hoja-menu', 'aria-label': title },
                el('h2', {}, title),
                ...body,
                el('button', { class: 'principal', onclick: back, 'data-back': '' }, 'Volver')
            )
        );
    }
    /** Esc dentro de una subpantalla. Devuelve si había adónde volver. */
    back(): boolean {
        const b = this.root.querySelector<HTMLButtonElement>('[data-back]');
        b?.click();
        return !!b;
    }

    private confirmNew(s: MenuState) {
        const code = el('input', {
            id: 'noche',
            maxLength: NIGHT_LENGTH + 2,
            autocomplete: 'off',
            spellcheck: false,
            placeholder: 'Opcional',
            'aria-describedby': 'noche-ayuda'
        });
        const error = el('p', { class: 'error', role: 'alert' });
        const now = this.settingsNow();
        const name = el('input', {
            id: 'nombre',
            value: now.name,
            maxLength: 40,
            autocomplete: 'off',
            spellcheck: false,
            'data-focus': '',
            'aria-describedby': 'nombre-ayuda'
        });
        const publish = el('input', { type: 'checkbox', id: 'publicar', checked: now.publish !== 'no' });
        let difficulty = now.difficulty;
        const about = el('p', { class: 'nota', id: 'nivel-ayuda' }, LEVEL[difficulty].about);
        const levels = el(
            'div',
            { class: 'calidades', role: 'radiogroup', 'aria-label': 'Dificultad', 'aria-describedby': 'nivel-ayuda' },
            ...DIFFICULTIES.map((d) =>
                el(
                    'button',
                    {
                        role: 'radio',
                        'aria-checked': String(difficulty === d),
                        onclick: (e: Event) => {
                            difficulty = d;
                            about.textContent = LEVEL[d].about;
                            levels.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
                        }
                    },
                    LEVEL[d].name
                )
            )
        );
        const go = () => {
            const night = code.value.trim() ? parseNight(code.value) : null;
            if (code.value.trim() && !night) {
                error.textContent = `Ese código no es de una noche. Son ${NIGHT_LENGTH} letras y números.`;
                return;
            }
            this.on.settings({ name: cleanName(name.value) ?? '', difficulty, publish: publish.checked ? 'si' : 'no' });
            this.on.newGame(night);
        };
        this.page(
            'nueva',
            'Nueva noche',
            () => this.menu(s),
            s.game && !s.game.escaped && el('p', {}, 'Se va a perder la partida que tenés empezada.'),
            el('label', { htmlFor: 'nombre' }, 'Tu nombre'),
            name,
            el('p', { class: 'nota', id: 'nombre-ayuda' }, `Opcional, hasta ${NAME_MAX} letras. Puede ser un apodo.`),
            el('div', { class: 'ajuste' }, el('label', { htmlFor: 'publicar' }, 'Publicar mi tiempo en el ranking online'), publish),
            el(
                'p',
                { class: 'nota' },
                'Cualquiera puede ver tu nombre, tu tiempo y la noche si salís, o si perdés en locura. Sin nombre no se publica.'
            ),
            el('div', { class: 'ajuste' }, el('span', {}, 'Dificultad'), levels),
            about,
            el('button', { class: 'principal', onclick: go }, 'Empezar la noche'),
            el(
                'details',
                {},
                el('summary', {}, 'Jugar una noche compartida'),
                el('label', { htmlFor: 'noche' }, 'Código de la noche'),
                code,
                el(
                    'p',
                    { class: 'nota', id: 'noche-ayuda' },
                    'Con el mismo código y la misma dificultad, dos personas juegan la misma noche y pueden comparar tiempos.'
                )
            ),
            error
        );
        for (const i of [name, code]) i.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    }

    /** La tabla de todos. Resalta lo que publicó este navegador. */
    private ranking(back: () => void, difficulty: Difficulty, after?: { game: R.Game; sent: Promise<Sent | null> | null }) {
        // Dos personas pueden llamarse igual: no alcanza con mirar el nombre.
        const own = (r: Row, mine: Row | null) => r.name === mine?.name && r.night === mine.night && r.time === mine.time;
        const row = (r: Row, i: number, mine: Row | null, lost: boolean) =>
            el(
                'tr',
                own(r, mine) ? { class: 'propio' } : {},
                el('td', {}, `${i + 1}.º`),
                el('th', { scope: 'row' }, r.name),
                el('td', {}, lost ? `Perdió en ${time(r.time)}` : time(r.time)),
                el('td', {}, r.night)
            );
        const levels = el(
            'div',
            { class: 'calidades', role: 'radiogroup', 'aria-label': 'Dificultad' },
            ...DIFFICULTIES.map((d) =>
                el(
                    'button',
                    {
                        role: 'radio',
                        'aria-checked': String(d === difficulty),
                        ...(d === difficulty ? { 'data-focus': '' } : {}),
                        onclick: () => this.ranking(back, d)
                    },
                    LEVEL[d].name
                )
            )
        );
        const table = (title: string, rows: Row[], lost: boolean) => {
            const mine = this.on.own(difficulty, lost);
            return el(
                'table',
                { class: `tiempos ${lost ? 'derrotas' : ''}` },
                el('caption', {}, title),
                el('thead', {}, el('tr', {}, ...['Puesto', 'Nombre', 'Tiempo', 'Noche'].map((h) => el('th', { scope: 'col' }, h)))),
                el('tbody', {}, ...rows.map((r, i) => row(r, i, mine, lost)))
            );
        };
        const box = el('div', { role: 'status', class: 'tablas' }, el('p', {}, 'Buscando los tiempos…'));
        if (after) {
            const line = el(
                'p',
                { class: 'puesto', role: 'status' },
                after.sent ? 'Publicando tu partida…' : 'Esta partida no se publicó en el ranking.'
            );
            void after.sent?.then((s) => (line.textContent = lostLine(s)));
            this.show(
                'tiempos',
                el(
                    'section',
                    { class: 'hoja-menu', 'aria-label': 'Ranking' },
                    el('h2', { class: 'derrota' }, `Perdiste en ${time(after.game.time)}`),
                    el(
                        'p',
                        {},
                        `El bosque aprendió tu nombre y te atrapó. Noche ${after.game.night}, dificultad ${LEVEL[difficulty].name.toLowerCase()}.`
                    ),
                    line,
                    box,
                    el(
                        'nav',
                        {},
                        el(
                            'button',
                            { class: 'principal', 'data-focus': '', onclick: () => this.on.newGame(null) },
                            'Volver a subir al auto'
                        ),
                        el('button', { onclick: back, 'data-back': '' }, 'Volver al menú')
                    )
                )
            );
        } else this.page('tiempos', 'Mejores tiempos', back, levels, box);
        // Recién perdida, la tabla se pide cuando la partida ya está adentro.
        const ready = after?.sent ? after.sent.then(() => true) : Promise.resolve(false);
        void ready
            .then((fresh) => this.on.top(difficulty, fresh))
            .then((board) => {
                if (!board) {
                    box.replaceChildren(
                        el('p', {}, 'No se pudo leer el ranking.'),
                        el('button', { class: 'suave', onclick: () => this.ranking(back, difficulty, after) }, 'Reintentar')
                    );
                    return;
                }
                const { rows, lost } = board;
                if (!rows.length && !lost.length) {
                    box.replaceChildren(el('p', {}, 'Todavía no publicó nadie en esta dificultad.'));
                    return;
                }
                box.replaceChildren(
                    ...(rows.length ? [table('Salieron caminando', rows, false)] : [el('p', {}, 'Todavía no salió nadie.')]),
                    ...(lost.length ? [table('El bosque los atrapó', lost, true)] : []),
                    el('p', { class: 'nota' }, `Los ${SHOWN} mejores, con el mejor tiempo de cada persona.`)
                );
            });
    }

    private controls(s: MenuState) {
        const row = (k: string, t: string) => [el('dt', {}, ...k.split(' ').map((x) => el('kbd', {}, x))), el('dd', {}, t)];
        this.page(
            'controles',
            'Controles',
            () => this.menu(s),
            el(
                'dl',
                { class: 'teclas' },
                ...row('W A S D', 'Caminar'),
                ...row('Mouse', 'Mirar'),
                ...row('Shift', 'Correr, manteniendo apretado'),
                ...row('E', 'Leer, agarrar, usar'),
                ...row('F', 'Linterna'),
                ...row('Tab', 'Mochila y pistas'),
                ...row('Esc', 'Cerrar o pausar')
            )
        );
    }

    settingsPage(s: MenuState, settings?: Settings) {
        const cur = settings ?? this.settingsNow();
        const range = (id: keyof Settings, text: string, min: number, max: number, step: number) => {
            const input = el('input', { type: 'range', id, min, max, step, value: String(cur[id]) });
            input.addEventListener('input', () => this.on.settings({ [id]: Number(input.value) }));
            return el('div', { class: 'ajuste' }, el('label', { htmlFor: id }, text), input);
        };
        const check = (id: keyof Settings, text: string) => {
            const input = el('input', { type: 'checkbox', id, checked: cur[id] as boolean });
            input.addEventListener('change', () => this.on.settings({ [id]: input.checked }));
            return el('div', { class: 'ajuste' }, el('label', { htmlFor: id }, text), input);
        };
        const quality = el(
            'div',
            { class: 'calidades', role: 'radiogroup', 'aria-label': 'Calidad gráfica' },
            ...(['baja', 'media', 'alta'] as const).map((q) =>
                el(
                    'button',
                    {
                        role: 'radio',
                        'aria-checked': String(cur.quality === q),
                        onclick: (e: Event) => {
                            quality
                                .querySelectorAll('button')
                                .forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
                            this.on.settings({ quality: q, chosen: true });
                        }
                    },
                    label(q)
                )
            )
        );
        this.page(
            'ajustes',
            'Ajustes',
            () => this.menu(s),
            el('div', { class: 'ajuste' }, el('span', {}, 'Calidad gráfica'), quality),
            range('brightness', 'Brillo', 0.6, 1.8, 0.05),
            range('sensitivity', 'Sensibilidad del mouse', 0.3, 2.5, 0.05),
            range('general', 'Volumen general', 0, 1, 0.05),
            range('ambiente', 'Volumen de ambiente', 0, 1, 0.05),
            range('efectos', 'Volumen de efectos', 0, 1, 0.05),
            range('text', 'Tamaño del texto', 0.85, 1.5, 0.05),
            check('captions', 'Subtítulos de sonidos'),
            check('calm', 'Reducir destellos'),
            check('help', 'Un farol titila si te perdés (en media)')
        );
    }
    settingsNow: () => Settings = () => {
        throw new Error('Faltan los ajustes');
    };

    private credits(s: MenuState) {
        this.page(
            'creditos',
            'Créditos',
            () => this.menu(s),
            el('p', {}, 'Historia, diseño y dirección: Cristian. Programación, modelos por código y mezcla de sonido: Claude.'),
            el(
                'p',
                {},
                'Las imágenes de madera, piedra, suelo, puertas, papeles y vegetación fueron generadas con IA (Google Gemini) por Cristian.'
            ),
            el(
                'p',
                {},
                'Letras: Covered By Your Grace, Barlow y Barlow Condensed (SIL OFL 1.1), y Rock Salt (Apache 2.0). Motor: Three.js (MIT).'
            ),
            el('p', {}, 'Sonidos: grabaciones de Kenney y de autores de OpenGameArt y Freesound, de dominio público (CC0).'),
            el('p', {}, 'Kilómetro 77 es un proyecto sin fines de lucro, hecho con fines de entretenimiento y de aprendizaje.')
        );
    }

    read(g: R.Game, id: R.DocId) {
        const doc = T.docText(g, id);
        const isPlate = id.startsWith('placa-');
        const post = isPlate ? (id.slice(6) as PostId) : null;
        const art = post
            ? el('div', { class: 'placa' }, symbol(post), el('strong', {}, String(g.draw.digits[post])))
            : id === 'croquis'
              ? el('img', {
                    class: 'croquis',
                    src: `${ASSETS}documents/croquis.webp`,
                    alt: 'Plano del predio: el portón abajo, la cabaña arriba, el pozo a la izquierda y el cobertizo a la derecha. Cada posta está marcada con su símbolo: un portón junto a la entrada, un farol en la cabaña, un engranaje en el cobertizo y una gota en el pozo.'
                })
              : id === 'lamina'
                ? el('img', { class: 'croquis', src: `${ASSETS}cabin/mapa-pared.webp`, alt: 'Lámina de un pino silvestre' })
                : null;
        const list = id === 'hoja' && el('ul', { class: 'apodos' }, ...g.draw.mixed.map((p) => el('li', {}, symbol(p), postName(p))));
        this.show(
            'lectura',
            el(
                'section',
                { class: `papel ${id === 'registro' ? 'papel-registro' : ''}`, 'aria-label': doc.title },
                art,
                el('h2', {}, doc.title),
                ...doc.lines.map((l) => el('p', {}, l)),
                list,
                doc.log && el('div', { class: 'asiento' }, ...doc.log.map((l) => el('p', {}, l))),
                el('button', { class: 'principal', onclick: () => this.on.close(), 'data-focus': '' }, 'Cerrar')
            )
        );
    }

    /** Sin `redraw` es de solo lectura, como en el panel del portón. */
    private notepad(g: R.Game, redraw?: () => void): HTMLElement | null {
        if (!R.notepadReady(g)) return null;
        let picked = -1;
        const cells = g.notepad.map((p, i) => {
            const digit = R.hasSeen(g, R.plateOf(p)) ? String(g.draw.digits[p]) : '?';
            const name = `${postName(p)}, símbolo ${SYMBOL_LABEL[p]}, cifra ${digit === '?' ? 'sin leer' : digit}`;
            const face = [symbol(p), el('span', {}, postName(p)), el('strong', {}, digit)];
            if (!redraw) return el('div', { class: 'posta', role: 'img', 'aria-label': name }, ...face);
            return el(
                'button',
                {
                    class: 'posta',
                    'aria-pressed': 'false',
                    'aria-label': `${i + 1}.º lugar: ${name}`,
                    onclick: () => {
                        if (picked < 0 || picked === i) {
                            picked = picked === i ? -1 : i;
                            cells.forEach((c, k) => c.setAttribute('aria-pressed', String(k === picked)));
                        } else {
                            this.on.swap(picked, i);
                            redraw();
                        }
                    }
                },
                el('small', {}, `${i + 1}.º`),
                ...face
            );
        });
        const rules = R.hasSeen(g, 'registro');
        return el(
            'div',
            { class: 'anotador' },
            el('h3', {}, 'Anotador'),
            el('div', { class: 'postas' }, ...cells),
            redraw && el('p', { class: 'nota' }, 'Elegí dos para cambiarlas de lugar.'),
            rules && g.difficulty === 'dificil'
                ? el('p', {}, 'El orden sale de lo que anotó el guardia en el registro.')
                : rules
                  ? el('ul', {}, ...g.draw.rules.map((r) => el('li', {}, noteLine(r))))
                  : el('p', {}, 'Falta saber en qué orden se hacía la ronda. El guardia tiene que haberlo anotado.')
        );
    }

    backpack(g: R.Game, target: R.TargetId | null, text: string | null) {
        const redraw = () => this.backpack(g, target, text);
        const items = R.bag(g);
        const papers = [...R.PAPERS, ...R.PLATES].filter((p) => R.hasSeen(g, p));
        const goal = R.objective(g);
        const names: Record<string, string> = { croquis: 'Croquis', hoja: 'Hoja suelta', registro: 'Registro' };
        this.show(
            'mochila',
            el(
                'section',
                { class: 'mochila', 'aria-label': 'Mochila y pistas' },
                el(
                    'header',
                    {},
                    el('h2', {}, target ? '¿Qué probás acá?' : 'Mochila'),
                    el('button', { class: 'suave', onclick: () => this.on.close() }, 'Cerrar')
                ),
                text && el('p', { class: 'problema' }, text),
                !target && goalNode(goal),
                el(
                    'div',
                    { class: 'objetos' },
                    ...ITEMS.filter((i) => items.includes(i)).map((i, k) => {
                        const use = () => target && this.on.useItem(i, target);
                        return el(
                            target ? 'button' : 'div',
                            { class: 'objeto', ...(target ? { onclick: use, ...(k === 0 ? { 'data-focus': '' } : {}) } : {}) },
                            this.icons[i] ? el('img', { src: this.icons[i], alt: '' }) : null,
                            el('strong', {}, T.ITEM_NAME[i]),
                            el('span', {}, T.ITEM_TEXT[i])
                        );
                    }),
                    !items.length && el('p', { class: 'nota' }, 'No llevás nada.')
                ),
                !target && this.notepad(g, redraw),
                !target &&
                    R.letters(g) > 0 &&
                    el(
                        'div',
                        { class: 'vidrio' },
                        el('h3', {}, 'En los vidrios de la cabaña'),
                        el(
                            'p',
                            { role: 'img', 'aria-label': `${R.letters(g)} de ${g.name.length} letras: ${g.name.slice(0, R.letters(g))}` },
                            T.onGlass(g.name, R.letters(g))
                        )
                    ),
                !target &&
                    papers.length > 0 &&
                    el(
                        'div',
                        { class: 'papeles' },
                        el('h3', {}, 'Leído'),
                        ...papers.map((p) =>
                            p.startsWith('placa-')
                                ? el(
                                      'button',
                                      { onclick: () => this.on.reread(p), 'aria-label': `Placa con ${SYMBOL_LABEL[p.slice(6) as PostId]}` },
                                      symbol(p.slice(6) as PostId),
                                      String(g.draw.digits[p.slice(6) as PostId])
                                  )
                                : el('button', { onclick: () => this.on.reread(p) }, names[p]!)
                        )
                    )
            )
        );
    }

    private typed = '';
    panel(g: R.Game, message: string | null) {
        this.typed = '';
        const state = R.panelState(g);
        const asks = state === 'pide';
        const screen = el('output', { class: 'visor', 'aria-label': 'Cifras ingresadas' });
        const paint = () =>
            (screen.textContent = state === 'aceptado' || state === 'abierto' ? 'OK' : asks ? this.typed.padEnd(4, '·') : '');
        const type = (d: string) => {
            if (!asks) return;
            this.on.key();
            this.typed = d === '<' ? this.typed.slice(0, -1) : d === 'C' ? '' : (this.typed + d).slice(0, 4);
            paint();
            ok.disabled = this.typed.length < 4;
        };
        const ok = el(
            'button',
            { class: 'principal', disabled: !asks || this.typed.length < 4, onclick: () => this.on.code(this.typed) },
            'Confirmar'
        );
        const node = el(
            'section',
            { class: `panel panel-${state}`, 'aria-label': 'Panel del portón' },
            el(
                'div',
                { class: 'caja' },
                el('p', { class: 'chapa' }, T.PANEL_PLATE),
                screen,
                el('p', { class: 'mensaje', role: 'status' }, message ?? T.PANEL_TEXT[state]),
                el(
                    'div',
                    { class: 'teclado' },
                    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) =>
                        el('button', { disabled: !asks, onclick: () => type(d) }, d)
                    ),
                    el('button', { disabled: !asks, class: 'texto', onclick: () => type('C') }, 'Limpiar'),
                    el('button', { disabled: !asks, onclick: () => type('0') }, '0'),
                    el('button', { disabled: !asks, class: 'texto', onclick: () => type('<') }, 'Borrar')
                ),
                el(
                    'div',
                    { class: 'acciones' },
                    ok,
                    el('button', { class: 'suave', 'data-focus': '', onclick: () => this.on.close() }, 'Cerrar')
                )
            ),
            this.notepad(g)
        );
        node.addEventListener('keydown', (e) => {
            if (/^\d$/.test(e.key)) type(e.key);
            else if (e.key === 'Backspace') type('<');
            else if (e.key === 'Enter' && this.typed.length === 4 && asks && !(e.target as HTMLElement).closest('.anotador, .suave'))
                this.on.code(this.typed);
            else return;
            e.preventDefault();
        });
        node.tabIndex = -1;
        this.show('panel', node, false);
        node.focus();
        paint();
    }

    /** `sent` es null si se eligió no publicar. */
    end(g: R.Game, sent: Promise<Sent | null> | null) {
        const online = el(
            'p',
            { class: 'puesto', role: 'status' },
            R.nameLearned(g) ? STAYED : sent ? 'Publicando tu tiempo…' : 'Este tiempo no se publicó en el ranking.'
        );
        void sent?.then((s) => (online.textContent = R.nameLearned(g) ? STAYED : sentLine(s)));
        this.show(
            'final-menu',
            el(
                'section',
                { class: 'final-menu', 'aria-label': 'Fin de la noche' },
                el('p', {}, `Estuviste ${time(g.time)} adentro. Noche ${g.night}, dificultad ${LEVEL[g.difficulty].name.toLowerCase()}.`),
                el('p', {}, learnedLine(g)),
                online,
                el(
                    'nav',
                    {},
                    el('button', { class: 'principal', 'data-focus': '', onclick: () => this.on.newGame(null) }, 'Volver a subir al auto'),
                    el('button', { onclick: () => this.ranking(() => this.end(g, sent), g.difficulty) }, 'Mejores tiempos'),
                    el('button', { onclick: () => this.on.menu() }, 'Volver al menú')
                )
            )
        );
    }

    /** Después del GAME OVER se pasa directo al ranking, con la derrota a la vista. */
    lost(game: R.Game, sent: Promise<Sent | null> | null) {
        this.ranking(() => this.on.menu(), game.difficulty, { game, sent });
    }

    failure(title: string, text: string) {
        this.show(
            'falla',
            el(
                'section',
                { class: 'hoja-menu' },
                el('h1', {}, title),
                el('p', {}, text),
                el('button', { class: 'principal', onclick: () => location.reload() }, 'Reintentar')
            )
        );
    }
}

const LEVEL: Record<Difficulty, { name: string; about: string }> = {
    media: { name: 'Media', about: 'El guardia anotó la ronda con claridad. Un error apaga el panel unos segundos, cada vez más.' },
    dificil: {
        name: 'Difícil',
        about: 'El guardia escribió menos de lo que hace falta. Un error apaga el generador, nadie te orienta y el bosque aprende más rápido, sobre todo si insistís.'
    },
    locura: {
        name: 'Locura',
        about: `Te bajan a los golpes y te arrastrás. Las luces estallan, la linterna casi no tiene pila y hay pilas tiradas en el pasto. El bosque escribe tu nombre en ${CAUGHT_AFTER / 60} minutos, o antes si te equivocás de clave, y cuando lo completa te atrapa. Acá se puede perder.`
    }
};
function lostLine(s: Sent | null): string {
    if (!s) return 'Sin nombre no se publica en el ranking.';
    if (s.kind === 'pendiente') return 'No se pudo publicar tu partida. Se reintenta la próxima vez que abras el juego.';
    if (s.kind === 'rechazado') return 'El ranking no aceptó esta partida.';
    return 'Tu partida quedó guardada en el ranking.';
}
const STAYED = 'Te quedaste: no entrás en el ranking.';
function sentLine(s: Sent | null): string {
    if (!s) return 'Sin nombre no se publica en el ranking.';
    if (s.kind === 'pendiente') return 'No se pudo publicar tu tiempo. Se reintenta la próxima vez que abras el juego.';
    if (s.kind === 'rechazado') return 'El ranking no aceptó este tiempo.';
    if (s.place === null) return 'Esta vez tu tiempo no entró en el ranking.';
    return `Estás en el ${s.place}.º puesto del ranking, con ${time(s.best ?? 0)}.`;
}
function learnedLine(g: R.Game): string {
    const n = R.letters(g);
    if (R.nameLearned(g)) return 'El bosque aprendió tu nombre.';
    if (!n) return 'El bosque no llegó a aprender nada de vos.';
    return `El bosque aprendió ${n === 1 ? 'una letra' : `${n} letras`} de ${g.name.length}.`;
}
const label = (q: Quality) => ({ baja: 'Baja', media: 'Media', alta: 'Alta' })[q];
export function goalNode(goal: ReturnType<typeof R.objective>): HTMLElement {
    return el(
        'div',
        { class: 'objetivo' },
        el('p', {}, goal.text),
        goal.hurdles.length > 0 && el('ul', {}, ...goal.hurdles.map((h) => el('li', { class: h.done ? 'hecho' : '' }, h.text)))
    );
}
function summary(g: R.Game): string[] {
    const out = R.objective(g).hurdles.map((h) => h.text[0]!.toUpperCase() + h.text.slice(1) + '.');
    const plates = R.PLATES.filter((p) => R.hasSeen(g, p)).length;
    if (plates) out.push(`Leíste ${plates === 1 ? 'una posta' : `${plates} postas`} de cuatro.`);
    const papers = R.PAPERS.filter((p) => R.hasSeen(g, p)).map(
        (p) => ({ croquis: 'el croquis', hoja: 'la hoja suelta', registro: 'el registro' })[p]
    );
    if (papers.length) out.push(`Encontraste ${new Intl.ListFormat('es', { type: 'conjunction' }).format(papers)}.`);
    const items = R.bag(g).map((i) => T.ITEM_NAME[i].toLowerCase());
    if (items.length) out.push(`Llevás ${new Intl.ListFormat('es', { type: 'conjunction' }).format(items)}.`);
    return out;
}
