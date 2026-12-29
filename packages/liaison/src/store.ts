import { mkdir, open, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';

/**
 * Mémoire de la liaison, propre à la machine et jamais répliquée (reseau.md,
 * section 6.3): clés des duos et adresses retenues du partenaire. Le principal la
 * range dans `<userData>/reseau.json`; la clé est un secret de la machine.
 */

const PairingSchema = v.object({
  duo: v.pipe(v.string(), v.regex(/^[0-9a-f]{32}$/)),
  partner: v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{8,64}$/)),
  key: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/)),
  createdAt: v.pipe(v.string(), v.maxLength(40)),
  /** Formée, et jamais encore servie des deux côtés: l'autre n'a peut-être pas pu la retenir. */
  pending: v.optional(v.boolean()),
});
export type PairingRecord = v.InferOutput<typeof PairingSchema>;

const RetainedAddressSchema = v.object({
  host: v.pipe(v.string(), v.regex(/^\d{1,3}(?:\.\d{1,3}){3}$/)),
  port: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(65_535)),
  partner: v.nullable(v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{8,64}$/))),
  lastSuccessAt: v.pipe(v.string(), v.maxLength(40)),
});
export type RetainedAddress = v.InferOutput<typeof RetainedAddressSchema>;

const MemorySchema = v.object({
  format: v.literal(1),
  pairings: v.pipe(v.array(PairingSchema), v.maxLength(16)),
  addresses: v.pipe(v.array(RetainedAddressSchema), v.maxLength(16)),
  /** Une clé s'est perdue, et aucun partenaire n'est connu depuis (Duo 0.4 l'ignore). */
  lost: v.optional(v.boolean()),
});

export interface LinkMemory {
  readonly pairings: readonly PairingRecord[];
  readonly addresses: readonly RetainedAddress[];
}

export const EMPTY_MEMORY: LinkMemory = { pairings: [], addresses: [] };

/** Rangement de la mémoire: en mémoire vive (tests, démonstration) ou dans un fichier. */
export interface LinkStore {
  load(): Promise<LinkMemory>;
  save(memory: LinkMemory): Promise<void>;
  /** La mémoire existait et n'a pas pu se relire: un partenaire est peut-être oublié. */
  damaged?(): boolean;
  /** Clés d'un fichier tenu au lancement, relues depuis; rendues une seule fois. */
  recover?(): Promise<readonly PairingRecord[]>;
}

export function createMemoryStore(
  initial: LinkMemory = EMPTY_MEMORY,
): LinkStore & { current(): LinkMemory } {
  let memory = initial;
  return {
    load: () => Promise.resolve(memory),
    save: (next) => {
      memory = next;
      return Promise.resolve();
    },
    current: () => memory,
  };
}

export interface FileStoreOptions {
  /** Patience devant un fichier tenu par un autre programme. */
  readonly heldMs?: number;
  /** Lecture injectée (essais). */
  readonly read?: (file: string) => Promise<string>;
}

/** Fichier tenu un instant par un autre programme (antivirus, indexeur de Windows). */
const HELD_MS = 5000;
/** La copie de secours n'attend guère: le fichier lui-même passe d'abord. */
const BACKUP_HELD_MS = 500;
const HELD_STEP_MS = 50;

async function unheld<T>(operation: () => Promise<T>, patienceMs = HELD_MS): Promise<T> {
  for (let turn = 1; ; turn += 1) {
    try {
      return await operation();
    } catch (error) {
      // Seule l'absence est sûre: toute autre erreur peut n'être que passagère.
      if (turn * HELD_STEP_MS > patienceMs || codeOf(error) === 'ENOENT') throw error;
      await new Promise((resolve) => setTimeout(resolve, HELD_STEP_MS));
    }
  }
}

function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : '';
}

/** Les clés de `found` que `pairings` n'a pas, sauf d'un partenaire relié depuis. */
export function withRecovered(
  pairings: readonly PairingRecord[],
  found: readonly PairingRecord[],
): readonly PairingRecord[] {
  const linked = new Set(
    pairings.filter((entry) => entry.pending !== true).map((entry) => entry.partner),
  );
  const kept = found.filter(
    (entry) => !linked.has(entry.partner) && !pairings.some(({ key }) => key === entry.key),
  );
  return [...pairings, ...kept].slice(0, 16);
}

type ReadText = (file: string) => Promise<string>;
const readText: ReadText = (file) => readFile(file, 'utf8');

interface Found {
  readonly text: string;
  readonly memory: LinkMemory;
  /** Écrit par ce Duo après avoir perdu une clé, et sans partenaire depuis. */
  readonly lost: boolean;
}

/** `held`: le disque ou un autre programme empêche de le lire. Il est peut-être sain. */
async function readMemory(
  file: string,
  read: ReadText,
  patienceMs: number,
): Promise<Found | 'missing' | 'held' | 'damaged'> {
  let text: string;
  try {
    text = await unheld(() => read(file), patienceMs);
  } catch (error) {
    return codeOf(error) === 'ENOENT' ? 'missing' : 'held';
  }
  try {
    const parsed = v.safeParse(MemorySchema, JSON.parse(text));
    if (!parsed.success) return 'damaged';
    const { pairings, addresses, lost } = parsed.output;
    return { text, memory: { pairings, addresses }, lost: lost === true };
  } catch {
    return 'damaged';
  }
}

