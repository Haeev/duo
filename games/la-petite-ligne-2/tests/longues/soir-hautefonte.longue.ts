/**
 * Le soir de la rue de la Lampisterie d'une traite, sans reprise de sauvegarde: Honoré et Paulette
 * vont à pied d'un poste à l'autre. Les moments qui comptent sont aussi dans la suite rapide
 * (`tests/heures-hautefonte.test.ts`).
 *
 *   pnpm exec vitest run --config vitest.longues.config.ts tests/longues/soir-hautefonte
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../../src/donnees/charger';
import { isShopOpen } from '../../src/simulation/habitants/lecture';
import { isObjectPresent } from '../../src/simulation/lieux/presents';
import type { Sim } from '../../src/simulation/noyau/pas';
import { HAUTEFONTE, openHautefonte, resumed, throughArrival } from '../aides-hautefonte';
import { wait } from '../aides-l3';

/** Jour 1: un lundi. */
const TUESDAY = 9;

let content: Content;
let place: PlaceContent;
let sim: Sim;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  sim = resumed(throughArrival(content));
}, 60_000);

function from(minutes: number): Sim {
  sim.world.common.day = TUESDAY;
  sim.world.minutes = minutes;
  return resumed(sim);
}

describe('le soir rue de la Lampisterie, à pied, sans reprise', () => {
  it('Paulette tient ses deux étals dans la même journée', () => {
    const live = from(1080);
    wait(live, 0.5);
    expect(isShopOpen(live, 'tourtes-de-paulette')).toBe(true);
    while (live.world.minutes < 1206) wait(live, 0.5);
    expect(isShopOpen(live, 'tourtes-de-paulette')).toBe(true);
    const body = live.world.places[HAUTEFONTE]?.villagers.tourtiere?.body;
    expect(Math.hypot((body?.x ?? 0) - 127.5, (body?.y ?? 0) - 408.6)).toBeLessThan(0.5);
  });

  it('le feu de la Lampisterie et celui du marché ne brûlent que si Honoré est là', () => {
    const live = from(1110);
    const alone: string[] = [];
    let seen = 0;
    while (live.world.minutes < 1330) {
      wait(live, 1);
      const body = live.world.places[HAUTEFONTE]?.villagers['veilleur-du-marche']?.body;
      for (const id of ['feu-veilleur-lampisterie', 'ville-feu-marche']) {
        const fire = place.map.objects.find((o) => o.id === id);
        if (fire === undefined) throw new Error(`feu absent: ${id}`);
        if (!isObjectPresent({ content, world: live.world }, fire)) continue;
        seen++;
        if (Math.hypot((body?.x ?? 0) - fire.x, (body?.y ?? 0) - fire.y) > 1.7)
          alone.push(`${id} à ${live.world.minutes.toFixed(0)}`);
      }
    }
    expect(alone).toEqual([]);
    expect(seen).toBeGreaterThan(200);
  });
});
