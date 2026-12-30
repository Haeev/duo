// Les commerces sans vendeur de la ville: la table est dehors quand le tronc vend, à la minute près.
// Sortie plus tôt, elle refuserait; et avant l'aube, on y lirait la une de la veille.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { isObjectPresent } from '../src/simulation/lieux/presents';
import { HAUTEFONTE, openHautefonte, resumed, throughArrival } from './aides-hautefonte';

let content: Content;
let place: PlaceContent;
beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
}, 60_000);

describe('les troncs d’Hautefonte', () => {
  it('chaque table, et ce qui est posé dessus, est là exactement quand son tronc vend', () => {
    const { world } = resumed(throughArrival(content));
    const wrong: string[] = [];
    let tables = 0;
    for (const table of place.map.objects)
      for (const brick of content.props[table.type]?.bricks ?? []) {
        if (brick.brick !== 'shop' || place.shops[brick.shop]?.unattended === undefined) continue;
        tables++;
        const things = place.map.objects.filter((o) => o === table || o.on === table.id);
        for (let minute = 0; minute < 1440; minute++) {
          world.minutes = minute;
          const open = isShopOpen({ content, world }, brick.shop);
          for (const thing of things)
            if (isObjectPresent({ content, world }, thing) !== open)
              wrong.push(`${thing.id} à ${String(minute)}`);
        }
      }
    expect(wrong).toEqual([]);
    expect(tables).toBeGreaterThanOrEqual(2);
  });

  it('un tronc qui se lit n’ouvre jamais avant le jour nouveau: la une est celle du matin', () => {
    const { dayStart } = content.settings.clock;
    for (const shop of Object.values(place.shops))
      if (shop.unattended?.pages !== undefined)
        expect(shop.hours.from, shop.id).toBeGreaterThanOrEqual(dayStart);
  });

  it('la table à pain porte un vrai tronc à fente, pas un autre meuble qui vend', () => {
    const tronc = place.map.objects.find((o) => o.id === 'depot-pain-tronc');
    expect(tronc?.type).toBe('tronc-a-fente');
  });
});
