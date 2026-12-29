// Score cumulé d'un jeu (F09, ADR 0030, point 6): fonction pure de l'historique, le même sur les
// deux machines, recalculée à l'affichage.
import type { ScoreView } from '../../shared/state';
import { resultOf, type HistoryEntry } from './local-history';

export interface ScoreRules {
  /**
   * Séances qui comptent. `played`: toutes celles qui ont duré `minSessionMs`, quelle que soit leur
   * fin; `finished`: toutes sauf les interrompues, comme le dit le cahier validé (F08, Q5).
   */
  readonly sessions: 'played' | 'finished';
  /** Sert à `played` seulement. */
  readonly minSessionMs: number;
}

/**
 * Le seul réglage à changer selon la réponse du client (ADR 0030, point 6): `finished` est la règle
 * du cahier validé, active; `played` la proposition du manager.
 */
export const SCORE_RULES: ScoreRules = { sessions: 'finished', minSessionMs: 5 * 60_000 };

/** Lignes de statistiques additionnées montrées au plus. */
const MAX_STATS = 6;
/** Une valeur qui s'additionne: un nombre entier, seul. */
const WHOLE_NUMBER = /^\d{1,9}$/;

/**
 * Séance: la partie enregistrée avance même si la soirée finit par une coupure, donc seule la
 * durée décide. Partie avec une issue: une partie interrompue n'a pas de vainqueur, elle ne compte
 * pas (ADR 0009, point 10).
 */
function counts(entry: HistoryEntry, rules: ScoreRules): boolean {
  if (entry.play === 'session' && rules.sessions === 'played')
    return entry.durationMs >= rules.minSessionMs;
  return resultOf(entry) !== 'interrupted';
}

/** `entries`: la plus récente d'abord. */
export function scoreOf(
  entries: readonly HistoryEntry[],
  rules: ScoreRules,
  /** Séance jouée avec un autre ordinateur que celui d'en face: comptée, et dite. */
  elsewhere: (entry: HistoryEntry) => boolean = () => false,
): ScoreView | null {
  if (entries.length === 0) return null;
  const counted = entries.filter((entry) => counts(entry, rules));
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
    ignored: entries.length - counted.length,
    minMinutes: rules.sessions === 'played' ? Math.round(rules.minSessionMs / 60_000) : null,
    elsewhere: counted.filter(elsewhere).length,
    durationMs,
    stats: [...totals].slice(0, MAX_STATS).map(([label, value]) => ({ label, value })),
    versus: versus.won + versus.lost + versus.draw === 0 ? null : versus,
  };
}
