// Les niveaux de Midi pile, lus dans la fiche sans rien jouer: cinq étoiles reste plus dur que
// quatre, une cuisson plus longue se dit, et toute fiche acceptée donne un état que l'invité et la
// sauvegarde savent lire. La difficulté jouée: `tests/longues/service-tenue.longue.ts`.
import * as v from 'valibot';
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { ServiceDef, ServiceLevelDef } from '../src/donnees/schemas/service';
import { MENU_MAX, ServiceStateSchema } from '../src/etat/service';
import { validateContent } from '../src/donnees/valider';
import { recipeKey } from '../src/simulation/cuisine/recettes';
import { remember } from '../src/simulation/regles/memoire';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { contextOf } from './aides-l3';
import { brasserieAt, brasserieOnly, SERVICE_ID, STARS_AT, takeAprons } from './aides-midi';
import { playService } from './aides-service';

const SHEET = `lieux/${HAUTEFONTE}/services/${SERVICE_ID}.json`;

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

const sheet = (): ServiceDef => {
  const found = content.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
};
const level = (stars: number): ServiceLevelDef => {
  const found = sheet().levels.find((l) => l.stars === stars);
  if (found === undefined) throw new Error(`niveau ${String(stars)}`);
  return found;
};
/** Le contenu, ses niveaux retouchés. */
function withLevels(change: (l: ServiceLevelDef) => ServiceLevelDef): Content {
  const place = content.places[HAUTEFONTE];
  const services = { [SERVICE_ID]: { ...sheet(), levels: sheet().levels.map(change) } };
  return {
    ...content,
    places: { ...content.places, [HAUTEFONTE]: { ...place, services } },
  } as Content;
}
const faults = (changed: Content): string[] =>
  validateContent(changed).filter((problem) => problem.startsWith(SHEET));

it('cinq étoiles demande plus que quatre: cuisson, monde, cadence, vague', () => {
  const [four, five] = [level(4), level(5)];
  expect(five.cook ?? 0).toBeGreaterThan(four.cook ?? 0);
  expect(five.clients).toBeGreaterThanOrEqual(four.clients);
  expect(five.pace?.every ?? 99).toBeLessThan(four.pace?.every ?? 0);
  expect(five.pace?.atLeast ?? 99).toBeLessThanOrEqual(four.pace?.atLeast ?? 0);
  expect(five.pace?.wave ?? 0).toBeGreaterThan(four.pace?.wave ?? 1);
  expect(five.minPatience).toBeLessThanOrEqual(four.minPatience);
});

it('une cuisson plus longue qu’au niveau d’avant exige sa ligne `card`', () => {
  expect(faults(content)).toEqual([]);
  const { card, ...silent } = level(5);
  expect(card).toBeDefined();
  expect(faults(withLevels((l) => (l.stars === 5 ? silent : l)))).toEqual([
    `${SHEET}, 5 étoile(s): cuisson plus longue qu'au niveau d'avant, sans \`card\` pour le dire`,
  ]);
});

it('un plat imposé de trop se refuse au chargement, avec le nom de la fiche', () => {
  const dishes = (n: number): Content =>
    withLevels((l) => (l.stars === 3 ? { ...l, dishes: n } : l));
  expect(faults(dishes(MENU_MAX - 1))).toEqual([]);
  expect(faults(dishes(MENU_MAX))).toEqual([
    `${SHEET}, 3 étoile(s): 6 plats à l'ardoise avec le plat imposé, 5 au plus`,
  ]);
});

it('aux bornes hautes de la fiche, l’état se lit encore, du début à la fin', () => {
  const most = brasserieOnly(
    withLevels((l) =>
      l.stars === 5
        ? {
            ...l,
            clients: 24,
            // Il faut autant de types de clients que de couverts.
            covers: 6,
            dishes: MENU_MAX - 1,
            minPatience: 30,
            plates: { clean: 40, dirty: 40 },
            pace: { every: 1, atLeast: 1, tail: 1, wave: 6 },
          }
        : l,
    ),
  );
  expect(faults(most)).toEqual([]);
  const sim = brasserieAt(most, 720, { wins: STARS_AT[5] });
  for (const id of Object.keys(content.recipes))
    remember(contextOf(sim), recipeKey(id), true, 'duo');
  takeAprons(sim);
  const opened = sim.world.places[HAUTEFONTE]?.service;
  expect(opened?.menu).toHaveLength(MENU_MAX);
  expect(opened?.clients).toHaveLength(24);
  let seen = 0;
  playService(sim, undefined, () => {
    const state = sim.world.places[HAUTEFONTE]?.service;
    if (state === undefined || sim.world.tick % 60 !== 0) return false;
    seen += 1;
    expect(v.is(ServiceStateSchema, state)).toBe(true);
    return false;
  });
  expect(seen).toBeGreaterThan(100);
}, 20_000);
