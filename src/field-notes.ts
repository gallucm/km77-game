import { postOf, posts } from './posts';
import { isPlate, plateDigits } from './progress';
import type { PlateId, Progress, TargetId } from './progress';

interface Note {
    title: string;
    text: string;
    /** Lo que se ve al leerlo, dentro de assets/. */
    image?: { path: string; alt: string };
}

// Cada placa se describe por su símbolo y lo que tiene al lado, sin nombrar la posta.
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
        image: {
            path: 'documents/croquis.webp',
            alt: 'Plano de la finca con cuatro postas marcadas en rojo: un portón junto a la entrada, un farol en la cabaña, un engranaje en el cobertizo y una gota en el pozo.'
        },
        text: 'De espaldas al portón, el cobertizo queda a la derecha y el pozo a la izquierda.\n\nAnotación del guardia: «A cada posta la llamo por lo que tiene al lado.»'
    },
    log: {
        title: 'Registro de guardia',
        text: 'Ronda nocturna.\nSalgo de la Entrada antes de prender la Luz.\nDe la Luz voy derecho a la Máquina.\nEl Agua queda para el final.\n\nLa máquina del cobertizo anda caprichosa: con el tanque seco y el tablero incompleto no hay caso.\n\n23:47. El conductor volvió a dejar a alguien en el portón.'
    },
    'round-note': { title: 'Hoja suelta', text: posts.map(({ alias }) => alias).join('\n') }
};

/** Lo que se lee al examinar `target`. Las placas muestran la cifra sorteada en esta partida. */
export function noteFor(target: TargetId, progress: Progress): Note | undefined {
    if (!isPlate(target)) return notes[target];
    const { title, intro, beside } = plates[target];
    const post = `Posta de guardia: ${plateDigits(progress)[target]}. Arriba del número hay ${postOf(target).symbol}.`;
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

function generatorPrompt({ generator }: Progress): string {
    if (generator.running) return 'Generador en marcha';
    // Mientras falte algo, el cartel no adelanta qué objeto es.
    return 'E · ' + (generator.fuseInstalled && generator.fuelAdded ? 'Encender generador' : labels.generator);
}

/** Objetivo actual: lo muestran el HUD y la mochila. */
export function objectiveFor({ gate }: Progress, crankTurning: boolean): string {
    // El portón se da por abierto recién cuando la manivela termina de girar.
    return gate.open && !crankTurning ? 'Cruzá el portón.' : 'Encontrá una forma de abrir el portón.';
}

/** Cartel de lo que se está mirando. El generador y el seguro manual cambian según el paso. */
export function promptFor(target: TargetId, progress: Progress): string {
    if (target === 'generator') return generatorPrompt(progress);
    if (target !== 'gate-crank') return 'E · ' + labels[target];
    const { gate } = progress;
    if (gate.mechanicalLockReleased) return 'Seguro manual liberado';
    return 'E · ' + (gate.crankInstalled ? 'Girar manivela' : labels[target]);
}
