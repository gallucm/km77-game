// Los sucesos del plan (sección 6), cada uno una sola vez por partida. Hoy el juego solo dispara E05.
const eventIds = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06'] as const;
const checkpoints = ['spawn', 'gate', 'cabin', 'shed', 'basement', 'woodpile'] as const;
// En el orden en que forman el código.
const plateTargets = ['entry-plate', 'cabin-plate', 'shed-plate', 'well-plate'] as const;
const clueTargets = [...plateTargets, 'map', 'log', 'round-note'] as const;
const pickups = {
    'shed-key': { item: 'shedKey', message: 'Recogiste la llave del cobertizo.' },
    'basement-key': { item: 'basementKey', message: 'Recogiste la llave del sótano.' },
    fuse: { item: 'fuse', message: 'Recogiste el fusible.' },
    fuel: { item: 'fuelCan', message: 'Recogiste el bidón de combustible.' },
    crank: { item: 'gateCrank', message: 'Recogiste la manivela.' }
} as const;
// Zonas con escondites y el checkpoint que deja recoger algo en cada una.
const zoneCheckpoints = { shed: 'shed', basement: 'basement', yard: 'woodpile' } as const;
const zones = ['shed', 'basement', 'yard'] as const;
const spotNumbers = [1, 2, 3, 4] as const;
// Dónde estaba cada objeto antes del sorteo: las partidas guardadas sin `spots` siguen así.
const fixedSpots = { fuse: 'shed-1', fuel: 'yard-1', crank: 'basement-1' } as const;

// Lugares de las dos llaves: dentro de la casa o afuera, nunca detrás de una puerta con llave.
const keySpotIds = [
    'house-1',
    'house-2',
    'house-3',
    'house-4',
    'house-5',
    'house-6',
    'outside-1',
    'outside-2'
] as const;
// Las partidas guardadas sin `keySpots` siguen con las llaves sobre los muebles.
const fixedKeySpots = { shed: 'house-1', basement: 'house-2' } as const;

export type EventId = (typeof eventIds)[number];
export type Checkpoint = (typeof checkpoints)[number];
type Zone = (typeof zones)[number];
export type SpotId = `${Zone}-${(typeof spotNumbers)[number]}`;
export type KeySpotId = (typeof keySpotIds)[number];
export type PlateId = (typeof plateTargets)[number];
export type TargetId =
    | (typeof clueTargets)[number]
    | keyof typeof pickups
    | 'cabin-door'
    | 'shed-door'
    | 'basement-door'
    | 'generator'
    | 'gate-panel'
    | 'gate-crank';

export type ItemId = keyof Progress['items'];

export interface Progress {
    items: { shedKey: boolean; basementKey: boolean; fuse: boolean; fuelCan: boolean; gateCrank: boolean };
    doors: { cabin: boolean; shed: boolean; basement: boolean };
    generator: { fuseInstalled: boolean; fuelAdded: boolean; running: boolean };
    gate: { crankInstalled: boolean; mechanicalLockReleased: boolean; codeAccepted: boolean; open: boolean };
    escaped: boolean;
    /** Ya se vio la intro de esta partida, entera o salteada. */
    introCompleted: boolean;
    /** Los sucesos que ya ocurrieron, sin repetir y en ese orden. */
    triggeredEvents: EventId[];
    clues: TargetId[];
    checkpoint: Checkpoint;
    spots: { fuse: SpotId; fuel: SpotId; crank: SpotId };
    /** Dónde está cada llave; nunca las dos en el mismo lugar. */
    keySpots: { shed: KeySpotId; basement: KeySpotId };
    /** Cuatro cifras distintas, en el orden de la ronda. */
    code: string;
    /** Milisegundos jugados. null: no se puede rankear (guardado anterior) o ya se anotó. */
    playMs: number | null;
}

interface ActionResult {
    progress: Progress;
    message: string;
}

const saveKey = 'km77-game.progress';
const saveVersion = 2;
const maxSaveLength = 4096;
// La última partida que no se pudo leer, tal cual estaba. El juego la escribe y nunca la borra.
const backupKey = 'km77-game.progress.backup';

/**
 * `none`: no hay partida, o el navegador no deja leer.
 * `corrupt`: hay algo guardado que no es una partida posible.
 * `incompatible`: la escribió una versión más nueva del juego.
 */
export type LoadResult = { status: 'valid'; progress: Progress } | { status: 'none' | 'corrupt' | 'incompatible' };
// El código era fijo antes del sorteo: las partidas guardadas sin `code` siguen así.
const legacyCode = '2471';

