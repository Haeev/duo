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
import type { HistoryItemView } from '../../shared/state';
import { readJsonSafe, removeFile, writeFileSafe } from './safe-write';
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
  /** Temps joué hors pauses (horloge de l'hôte). */
  durationMs: v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(MAX_DURATION_MS)),
  reason: v.picklist(['stopped', 'disconnect-stop', 'crash', 'end', 'guest-gone']),
  outcome: v.nullable(v.picklist(['success', 'failure', 'draw', 'win-host', 'win-guest'])),
  progress: v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
  stats: v.pipe(v.array(HistoryStatSchema), v.maxLength(HISTORY_LIMITS.stats)),
  /** Machines des deux joueurs; absent: séance inscrite par Duo 0.4. */
  members: v.optional(
    v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(64))), v.maxLength(2)),
  ),
});

export type HistoryEntry = v.InferOutput<typeof HistoryEntrySchema>;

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
  return JSON.stringify([play, gameVersion, endedAt, durationMs, reason, outcome, progress, stats]);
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

function first(...orders: readonly (() => number)[]): number {
  for (const order of orders) {
    const value = order();
    if (value !== 0) return value;
  }
  return 0;
}

const compareText = (a: string, b: string): number => (a === b ? 0 : a < b ? -1 : 1);

/**
 * Deux inscriptions d'une même séance: la fin de la mieux placée, le résumé de la plus complète.
 * Même résultat dans les deux sens, donc les deux machines finissent avec la même. La place, les
 * joueurs et l'identifiant restent ceux de `mine`.
 */
export function mergeEntries(mine: HistoryEntry, theirs: HistoryEntry): HistoryEntry {
  const byEnd = first(
    () => REASON_RANK[mine.reason] - REASON_RANK[theirs.reason],
    () => theirs.durationMs - mine.durationMs,
    () => compareText(mine.endedAt, theirs.endedAt),
    () => compareText(mine.gameVersion, theirs.gameVersion),
  );
  const summary = (entry: HistoryEntry): string =>
    JSON.stringify([entry.outcome, entry.progress, entry.stats]);
  const bySummary = first(
    () => theirs.stats.length - mine.stats.length,
    () => Number(mine.progress === null) - Number(theirs.progress === null),
    () => Number(mine.outcome === null) - Number(theirs.outcome === null),
    () => compareText(summary(mine), summary(theirs)),
  );
  const end = byEnd <= 0 ? mine : theirs;
  const told = bySummary <= 0 ? mine : theirs;
  return {
    ...mine,
    gameVersion: end.gameVersion,
    endedAt: end.endedAt,
    durationMs: end.durationMs,
    reason: end.reason,
    outcome: told.outcome,
    progress: told.progress,
    stats: told.stats,
    ...((mine.members ?? theirs.members) === undefined
      ? {}
      : { members: mine.members ?? theirs.members }),
  };
}

function newestFirst(a: HistoryEntry, b: HistoryEntry): number {
  return compareText(b.endedAt, a.endedAt) || compareText(a.matchId, b.matchId);
}

/** Fichiers lus en même temps au plus. */
const READ_BATCH = 32;

const FILE_PATTERN = /^\d{8}T\d{6}Z-[A-Za-z0-9-]{1,64}\.json$/;

/** `2026-11-11T19:55:04.120Z` donne `20261111T195504Z`. */
function compactTime(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

export class LocalHistory {
  /** Fichier de chaque entrée connue, pour la compléter au même endroit. */
  private readonly files = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dir: string) {}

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
      const key = `${checked.gameId}/${checked.matchId}`;
      const known = this.files.get(key);
      const file =
        known ??
        path.join(
          this.gameDir(checked.gameId),
          `${compactTime(checked.endedAt)}-${checked.matchId}.json`,
        );
      const before = known === undefined ? null : await this.readEntry(known, checked.gameId);
      const merged = before === null ? checked : mergeEntries(checked, before);
      this.files.set(key, file);
      if (before === null || content(before) !== content(merged) || before.members === undefined)
        await writeFileSafe(file, `${JSON.stringify(merged, null, 2)}\n`, { backup: false });
      return merged;
    });
  }

  /** Entrées d'un jeu venues de l'autre machine: complètent les nôtres. Rend le nombre de changées. */
  async absorb(gameId: string, theirs: readonly HistoryEntry[]): Promise<number> {
    const known = new Map((await this.all(gameId)).map((entry) => [entry.matchId, entry]));
    let changed = 0;
    for (const entry of theirs) {
      const mine = known.get(entry.matchId);
      if (mine === undefined && known.size >= HISTORY_LIMITS.entries) continue;
      const merged = mine === undefined ? entry : mergeEntries(mine, entry);
      if (mine !== undefined && content(merged) === content(mine)) continue;
      known.set(entry.matchId, await this.record(merged));
      changed += 1;
    }
    return changed;
  }

  private async readEntry(file: string, gameId: string): Promise<HistoryEntry | null> {
    try {
      const read = await readJsonSafe(file, HistoryEntrySchema);
      return read.status === 'ok' && read.value.gameId === gameId ? read.value : null;
    } catch {
      return null;
    }
  }

  private liveFile(): string {
    return path.join(this.dir, 'historique-local', 'en-cours.json');
  }

  /**
   * Marqueur de la partie en cours (ADR 0009, point 8): ce qu'on inscrirait si Duo s'arrêtait là.
   * `null` l'efface, une fois la vraie fin inscrite.
   */
  async keepLive(entry: HistoryEntry | null): Promise<void> {
    await this.exclusive(async () => {
      if (entry === null) await removeFile(this.liveFile());
      else await writeFileSafe(this.liveFile(), JSON.stringify(entry), { backup: false });
    });
  }

  /** Partie restée ouverte au dernier arrêt (coupure de courant, plantage de Duo): inscrite ici. */
  async recoverLive(): Promise<HistoryEntry | null> {
    const read = await readJsonSafe(this.liveFile(), HistoryEntrySchema);
    if (read.status !== 'ok') return null;
    await this.all(read.value.gameId);
    const entry = await this.record(read.value);
    await this.keepLive(null);
    return entry;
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
          readJsonSafe(path.join(this.gameDir(gameId), name), HistoryEntrySchema).catch(() => null),
        ),
      );
      for (const read of reads)
        if (read?.status === 'ok' && read.value.gameId === gameId) entries.push(read.value);
    }
    return entries;
  }

  /** Toutes les entrées d'un jeu, la plus récente d'abord, une par séance. */
  async all(gameId: string): Promise<HistoryEntry[]> {
    if (!v.is(GameIdSchema, gameId)) return [];
    const names = await readdir(this.gameDir(gameId)).catch(() => [] as string[]);
    const found = new Map<string, HistoryEntry>();
    const files = names.filter((name) => FILE_PATTERN.test(name)).sort();
    for (let from = 0; from < files.length; from += READ_BATCH) {
      const batch = files
        .slice(from, from + READ_BATCH)
        .map((n) => path.join(this.gameDir(gameId), n));
      const entries = await Promise.all(batch.map((file) => this.readEntry(file, gameId)));
      entries.forEach((entry, index) => {
        const file = batch[index];
        if (entry === null || file === undefined) return;
        const same = found.get(entry.matchId);
        found.set(entry.matchId, same === undefined ? entry : mergeEntries(same, entry));
        if (same === undefined) this.files.set(`${gameId}/${entry.matchId}`, file);
      });
    }
    return [...found.values()].sort(newestFirst);
  }
}
