// Midi pile, le rythme et l'écran (relecture du 2026-12-29: MP04, MP05, MP08), et l'assertion
// demandée en échange du parcours desserré: après l'échange, chacun des deux a servi.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceBounds } from '../src/rendu/service/cadre';
import { halfTick, serviceView } from '../src/simulation/service/lecture';
import { SERVICE } from '../src/simulation/service/reglages';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { brasserieAt, SERVICE_ID, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { ATTENTIVE, playService, standAt } from './aides-service';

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
function opened(stars: Stars = 1, salle: 0 | 1 = 0): Sim {
  const sim = brasserieAt(content, 720, { wins: STARS_AT[stars] });
  takeAprons(sim, salle);
  return sim;
}
/** Avance l'horloge du service jusqu'à ce pas, sans jouer ce qui précède; personne n'attend. */
function jumpTo(sim: Sim, tick: number): void {
  const state = stateOf(sim);
  const by = Math.ceil(tick) - sim.world.tick;
  state.start -= by;
  state.end -= by;
}

it.each([
  [1, 0],
  [1, 1],
  [5, 0],
  [5, 1],
] as const)(
  '%i étoile(s), joueur %i en salle à l’ouverture: après l’échange, chacun des deux a servi',
  (stars, salle) => {
    const { events } = playService(opened(stars, salle), ATTENTIVE);
    const swapped = events.findIndex((e) => e.type === 'service_swap' && e.what === 'done');
    expect(swapped).toBeGreaterThan(0);
    const by = (list: readonly GameEvent[]): Set<number> =>
      new Set(list.flatMap((e) => (e.type === 'service_served' ? [e.to] : [])));
    expect(by(events.slice(0, swapped))).toEqual(new Set([salle]));
    expect(by(events.slice(swapped))).toEqual(new Set([salle === 0 ? 1 : 0]));
    expect(events.find((e) => e.type === 'service_ended')).toMatchObject({
      success: true,
      hands: SERVICE.swap.hands,
    });
  },
  25_000,
);

describe('l’échange', () => {
  it('se propose dix secondes, puis se fait petit; il rend de la patience', () => {
    const sim = opened();
    const state = stateOf(sim);
    const span = state.end - state.start;
    expect((halfTick(state, def()) - state.start) / span).toBeCloseTo(0.4, 2);
    jumpTo(sim, halfTick(state, def()));
    wait(sim, 0.2);
    expect(serviceView(sim, 0)).toMatchObject({ swapDue: true, swapCall: true });
    wait(sim, SERVICE.swap.call);
    expect(serviceView(sim, 0)).toMatchObject({ swapDue: true, swapCall: false });
    const client = state.clients[0];
    if (client === undefined) throw new Error('personne');
    Object.assign(client, { state: 'calling', table: 1, until: sim.world.tick + 30 * SIM_HZ });
    const before = client.until;
    standAt(sim, 0, def().room.hooks.salle);
    standAt(sim, 1, def().room.hooks.cuisine);
    act(sim, 0, { type: 'act' });
    act(sim, 1, { type: 'act' });
    expect(state.tally.swaps).toBe(1);
    expect(client.until).toBe(before + SERVICE.swap.fresh * SIM_HZ);
  });
});

describe('les occupations d’attente servent', () => {
  it('une serviette pliée fait dresser plus vite, puis fait patienter qui a commandé', () => {
    const seconds = (napkins: number): number => {
      const sim = opened();
      stateOf(sim).napkins = napkins;
      standAt(sim, 0, def().room.tables[0]?.table ?? '');
      act(sim, 0, { type: 'act' });
      const work = stateOf(sim).work[0];
      expect(work?.kind).toBe('set');
      return ((work?.until ?? 0) - (work?.since ?? 0)) / SIM_HZ;
    };
    expect(seconds(0)).toBeCloseTo(SERVICE.work.set.seconds, 1);
    expect(seconds(1)).toBeCloseTo(SERVICE.napkin.set, 1);
    const waits = (napkins: number): number => {
      const sim = opened();
      const state = stateOf(sim);
      state.napkins = napkins;
      const client = state.clients[0];
      const [table] = state.tables;
      if (client === undefined || table === undefined) throw new Error('vide');
      table.state = 'taken';
      Object.assign(client, {
        state: 'calling',
        table: 1,
        since: sim.world.tick,
        until: sim.world.tick + 900,
      });
      standAt(sim, 0, def().room.tables[0]?.table ?? '');
      act(sim, 0, { type: 'act' });
      wait(sim, SERVICE.work.order.seconds + 0.1);
      expect(client.state).toBe('waiting');
      return (client.until - client.since) / SIM_HZ;
    };
    expect(waits(1) - waits(0)).toBeCloseTo(SERVICE.napkin.patience, 1);
  });

  it('la dernière demi-minute, ranger rapporte, et le patron le dit', () => {
    const sim = opened();
    const state = stateOf(sim);
    state.clients = [];
    jumpTo(sim, state.end - SERVICE.closing.seconds * SIM_HZ);
    const events = wait(sim, 0.2);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'service_shout', moment: 'closing' }),
    );
    expect(serviceView(sim, 1)?.closing).toBe(true);
    standAt(sim, 0, def().room.tables[0]?.table ?? '');
    standAt(sim, 1, def().room.sink);
    act(sim, 0, { type: 'act' });
    act(sim, 1, { type: 'act' });
    wait(sim, SERVICE.work.wash.seconds + 0.2);
    expect(state.tidied).toBe(2);
    state.end = sim.world.tick + 1;
    const end = wait(sim, 0.2).find((e) => e.type === 'service_ended');
    expect(end).toMatchObject({ tidy: 2 * SERVICE.closing.cents, tips: 2 * SERVICE.closing.cents });
  });
});

it('les serveurs de trop sont un filet: ils ne notent qu’un client qui s’impatiente, un à la fois', () => {
  const sim = opened(5);
  const state = stateOf(sim);
  const { tick } = sim.world;
  state.clients.forEach((c, i) => {
    if (i < 2)
      Object.assign(c, { state: 'calling', table: i + 1, since: tick, until: tick + 40 * SIM_HZ });
    else c.until += 9000;
  });
  state.tables.forEach((t) => (t.state = t.id <= 2 ? 'taken' : 'set'));
  wait(sim, 15);
  expect(state.tickets).toHaveLength(0);
  wait(sim, 7);
  expect(state.tickets).toHaveLength(1);
  wait(sim, 8);
  expect(state.tickets).toHaveLength(1);
  wait(sim, 5);
  expect(state.tickets).toHaveLength(2);
});

it('le cadre: au fond de la cuisine, la vue ne montre pas plus d’un mètre au-delà du mur', () => {
  const room = { x: 100, y: 50, width: 24, height: 14 };
  const view = { width: 14, yaw: 0, pitch: Math.PI / 3 };
  const b = serviceBounds(room, view, 2);
  const farthest = (b.x ?? 0) + b.width - 2;
  expect(farthest + view.width / 2).toBeCloseTo(room.x + room.width + 1, 5);
  const lowest = (b.y ?? 0) + b.height - 2;
  const depth = (view.width * 9) / 16 / Math.sin(view.pitch);
  expect(lowest + depth / 2).toBeCloseTo(room.y + room.height + 1, 5);
  // Pièce plus étroite que la vue: on vise son milieu.
  const wide = serviceBounds(room, { width: 40, yaw: 0, pitch: Math.PI / 3 }, 2);
  expect((wide.x ?? 0) + wide.width / 2).toBeCloseTo(112, 5);
});
