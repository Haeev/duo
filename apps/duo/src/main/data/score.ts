// Score cumulé d'un jeu (F09, ADR 0009 point 10, ADR 0030): fonction pure de l'historique de
// cette machine, recalculée à l'affichage. Une séance interrompue (plantage, coupure, départ de
// l'autre) ne compte pour rien, mais on dit combien il y en a eu.
import type { ScoreView } from '../../shared/state';
import { resultOf, type HistoryEntry } from './local-history';

/** Lignes de statistiques additionnées montrées au plus. */
const MAX_STATS = 6;
/** Une valeur qui s'additionne: un nombre entier, seul. */
const WHOLE_NUMBER = /^\d{1,9}$/;

/** `entries`: la plus récente d'abord. */
export function scoreOf(entries: readonly HistoryEntry[]): ScoreView | null {
  if (entries.length === 0) return null;
  const counted = entries.filter((entry) => resultOf(entry) !== 'interrupted');
  const totals = new Map<string, number>();
  let durationMs = 0;
  const versus = { won: 0, lost: 0, draw: 0 };
  for (const entry of counted) {
    durationMs += entry.durationMs;
    const result = resultOf(entry);
    if (result === 'won' || result === 'lost' || result === 'draw') versus[result] += 1;
    if (entry.play !== 'session') continue;
    for (const stat of entry.stats) {
      if (!WHOLE_NUMBER.test(stat.value)) continue;
      totals.set(stat.label, (totals.get(stat.label) ?? 0) + Number(stat.value));
    }
  }
  return {
    sessions: counted.length,
    interrupted: entries.length - counted.length,
    durationMs,
    progress: counted.find((entry) => entry.progress !== null)?.progress ?? null,
    stats: [...totals].slice(0, MAX_STATS).map(([label, value]) => ({ label, value })),
    versus: versus.won + versus.lost + versus.draw === 0 ? null : versus,
  };
}
