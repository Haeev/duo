import { chmod, copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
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

/** Fichier tenu un instant par un autre programme (antivirus, indexeur de Windows). */
const HELD_CODES = ['EPERM', 'EBUSY', 'EACCES'];
const HELD_TRIES = 20;
const HELD_STEP_MS = 50;

async function unheld<T>(operation: () => Promise<T>): Promise<T> {
  for (let turn = 1; ; turn += 1) {
    try {
      return await operation();
    } catch (error) {
      if (turn >= HELD_TRIES || !HELD_CODES.includes(codeOf(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, HELD_STEP_MS));
    }
  }
}

function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : '';
}

async function readMemory(file: string): Promise<LinkMemory | 'missing' | 'damaged'> {
  try {
    const content = await unheld(() => readFile(file, 'utf8'));
    const parsed = v.safeParse(MemorySchema, JSON.parse(content));
    if (!parsed.success) return 'damaged';
    return { pairings: parsed.output.pairings, addresses: parsed.output.addresses };
  } catch (error) {
    return codeOf(error) === 'ENOENT' ? 'missing' : 'damaged';
  }
}

/**
 * Fichier JSON validé à la lecture; écriture atomique (fichier temporaire puis renommage), version
 * d'avant gardée en `.bak`, droits restreints au compte. Illisible sans copie: la mémoire est vide,
 * et `damaged` le dit, pour que le premier venu ne passe pas pour une première rencontre.
 */
export function createFileStore(filePath: string): LinkStore {
  let chain: Promise<void> = Promise.resolve();
  let damaged = false;
  /** Le fichier en place ne vaut rien: ni copié en secours, ni effacé. */
  let spoilt = false;
  return {
    damaged: () => damaged,
    load: async () => {
      const main = await readMemory(filePath);
      if (typeof main === 'object') return main;
      spoilt = main === 'damaged';
      const backup = await readMemory(`${filePath}.bak`);
      if (typeof backup === 'object') return backup;
      damaged = main === 'damaged' || backup === 'damaged';
      return EMPTY_MEMORY;
    },
    save: (memory) => {
      const write = async (): Promise<void> => {
        await mkdir(path.dirname(filePath), { recursive: true });
        const temporary = `${filePath}.tmp`;
        const content = JSON.stringify(
          { format: 1, pairings: memory.pairings, addresses: memory.addresses },
          null,
          2,
        );
        await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 });
        await chmod(temporary, 0o600);
        const aside = spoilt ? `${filePath}.abime` : `${filePath}.bak`;
        await unheld(() => (spoilt ? rename(filePath, aside) : copyFile(filePath, aside))).catch(
          (error: unknown) => {
            if (codeOf(error) !== 'ENOENT') throw error;
          },
        );
        spoilt = false;
        await unheld(() => rename(temporary, filePath));
      };
      chain = chain.then(write, write);
      return chain;
    },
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
