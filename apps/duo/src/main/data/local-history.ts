// Historique du prototype (ADR 0009, point 8, en attendant les duos et la réplication du
// lot L9): une entrée par partie ou séance, écrite sur chacune des deux machines par sa
// propre plateforme d'après la fin décidée par l'hôte (même identifiant, même contenu).
// Un fichier par entrée, nommé par l'heure de fin puis l'identifiant de partie: l'ordre
// des noms est l'ordre chronologique, et la fiche d'un jeu ne lit que ses dernières entrées.
// Les deux machines réunissent leurs entrées par identifiant de séance (`history-sync.ts`).
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { PLAY_CLOCK } from '../config/delais';
import type { HistoryItemView } from '../../shared/state';
import { errorCode, readJsonSafe, removeFile, writeFileSafe } from './safe-write';
import { DateSchema } from './save-head';

/** Limites du pont (ADR 0005): trois statistiques, libellé de 32 caractères, valeur de 16. */
export const HISTORY_LIMITS = {
  stats: 3,
  label: 32,
  value: 16,
  /** Entrées gardées par jeu quand elles viennent de l'autre machine. */
  entries: 5000,
} as const;
/** Une séance d'une semaine n'existe pas: au-delà, l'entrée est fausse. */
const MAX_DURATION_MS = 7 * 24 * 3_600_000;

const GameIdSchema = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
/** Identifiant de partie reçu de la liaison: il entre dans un nom de fichier, d'où ce filtre. */
const MatchIdSchema = v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{1,64}$/));

export const HistoryStatSchema = v.object({
  label: v.pipe(v.string(), v.minLength(1), v.maxLength(HISTORY_LIMITS.label)),
  value: v.pipe(v.string(), v.maxLength(HISTORY_LIMITS.value)),
});

export const HistoryEntrySchema = v.object({
  schema: v.literal(1),
  matchId: MatchIdSchema,
  gameId: GameIdSchema,
  gameVersion: v.pipe(v.string(), v.maxLength(32)),
  play: v.picklist(['match', 'session']),
  /** Place de cette machine pendant la partie. */
  role: v.picklist(['host', 'guest']),
  endedAt: DateSchema,
  /** Temps joué hors pauses (horloge de l'ordinateur qui l'a mesuré). */
  durationMs: v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(MAX_DURATION_MS)),
  reason: v.picklist(['stopped', 'disconnect-stop', 'crash', 'end', 'guest-gone']),
  outcome: v.nullable(v.picklist(['success', 'failure', 'draw', 'win-host', 'win-guest'])),
  progress: v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
  stats: v.pipe(v.array(HistoryStatSchema), v.maxLength(HISTORY_LIMITS.stats)),
  /**
   * Date de l'autre machine, quand les deux horloges ne s'accordaient pas: l'une des deux est fausse,
   * et rien ne dit laquelle sur le moment.
   */
  otherEnd: v.optional(DateSchema),
  /** Durée mesurée sans les veilles ni les coupures; absent: inscrite par Duo 0.4, qui les comptait. */
  measured: v.fallback(v.optional(v.literal(true)), undefined),
  /** Machines des deux joueurs; absent: séance inscrite par Duo 0.4. */
  members: v.optional(
    v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(64))), v.maxLength(2)),
  ),
});

export type HistoryEntry = v.InferOutput<typeof HistoryEntrySchema>;

/**
 * Entrée sur le disque. Duo 0.4.0 met de côté comme abîmé un fichier dont il ne connaît pas la
 * raison: un arrêt pendant une coupure s'y écrit `stopped`, avec un champ qu'il ignore.
 */
const EntryFileSchema = v.pipe(
  v.object({
    ...HistoryEntrySchema.entries,
    cut: v.fallback(v.optional(v.literal(true)), undefined),
    /** Quand cette machine l'a inscrite, à son horloge. */
    seenAt: v.fallback(v.optional(DateSchema), undefined),
  }),
  v.transform(({ cut, seenAt, ...entry }): { entry: HistoryEntry; seenAt: string | null } => ({
    entry:
      cut === true && entry.reason === 'stopped' ? { ...entry, reason: 'disconnect-stop' } : entry,
    seenAt: seenAt ?? null,
  })),
);

const SettledSchema = v.object({ settled: v.fallback(v.boolean(), false) });

