import { formatTime } from './ranking';
import type { Ranking, RankingEntry } from './ranking';

function cell(tag: 'td' | 'th', text: string): HTMLTableCellElement {
    const node = document.createElement(tag);
    // Los nombres son texto del usuario: nunca como HTML.
    node.textContent = text;
    return node;
}

function table(entries: RankingEntry[], own: number): HTMLTableElement {
    const node = document.createElement('table');
    node.className = 'ranking-table';
    node.setAttribute('aria-label', 'Tiempos de menor a mayor');
    const head = node.createTHead().insertRow();
    for (const title of ['Puesto', 'Nombre', 'Tiempo']) {
        const header = cell('th', title);
        header.scope = 'col';
        head.append(header);
    }
    const body = node.createTBody();
    entries.forEach(({ name, timeMs }, index) => {
        const row = body.insertRow();
        if (index === own) row.setAttribute('aria-current', 'true');
        row.append(cell('td', `${index + 1}`), cell('td', name), cell('td', formatTime(timeMs)));
    });
    return node;
}

function message(text: string): HTMLParagraphElement {
    const node = document.createElement('p');
    node.className = 'ranking-message';
    node.textContent = text;
    return node;
}

/** La fila de un nombre ya normalizado, sin distinguir mayúsculas. -1 si no está. */
function findEntry(entries: RankingEntry[], name: string): number {
    return entries.findIndex((entry) => entry.name.toLocaleLowerCase() === name.toLocaleLowerCase());
}

/** Dibuja el ranking y devuelve la fila de `ownName`, o null si no se pudo leer. */
export async function renderRanking(
    container: HTMLElement,
    ranking: Ranking,
    ownName?: string
): Promise<{ position: number; timeMs: number } | 'absent' | null> {
    container.replaceChildren(message('Cargando ranking…'));
    let entries: RankingEntry[];
    try {
        entries = await ranking.list();
    } catch {
        container.replaceChildren(message('No se pudo leer el ranking. Cerralo y volvé a abrirlo.'));
        return null;
    }
    if (!entries.length) {
        container.replaceChildren(message('Todavía no hay tiempos. Escapá del predio para anotar el primero.'));
        return 'absent';
    }
    const own = ownName === undefined ? -1 : findEntry(entries, ownName);
    container.replaceChildren(table(entries, own));
    return own < 0 ? 'absent' : { position: own + 1, timeMs: entries[own].timeMs };
}
