// Todos los textos del juego que dependen de las reglas.
import type { Game, DocId } from './game.ts';
import type { ItemId } from './draw.ts';
import { guardLine, type PostId } from './round.ts';

export const GOAL_OPEN = 'Encontrá una forma de abrir el portón.';
export const GOAL_CROSS = 'Cruzá el portón.';

export const SHED_LOCKED = 'Un candado viejo. Está cerrado.';
export const SHED_OPEN = 'El candado cede.';
export const HATCH_LOCKED = 'La compuerta tiene cerradura. No se mueve.';
export const HATCH_OPEN = 'La cerradura gira. Sube olor a tierra húmeda.';
export const WRONG_ITEM = 'Eso no sirve acá.';

export const NO_START_BOTH = 'No arranca. El tanque suena hueco y en el tablero falta una pieza.';
export const NO_START_FUEL = 'No arranca. El tanque suena hueco.';
export const NO_START_FUSE = 'No arranca. En el tablero falta una pieza.';
export const FUSE_IN = 'El fusible encaja con un golpe seco.';
export const FUEL_IN = 'El tanque se llena de a poco.';
export const POWER_ON = 'El generador arranca. Afuera, algo cambió.';
export const POWER_BACK = 'El generador vuelve a arrancar.';
export const GENERATOR_ON = 'El generador está en marcha.';

export const LOCK_STUCK = 'El seguro no cede con la mano. Hace falta algo para hacer palanca.';
export const CRANK_IN = 'La manivela calza en el eje. Falta girarla.';
export const LOCK_FREED = 'El seguro quedó libre.';
export const LOCK_DONE = 'El seguro ya está libre.';

export const PANEL_PLATE = 'La clave son los números de las cuatro postas, en el orden de la ronda.';
export const PANEL_TEXT = {
    'sin-energia': 'El panel está sin alimentación.',
    descanso: 'El panel se apagó. Esperá unos segundos.',
    pide: 'Ingresá la clave de la ronda.',
    aceptado: 'Código aceptado. El seguro manual sigue puesto.',
    abierto: 'Código aceptado. El portón está abierto.'
} as const;
export const CODE_BAD = 'Código incorrecto. Revisá los números y el orden de la ronda.';
export const CODE_BAD_STALL = 'Código incorrecto. El generador se ahogó y todo se apagó.';
export const CODE_OK_LOCKED = PANEL_TEXT.aceptado;
export const GATE_OPENS = 'Código aceptado. El portón se abre.';
export const KNOCK = 'Un golpe seco suena a tu izquierda.';

export const CELL_TAKEN = 'Una pila. La linterna aguanta un poco más.';
export const TORCH_DEAD = 'La linterna se quedó sin pila.';
export const HURT = 'Te duele todo. No podés ponerte de pie.';
export const STANDING = 'Te ponés de pie como podés.';
export const RECOVERED = 'Ya podés correr.';
export const ALMOST_LEARNED = 'Al bosque le falta poco para saber tu nombre.';
export const LETTER_FIRST = 'Algo chirría contra un vidrio de la cabaña.';
export const LETTER_MORE = 'Un dedo chirría contra un vidrio.';
export const NAME_DONE = 'El bosque aprendió tu nombre.';
/** Lo que se lee en los vidrios, con un guion por cada letra que falta. */
export const onGlass = (name: string, letters: number) => [...name].map((c, i) => (i < letters ? c : '_')).join(' ');

export const ITEM_NAME: Record<ItemId, string> = {
    'llave-cobertizo': 'Llave del cobertizo',
    'llave-sotano': 'Llave del sótano',
    fusible: 'Fusible',
    bidon: 'Bidón de combustible',
    manivela: 'Manivela'
};
export const ITEM_TEXT: Record<ItemId, string> = {
    'llave-cobertizo': 'De bronce, con el ojo redondo.',
    'llave-sotano': 'De acero, con el ojo en trébol.',
    fusible: 'De cerámica, con puntas de cobre. Parece sano.',
    bidon: 'Está lleno. Huele a nafta.',
    manivela: 'De hierro, con la punta cuadrada.'
};
export const taken = (id: ItemId) =>
    ({
        'llave-cobertizo': 'Guardaste la llave del cobertizo.',
        'llave-sotano': 'Guardaste la llave del sótano.',
        fusible: 'Guardaste un fusible.',
        bidon: 'Guardaste un bidón de combustible.',
        manivela: 'Guardaste una manivela.'
    })[id];