function entryToFile(entry: HistoryEntry, seenAt: string | null = null): object {
  return {
    ...entry,
    ...(entry.reason === 'disconnect-stop' ? { reason: 'stopped', cut: true } : {}),
    ...(seenAt === null ? {} : { seenAt }),
  };
}

/** Issue d'une entrée, vue de cette machine. */
export function resultOf(entry: HistoryEntry): HistoryItemView['result'] {
  switch (entry.reason) {
    case 'crash':
    case 'guest-gone':
    case 'disconnect-stop':
      return 'interrupted';
    case 'stopped':
      return entry.play === 'session' ? 'session' : 'interrupted';
    case 'end':
      break;
  }
  switch (entry.outcome) {
    case 'win-host':
    case 'win-guest':
      return (entry.outcome === 'win-host') === (entry.role === 'host') ? 'won' : 'lost';
    case 'draw':
    case 'success':
    case 'failure':
      return entry.outcome;
    case null:
      return 'session';
  }
}

/** Ce qu'une entrée dit de la séance, sans la place ni les identifiants: commun aux deux machines. */
function content(entry: HistoryEntry): string {
  const { endedAt, durationMs, reason, outcome, progress, stats, gameVersion, play } = entry;
  return JSON.stringify([
    play,
    gameVersion,
    endedAt,
    durationMs,
    reason,
    outcome,
    progress,
    stats,
    ...(entry.otherEnd === undefined ? [] : [entry.otherEnd]),
  ]);
}

/** Empreinte courte: deux machines qui ont la même n'ont rien à s'envoyer. */
export function historyFingerprint(entry: HistoryEntry): string {
  return createHash('sha256').update(content(entry)).digest('hex').slice(0, 16);
}

/** La fin la mieux connue d'abord: celle que les joueurs ont voulue, puis la plus précise. */
const REASON_RANK: Readonly<Record<HistoryEntry['reason'], number>> = {
  end: 0,
  stopped: 1,
  'disconnect-stop': 2,
  'guest-gone': 3,
  crash: 4,
};

/** Au-delà, les deux machines n'avaient pas la même heure. */
const CLOCKS_AGREE_MS = 6 * 3_600_000;

function first(...orders: readonly (() => number)[]): number {
  for (const order of orders) {
    const value = order();
    if (value !== 0) return value;
  }
  return 0;
}

const compareText = (a: string, b: string): number => (a === b ? 0 : a < b ? -1 : 1);

/** Statistiques comparables par leurs nombres: 9 jours avant 10. */
function statsKey(entry: HistoryEntry): string {
  return JSON.stringify(entry.stats).replace(/\d+/g, (digits) => digits.padStart(16, '0'));
}

const isSudden = ({ reason }: HistoryEntry): boolean => reason === 'crash';

/**
 * Laquelle des deux inscriptions a la bonne durée (ADR 0030, point 7). Proches, elles se valent: celle
 * de la vraie fin, ou la plus longue de deux arrêts brutaux, dont le marqueur date du dernier battement.
 * Éloignées, l'une a compté une attente ou une veille: la mesurée l'emporte, et de deux mesurées, la
 * plus courte. Mieux vaut ne pas compter une séance que la compter à tort.
 */
function trustedDuration(
  mine: HistoryEntry,
  theirs: HistoryEntry,
  end: HistoryEntry,
): HistoryEntry {
  const measured = [mine, theirs].filter((entry) => entry.measured === true);
  if (measured.length === 0) return end;
  const sudden = [mine, theirs].filter(isSudden).length;
  const apart = Math.abs(mine.durationMs - theirs.durationMs);
  const [short, long] = mine.durationMs <= theirs.durationMs ? [mine, theirs] : [theirs, mine];
  const margin = PLAY_CLOCK.hostMarginMs + (sudden > 0 ? PLAY_CLOCK.beatMs : 0);
  if (apart <= margin) return sudden === 2 ? long : end;
  return measured.length === 1 ? (measured[0] ?? end) : short;
}

/**
 * Deux inscriptions d'une même séance: la fin de la mieux placée, le résumé de la plus complète.
 * Même résultat dans les deux sens, donc les deux machines finissent avec la même. La place, les
 * joueurs et l'identifiant restent ceux de `mine`. `from`: `peer` quand `theirs` vient de l'autre
 * machine; à fin égale, celle de l'hôte l'emporte alors.
 *
 * La durée suit la règle de `trustedDuration`; `measured` dit si celle retenue a été mesurée. Tout le
 * reste se choisit d'après le seul contenu: refondre le résultat avec l'un des deux originaux, comme à
 * chaque connexion, redonne le résultat.
 */