/** Écrit et forcé sur le disque avant de prendre la place: une coupure de courant ne le vide pas. */
async function writeDurable(file: string, text: string, patienceMs: number): Promise<void> {
  const temporary = `${file}.tmp`;
  const handle = await unheld(() => open(temporary, 'w', 0o600), patienceMs);
  try {
    await handle.writeFile(text, 'utf8');
    await handle.chmod(0o600);
    await handle.sync();
  } finally {
    await handle.close();
  }
  await unheld(() => rename(temporary, file), patienceMs);
}

const keysOf = (pairings: readonly PairingRecord[]): readonly string[] =>
  pairings.map(({ key }) => key);

/**
 * Fichier JSON validé à la lecture; écriture atomique et forcée sur le disque, version d'avant gardée
 * en `.bak`, droits restreints au compte. Illisible sans copie: la mémoire est vide, et `damaged` le
 * dit, ce soir et aux lancements suivants, pour que le premier venu ne passe pas pour une première
 * rencontre.
 */
export function createFileStore(filePath: string, options: FileStoreOptions = {}): LinkStore {
  const { heldMs = HELD_MS, read = readText } = options;
  const backup = `${filePath}.bak`;
  let chain: Promise<unknown> = Promise.resolve();
  let damaged = false;
  /** `spoilt`: ne vaut rien, à garder à part. `held`: pas encore lu, donc jamais écrasé. */
  let place: 'sound' | 'spoilt' | 'held' = 'sound';
  let onDisk: Found | null = null;
  /** La copie contient encore une clé retirée. */
  let stale = false;
  let backedUp = false;
  /** Clés relues après coup: celles du fichier tenu au lancement. */
  let recovered: readonly PairingRecord[] = [];
  let told = true;

  const queue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = chain.then(task, task);
    chain = next.catch(() => undefined);
    return next;
  };

  const readAgain = async (patienceMs: number): Promise<void> => {
    const main = await readMemory(filePath, read, patienceMs);
    if (main === 'held') return;
    place = main === 'damaged' ? 'spoilt' : 'sound';
    if (typeof main !== 'object') return;
    onDisk = main;
    recovered = main.memory.pairings;
    told = recovered.length === 0;
  };

  const write = async (latest: LinkMemory): Promise<void> => {
    if (place === 'held') await readAgain(heldMs);
    if (place === 'held') throw new Error('reseau.json tenu par un autre programme');
    const pairings = withRecovered(latest.pairings, recovered);
    if (pairings.some((entry) => entry.pending !== true)) damaged = false;
    const text = JSON.stringify(
      { format: 1, pairings, addresses: latest.addresses, ...(damaged ? { lost: true } : {}) },
      null,
      2,
    );
    await mkdir(path.dirname(filePath), { recursive: true });
    if (text === onDisk?.text && !stale) {
      backedUp ||= typeof (await readMemory(backup, read, BACKUP_HELD_MS)) === 'object';
      if (backedUp) return;
    }
    if (place === 'spoilt') {
      await unheld(() => rename(filePath, `${filePath}.abime`), heldMs).catch((error: unknown) => {
        if (codeOf(error) !== 'ENOENT') throw error;
      });
      place = 'sound';
    }
    // Une clé retirée (refusée, ou remplacée) ne doit pas revenir par la copie de secours.
    const keys = new Set(keysOf(pairings));
    if (onDisk !== null && keysOf(onDisk.memory.pairings).some((key) => !keys.has(key)))
      stale = true;
    // La copie ne vaut que comme secours: tenue, elle n'empêche pas d'écrire la vraie clé.
    let failure: unknown = null;
    const copy = async (content: string): Promise<void> => {
      try {
        await writeDurable(backup, content, BACKUP_HELD_MS);
        backedUp = true;
        stale = false;
      } catch (error) {
        failure = error;
      }
    };
    if (onDisk !== null && !stale) await copy(onDisk.text);
    await writeDurable(filePath, text, heldMs);
    onDisk = { text, memory: { ...latest, pairings }, lost: damaged };
    if (stale) await copy(text);
    if (failure !== null)
      throw failure instanceof Error ? failure : new Error('copie de secours non écrite');
  };

  return {
    damaged: () => damaged,
    load: () =>
      queue(async () => {
        const main = await readMemory(filePath, read, heldMs);
        if (typeof main === 'object') {
          onDisk = main;
          damaged = main.lost;
          return main.memory;
        }
        if (main !== 'missing') place = main === 'held' ? 'held' : 'spoilt';
        const saved = await readMemory(backup, read, heldMs);
        // La copie date d'une écriture plus tôt: sa clé peut manquer, ou être encore provisoire.
        damaged = main !== 'missing' || saved !== 'missing';
        return typeof saved === 'object' ? saved.memory : EMPTY_MEMORY;
      }),
    save: (latest) => queue(() => write(latest)),
    recover: () =>
      queue(async () => {
        if (place === 'held') await readAgain(0);
        if (told) return [];
        told = true;
        return recovered;
      }),
  };
}

const MAX_ADDRESSES = 8;

/** Retient une adresse qui a marché, la plus récente en tête. */
export function withRetainedAddress(memory: LinkMemory, address: RetainedAddress): LinkMemory {
  const others = memory.addresses.filter(
    (entry) => !(entry.host === address.host && entry.port === address.port),
  );
  return { ...memory, addresses: [address, ...others].slice(0, MAX_ADDRESSES) };
}

export function withPairing(memory: LinkMemory, pairing: PairingRecord): LinkMemory {
  const others = memory.pairings.filter((entry) => entry.duo !== pairing.duo);
  return { ...memory, pairings: [pairing, ...others].slice(0, 16) };
}