/** Cada objeto va a una zona distinta y a uno de sus escondites. */
function drawSpots(random: () => number): Progress['spots'] {
    const free: Zone[] = [...zones];
    const draw = (): SpotId => {
        const [zone] = free.splice(Math.floor(random() * free.length), 1);
        return `${zone}-${spotNumbers[Math.floor(random() * spotNumbers.length)]}`;
    };
    return { fuse: draw(), fuel: draw(), crank: draw() };
}

/** Saca cada llave de los lugares que quedan, así no se superponen. */
function drawKeySpots(random: () => number): Progress['keySpots'] {
    const free: KeySpotId[] = [...keySpotIds];
    const draw = () => free.splice(Math.floor(random() * free.length), 1)[0];
    return { shed: draw(), basement: draw() };
}

/** Saca cada cifra de las que quedan, así no se repiten. */
function drawCode(random: () => number): string {
    const free = [...'0123456789'];
    return plateTargets.map(() => free.splice(Math.floor(random() * free.length), 1)[0]).join('');
}

export function createProgress(random: () => number = Math.random): Progress {
    return {
        items: { shedKey: false, basementKey: false, fuse: false, fuelCan: false, gateCrank: false },
        doors: { cabin: false, shed: false, basement: false },
        generator: { fuseInstalled: false, fuelAdded: false, running: false },
        gate: { crankInstalled: false, mechanicalLockReleased: false, codeAccepted: false, open: false },
        escaped: false,
        introCompleted: false,
        triggeredEvents: [],
        clues: [],
        checkpoint: 'spawn',
        spots: drawSpots(random),
        code: drawCode(random),
        keySpots: drawKeySpots(random),
        playMs: 0
    };
}

/** La cifra (0 a 9) que muestra cada placa en esta partida. */
export function plateDigits(progress: Progress): Record<PlateId, number> {
    const digit = (plate: PlateId) => Number(progress.code[plateTargets.indexOf(plate)]);
    return {
        'entry-plate': digit('entry-plate'),
        'cabin-plate': digit('cabin-plate'),
        'shed-plate': digit('shed-plate'),
        'well-plate': digit('well-plate')
    };
}

function zoneOf(spot: SpotId): Zone {
    return spot.split('-')[0] as Zone;
}

// El patio no tiene puerta.
function isZoneOpen(progress: Progress, zone: Zone): boolean {
    return zone === 'yard' || progress.doors[zone];
}

function isClue(target: unknown): target is (typeof clueTargets)[number] {
    return clueTargets.some((clue) => clue === target);
}

export function isPlate(target: TargetId): target is PlateId {
    return plateTargets.some((plate) => plate === target);
}

function isPickup(target: TargetId): target is keyof typeof pickups {
    return Object.hasOwn(pickups, target);
}

function isHidden(target: TargetId): target is keyof Progress['spots'] {
    return Object.hasOwn(fixedSpots, target);
}

/** Las llaves de la casa reaparecen en la cabaña; las de afuera, como todo lo del exterior, en la leñera. */
function keyCheckpoint({ keySpots }: Progress, target: TargetId): Checkpoint {
    const spot = target === 'shed-key' ? keySpots.shed : keySpots.basement;
    return spot.startsWith('outside') ? 'woodpile' : 'cabin';
}

function canOpenGate(progress: Progress): boolean {
    return progress.generator.running && progress.gate.mechanicalLockReleased && progress.gate.codeAccepted;
}

function updateGate(progress: Progress, updates: Partial<Progress['gate']>, message: string): ActionResult {
    const next: Progress = {
        ...progress,
        gate: { ...progress.gate, ...updates },
        checkpoint: 'gate'
    };
    if (canOpenGate(next)) {
        next.gate.open = true;
        return { progress: next, message: `${message} El portón se abrió.` };
    }
    return { progress: next, message };
}

function updateGenerator(progress: Progress, changes: Partial<Progress['generator']>, message: string): ActionResult {
    return {
        progress: { ...progress, generator: { ...progress.generator, ...changes }, checkpoint: 'shed' },
        message
    };
}

function actOnGenerator(progress: Progress): ActionResult {
    const { generator } = progress;
    if (generator.running) return { progress, message: 'El generador está funcionando.' };
    if (generator.fuseInstalled && generator.fuelAdded) {
        return updateGenerator(progress, { running: true }, 'Encendiste el generador. El portón tiene corriente.');
    }
    return {
        progress,
        message: generator.fuseInstalled
            ? 'No arranca. El tanque suena hueco.'
            : generator.fuelAdded
              ? 'No arranca. En el tablero falta una pieza.'
              : 'No arranca. El tanque suena hueco y en el tablero falta una pieza.'
    };
}