export function mergeEntries(
  mine: HistoryEntry,
  theirs: HistoryEntry,
  from: 'here' | 'peer' = 'here',
): HistoryEntry {
  const byEnd = first(
    () => REASON_RANK[mine.reason] - REASON_RANK[theirs.reason],
    // De la même machine, `theirs` est déjà inscrite: l'autre machine l'a peut-être complétée depuis.
    () => (from === 'here' ? 1 : mine.role === 'host' ? -1 : 1),
  );
  const summary = (entry: HistoryEntry): string =>
    JSON.stringify([entry.outcome, entry.progress, entry.stats]);
  const bySummary = first(
    () => theirs.stats.length - mine.stats.length,
    () => Number(mine.progress === null) - Number(theirs.progress === null),
    () => Number(mine.outcome === null) - Number(theirs.outcome === null),
    // Aussi complets l'un que l'autre: celui d'un arrêt brutal est plus vieux; sinon, le plus avancé.
    () => Number(mine.reason === 'crash') - Number(theirs.reason === 'crash'),
    () => (theirs.progress ?? 0) - (mine.progress ?? 0),
    () => compareText(statsKey(theirs), statsKey(mine)),
    () => compareText(summary(mine), summary(theirs)),
  );
  const end = byEnd <= 0 ? mine : theirs;
  const told = bySummary <= 0 ? mine : theirs;
  const otherEnd = [mine.endedAt, theirs.endedAt, mine.otherEnd, theirs.otherEnd].find(
    (date) =>
      date !== undefined && Math.abs(Date.parse(date) - Date.parse(end.endedAt)) > CLOCKS_AGREE_MS,
  );
  // D'ici, un marqueur d'arrêt brutal n'est qu'un battement plus ancien: la vraie fin, mesurée, sait mieux.
  const settled =
    from === 'here' && mine.reason !== theirs.reason && [mine, theirs].some(isSudden)
      ? [mine, theirs].find((entry) => !isSudden(entry) && entry.measured === true)
      : undefined;
  const timed = settled ?? trustedDuration(mine, theirs, end);
  const merged: HistoryEntry = {
    ...mine,
    ...(timed.measured === true ? { measured: true as const } : {}),
    gameVersion: end.gameVersion,
    endedAt: end.endedAt,
    durationMs: timed.durationMs,
    reason: end.reason,
    outcome: told.outcome,
    progress: told.progress,
    stats: told.stats,
    ...(otherEnd === undefined ? {} : { otherEnd }),
    ...((mine.members ?? theirs.members) === undefined
      ? {}
      : { members: mine.members ?? theirs.members }),
  };
  if (timed.measured !== true) delete merged.measured;
  return merged;
}

function sameEntry(a: HistoryEntry, b: HistoryEntry): boolean {
  return content(a) === content(b) && String(a.members) === String(b.members);
}

/**
 * Rang d'une séance: la plus tardive de ses deux dates qui ne soit pas dans le futur. Une horloge en
 * retard ne la met pas au fond, une horloge en avance ne la laisse pas en tête, et l'ordre est le
 * même sur les deux ordinateurs. Aucune date possible: celle où cette machine l'a inscrite.
 */
function rankOf({ entry, seenAt }: Pick<Known, 'entry' | 'seenAt'>, now: number): string {
  const limit = now + 86_400_000;
  const possible = (date: string | null | undefined): date is string =>
    date !== null && date !== undefined && Date.parse(date) <= limit;
  const dates = [entry.endedAt, entry.otherEnd].filter(possible).sort();
  return dates.at(-1) ?? (possible(seenAt) ? seenAt : '');
}

/** Fichiers lus en même temps au plus. */
const READ_BATCH = 32;

const FILE_PATTERN = /^\d{8}T\d{6}Z-[A-Za-z0-9-]{1,64}\.json$/;

