import { copyFile, lstat, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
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
  /** Tenu, ou muet, depuis le lancement: ce que l'on sait des autres ordinateurs manque peut-être. */
  held?(): boolean;
  /** Libéré depuis, et abîmé: à refaire. */
  spoilt?(): boolean;
  /** Illisible deux lancements de suite, le fichier a été gardé à part et refait: dit une seule fois. */
  remade?(): boolean;
  /** Contenu d'un fichier tenu au lancement, relu depuis; rendu une seule fois. */
  recover?(): Promise<LinkMemory>;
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

async function exists(file: string): Promise<boolean> {
  return lstat(file).then(
    () => true,
    () => false,
  );
}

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

/**
 * `memory`, et ce que `found` a de plus, sauf la clé d'un partenaire relié depuis. Une clé de `loaded`
 * vient de la copie de secours, peut-être en retard: elle n'écarte rien, et la preuve départagera.
 */
export function withRecovered(
  memory: LinkMemory,
  found: LinkMemory,
  loaded: ReadonlySet<string>,
): LinkMemory {
  const { pairings, addresses } = memory;
  const linked = new Set(
    pairings
      .filter((entry) => entry.pending !== true && !loaded.has(entry.key))
      .map((entry) => entry.partner),
  );
  const keys = new Set(keysOf(pairings));
  const known = new Set(addresses.map(({ host, port }) => `${host}:${String(port)}`));
  return {
    pairings: [
      ...pairings,
      ...found.pairings.filter((entry) => !linked.has(entry.partner) && !keys.has(entry.key)),
    ].slice(0, 16),
    addresses: [
      ...addresses,
      ...found.addresses.filter(({ host, port }) => !known.has(`${host}:${String(port)}`)),
    ].slice(0, MAX_ADDRESSES),
  };
}

/** Au-delà de la patience, un disque qui ne répond pas du tout vaut un fichier tenu. */
const NO_ANSWER_MS = 1000;

function answered<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('le disque ne répond pas'));
    }, ms);
    work.then(resolve, reject).finally(() => {
      clearTimeout(timer);
    });
  });
}

/** Dernière lecture avant de tenir le fichier pour perdu. */
const LAST_READ_MS = 500;