function actOnPanel(progress: Progress, code?: string): ActionResult {
    if (!progress.generator.running) return { progress, message: 'El panel está sin alimentación.' };
    if (progress.gate.open) return { progress, message: 'El portón ya está abierto.' };
    if (progress.gate.codeAccepted) return { progress, message: 'Código aceptado. El seguro manual sigue puesto.' };
    if (code === undefined) return { progress, message: 'Ingresá la clave de la ronda.' };
    if (code !== progress.code)
        return { progress, message: 'Código incorrecto. Revisá los números y el orden de la ronda.' };
    return updateGate(
        progress,
        { codeAccepted: true },
        progress.gate.mechanicalLockReleased ? 'Código aceptado.' : 'Código aceptado. Liberá el seguro manual.'
    );
}

function actOnCrank(progress: Progress): ActionResult {
    if (progress.gate.mechanicalLockReleased) return { progress, message: 'El seguro manual ya está liberado.' };
    if (progress.gate.crankInstalled) {
        return updateGate(progress, { mechanicalLockReleased: true }, 'Liberaste el seguro manual.');
    }
    return { progress, message: 'El seguro no cede con la mano. Hace falta algo para hacer palanca.' };
}

export function act(progress: Progress, target: TargetId, code?: string): ActionResult {
    if (progress.escaped) return { progress, message: 'Ya saliste del predio.' };

    if (isClue(target)) {
        return {
            progress: progress.clues.includes(target) ? progress : { ...progress, clues: [...progress.clues, target] },
            message: ''
        };
    }
    if (isPickup(target)) {
        const pickup = pickups[target];
        if (progress.items[pickup.item]) return { progress, message: 'Ya recogiste este objeto.' };
        const zone = isHidden(target) ? zoneOf(progress.spots[target]) : null;
        if (zone && !isZoneOpen(progress, zone)) {
            return { progress, message: 'Todavía no podés acceder a este objeto.' };
        }
        const checkpoint = zone ? zoneCheckpoints[zone] : keyCheckpoint(progress, target);
        return {
            progress: { ...progress, items: { ...progress.items, [pickup.item]: true }, checkpoint },
            message: pickup.message
        };
    }

    switch (target) {
        case 'cabin-door':
            if (progress.doors.cabin) return { progress, message: 'La cabaña ya está abierta.' };
            return {
                progress: { ...progress, doors: { ...progress.doors, cabin: true } },
                message: 'Abriste la cabaña.'
            };
        case 'shed-door':
            if (progress.doors.shed) return { progress, message: 'El cobertizo ya está abierto.' };
            return { progress, message: 'El cobertizo está cerrado con llave.' };
        case 'basement-door':
            if (progress.doors.basement) return { progress, message: 'El sótano ya está abierto.' };
            return { progress, message: 'El sótano está cerrado con llave.' };
        case 'generator':
            if (!progress.doors.shed) return { progress, message: 'El generador está en el cobertizo cerrado.' };
            return actOnGenerator(progress);
        case 'gate-panel':
            return actOnPanel(progress, code);
        case 'gate-crank':
            return actOnCrank(progress);
    }
}

/** Lo que a `target` todavía le falta, se lleve o no. Vacío si no necesita nada ahora. */
export function requiredItems(progress: Progress, target: TargetId): ItemId[] {
    if (progress.escaped) return [];
    const { doors, generator, gate } = progress;
    switch (target) {
        case 'shed-door':
            return doors.shed ? [] : ['shedKey'];
        case 'basement-door':
            return doors.basement ? [] : ['basementKey'];
        case 'generator': {
            if (!doors.shed) return [];
            const missing: ItemId[] = [];
            if (!generator.fuseInstalled) missing.push('fuse');
            if (!generator.fuelAdded) missing.push('fuelCan');
            return missing;
        }
        case 'gate-crank':
            return gate.crankInstalled ? [] : ['gateCrank'];
        default:
            return [];
    }
}

