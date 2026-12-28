// Rythme de Midi pile aux étoiles 2 à 5, joué par un duo attentif (`ATTENTIVE`: 0,7 s de réflexion
// entre deux gestes, marche et gestes vrais): personne n'attend plus de dix secondes, les commandes
// vont de plus en plus vite, et huit clients sur dix sont servis même à cinq étoiles. Relevé sur 28
// graines: `simulation/service/README.md`. L'invité tient la salle une fois sur deux.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { openHautefonte } from './aides-hautefonte';
import { brasserieAt, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { ATTENTIVE, playService } from './aides-service';

const MAX_IDLE = 10;
/** Part servie attendue en moyenne, et tickets par minute. */
const EXPECTED: Readonly<Record<Exclude<Stars, 1>, { share: number; tickets: number }>> = {
  2: { share: 0.9, tickets: 3 },
  3: { share: 0.8, tickets: 4.5 },
  4: { share: 0.8, tickets: 5.5 },
  5: { share: 0.8, tickets: 5.5 },
};

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it.each([2, 3, 4, 5] as const)(
  '%i étoiles: tendu, jamais vide, et tenable à deux',
  (stars) => {
    const shares: number[] = [];
    for (const [salle, seed] of [
      [0, 4],
      [1, 11],
    ] as const) {
      const sim = brasserieAt(content, 720, { seed, wins: STARS_AT[stars] });
      takeAprons(sim, salle);
      const { events, rhythm } = playService(sim, ATTENTIVE);
      const end = events.find((e) => e.type === 'service_ended');
      if (end?.type !== 'service_ended') throw new Error('service sans fin');
      expect(end).toMatchObject({ stars, finished: true });
      expect(rhythm.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
      expect(rhythm.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
      expect((rhythm.tickets * 60) / rhythm.seconds).toBeGreaterThan(
        EXPECTED[stars].tickets - 0.25,
      );
      expect(end.tips).toBeGreaterThanOrEqual(600);
      shares.push(end.served / end.expected);
    }
    expect((shares[0] ?? 0) + (shares[1] ?? 0)).toBeGreaterThanOrEqual(2 * EXPECTED[stars].share);
  },
  20_000,
);
