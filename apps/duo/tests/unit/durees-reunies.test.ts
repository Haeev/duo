// Deux durées d'une même séance (VG02): règle en cinq points de l'ADR 0030, point 7. La fusion se rejoue
// à chaque connexion: son résultat ne doit dépendre ni de l'ordre, ni du nombre de fois.
import { describe, expect, it } from 'vitest';
import {
  historyFingerprint,
  mergeEntries,
  type HistoryEntry,
} from '../../src/main/data/local-history';
import { SCORE_RULES, scoreOf } from '../../src/main/data/score';

const SECOND = 1000;
const at = (minutes: number, seconds = 0): number => (minutes * 60 + seconds) * SECOND;

const entry = (more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId: 'seance',
  gameId: 'jeu-essai',
  gameVersion: '1.0.0',
  play: 'session',
  role: 'host',
  endedAt: '2026-12-29T20:00:00.000Z',
  durationMs: at(30),
  reason: 'stopped',
  outcome: null,
  progress: 0.3,
  stats: [{ label: 'Jours vécus', value: '2' }],
  members: ['a', 'b'],
  measured: true,
  ...more,
});
/** Inscrite par Duo 0.4.0: sans marque de mesure. */
function old(more: Partial<HistoryEntry> = {}): HistoryEntry {
  const written = entry(more);
  delete written.measured;
  return written;
}

/** Ce que gardent les deux ordinateurs; refondu avec chaque original, rien ne bouge. */
function together(host: HistoryEntry, guest: HistoryEntry): HistoryEntry {
  const there = { ...guest, role: 'guest' as const };
  const atHost = mergeEntries(host, there, 'peer');
  const atGuest = mergeEntries(there, host, 'peer');
  expect({ ...atGuest, role: 'host' }).toEqual(atHost);
  expect(historyFingerprint(atGuest)).toBe(historyFingerprint(atHost));
  for (const again of [there, atGuest]) expect(mergeEntries(atHost, again, 'peer')).toEqual(atHost);
  for (const again of [host, atHost]) expect(mergeEntries(atGuest, again, 'peer')).toEqual(atGuest);
  // Une machine qui réécrit sa propre inscription: ce qu'elle a déjà réuni reste.
  expect(mergeEntries(host, atHost, 'here')).toEqual(atHost);
  expect(mergeEntries(there, atGuest, 'here')).toEqual(atGuest);
  return atHost;
}
const counted = (one: HistoryEntry): number | undefined => scoreOf([one], SCORE_RULES)?.sessions;

describe('deux durées mesurées', () => {
  it('4 min 58 et 5 min 03: dans la marge, la même réponse partout, celle de l’hôte', () => {
    const [short, long] = [at(4, 58), at(5, 3)];
    const under = together(entry({ durationMs: short }), entry({ durationMs: long }));
    expect([under.durationMs, counted(under)]).toEqual([short, 0]);
    const over = together(entry({ durationMs: long }), entry({ durationMs: short }));
    expect([over.durationMs, counted(over)]).toEqual([long, 1]);
  });

  it('4 min 30 et 5 min 30: 4 min 30 partout, quelle que soit la place ou la raison', () => {
    const [short, long] = [at(4, 30), at(5, 30)];
    for (const reason of ['stopped', 'disconnect-stop', 'guest-gone', 'crash'] as const)
      for (const [host, guest] of [
        [short, long],
        [long, short],
      ] as const) {
        const kept = together(entry({ durationMs: host }), entry({ durationMs: guest, reason }));
        expect([kept.durationMs, counted(kept)], `${reason} ${String(host)}`).toEqual([short, 0]);
      }
  });

  it('arrêt brutal: son retard de 30 s ne raccourcit pas une séance', () => {
    const crash = { reason: 'crash' } as const;
    const marker = entry({ ...crash, durationMs: at(4, 50) });
    expect(together(marker, entry({ durationMs: at(5, 15) })).durationMs).toBe(at(5, 15));
    expect(together(marker, entry({ ...crash, durationMs: at(5, 15) })).durationMs).toBe(at(5, 15));
    expect(together(marker, entry({ ...crash, durationMs: at(9) })).durationMs).toBe(at(4, 50));
  });
});

describe('en face d’un Duo 0.4.0, dans les deux places', () => {
  it('écart au-delà de la marge: la durée mesurée', () => {
    const [mine, theirs] = [entry({ durationMs: at(3) }), old({ durationMs: at(480) })];
    for (const kept of [together(mine, theirs), together(theirs, mine)])
      expect(kept).toMatchObject({ durationMs: at(3), measured: true });
  });

  it('marqueur d’un arrêt brutal ici, vraie fin là-bas: elle compte', () => {
    const marker = entry({ reason: 'crash', durationMs: at(4, 45) });
    const ended = old({ durationMs: at(5, 10) });
    for (const kept of [together(marker, ended), together(ended, marker)]) {
      expect([kept.durationMs, counted(kept)]).toEqual([at(5, 10), 1]);
      // La durée retenue n'a pas été mesurée: la fiche le dit, pour rejouer la règle.
      expect(kept.measured).toBeUndefined();
    }
  });

  it('aucune mesurée: la durée de la fin retenue', () => {
    expect(
      together(old({ durationMs: at(90) }), old({ durationMs: at(40), reason: 'guest-gone' }))
        .durationMs,
    ).toBe(at(90));
  });
});

/** Une seule suite de 20 000 paires, en quatre parts: chacune finit sur la graine de la suivante. */
it.each([
  [7, 541_670_912],
  [541_670_912, 1_915_486_208],
  [1_915_486_208, 626_448_128],
  [626_448_128, 1_708_383_488],
])(
  '5 000 paires au hasard, graine %i: ni l’ordre ni une fusion de plus ne changent rien',
  (from, to) => {
    let seed = from;
    const next = (max: number): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((seed / 2_147_483_648) * max);
    };
    const pick = <T>(items: readonly T[]): T => items[next(items.length)] as T;
    const random = (): HistoryEntry => {
      const make = next(3) === 0 ? old : entry;
      return make({
        durationMs: at(3) + next(150) * SECOND,
        reason: pick(['stopped', 'disconnect-stop', 'guest-gone', 'crash', 'end']),
        endedAt: `2026-12-29T20:0${String(next(10))}:00.000Z`,
        progress: pick([null, 0.3, 0.4]),
        outcome: pick([null, 'success', 'failure']),
        stats: Array.from({ length: next(3) }, () => ({
          label: 'Jours vécus',
          value: String(next(12)),
        })),
      });
    };
    for (let turn = 0; turn < 5000; turn += 1) together(random(), random());
    expect(seed).toBe(to);
  },
);
