// Rythme d'un service d'acte 1 (une étoile: 8 clients, 3 plats), joué par deux robots raisonnables
// (0,7 s de réflexion entre deux gestes, marche et gestes vrais) sur ses 80 premières secondes:
// personne n'attend plus de dix secondes sans rien à faire, les commandes laissent le temps de se
// parler. Les services entiers: `tests/longues/service-rythme.longue.ts`.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { serviceOf } from '../src/simulation/service/lecture';
import { openHautefonte } from './aides-hautefonte';
import { brasserieAt, takeAprons } from './aides-midi';
import { playService } from './aides-service';
import { MAX_IDLE, sliced } from './aides-tenue';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it.each([1, 4, 9, 13, 16])(
  'graine %i: dès l’ouverture, aucun poste n’attend plus de dix secondes',
  (seed) => {
    const sim = brasserieAt(content, 720, { seed });
    takeAprons(sim);
    const { rhythm } = playService(sim, undefined, sliced);
    expect(rhythm.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
    expect(rhythm.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
    const perMinute = (rhythm.tickets * 60) / rhythm.seconds;
    expect(perMinute).toBeGreaterThan(1.5);
    expect(perMinute).toBeLessThan(2.5);
    expect(serviceOf(sim)?.state.tally.served).toBeGreaterThanOrEqual(1);
  },
  20_000,
);
