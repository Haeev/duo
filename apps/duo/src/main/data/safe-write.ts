// Écriture sûre (ADR 0009, point 4): fichier temporaire, fsync, copie de
// secours `.bak`, renommage atomique. Une file par fichier: jamais deux
// écritures concurrentes du même fichier. Reprises courtes sur les erreurs
// passagères de Windows (antivirus, indexeur).
import fs, { constants, createReadStream } from 'node:fs';
import { copyFile, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';

const TRANSIENT_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
/** Erreurs que l'attente ne lève pas; toute autre peut n'être que passagère (disque réseau, réveil). */
const LASTING_CODES = new Set([
  'ENOENT',
  'ENOTDIR',
  'EISDIR',
  'EEXIST',
  'ENAMETOOLONG',
  'EINVAL',
  'ENOSPC',
  'EDQUOT',
  'EROFS',
  'ESTALL',
]);
const RETRY_WINDOW_MS = 1000;
const RETRY_STEP_MS = 50;
/** Patience devant un antivirus, qui examine justement ce qui vient d'être écrit. */
export const HELD_PATIENCE_MS = 5000;

const queues = new Map<string, Promise<unknown>>();

export function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

/** Rien à cet endroit: toute autre erreur laisse croire que le fichier est là. */
export function isAbsent(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR';
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetries<T>(
  operation: () => Promise<T>,
  patienceMs = RETRY_WINDOW_MS,
): Promise<T> {
  // Horloge du processus: celle du système peut être remise à l'heure pendant l'attente.
  const deadline = performance.now() + patienceMs;
  for (;;) {
    try {
      return await operation();
    } catch (error) {
      const code = errorCode(error);
      if (code === undefined || LASTING_CODES.has(code) || performance.now() >= deadline) {
        throw error;
      }
      await delay(RETRY_STEP_MS);
    }
  }
}

/** Opérations sur le disque qui n'ont pas encore répondu, par nom. */
const pending = new Map<string, Promise<unknown>>();

/**
 * Une seule opération `name` en suspens à la fois: qui la redemande attend la même réponse. Une
 * lecture muette garde un fil d'entrées et sorties de Node (quatre en tout): répétée, elle les
 * prendrait tous, et plus rien ne s'écrirait.
 */
export function single<T>(name: string, operation: () => Promise<T>): Promise<T> {
  const known = pending.get(name) as Promise<T> | undefined;
  if (known !== undefined) return known;
  const work = operation();
  pending.set(name, work);
  const done = (): void => {
    if (pending.get(name) === work) pending.delete(name);
  };
  work.then(done, done);
  return work;
}

/** Fichiers de `dir` remplacés: ce qui attendait les anciens ne vaut plus pour les neufs. */
export function forgetPending(dir: string): void {
  for (const name of [...pending.keys()])
    if (name.endsWith(dir) || name.includes(`${dir}${path.sep}`)) pending.delete(name);
}

export function readText(file: string): Promise<string> {
  return single(`texte ${file}`, () => readFile(file, 'utf8'));
}

/**
 * Comme `withRetries`, et le disque qui ne répond pas du tout compte aussi dans l'attente. `name`: une
 * seule opération de ce nom à la fois.
 */
export function patiently<T>(
  name: string,
  operation: () => Promise<T>,
  patienceMs: number,
): Promise<T> {
  return within(
    withRetries(() => single(name, operation), patienceMs),
    patienceMs + RETRY_WINDOW_MS,
  );
}

/** Attente commune à plusieurs lectures: rend ce qu'il en reste. */
export function sharedPatience(ms: number): () => number {
  const deadline = performance.now() + ms;
  return () => Math.max(0, deadline - performance.now());
}

function enqueue<T>(file: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(file) ?? Promise.resolve();
  const next = previous.then(task, task);
  const settled = next.catch(() => undefined);
  queues.set(file, settled);
  void settled.then(() => {
    if (queues.get(file) === settled) queues.delete(file);
  });
  return next;
}

export interface SafeWriteOptions {
  /** Copier la version actuelle en `.bak` avant de la remplacer (petits fichiers mutables). */
  readonly backup: boolean;
}

/** Cause d'un échec d'écriture, telle qu'on peut la dire au joueur (M-22). */
/** `stuck`: le système n'a jamais répondu, ni réussite ni erreur. */
export type WriteFailure = 'disk-full' | 'locked' | 'stuck' | 'other';

const NO_ANSWER = 'ESTALL';

/**
 * Rend `work`, ou échoue s'il n'a pas répondu au bout de `ms`. Le travail, lui, continue: rien ne
 * permet d'arrêter une opération du système, et ce qui la suit doit rester derrière elle.
 */
export function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      abandon(work);
      reject(noAnswer());
    }, ms);
    work.then(resolve, reject).finally(() => {
      clearTimeout(timer);
    });
  });
}

