import { plateDigits } from './progress';
import type { PlateId, Progress, TargetId } from './progress';

interface Note {
    title: string;
    text: string;
}

/** Las palabras de la hoja tirada en el patio, mezcladas a propósito: no son la respuesta. */
export const roundNoteWords = ['Agua', 'Máquina', 'Entrada', 'Luz'] as const;

// Cada placa se describe por lo que tiene al lado, sin nombrar la posta: eso lo deduce el jugador.
const plates: Record<PlateId, { title: string; intro?: string; beside: string }> = {
    'entry-plate': {
        title: 'Cartel del kilómetro',
        intro: 'KM 17 · Propiedad forestal.',
        beside: 'El cartel está al lado del portón, sobre el camino de acceso.'
    },
    'cabin-plate': {
        title: 'Placa del porche',
        beside: 'La chapa está junto a la puerta, bajo la lámpara del porche.'
    },
    'shed-plate': { title: 'Chapa del cobertizo', beside: 'Del otro lado de la pared está el generador.' },
    'well-plate': { title: 'Pozo seco', beside: 'La chapa está junto al pozo, en el soporte donde colgaba el balde.' }
};

const notes: Partial<Record<TargetId, Note>> = {
    map: {
        title: 'Croquis de la finca',
        text: 'De espaldas al portón, el cobertizo queda a la derecha y el pozo a la izquierda.\n\nAnotación del guardia: «A cada posta la llamo por lo que tiene al lado.»'
    },
    log: {
        title: 'Registro de guardia',
        text: 'Ronda nocturna.\nLa ronda nunca empieza por la Luz: a esa hora todavía se ve.\nDe la Luz voy derecho a la Máquina, sin desviarme.\nAl Agua no me acerco hasta haber revisado la Máquina.\n\nLa máquina del cobertizo anda caprichosa: con el tanque seco y el tablero incompleto no hay caso.\n\n23:47. El conductor volvió a dejar a alguien en el portón.'
    },
    'round-note': { title: 'Hoja suelta', text: roundNoteWords.join(' · ') }
};

function isPlate(target: TargetId): target is PlateId {
    return Object.hasOwn(plates, target);
}

/** Lo que se lee al examinar `target`. Las placas muestran la cifra sorteada en esta partida. */
export function noteFor(target: TargetId, progress: Progress): Note | undefined {
    if (!isPlate(target)) return notes[target];
    const { title, intro, beside } = plates[target];
    const post = `Posta de guardia: ${plateDigits(progress)[target]}.`;
    return { title, text: [intro, post, beside].filter(Boolean).join('\n') };
}

const labels: Record<TargetId, string> = {
    'entry-plate': 'Examinar cartel del kilómetro',
    'cabin-plate': 'Examinar placa del porche',
    'shed-plate': 'Examinar chapa del cobertizo',
    'well-plate': 'Examinar placa del pozo',
    map: 'Leer croquis',
    log: 'Leer registro de guardia',
    'round-note': 'Leer hoja suelta',
    'shed-key': 'Recoger llave del cobertizo',
    'basement-key': 'Recoger llave del sótano',
    fuse: 'Recoger fusible',
    fuel: 'Recoger bidón',
    crank: 'Recoger manivela',
    'cabin-door': 'Abrir cabaña',
    'shed-door': 'Abrir cobertizo',
    'basement-door': 'Abrir sótano',
    generator: 'Revisar generador',
    'gate-panel': 'Examinar panel del portón',
    'gate-crank': 'Usar seguro manual'
};

/** Cartel de lo que se está mirando. El seguro manual cambia según el paso. */
export function promptFor(target: TargetId, { items, gate }: Progress): string {
    if (target !== 'gate-crank') return 'E · ' + labels[target];
    if (gate.mechanicalLockReleased) return 'Seguro manual liberado';
    if (gate.crankInstalled) return 'E · Girar manivela';
    return 'E · ' + (items.gateCrank ? 'Colocar manivela' : labels[target]);
}
