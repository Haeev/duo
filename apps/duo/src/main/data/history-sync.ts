// Le même historique sur les deux ordinateurs (ADR 0030, point 6): union par identifiant de séance.
// À chaque connexion, chaque machine demande la liste de l'autre, réclame ce qui lui manque ou
// diffère, et complète ses entrées. Une séance est immuable une fois finie: rien à arbitrer, deux
// inscriptions de la même se complètent (`mergeEntries`).
import type { Journal } from '../journal';
import { historyFingerprint, type HistoryEntry, type LocalHistory } from './local-history';
import {
  ENTRIES_PER_MESSAGE,
  MAX_ENTRIES_PER_GAME,
  REFS_PER_MESSAGE,
  type HistoryMessage,
} from './history-wire';

export interface HistorySyncDeps {
  readonly history: LocalHistory;
  readonly selfId: string;
  readonly games: () => readonly string[];
  readonly send: (message: HistoryMessage) => boolean;
  /**
   * Résout quand les sauvegardes sont comparées: c'est la partie commune qui dit que les séances
   * de Duo 0.4, sans joueurs inscrits, sont bien celles des deux présents.
   */
  readonly ready: () => Promise<void>;
  readonly sharesGame: (gameId: string) => boolean;
  readonly onChange: (gameId: string) => void;
  readonly journal: Journal;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let from = 0; from < items.length; from += size) out.push(items.slice(from, from + size));
  return out;
}

export class HistorySync {
  private peerId: string | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: HistorySyncDeps) {}

  connect(peerId: string): void {
    this.peerId = peerId;
    this.later(peerId, async () => {
      await this.deps.ready();
      if (this.peerId === peerId) this.deps.send({ k: 'h-list' });
    });
  }

  disconnect(): void {
    this.peerId = null;
  }

  /** Une séance vient d'être inscrite ou complétée ici: l'autre complète la sienne tout de suite. */
  announce(entry: HistoryEntry): void {
    const peerId = this.peerId;
    if (peerId !== null && this.shared(entry, peerId))
      this.deps.send({ k: 'h-entries', entries: [entry] });
  }

  receive(message: HistoryMessage): void {
    const peerId = this.peerId;
    if (peerId === null) return;
    this.later(peerId, () => this.handle(message, peerId));
  }

  /** Un travail à la fois, abandonné si l'autre machine est partie entre-temps. */
  private later(peerId: string, task: () => Promise<void>): void {
    this.queue = this.queue
      .then(() => (this.peerId === peerId ? task() : undefined))
      .catch((error: unknown) => {
        this.deps.journal.write('warn', 'history', 'sync-failed', {
          message: error instanceof Error ? error.message : String(error),
        });
      });
  }

  private shared(entry: HistoryEntry, peerId: string): boolean {
    return entry.members === undefined
      ? this.deps.sharesGame(entry.gameId)
      : entry.members.includes(peerId);
  }

  private async own(gameId: string, peerId: string): Promise<HistoryEntry[]> {
    if (!this.deps.games().includes(gameId)) return [];
    return (await this.deps.history.all(gameId))
      .filter((entry) => this.shared(entry, peerId))
      .slice(0, MAX_ENTRIES_PER_GAME);
  }

  private async handle(message: HistoryMessage, peerId: string): Promise<void> {
    switch (message.k) {
      case 'h-list':
        await this.deps.ready();
        for (const game of this.deps.games()) {
          const refs = (await this.own(game, peerId)).map((entry) => ({
            id: entry.matchId,
            h: historyFingerprint(entry),
          }));
          for (const part of chunks(refs, REFS_PER_MESSAGE))
            this.deps.send({ k: 'h-refs', game, refs: part });
        }
        return;
      case 'h-refs': {
        const known = new Map(
          (await this.own(message.game, peerId)).map((entry) => [
            entry.matchId,
            historyFingerprint(entry),
          ]),
        );
        const ids = message.refs.filter((ref) => known.get(ref.id) !== ref.h).map((ref) => ref.id);
        if (ids.length > 0) this.deps.send({ k: 'h-want', game: message.game, ids });
        return;
      }
      case 'h-want': {
        const wanted = new Set(message.ids);
        const entries = (await this.own(message.game, peerId)).filter((entry) =>
          wanted.has(entry.matchId),
        );
        for (const part of chunks(entries, ENTRIES_PER_MESSAGE))
          this.deps.send({ k: 'h-entries', entries: part });
        return;
      }
      case 'h-entries':
        await this.absorb(message.entries, peerId);
        return;
    }
  }

  private async absorb(entries: readonly HistoryEntry[], peerId: string): Promise<void> {
    const games = new Set(entries.map((entry) => entry.gameId));
    for (const gameId of games) {
      if (!this.deps.games().includes(gameId)) continue;
      const seen = entries
        .filter((entry) => entry.gameId === gameId)
        .map((entry): HistoryEntry => ({
          ...entry,
          // L'autre raconte la séance de sa place: ici, c'est la place d'en face.
          role: entry.role === 'host' ? 'guest' : 'host',
          members: [this.deps.selfId, peerId],
        }));
      if ((await this.deps.history.absorb(gameId, seen)) > 0) this.deps.onChange(gameId);
    }
  }
}
