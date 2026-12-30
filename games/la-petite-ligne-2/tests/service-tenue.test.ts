// La difficulté de Midi pile, gardée par la simulation sur ses 80 premières secondes: à une étoile,
// deux débutants ne perdent aucun client; à cinq, un duo attentif tient l'ouverture. Joué dans la
// brasserie seule (`brasserieOnly`). Les services entiers, dans le lieu entier, sur 28 graines, et
// l'écart entre quatre et cinq étoiles: `tests/longues/service-tenue.longue.ts`.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { serviceOf } from '../src/simulation/service/lecture';
import { openHautefonte } from './aides-hautefonte';
import { brasserieAt, brasserieOnly, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { playService } from './aides-service';
import { sliced } from './aides-tenue';
import { ATTENTIVE, BEGINNER, HESITANT, type RobotSettings } from './robots-service';

let content: Content;
beforeAll(async () => {
  content = brasserieOnly(await openHautefonte());
}, 30_000);

function opening(stars: Stars, seed: number, duo: RobotSettings): { served: number; lost: number } {
  const sim = brasserieAt(content, 720, { seed, wins: STARS_AT[stars], day: 9 });
  takeAprons(sim);
  playService(sim, duo, sliced);
  const tally = serviceOf(sim)?.state.tally;
  if (tally === undefined) throw new Error('service fini trop tôt');
  return { served: tally.served, lost: tally.lost };
}

it.each([
  ['débutants', 1, BEGINNER],
  ['débutants', 5, BEGINNER],
  ['hésitants', 1, HESITANT],
  ['hésitants', 11, HESITANT],
] as const)(
  'une étoile, %s, graine %i: les premiers clients sont servis, aucun n’est perdu',
  (_name, seed, duo) => {
    expect(opening(1, seed, duo)).toEqual({ served: 2, lost: 0 });
  },
  20_000,
);

it.each([1, 9, 16, 20])(
  'cinq étoiles, graine %i: un duo attentif tient l’ouverture',
  (seed) => {
    const { served, lost } = opening(5, seed, ATTENTIVE);
    expect(served).toBeGreaterThanOrEqual(3);
    // Relevé sur 28 graines: 0 à 2 perdus.
    expect(lost).toBeLessThanOrEqual(2);
  },
  20_000,
);