/** `2026-11-11T19:55:04.120Z` donne `20261111T195504Z`. */
function compactTime(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

/** Une séance et le fichier qui la porte. */
interface Known {
  entry: HistoryEntry;
  readonly file: string;
  readonly seenAt: string | null;
}

const PENDING_PREFIX = 'a-inscrire-';

export class LocalHistory {
  /**
   * Séances de chaque jeu, lues du disque une seule fois: Duo est seul à écrire ce dossier, et le
   * relire à chaque retour du lien coûterait de plus en plus cher, en pleine partie.
   */
  private readonly loaded = new Map<string, Map<string, Known>>();
  /** Séances déjà lues d'une lecture incomplète: un seul fichier tenu ne fait pas tout relire. */
  private readonly readFiles = new Map<string, Known>();
  /** Quand cette machine a inscrit chaque séance: le seul repère d'une séance aux dates impossibles. */
  private readonly seenDates = new Map<string, string | null>();
  /** Fichiers tenus à la dernière lecture: la file des écritures ne patiente pas deux fois pour eux. */
  private readonly heldFiles = new Set<string>();
  /** Jeux dont un fichier, tenu par un autre programme, manquait à la dernière lecture. */
  private readonly partial = new Set<string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dir: string) {}

  /** Une lecture de ce jeu vient de manquer des séances (`true`), ou de toutes les retrouver. */
  onPartial: (gameId: string, partial: boolean) => void = () => undefined;
  /** Une séance venue de l'autre machine n'a pas pu s'écrire. */
  onRefused: (gameId: string, error: unknown) => void = () => undefined;

  private gameDir(gameId: string): string {
    return path.join(this.dir, 'historique-local', gameId);
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Écrit une entrée, ou complète celle de la même séance; une entrée hors schéma est refusée. */
  async record(entry: HistoryEntry): Promise<HistoryEntry> {
    const checked = v.parse(HistoryEntrySchema, entry);
    return this.exclusive(async () => {
      const known = (await this.load(checked.gameId)).get(checked.matchId);
      return this.store(
        known === undefined ? checked : mergeEntries(checked, known.entry),
        known ?? null,
      );
    });
  }

  private async store(entry: HistoryEntry, known: Known | null): Promise<HistoryEntry> {
    if (known !== null && JSON.stringify(known.entry) === JSON.stringify(entry)) return entry;
    const file =
      known?.file ??
      path.join(this.gameDir(entry.gameId), `${compactTime(entry.endedAt)}-${entry.matchId}.json`);
    const seenAt = known === null ? new Date().toISOString() : known.seenAt;
    await writeFileSafe(file, `${JSON.stringify(entryToFile(entry, seenAt), null, 2)}\n`, {
      backup: false,
    });
    this.readFiles.delete(file);
    this.seenDates.set(entry.matchId, seenAt);
    (await this.load(entry.gameId)).set(entry.matchId, { entry, file, seenAt });
    return entry;
  }

  /**
   * Entrées d'un jeu venues de l'autre machine, vues d'ici: complètent les nôtres. Rend le nombre
   * de changées. Une séance connue ici sous l'ancien identifiant de cette machine est rattachée à
   * elle: seule la bonne machine connaît son numéro.
   */
  absorb(gameId: string, theirs: readonly HistoryEntry[]): Promise<number> {
    return this.exclusive(async () => {
      const entries = await this.load(gameId);
      // Séances d'ici que cette lecture n'a pas rendues: les écrire seules effacerait ce qu'elles savent.
      const hidden = this.partial.has(gameId)
        ? await readdir(this.gameDir(gameId)).catch((): string[] => [])
        : [];
      let changed = 0;
      let failure: unknown = null;
      for (const entry of theirs) {
        const mine = entries.get(entry.matchId);
        if (mine === undefined && entries.size >= HISTORY_LIMITS.entries) continue;
        // Libérée, elle sera proposée, et comparée, d'elle-même.
        if (mine === undefined && hidden.some((name) => name.endsWith(`-${entry.matchId}.json`))) {
          this.onRefused(gameId, new Error('séance tenue ici'));
          continue;
        }
        const merged =
          mine === undefined
            ? entry
            : { ...mergeEntries(mine.entry, entry, 'peer'), members: entry.members };
        if (mine !== undefined && sameEntry(mine.entry, merged)) continue;
        try {
          await this.store(v.parse(HistoryEntrySchema, merged), mine ?? null);
          changed += 1;
        } catch (error) {
          // Un fichier tenu n'arrête pas les autres; la connexion suivante redemandera celle-ci.
          failure ??= error;
          this.onRefused(gameId, error);
        }
      }
      if (changed === 0 && failure !== null)
        throw failure instanceof Error ? failure : new Error('séance non écrite');
      return changed;
    });
  }

  /** Donne des joueurs à des séances: celles de `ids`, ou celles de Duo 0.4, qui n'en disent pas. */
  assign(
    gameId: string,
    members: readonly string[],
    ids: ReadonlySet<string> | 'unknown',
  ): Promise<number> {
    return this.exclusive(async () => {
      const chosen = [...(await this.load(gameId)).values()].filter(({ entry }) =>
        ids === 'unknown' ? entry.members === undefined : ids.has(entry.matchId),
      );
      for (const known of chosen)
        await this.store({ ...known.entry, members: [...members] }, known);
      return chosen.length;
    });
  }

  private async load(gameId: string): Promise<Map<string, Known>> {
    const ready = this.loaded.get(gameId);
    if (ready !== undefined) return ready;
    const found = new Map<string, Known>();
    let names: string[] = [];
    let whole = true;
    try {
      names = await readdir(this.gameDir(gameId));
    } catch (error) {
      whole = errorCode(error) === 'ENOENT';
    }
    const files = names.filter((name) => FILE_PATTERN.test(name)).sort();
    for (let from = 0; from < files.length; from += READ_BATCH) {
      const batch = files.slice(from, from + READ_BATCH);
      const reads = await Promise.all(
        batch.map(async (name) => {
          const file = path.join(this.gameDir(gameId), name);
          const known = this.readFiles.get(file);
          if (known !== undefined) return { ...known };
          try {
            const patienceMs = this.heldFiles.has(file) ? 0 : undefined;
            const read = await readJsonSafe(
              file,
              EntryFileSchema,
              new Date(),
              undefined,
              patienceMs,
            );
            this.heldFiles.delete(file);
            // Listé à l'instant, et déjà plus là: un antivirus le déplace, la prochaine lecture dira.
            if (read.status === 'missing') whole = false;
            if (read.status !== 'ok') return null;
            this.readFiles.set(file, { ...read.value, file });
            return { ...read.value, file };
          } catch {
            // Fichier tenu par un autre programme: la prochaine lecture recommencera.
            this.heldFiles.add(file);
            whole = false;
            return null;
          }
        }),
      );
      for (const read of reads) {
        if (read?.entry.gameId !== gameId) continue;
        this.seenDates.set(read.entry.matchId, read.seenAt);
        const same = found.get(read.entry.matchId);
        if (same === undefined) found.set(read.entry.matchId, read);
        else same.entry = mergeEntries(same.entry, read.entry);
      }
    }
    if (whole) {
      this.loaded.set(gameId, found);
      for (const file of [...this.readFiles.keys()])
        if (path.dirname(file) === this.gameDir(gameId)) this.readFiles.delete(file);
      if (this.partial.delete(gameId)) this.onPartial(gameId, false);
    } else {
      this.partial.add(gameId);
      this.onPartial(gameId, true);
    }
    return found;
  }

  private pendingFile(matchId: string): string {
    return path.join(this.dir, 'historique-local', `${PENDING_PREFIX}${matchId}.json`);
  }

  /** Vraie fin que son fichier refuse: gardée à part, une par partie, jusqu'à son inscription. */
  async keepPending(entry: HistoryEntry): Promise<void> {
    // Hors schéma, elle ne se relirait jamais.
    const checked = v.parse(HistoryEntrySchema, entry);
    await writeFileSafe(this.pendingFile(checked.matchId), JSON.stringify(entryToFile(checked)), {
      backup: false,
    });
  }

  async dropPending(matchId: string): Promise<void> {
    await removeFile(this.pendingFile(matchId));
  }

  /** Au lancement: les fins restées à part s'inscrivent; refusées encore, elles attendent le suivant. */
  async recoverPending(): Promise<void> {
    const root = path.join(this.dir, 'historique-local');
    for (const name of await readdir(root).catch((): string[] => [])) {
      if (!name.startsWith(PENDING_PREFIX) || !name.endsWith('.json')) continue;
      const file = path.join(root, name);
      const read = await readJsonSafe(file, EntryFileSchema).catch(() => null);
      if (read?.status !== 'ok') continue;
      await this.record(read.value.entry).then(
        () => removeFile(file),
        () => undefined,
      );
    }
  }

  /** Le marqueur laissé par le dernier lancement a été lu, ou n'existe pas. */
  private liveRead = false;

  private liveFile(): string {
    return path.join(this.dir, 'historique-local', 'en-cours.json');
  }

  /**
   * Marqueur de la partie en cours (ADR 0009, point 8): ce qu'on inscrirait si Duo s'arrêtait là.
   * `null` l'efface, une fois la vraie fin inscrite.
   */
  async keepLive(entry: HistoryEntry | null, settled = false): Promise<void> {
    // Celle d'avant la coupure n'a pas encore pu se lire: elle s'inscrit d'abord, jamais recouverte.
    // Même pour l'effacer: ce serait la perdre sans l'avoir inscrite.
    // Hors schéma, il ne se relirait pas: celui d'avant vaut mieux.
    if (entry !== null) v.parse(HistoryEntrySchema, entry);
    if (!this.liveRead) await this.recoverLive();
    await this.writeLive(entry, settled);
  }

  private async writeLive(entry: HistoryEntry | null, settled: boolean): Promise<void> {
    await this.exclusive(async () => {
      if (entry === null) await removeFile(this.liveFile());
      else
        await writeFileSafe(this.liveFile(), JSON.stringify({ ...entryToFile(entry), settled }), {
          backup: false,
        });
    });
  }

  /** Partie restée ouverte au dernier arrêt (coupure de courant, plantage de Duo): inscrite ici. `settled`: en pause, et déjà enregistrée. */
  async recoverLive(
    patienceMs?: number,
  ): Promise<{ entry: HistoryEntry; settled: boolean } | null> {
    // Coupure en pleine écriture: ce reste n'a jamais remplacé le vrai fichier, il ne vaut rien.
    await removeFile(`${this.liveFile()}.tmp`).catch(() => undefined);
    const read = await readJsonSafe(
      this.liveFile(),
      EntryFileSchema,
      new Date(),
      undefined,
      patienceMs,
    );
    if (read.status !== 'ok') {
      this.liveRead = true;
      return null;
    }
    const settled = await readJsonSafe(this.liveFile(), SettledSchema);
    const entry = await this.record(read.value.entry);
    await this.writeLive(null, false);
    this.liveRead = true;
    return { entry, settled: settled.status === 'ok' && settled.value.settled };
  }

  /** Les `limit` dernières entrées d'un jeu, la plus récente d'abord; un fichier abîmé est passé. */
  async recent(gameId: string, limit: number): Promise<HistoryEntry[]> {
    if (!v.is(GameIdSchema, gameId) || limit <= 0) return [];
    let names: string[];
    try {
      names = await readdir(this.gameDir(gameId));
    } catch {
      return [];
    }
    const files = names
      .filter((name) => FILE_PATTERN.test(name))
      .sort()
      .reverse();
    const entries: HistoryEntry[] = [];
    // Un seul fichier illisible ne cache pas les autres: on lit jusqu'à en avoir assez de bons.
    for (let from = 0; from < files.length && entries.length < limit;) {
      const batch = files.slice(from, from + Math.min(READ_BATCH, limit - entries.length));
      from += batch.length;
      const reads = await Promise.all(
        batch.map((name) =>
          readJsonSafe(path.join(this.gameDir(gameId), name), EntryFileSchema).catch(() => null),
        ),
      );
      for (const read of reads)
        if (read?.status === 'ok' && read.value.entry.gameId === gameId)
          entries.push(read.value.entry);
    }
    return entries;
  }

  /** Dans l'ordre de `all`, pour des séances réunies hors du disque. */
  order(entries: readonly HistoryEntry[], now = Date.now()): HistoryEntry[] {
    return entries
      .map((entry) => {
        const seenAt = this.seenDates.get(entry.matchId) ?? null;
        return { entry, rank: rankOf({ entry, seenAt }, now) };
      })
      .sort((a, b) => compareText(b.rank, a.rank) || compareText(a.entry.matchId, b.entry.matchId))
      .map(({ entry }) => entry);
  }

  /** Une séance de ce jeu n'a pas pu se lire: `all` ne la rend pas encore. */
  isPartial(gameId: string): boolean {
    return this.partial.has(gameId);
  }

  /** Toutes les entrées d'un jeu, la plus récente d'abord, une par séance. */
  async all(gameId: string): Promise<HistoryEntry[]> {
    if (!v.is(GameIdSchema, gameId)) return [];
    const entries = await this.exclusive(() => this.load(gameId));
    const now = Date.now();
    return [...entries.values()]
      .map((known) => ({ known, rank: rankOf(known, now) }))
      .sort(
        (a, b) =>
          compareText(b.rank, a.rank) || compareText(a.known.entry.matchId, b.known.entry.matchId),
      )
      .map(({ known }) => known.entry);
  }
}
