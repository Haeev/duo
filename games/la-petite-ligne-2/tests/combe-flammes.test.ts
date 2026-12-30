// Les flammes de la Grand-Rue (Combe-Veilleuse), en données seules: les douze veilleuses et deux
// braseros sont éteints; un geste les allume, le feu prend leur place, et l'aube les éteint.
import { beforeAll, describe, expect, it } from 'vitest';
import { aimOf } from '../src/simulation/briques/visee';
import { absentObjects } from '../src/simulation/lieux/index';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { newSim } from './aides';
import { buildCombe, COMBE, type Combe } from './aides-combe';
import { wait } from './aides-l3';
import { put, send } from './aides-noyau';

let combe: Combe;
beforeAll(async () => {
  combe = await buildCombe();
});

const FLAMES: readonly (readonly [string, string, string, string | null])[] = [
  ['brasero-milieu', 'brasero', 'Rallumer', 'Se réchauffer'],
  ['brasero-haut', 'brasero', 'Rallumer', 'Se réchauffer'],
  ...Array.from(
    { length: 12 },
    (_, i) => [`veilleuse-${String(2 * i + 2)}`, 'reverbere', 'Allumer', null] as const,
  ),
];

describe('les flammes éteintes de Combe-Veilleuse', () => {
  it.each(FLAMES)('%s s’allume et retombe à l’aube', (id, type, verb, litVerb) => {
    const { content, place } = combe;
    const fire = `${id}-feu`;
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) throw new Error(`${id} n'est pas posé`);
    expect(place.map.objects.find((o) => o.id === fire)).toMatchObject({
      type,
      x: object.x,
      y: object.y,
    });
    const sim = newSim(content);
    const { world } = sim;
    world.places[COMBE] = createPlaceState(content, place);
    world.common.place = COMBE;
    world.common.phase = 'day';
    world.common.travel = null;
    const facing = (): void => {
      // Une veilleuse est adossée aux façades: on l'allume depuis la rue, au sud.
      if (type === 'reverbere') put(sim, 0, object.x, object.y + 1, -Math.PI / 2);
      else put(sim, 0, object.x, object.y - 1, Math.PI / 2);
      put(sim, 1, 73, 209, 0);
    };
    facing();
    wait(sim, 0.1);
    expect(absentObjects(sim).has(fire)).toBe(true);
    expect(aimOf(sim, 0)).toMatchObject({ id, verb, refusal: null });

    for (let i = 0; i < 3 && !absentObjects(sim).has(id); i++) {
      send(sim, 0, { type: 'act' });
      wait(sim, 2);
    }
    expect(absentObjects(sim).has(id)).toBe(true);
    expect(absentObjects(sim).has(fire)).toBe(false);
    facing();
    if (litVerb !== null) expect(aimOf(sim, 0)).toMatchObject({ id: fire, verb: litVerb });

    world.common.day += 1;
    wait(sim, 0.1);
    expect(absentObjects(sim).has(id)).toBe(false);
    expect(absentObjects(sim).has(fire)).toBe(true);
  });
});
