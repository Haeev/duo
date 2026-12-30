// Rythme de Midi pile aux étoiles 2 à 5, joué par un duo attentif (`ATTENTIVE`: 0,7 s de réflexion
// entre deux gestes, marche et gestes vrais), sur les 80 premières secondes: personne n'attend plus
// de dix secondes, les commandes tombent au rythme de l'étoile et les premiers clients sont servis.
// Les services entiers et la part servie: `tests/longues/service-rythme.longue.ts`. L'invité tient
// la salle une fois sur deux.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { serviceOf } from '../src/simulation/service/lecture';
import { openHautefonte } from './aides-hautefonte';
import { brasserieAt, STARS_AT, takeAprons } from './aides-midi';
import { ATTENTIVE, playService } from './aides-service';
import { EXPECTED, MAX_IDLE, sliced } from './aides-tenue';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it.each([
  [2, 0, 4],
  [2, 1, 11],
  [3, 0, 4],
  [3, 1, 11],
  [4, 0, 4],
  [4, 1, 11],
  [5, 0, 4],
  [5, 1, 11],
] as const)(
  '%i étoiles, joueur %i en salle, graine %i: tendu dès l’ouverture, jamais vide',
  (stars, salle, seed) => {
    const sim = brasserieAt(content, 720, { seed, wins: STARS_AT[stars] });
    takeAprons(sim, salle);
    const { rhythm } = playService(sim, ATTENTIVE, sliced);
    const state = serviceOf(sim)?.state;
    expect(state).toMatchObject({ stars, phase: 'open' });
    expect(rhythm.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
    expect(rhythm.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
    expect((rhythm.tickets * 60) / rhythm.seconds).toBeGreaterThan(EXPECTED[stars].tickets - 0.25);
    expect(state?.tally.served ?? 0).toBeGreaterThanOrEqual(3);
  },
  20_000,
);