/** Lo que pasa al poner cada objeto donde hace falta. */
function applyItem(progress: Progress, item: ItemId): ActionResult {
    switch (item) {
        case 'shedKey':
            return {
                progress: { ...progress, doors: { ...progress.doors, shed: true } },
                message: 'Abriste el cobertizo.'
            };
        case 'basementKey':
            return {
                progress: { ...progress, doors: { ...progress.doors, basement: true } },
                message: 'Abriste el sótano.'
            };
        case 'fuse':
            return updateGenerator(progress, { fuseInstalled: true }, 'Instalaste el fusible.');
        case 'fuelCan':
            return updateGenerator(progress, { fuelAdded: true }, 'Cargaste combustible.');
        case 'gateCrank':
            return updateGate(progress, { crankInstalled: true }, 'Colocaste la manivela. Apretá E para girarla.');
    }
}

/** Usa un objeto sobre `target`. Sin cambios y `used: false` si no se lleva, no sirve ahí o ya se usó. */
export function useItem(
    progress: Progress,
    target: TargetId,
    item: ItemId
): { progress: Progress; message: string; used: boolean } {
    if (!progress.items[item] || !requiredItems(progress, target).includes(item)) {
        return { progress, message: 'Eso no sirve acá.', used: false };
    }
    return { ...applyItem(progress, item), used: true };
}

export function visitZone(progress: Progress, zone: 'gate' | 'exit' | null): Progress {
    if (progress.escaped) return progress;
    if (zone === 'exit' && progress.gate.open) return { ...progress, escaped: true, checkpoint: 'gate' };
    if (zone === 'gate' && progress.generator.running && !hasTriggered(progress, 'E05')) {
        return { ...progress, triggeredEvents: [...progress.triggeredEvents, 'E05'], checkpoint: 'gate' };
    }
    return progress;
}

export function hasTriggered(progress: Progress, event: EventId): boolean {
    return progress.triggeredEvents.includes(event);
}

export function completeIntro(progress: Progress): Progress {
    return progress.introCompleted ? progress : { ...progress, introCompleted: true };
}

/** Suma tiempo jugado. El total se guarda en milisegundos enteros. */
export function addPlayTime(progress: Progress, ms: number): Progress {
    if (progress.playMs === null || progress.escaped || !Number.isFinite(ms) || ms <= 0) return progress;
    return { ...progress, playMs: Math.min(Math.round(progress.playMs + ms), Number.MAX_SAFE_INTEGER) };
}

/** Toma el tiempo de una partida ganada una sola vez. */
export function claimPlayTime(progress: Progress): { progress: Progress; timeMs: number } | null {
    if (!progress.escaped || progress.playMs === null) return null;
    return { progress: { ...progress, playMs: null }, timeMs: progress.playMs };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasFlags<T extends Record<string, boolean>>(value: unknown, defaults: T): value is T {
    const keys = Object.keys(defaults);
    return (
        isRecord(value) &&
        Object.keys(value).length === keys.length &&
        keys.every((key) => typeof value[key] === 'boolean')
    );
}

function isSpotId(value: unknown): value is SpotId {
    return zones.some((zone) => spotNumbers.some((number) => value === `${zone}-${number}`));
}

function hasSpots(value: unknown): value is Progress['spots'] {
    if (!isRecord(value) || Object.keys(value).length !== Object.keys(fixedSpots).length) return false;
    const { fuse, fuel, crank } = value;
    return (
        isSpotId(fuse) &&
        isSpotId(fuel) &&
        isSpotId(crank) &&
        new Set([fuse, fuel, crank].map(zoneOf)).size === zones.length
    );
}

function isKeySpotId(value: unknown): value is KeySpotId {
    return keySpotIds.some((id) => id === value);
}

function hasKeySpots(value: unknown): value is Progress['keySpots'] {
    return (
        isRecord(value) &&
        Object.keys(value).length === Object.keys(fixedKeySpots).length &&
        isKeySpotId(value.shed) &&
        isKeySpotId(value.basement) &&
        value.shed !== value.basement
    );
}

function isCode(value: unknown): value is Progress['code'] {
    return typeof value === 'string' && /^\d{4}$/.test(value) && new Set(value).size === value.length;
}

function isPlayTime(value: unknown): value is Progress['playMs'] {
    return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0);
}

function hasEvents(value: unknown): value is EventId[] {
    return (
        Array.isArray(value) &&
        value.every((event) => eventIds.some((id) => id === event)) &&
        new Set(value).size === value.length
    );
}

