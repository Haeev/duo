// Midi pile: ce que la relecture du 2026-12-29 a trouvé dans le moteur (MM01 à MM06, ME01, ME03 à ME05).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { ServiceClient } from '../src/etat/service';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceView } from '../src/simulation/service/lecture';
import { offerAt } from '../src/simulation/service/offres';
import { SERVICE } from '../src/simulation/service/reglages';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { brasserieAt, SERVICE_ID, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { standAt } from './aides-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

type State = NonNullable<Sim['world']['places'][string]['service']>;
const stateOf = (sim: Sim): State => {
  const found = sim.world.places[HAUTEFONTE]?.service;
  if (found === undefined) throw new Error('aucun service');
  return found;
};
const def = (): NonNullable<Content['places'][string]>['services'][string] => {
  const found = content.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
};
const table = (n: number): string => def().room.tables[n - 1]?.table ?? '';

function opened(stars: Stars = 1, seed = 7, day = 9, minutes = 720): Sim {
  const sim = brasserieAt(content, minutes, { seed, wins: STARS_AT[stars], day });
  takeAprons(sim);
  return sim;
}

/** Un client à cette table, dans cet état, avec tant de secondes devant lui; les autres viendront bien plus tard. */
function seat(sim: Sim, n: number, state: ServiceClient['state'], seconds: number): ServiceClient {
  const service = stateOf(sim);
  const { tick } = sim.world;
  const client = service.clients[n - 1];
  const at = service.tables.find((t) => t.id === n);
  if (client === undefined || at === undefined) throw new Error('personne');
  for (const c of service.clients) if (c.state === 'expected') c.until += 9000;
  at.state = 'taken';
  Object.assign(client, { state, table: n, since: tick, until: tick + seconds * SIM_HZ });
  return client;
}

/** Donne à la cuisine l'assiette de ce client, garnie ou non. */
function plated(
  sim: Sim,
  client: ServiceClient,
  over: Partial<State['tickets'][number]> = {},
): void {
  const state = stateOf(sim);
  state.tickets.push({
    id: 31,
    client: client.id,
    dish: client.dish,
    plain: client.plain,
    state: 'plated',
    station: null,
    grade: 3,
    garnished: false,
    until: sim.world.tick + 900,
    orphan: false,
    changed: false,
    rushed: false,
    ...over,
  });
}

describe('la vaisselle et les chaises', () => {
  it('lâcher la vaisselle ne resalit pas une table redressée ou occupée', () => {
    for (const at of ['set', 'taken'] as const) {
      const sim = opened();
      const state = stateOf(sim);
      const [first] = state.tables;
      if (first === undefined) throw new Error('vide');
      first.state = at;
      state.carry[0] = { what: 'dirty', table: 1 };
      const { dirty } = state.plates;
      act(sim, 0, { type: 'service_drop' });
      expect(first.state).toBe(at);
      expect(state.plates.dirty).toBe(dirty + 1);
    }
    const sim = opened();
    stateOf(sim).carry[0] = { what: 'dirty', table: 1 };
    act(sim, 0, { type: 'service_drop' });
    expect(stateOf(sim).tables[0]?.state).toBe('dirty');
  });

  it('un client ne s’assoit jamais à une table occupée, même dressée par erreur', () => {
    const sim = opened();
    const state = stateOf(sim);
    seat(sim, 1, 'waiting', 60);
    state.tables.forEach((t) => (t.state = t.id === 1 ? 'set' : 'dirty'));
    const next = state.clients[1];
    if (next === undefined) throw new Error('personne');
    Object.assign(next, { state: 'door', until: sim.world.tick });
    wait(sim, 0.5);
    expect(next).toMatchObject({ state: 'door', table: null });
  });
});

describe('ce qu’on porte', () => {
  it('une assiette jetée se dit; la salle peut la reposer plutôt que la jeter', () => {
    const sim = opened();
    const client = seat(sim, 1, 'waiting', 60);
    plated(sim, client);
    const state = stateOf(sim);
    state.carry[0] = { what: 'plate', ticket: 31 };
    const { pass } = def().room;
    standAt(sim, 0, pass);
    expect(offerAt(sim, 0, pass)).toMatchObject({ act: 'put-back', refusal: null });
    act(sim, 0, { type: 'act' });
    expect([state.carry[0], state.tickets[0]?.state]).toEqual([null, 'pass']);
    act(sim, 0, { type: 'act' });
    const events = act(sim, 0, { type: 'service_drop' });
    expect(events).toContainEqual({ type: 'service_dropped', ticket: 31 });
    expect(state.tickets[0]?.state).toBe('todo');
  });

  it('sans garniture prête, on en coupe l’assiette à côté; « sans » n’en demande pas', () => {
    const sim = opened();
    const client = seat(sim, 1, 'waiting', 60);
    client.plain = false;
    plated(sim, client);
    const state = stateOf(sim);
    state.garnishes = 0;
    state.carry[1] = { what: 'plate', ticket: 31 };
    const bench = def().room.prep[0] ?? '';
    standAt(sim, 1, bench);
    expect(offerAt(sim, 1, bench)).toMatchObject({ act: 'mise', refusal: null });
    act(sim, 1, { type: 'act' });
    wait(sim, 4);
    act(sim, 1, { type: 'service_gesture', grade: 3 });
    expect(state.garnishes).toBeGreaterThan(0);
    expect(state.carry[1]).toEqual({ what: 'plate', ticket: 31 });
    expect(offerAt(sim, 1, bench)).toMatchObject({ act: 'garnish' });
    const [ticket] = state.tickets;
    if (ticket !== undefined) ticket.plain = true;
    expect(offerAt(sim, 1, bench)).toBeNull();
  });
});

describe('les clients', () => {
  it('qu’on est en train de servir ne se lèvent pas: la commande et le pain arrivent', () => {
    const sim = opened();
    const client = seat(sim, 1, 'calling', 0.5);
    standAt(sim, 0, table(1));
    act(sim, 0, { type: 'act' });
    wait(sim, SERVICE.work.order.seconds + 0.1);
    expect(client.state).toBe('waiting');
    expect(stateOf(sim).tickets).toHaveLength(1);
    client.until = sim.world.tick + Math.round(0.5 * SIM_HZ);
    act(sim, 0, { type: 'act' });
    wait(sim, SERVICE.work.bread.seconds + 0.1);
    expect(client).toMatchObject({ state: 'waiting', bread: true });
  });

  it('le toast ne retire jamais de patience', () => {
    const sim = opened(4, 7, 14, 1140);
    const state = stateOf(sim);
    expect(state.session).toBe('fete');
    const rich = seat(sim, 1, 'waiting', 100);
    const poor = seat(sim, 2, 'waiting', 20);
    const jump =
      Math.ceil(state.start + (state.end - state.start) * SERVICE.toastAt) - sim.world.tick;
    state.start -= jump;
    state.end -= jump;
    const before = rich.until;
    wait(sim, 0.2);
    expect(state.toasted).toBe(true);
    expect(rich.until).toBeGreaterThanOrEqual(before);
    expect(poor.until - sim.world.tick).toBeGreaterThan(25 * SIM_HZ);
  });

  it('un seul critique par service; parti sans manger, il écrit quand même', () => {
    for (const stars of [3, 4, 5] as const)
      for (const seed of [1, 2, 3])
        expect(
          stateOf(opened(stars, seed)).clients.filter((c) => c.type === 'critique').length,
        ).toBe(1);
    const sim = opened(3);
    const critic = seat(sim, 1, 'waiting', 0.1);
    critic.type = 'critique';
    wait(sim, 0.5);
    expect(stateOf(sim).review).toEqual({ type: 'critique', good: false });
  }, 20_000);
});

it('sortir de la salle: le compte à rebours est chez les deux, et la carte dit qui est sorti', () => {
  const sim = opened();
  const { body } = sim.world.players[0];
  Object.assign(body, { x: 40, y: 40 });
  const events = wait(sim, 3);
  const [mine, theirs] = ([0, 1] as const).map((p) => serviceView(sim, p)?.away);
  expect(mine?.mine).toBe(true);
  expect(theirs?.mine).toBe(false);
  expect(mine?.seconds).toBeCloseTo(SERVICE.leaveSeconds - 3, 0);
  events.push(...wait(sim, SERVICE.leaveSeconds));
  expect(events.find((e) => e.type === 'service_ended')).toMatchObject({
    finished: false,
    leaver: 0,
    again: true,
  });
});