const PLATE: Record<PostId, { symbol: string; near: string }> = {
    entrada: { symbol: 'un portón', near: 'Está clavada en el cartel del kilómetro, al lado de la entrada.' },
    luz: { symbol: 'un farol', near: 'Cuelga junto a la puerta, bajo la lámpara del porche.' },
    maquina: { symbol: 'un engranaje', near: 'Del otro lado de la pared está el generador.' },
    agua: { symbol: 'una gota', near: 'Está en el soporte del pozo.' }
};

export interface Doc {
    title: string;
    /** Cada línea es un párrafo. */
    lines: string[];
    /** Líneas del final que se escriben con otra tinta. */
    log?: string[];
}

export function docText(g: Game, id: DocId): Doc {
    switch (id) {
        case 'croquis':
            return {
                title: 'Croquis de la finca',
                lines: [
                    'De espaldas al portón, el cobertizo queda a la derecha y el pozo a la izquierda.',
                    'Anotación del guardia: «A cada posta la llamo por lo que tiene al lado.»'
                ]
            };
        case 'hoja':
            return { title: 'Hoja suelta', lines: ['Las cuatro postas, para no olvidarme.'] };
        case 'registro':
            return {
                title: 'Registro de guardia',
                lines: [
                    'Ronda nocturna.',
                    ...g.draw.rules.map(guardLine),
                    'La máquina del cobertizo anda caprichosa: con el tanque seco y el tablero incompleto no hay caso.'
                ],
                log: logLines(g)
            };
        case 'lamina':
            return {
                title: 'Lámina',
                lines: ['Pino silvestre. Corteza, piñas y anillos.']
            };
        case 'cartel':
            return {
                title: 'Cartel del seguro',
                lines: ['LIBERACIÓN MANUAL. SI NO HAY LUZ, A PULSO.']
            };
        default: {
            const post = id.slice(6) as PostId;
            return {
                title: `Posta de guardia: ${g.draw.digits[post]}`,
                lines: [`Arriba del número hay ${PLATE[post].symbol}. ${PLATE[post].near}`]
            };
        }
    }
}

/** Las últimas líneas del registro. Si ya jugaste, el guardia se acuerda. */
export function logLines(g: Game): string[] {
    if (!g.lastExit) return ['23:47. El conductor volvió a dejar a alguien en el portón.'];
    return [
        `Anoche, ${g.lastExit}. ${g.lastName ? stayed(g.lastName) : 'Salió caminando.'}`,
        '23:47. El conductor volvió a dejar a alguien en el portón. La misma persona.'
    ];
}

export const stayed = (name: string) => `${name} se quedó.`;
export const exitLine = (time: string) => `${time}. Salió caminando.`;

export interface IntroLine {
    text: string;
    blood?: true;
}
export const INTRO: IntroLine[][] = [
    [
        { text: '23:47.' },
        { text: 'Te subiste a un auto que no tendrías que haber tomado.' },
        { text: 'El camino de tierra no figura en ningún mapa.' },
        { text: 'El conductor cruzó un portón de hierro, frenó y dijo: «Esperá acá. Ahora vuelvo».' }
    ],
    [
        { text: 'Bajaste.' },
        { text: 'El auto se alejó. El portón se cerró.' },
        { text: 'No hay señal. No hay nadie.' },
        { text: 'Solo una luz encendida en una cabaña, como si alguien te esperara.' }
    ],
    [
        { text: 'No sos la primera persona que dejan acá.', blood: true },
        { text: 'Buscá, deducí y salí antes de que' },
        { text: 'el bosque aprenda tu nombre.', blood: true }
    ]
];
/** En locura no te bajás: te bajan. */
export const INTRO_MAD: IntroLine[][] = [
    [
        { text: '23:47.' },
        { text: 'Te subiste a un auto que no tendrías que haber tomado.' },
        { text: 'El camino de tierra no figura en ningún mapa.' },
        { text: 'El conductor cruzó un portón de hierro, frenó y no dijo nada.' }
    ],
    [
        { text: 'Te bajó a los golpes.' },
        { text: 'El auto arrancó a toda velocidad. El portón se cerró.' },
        { text: 'No hay señal. No hay nadie. No te podés parar.' },
        { text: 'Las luces tiemblan, como si algo se acercara.' }
    ],
    [
        { text: 'No sos la primera persona que dejan acá.', blood: true },
        { text: 'Arrastrate, buscá y salí antes de que' },
        { text: 'el bosque aprenda tu nombre.', blood: true }
    ]
];