function hasProgressShape(value: unknown): value is Progress {
    // Solo se comparan las claves: el sorteo da igual.
    const defaults = createProgress(() => 0);
    return (
        isRecord(value) &&
        Object.keys(value).length === Object.keys(defaults).length &&
        hasFlags(value.items, defaults.items) &&
        hasFlags(value.doors, defaults.doors) &&
        hasFlags(value.generator, defaults.generator) &&
        hasFlags(value.gate, defaults.gate) &&
        typeof value.escaped === 'boolean' &&
        typeof value.introCompleted === 'boolean' &&
        hasEvents(value.triggeredEvents) &&
        Array.isArray(value.clues) &&
        value.clues.length <= clueTargets.length &&
        value.clues.every(isClue) &&
        new Set(value.clues).size === value.clues.length &&
        checkpoints.some((checkpoint) => checkpoint === value.checkpoint) &&
        hasSpots(value.spots) &&
        hasKeySpots(value.keySpots) &&
        isCode(value.code) &&
        isPlayTime(value.playMs)
    );
}

function isConsistent(progress: Progress): boolean {
    const { items, doors, generator, gate, checkpoint, spots } = progress;
    const accessible = (spot: SpotId) => isZoneOpen(progress, zoneOf(spot));
    return (
        (!doors.shed || items.shedKey) &&
        (!doors.basement || items.basementKey) &&
        (!items.fuse || accessible(spots.fuse)) &&
        (!items.fuelCan || accessible(spots.fuel)) &&
        (!items.gateCrank || accessible(spots.crank)) &&
        (!generator.fuseInstalled || (doors.shed && items.fuse)) &&
        (!generator.fuelAdded || (doors.shed && items.fuelCan)) &&
        (!generator.running || (generator.fuseInstalled && generator.fuelAdded)) &&
        (!gate.crankInstalled || items.gateCrank) &&
        (!gate.mechanicalLockReleased || gate.crankInstalled) &&
        (!gate.codeAccepted || generator.running) &&
        gate.open === canOpenGate(progress) &&
        (!progress.escaped || gate.open) &&
        (!hasTriggered(progress, 'E05') || generator.running) &&
        (checkpoint !== 'shed' || doors.shed) &&
        (checkpoint !== 'basement' || doors.basement)
    );
}

/**
 * Lleva un guardado v1 a la forma actual. Quien ya venía jugando no vuelve a ver la intro.
 * Los más viejos pueden no traer doors.cabin (puerta de la cabaña), spots (sorteo de escondites),
 * keySpots (sorteo de las llaves), code (sorteo del código) ni playMs (tiempo).
 */
function migrateV1(value: unknown): unknown {
    if (!isRecord(value) || !isRecord(value.doors) || typeof value.tensionSeen !== 'boolean') return null;
    const { tensionSeen, ...rest } = value;
    return {
        spots: fixedSpots,
        keySpots: fixedKeySpots,
        code: legacyCode,
        playMs: null,
        ...rest,
        doors: { cabin: false, ...value.doors },
        introCompleted: true,
        triggeredEvents: tensionSeen ? ['E05'] : []
    };
}

function parseSave(raw: string): LoadResult {
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return { status: 'corrupt' };
    }
    if (!isRecord(data)) return { status: 'corrupt' };
    const { version } = data;
    // Antes que el tamaño: una versión futura puede guardar más datos.
    if (typeof version === 'number' && Number.isInteger(version) && version > saveVersion) {
        return { status: 'incompatible' };
    }
    if (raw.length > maxSaveLength) return { status: 'corrupt' };
    const progress = version === 1 ? migrateV1(data.progress) : version === saveVersion ? data.progress : null;
    return hasProgressShape(progress) && isConsistent(progress) ? { status: 'valid', progress } : { status: 'corrupt' };
}

/** Lee la partida guardada, sin modificarla. */
export function loadProgress(storage: Storage): LoadResult {
    try {
        const raw = storage.getItem(saveKey);
        return raw === null ? { status: 'none' } : parseSave(raw);
    } catch {
        return { status: 'none' };
    }
}

/** Copia la partida guardada tal cual está. false: no quedó copia, y no hay que pisar la original. */
export function backupProgress(storage: Storage): boolean {
    try {
        const raw = storage.getItem(saveKey);
        if (raw !== null) storage.setItem(backupKey, raw);
        return true;
    } catch {
        return false;
    }
}

export function saveProgress(storage: Storage, progress: Progress): boolean {
    try {
        storage.setItem(saveKey, JSON.stringify({ version: saveVersion, timestamp: Date.now(), progress }));
        return true;
    } catch {
        return false;
    }
}

export function clearProgress(storage: Storage): void {
    try {
        storage.removeItem(saveKey);
    } catch {
        // Playing in memory is still possible if storage is unavailable.
    }
}