/** Travaux suivis ou abandonnés, qui n'ont pas encore répondu. */
const abandoned = new Set<Promise<unknown>>();

export function abandon(work: Promise<unknown>): void {
  abandoned.add(work);
  const done = (): void => {
    abandoned.delete(work);
  };
  work.then(done, done);
}

/** Suit `work` jusqu'à sa réponse: s'il manque encore à la sortie, il retiendrait le processus. */
export function watch<T>(work: Promise<T>): Promise<T> {
  abandon(work);
  return work;
}

/**
 * Relit `file` en entier. Une lecture muette ne finit pas d'elle-même: sans un octet pendant `stallMs`,
 * le disque ne répond pas. Lente, elle a tout son temps.
 */
export async function readWhole(
  file: string,
  stallMs: number,
  take: (chunk: Buffer) => void,
): Promise<void> {
  const stream = createReadStream(file);
  const stuck = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    stuck.reject(noAnswer());
    stream.destroy();
  }, stallMs);
  const read = async (): Promise<void> => {
    for await (const chunk of stream) {
      timer.refresh();
      take(chunk as Buffer);
    }
  };
  try {
    await Promise.race([stuck.promise, watch(read())]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lectures en flux d'un fichier servi à une page. Chaque appel au système est suivi, et non le flux
 * entier: une musique en pause garde le sien ouvert sans rien retenir.
 */
export const watchedReads = {
  open: (
    file: string,
    flags: string | undefined,
    mode: number | undefined,
    callback: (error: NodeJS.ErrnoException | null, fd: number) => void,
  ): void => {
    const done = started();
    fs.open(file, flags ?? 'r', mode, (error, fd) => {
      done();
      callback(error, fd);
    });
  },
  read: (
    fd: number,
    buffer: NodeJS.ArrayBufferView,
    offset: number,
    length: number,
    position: number | null,
    callback: (error: NodeJS.ErrnoException | null, read: number, into: unknown) => void,
  ): void => {
    const done = started();
    fs.read(fd, buffer, offset, length, position, (error, read, into) => {
      done();
      callback(error, read, into);
    });
  },
  close: (fd: number, callback: (error?: NodeJS.ErrnoException | null) => void): void => {
    fs.close(fd, callback);
  },
};

function started(): () => void {
  let done: () => void = () => undefined;
  void watch(
    new Promise<void>((resolve) => {
      done = resolve;
    }),
  );
  return () => {
    done();
  };
}

/** Le système retient peut-être encore le processus: une sortie ordinaire ne finirait pas. */
export function hasAbandonedWork(): boolean {
  // Une lecture encore ouverte à la sortie n'intéresse plus personne, si récente soit-elle.
  return abandoned.size > 0 || pending.size > 0;
}

export function noAnswer(): Error {
  return Object.assign(new Error('le disque ne répond pas'), { code: NO_ANSWER });
}

export function writeFailureOf(error: unknown): WriteFailure {
  const code = errorCode(error);
  if (code === 'ENOSPC' || code === 'EDQUOT') return 'disk-full';
  if (code === NO_ANSWER) return 'stuck';
  if (code === 'EROFS' || (code !== undefined && TRANSIENT_CODES.has(code))) return 'locked';
  return 'other';
}

/** Efface `file` à son tour: lent, il n'emporte pas ce qui s'écrit après lui. */
export function removeFileSafe(file: string): Promise<void> {
  return enqueue(file, () => withRetries(() => rm(file, { force: true })));
}

/** Écrit `data` dans `file` sans jamais laisser un fichier à moitié écrit. */
export function writeFileSafe(
  file: string,
  data: string | Uint8Array,
  options: SafeWriteOptions,
): Promise<void> {
  return enqueue(file, async () => {
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    try {
      const handle = await withRetries(() => open(temporary, 'w'));
      try {
        await handle.writeFile(data);
        await handle.sync();
      } finally {
        await handle.close();
      }
    } catch (error) {
      // Disque plein: le début d'écriture ne doit pas garder la place qui manque.
      await rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
    if (options.backup) {
      try {
        await withRetries(() => copyFile(file, `${file}.bak`, constants.COPYFILE_FICLONE));
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') throw error;
      }
    }
    await withRetries(() => rename(temporary, file));
  });
}

export function writeJsonSafe(file: string, value: unknown): Promise<void> {
  return writeFileSafe(file, `${JSON.stringify(value, null, 2)}\n`, { backup: true });
}

/**
 * Petit fichier que Duo n'écrit presque jamais (identifiant, pseudo): sa copie de secours naît avec lui,
 * forcée sur le disque et relue, au lieu d'attendre une seconde écriture.
 */
export async function writeJsonTwice(file: string, value: unknown): Promise<void> {
  await writeJsonSafe(file, value);
  await ensureCopy(file);
}

/** Refait `.bak` s'il manque ou diffère de `file`. */
export async function ensureCopy(file: string): Promise<void> {
  const copy = `${file}.bak`;
  const text = await withRetries(() => readText(file));
  const same = async (): Promise<boolean> =>
    (await withRetries(() => readText(copy)).catch(() => null)) === text;
  if (await same()) return;
  await writeFileSafe(copy, text, { backup: false });
  if (!(await same())) throw new Error('copie de secours différente de son original');
}

export type JsonRead<T> =
  | { readonly status: 'ok'; readonly value: T; readonly from: 'file' | 'backup' }
  | { readonly status: 'missing' }
  | { readonly status: 'invalid'; readonly quarantined: string | null };

async function tryRead<T>(
  file: string,
  schema: v.GenericSchema<unknown, T>,
  patienceMs?: number,
): Promise<{ kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'invalid' }> {
  let text: string;
  try {
    text = await withRetries(() => readText(file), patienceMs);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { kind: 'missing' };
    throw error;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'invalid' };
  }
  const parsed = v.safeParse(schema, raw);
  return parsed.success ? { kind: 'ok', value: parsed.output } : { kind: 'invalid' };
}

/**
 * Lit un fichier JSON validé par son schéma (ADR 0009, point 5). Fichier
 * abîmé: on essaie `.bak`; le fichier abîmé est gardé à part, jamais effacé.
 */
export async function readJsonSafe<T>(
  file: string,
  schema: v.GenericSchema<unknown, T>,
  now: Date = new Date(),
  /** Retouche la copie `.bak` reprise, dans la même écriture que la réparation. */
  onRepair: (value: T) => T = (value) => value,
  /** Patience devant un fichier tenu par un autre programme. */
  patienceMs?: number,
): Promise<JsonRead<T>> {
  const main = await tryRead(file, schema, patienceMs);
  if (main.kind === 'ok') return { status: 'ok', value: main.value, from: 'file' };
  const backup = await tryRead(`${file}.bak`, schema, patienceMs);
  let quarantined: string | null = null;
  if (main.kind === 'invalid') {
    quarantined = `${file}.abime-${now.toISOString().replace(/[:.]/g, '-')}`;
    await withRetries(() => rename(file, quarantined ?? file), patienceMs);
  }
  if (backup.kind === 'ok') {
    const value = onRepair(backup.value);
    await writeJsonSafe(file, value);
    return { status: 'ok', value, from: 'backup' };
  }
  if (main.kind === 'missing' && backup.kind === 'missing') return { status: 'missing' };
  return { status: 'invalid', quarantined };
}

/** Supprime un fichier s'il existe (tests et ménage). */
export async function removeFile(file: string): Promise<void> {
  await withRetries(() => rm(file, { force: true }));
}
