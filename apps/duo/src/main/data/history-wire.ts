// Messages qui réunissent les historiques des deux machines (ADR 0030, point 6). Comme ceux des
// sauvegardes, ils voyagent par le type `save` de la liaison, qu'un Duo plus ancien ignore.
import * as v from 'valibot';
import { HISTORY_LIMITS, HistoryEntrySchema, type HistoryEntry } from './local-history';

/** Références par message (environ 60 Kio) et entrées par message: sous la trame de 128 Kio. */
export const REFS_PER_MESSAGE = 400;
export const ENTRIES_PER_MESSAGE = 40;

const Game = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
const Id = v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{1,64}$/));

/** Une horloge en avance d'un jour passe; au-delà, la séance resterait en tête pour toujours. */
const FUTURE_MS = 86_400_000;

export const HistoryMessageSchema = v.variant('k', [
  /** Demande à l'autre la liste de ses séances. */
  v.object({ k: v.literal('h-list') }),
  /** Séances d'un jeu: identifiant et empreinte. */
  v.object({
    k: v.literal('h-refs'),
    game: Game,
    refs: v.pipe(
      v.array(v.object({ id: Id, h: v.pipe(v.string(), v.regex(/^[0-9a-f]{16}$/)) })),
      v.maxLength(REFS_PER_MESSAGE),
    ),
  }),
  v.object({
    k: v.literal('h-want'),
    game: Game,
    ids: v.pipe(v.array(Id), v.maxLength(REFS_PER_MESSAGE)),
  }),
  v.object({
    k: v.literal('h-entries'),
    /** Chaque entrée se valide à part (`readEntries`): une fausse n'emporte pas les autres. */
    entries: v.pipe(v.array(v.unknown()), v.maxLength(ENTRIES_PER_MESSAGE)),
  }),
]);
export type HistoryMessage = v.InferOutput<typeof HistoryMessageSchema>;

export const MAX_ENTRIES_PER_GAME = HISTORY_LIMITS.entries;

/**
 * Entrées valables d'un message, et le nombre de celles qui sont écartées. `peerAheadMs`: avance de
 * l'horloge d'en face. Si celle d'ici est repartie des années en arrière, les vraies séances ne sont
 * pas « futures »: les refuser donnerait deux scores différents.
 */
export function readEntries(
  items: readonly unknown[],
  peerAheadMs = 0,
): {
  readonly entries: HistoryEntry[];
  readonly refused: number;
} {
  const limit = Date.now() + Math.max(0, peerAheadMs) + FUTURE_MS;
  const entries = items.flatMap((item) => {
    const read = v.safeParse(HistoryEntrySchema, item);
    return read.success && Date.parse(read.output.endedAt) < limit ? [read.output] : [];
  });
  return { entries, refused: items.length - entries.length };
}
