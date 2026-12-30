// Le raccourci `brasserieOnly` ne change rien au service: les essais courts qui s'y jouent valent
// pour le lieu entier. Cinq étoiles, l'ouverture la plus chargée.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { serviceOf } from '../src/simulation/service/lecture';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { brasserieAt, brasserieOnly, STARS_AT, takeAprons } from './aides-midi';
import { ATTENTIVE, playService } from './aides-service';
import { sliced } from './aides-tenue';

let whole: Content;
beforeAll(async () => {
  whole = await openHautefonte();
}, 30_000);

it('80 secondes de service, graine 9: même état et mêmes places, lieu entier ou brasserie seule', () => {
  const alone = brasserieOnly(whole);
  const objects = (from: Content): number => from.places[HAUTEFONTE]?.map.objects.length ?? 0;
  expect(objects(alone)).toBeLessThan(objects(whole) / 2);
  const [first, second] = [whole, alone].map((content) => {
    const sim = brasserieAt(content, 720, { seed: 9, wins: STARS_AT[5], day: 9 });
    takeAprons(sim);
    playService(sim, ATTENTIVE, sliced);
    return { service: serviceOf(sim)?.state, bodies: sim.world.players.map((p) => p.body) };
  });
  expect(first?.service?.tally.served).toBeGreaterThanOrEqual(3);
  expect(second).toEqual(first);
}, 20_000);