/** Copies gardées à part, clés comprises: les plus récentes. */
const MAX_ASIDE = 3;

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
    text = await answered(
      unheld(() => read(file), patienceMs),
      // Simple relecture: une réponse lente se retrouve à la suivante.
      patienceMs === 0 ? NO_ANSWER_MS / 10 : patienceMs + NO_ANSWER_MS,
    );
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
  const { heldMs = HELD_MS } = options;
  /** Lectures sans réponse: une seule par fichier, sinon elles prendraient tous les fils du disque. */
  const reading = new Map<string, Promise<string>>();
  /** Lectures que plus personne n'attendait quand elles ont répondu: la relecture suivante les prend. */
  const given = new Set<string>();
  const answers = new Map<string, string>();
  const read: ReadText = (file) => {
    const late = answers.get(file);
    if (late !== undefined) {
      answers.delete(file);
      return Promise.resolve(late);
    }
    const known = reading.get(file);
    if (known !== undefined) return known;
    const work = (options.read ?? readText)(file);
    reading.set(file, work);
    work.then(
      (text) => {
        reading.delete(file);
        if (given.delete(file)) answers.set(file, text);
      },
      () => {
        reading.delete(file);
        given.delete(file);
      },
    );
    return work;
  };
  const readFrom = async (file: string, patienceMs: number): ReturnType<typeof readMemory> => {
    const found = await readMemory(file, read, patienceMs);
    if (found === 'held' && reading.has(file)) given.add(file);
    return found;
  };
  const backup = `${filePath}.bak`;
  /** Présent: le lancement d'avant n'a jamais pu lire le fichier, de toute la soirée. */
  const unreadMark = `${filePath}.illisible`;
  let chain: Promise<unknown> = Promise.resolve();
  let damaged = false;
  /** `spoilt`: ne vaut rien, à garder à part. `held`: pas encore lu, donc jamais écrasé. */
  let place: 'sound' | 'spoilt' | 'held' = 'sound';
  /** Illisible pour la deuxième fois de suite. */
  let givenUp = false;
  /** Tenu, puis enfin lu: il ne vaut rien. */
  let heldThenSpoilt = false;
  let asideDone = false;
  let onDisk: Found | null = null;
  let copy: 'unread' | 'held' | 'sound' | 'none' = 'unread';
  let copyKeys: readonly string[] = [];
  /** Le fichier ne vaut rien et la copie est tenue: elle seule a peut-être la clé. */
  let copyNeeded = false;
  /** Clés du lancement venues de la copie. */
  let loaded: ReadonlySet<string> = new Set();
  /** Relu après coup: ce qui était tenu au lancement. */
  let recovered: LinkMemory = EMPTY_MEMORY;
  let told = true;
  let remade = false;
  let next: LinkMemory = EMPTY_MEMORY;
  let waiting: Promise<void> | null = null;

  const queue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = chain.then(task, task);
    chain = next.catch(() => undefined);
    return next;
  };

  const found = (memory: LinkMemory): void => {
    recovered = memory;
    told = memory.pairings.length === 0 && memory.addresses.length === 0;
  };

  const readAgain = async (patienceMs: number): Promise<void> => {
    const main = await readFrom(filePath, patienceMs);
    if (main === 'held') return;
    // Mis de côté tout à l'heure, sans que le neuf ait pu s'écrire: il reste à refaire, et à dire.
    const gone = main === 'damaged' || (main === 'missing' && asideDone);
    place = gone ? 'spoilt' : 'sound';
    heldThenSpoilt = gone;
    givenUp = false;
    await rm(unreadMark, { force: true }).catch(() => undefined);
    if (typeof main !== 'object') return;
    onDisk = main;
    copyNeeded = false;
    found(main.memory);
  };

  const readCopy = async (patienceMs: number): Promise<LinkMemory | null> => {
    const saved = await readFrom(backup, patienceMs);
    if (typeof saved === 'object') {
      copy = 'sound';
      copyKeys = keysOf(saved.memory.pairings);
      return saved.memory;
    }
    copy = saved === 'held' ? 'held' : 'none';
    return null;
  };

  const readCopyAgain = async (patienceMs: number): Promise<void> => {
    const saved = await readCopy(patienceMs);
    if (copyNeeded && saved !== null) found(saved);
    if (copy !== 'held') copyNeeded = false;
  };

  const writeCopy = async (text: string, keys: readonly string[]): Promise<unknown> => {
    if (copyNeeded) return new Error('copie de secours tenue, pas encore relue');
    try {
      await writeDurable(backup, text, BACKUP_HELD_MS);
      copy = 'sound';
      copyKeys = keys;
      return null;
    } catch (error) {
      return error;
    }
  };

  /** Gardé à part, même illisible (on le déplace alors); trois copies au plus. */
  const setAside = async (): Promise<void> => {
    const names = Array.from({ length: MAX_ASIDE }, (_, rank) =>
      rank === 0 ? `${filePath}.abime` : `${filePath}.abime-${String(rank + 1)}`,
    );
    const taken = await Promise.all(names.map(exists));
    let free = taken.indexOf(false);
    if (free < 0) {
      // Pleines: la plus ancienne s'en va, les autres avancent d'un rang.
      await rm(names[0] ?? '', { recursive: true, force: true });
      for (let rank = 1; rank < names.length; rank += 1)
        await rename(names[rank] ?? '', names[rank - 1] ?? '');
      free = names.length - 1;
    }
    const aside = names[free] ?? `${filePath}.abime`;
    try {
      // Muet, il ne se copierait pas davantage: il se déplace.
      if (reading.has(filePath)) throw new Error('le disque ne répond pas');
      await copyFile(filePath, aside);
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return;
      await rm(aside, { force: true }).catch(() => undefined);
      await unheld(() => rename(filePath, aside), heldMs);
    }
  };

  const write = async (latest: LinkMemory): Promise<void> => {
    // Libéré depuis, il n'est pas perdu: une dernière lecture avant de le mettre de côté.
    if (place === 'held') await readAgain(givenUp ? LAST_READ_MS : heldMs);
    // Tenu pour perdu, sans l'oublier: s'il ne se laisse pas mettre de côté, il se relira.
    const forsaken = place === 'held' && givenUp;
    if (place === 'held' && !forsaken) throw new Error('reseau.json tenu par un autre programme');
    if (copy === 'unread' || copy === 'held') await readCopyAgain(BACKUP_HELD_MS);
    const memory = withRecovered(latest, recovered, loaded);
    // Rendu à la liaison, qui l'a repris: sa mémoire seule fait foi, retraits compris.
    if (told && recovered.pairings.some(({ key }) => keysOf(latest.pairings).includes(key)))
      recovered = EMPTY_MEMORY;
    if (memory.pairings.some((entry) => entry.pending !== true)) damaged = false;
    const text = JSON.stringify(
      { format: 1, ...memory, ...(damaged ? { lost: true } : {}) },
      null,
      2,
    );
    const keys = keysOf(memory.pairings);
    // Une clé retirée (refusée, ou remplacée) ne doit pas revenir par la copie de secours.
    const current = (some: readonly string[]): boolean => some.every((key) => keys.includes(key));
    let failure: unknown = null;
    if (text === onDisk?.text) {
      if (copy !== 'sound' || !current(copyKeys)) failure = await writeCopy(text, keys);
    } else {
      await mkdir(path.dirname(filePath), { recursive: true });
      // Copié et non déplacé: si l'écriture échoue, le lancement suivant le trouve encore abîmé.
      // Une fois par lancement: une écriture qui échoue ensuite ne chasse pas les copies d'autres soirs.
      if ((place === 'spoilt' || forsaken) && !asideDone) {
        await setAside();
        asideDone = true;
      }
      const before = onDisk !== null && current(keysOf(onDisk.memory.pairings)) ? onDisk : null;
      // La copie ne vaut que comme secours: tenue, elle n'empêche pas d'écrire la vraie clé.
      if (before !== null) failure = await writeCopy(before.text, keysOf(before.memory.pairings));
      await writeDurable(filePath, text, heldMs);
      answers.delete(filePath);
      place = 'sound';
      if (givenUp || heldThenSpoilt) {
        givenUp = false;
        heldThenSpoilt = false;
        remade = true;
        await rm(unreadMark, { force: true }).catch(() => undefined);
      }
      const retired = (onDisk !== null && before === null) || !current(copyKeys);
      onDisk = { text, memory, lost: damaged };
      if (retired) failure = await writeCopy(text, keys);
    }
    if (failure === null && copyNeeded) failure = new Error('copie de secours pas encore relue');
    if (failure !== null)
      throw failure instanceof Error ? failure : new Error('copie de secours non écrite');
  };

  return {
    damaged: () => damaged,
    load: () =>
      queue(async () => {
        const main = await readFrom(filePath, heldMs);
        if (typeof main === 'object') {
          onDisk = main;
          damaged = main.lost;
          await rm(unreadMark, { force: true }).catch(() => undefined);
          return main.memory;
        }
        if (main !== 'missing') place = main === 'held' ? 'held' : 'spoilt';
        if (main === 'held') {
          // Une fois, il est peut-être seulement tenu. Deux lancements de suite, il ne se lira plus.
          givenUp = await exists(unreadMark);
          if (!givenUp) await writeFile(unreadMark, '').catch(() => undefined);
        }
        const saved = await readCopy(heldMs);
        copyNeeded = saved === null && copy === 'held';
        loaded = new Set(keysOf(saved?.pairings ?? []));
        // La copie date d'une écriture plus tôt: sa clé peut manquer, ou être encore provisoire.
        damaged = main !== 'missing' || copy !== 'none';
        return saved ?? EMPTY_MEMORY;
      }),
    // Une écriture pas encore commencée prend la dernière mémoire: un disque lent n'empile rien.
    held: () => place === 'held',
    spoilt: () => heldThenSpoilt,
    remade: () => {
      const once = remade;
      remade = false;
      return once;
    },
    save: (latest) => {
      next = latest;
      waiting ??= queue(() => {
        waiting = null;
        return write(next);
      });
      return waiting;
    },
    recover: () =>
      queue(async () => {
        if (place === 'held') await readAgain(0);
        if (copyNeeded) await readCopyAgain(0);
        if (told) return EMPTY_MEMORY;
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
