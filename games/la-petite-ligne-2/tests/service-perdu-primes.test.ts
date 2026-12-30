// Un service perdu à la reprise paie comme le même service interrompu en jeu (relecture JC02):
// pourboires, tables calmes, rangement, quatre mains. La prime du patron demande un service mené au bout.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { SAVE_TEXTS } from '../src/sauvegarde/textes';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { Sim } from '../src/simulation/noyau/pas';
import { SERVICE } from '../src/simulation/service/reglages';
import { MEMBERS } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { wait } from './aides-l3';
import { brasserieAt, SERVICE_ID, takeAprons } from './aides-midi';

let city: Content;
beforeAll(async () => {
  city = await openHautefonte();
}, 30_000);

const TIPS = 245;
/** Un service ouvert où tout ce qui donne une prime a été fait. */
function earned(tips = TIPS): Sim {
  const sim = brasserieAt(city, 720);
  takeAprons(sim, 0);
  wait(sim, 0.2);
  const state = sim.world.places[HAUTEFONTE]?.service;
  const def = city.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (state?.phase !== 'open' || def === undefined) throw new Error('service pas ouvert');
  const { tally } = state;
  tally.tips = tips;
  // Un client calme de trop pour un lot entier: la division compte.
  tally.calm = def.calm.every * 2 + (def.calm.every > 1 ? 1 : 0);
  state.tidied = 3;
  for (const by of tally.by) Object.assign(by, { served: 1, dishes: 1 });
  return sim;
}
const moneyOf = (world: Sim['world']): number[] => world.players.map((p) => p.money);
const gained = (after: number[], before: number[]): number[] =>
  after.map((money, i) => money - (before[i] ?? 0));

/** Le même service, arrêté en jeu: l'invité est sorti depuis trop longtemps. */
function interrupted(sim: Sim): number[] {
  const place = city.places[HAUTEFONTE];
  const door = place?.map.points[place.def.station.arrival];
  const state = sim.world.places[HAUTEFONTE]?.service;
  if (door === undefined || state === undefined) throw new Error('quai ou service absent');
  const before = moneyOf(sim.world);
  Object.assign(sim.world.players[1].body, { x: door.x, y: door.y });
  state.outSince[1] = sim.world.tick - SERVICE.leaveSeconds * SIM_HZ;
  const ended = wait(sim, 0.2).filter((e) => e.type === 'service_ended');
  expect(ended).toMatchObject([{ finished: false, prime: 0 }]);
  return gained(moneyOf(sim.world), before);
}

type Services = Content['places'][string]['services'];
/** La sauvegarde de cette partie, reprise avec ces fiches de service. */
function reopened(sim: Sim, change: (services: Services) => Services, broken = false) {
  const data = JSON.parse(JSON.stringify(snapshotOf(sim.world, city).data)) as {
    places: Record<string, { service?: object }>;
  };
  if (broken) Object.assign(data.places[HAUTEFONTE]?.service ?? {}, { champ: 'inconnu' });
  const place = city.places[HAUTEFONTE];
  if (place === undefined) throw new Error(HAUTEFONTE);
  const places = { ...city.places, [HAUTEFONTE]: { ...place, services: change(place.services) } };
  const back = restoreWorld({ ...city, places }, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
  if (!back.ok) throw new Error(back.reason);
  expect(back.world.places[HAUTEFONTE]?.service).toBeUndefined();
  return { ...back, paid: gained(moneyOf(back.world), moneyOf(sim.world)) };
}
/** Un horaire changé: le service se lit, mais sa fiche ne permet plus de le finir. */
const moved = (services: Services): Services => {
  const def = services[SERVICE_ID];
  if (def === undefined) throw new Error(SERVICE_ID);
  return { ...services, [SERVICE_ID]: { ...def, from: 600, lastStart: 660, to: 700 } };
};

describe('les primes d’un service perdu (JC02)', () => {
  it('lisible: la même somme et le même partage que le même service interrompu en jeu', () => {
    const back = reopened(earned(), moved);
    const expected = interrupted(earned());
    const total = expected.reduce((sum, cents) => sum + cents, 0);
    expect(total).toBeGreaterThan(TIPS);
    expect(back.paid).toEqual(expected);
    // Le journal dit la somme versée.
    expect(back.lost).toEqual([{ place: HAUTEFONTE, service: SERVICE_ID, tips: total }]);
  });

  it('sans un pourboire, les primes seules se paient, et le message le dit', () => {
    const back = reopened(earned(0), moved);
    expect(back.paid).toEqual(interrupted(earned(0)));
    expect(back.notice?.message).toContain(SAVE_TEXTS.keptTips);
  });

  it.each([
    ['illisible', (services: Services) => services, true],
    ['sans fiche', () => ({}), false],
  ])('%s: les pourboires seuls, rien ne dit plus le reste', (_, change, broken) => {
    expect(reopened(earned(), change, broken).paid).toEqual([123, 122]);
  });
});
