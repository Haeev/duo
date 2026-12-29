// Midi pile: se parler sert à décider. La cuisine choisit le ticket qu'elle cuit, la salle l'assiette
// qu'elle prend, les numéros ne trahissent pas l'ordre des commandes, et le duo choisit son étoile.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { proposedStars, serviceView } from '../src/simulation/service/lecture';
import { offerAt } from '../src/simulation/service/offres';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, contextOf } from './aides-l3';
import { brasserieAt, HOOKS, SERVICE_ID, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { standAt } from './aides-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

type State = NonNullable<Sim['world']['places'][string]['service']>;
const NOON = 720;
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
const fact = (sim: Sim, key: string, value: number): void => {
  remember(contextOf(sim), `services.${SERVICE_ID}.${key}`, value, 'duo');
};
const pick = (sim: Sim, player: 0 | 1, step: -1 | 1): GameEvent[] =>
  act(sim, player, { type: 'service_pick', step });

/** Un service ouvert où trois clients attendent; leurs tickets sont dans l'état voulu. */
function withTickets(at: State['tickets'][number]['state']): {
  sim: Sim;
  state: State;
  ids: number[];
} {
  const sim = brasserieAt(content, NOON);
  takeAprons(sim);
  const state = stateOf(sim);
  const { tick } = sim.world;
  state.clients.forEach((c, i) => {
    if (i < 3)
      Object.assign(c, { state: 'waiting', table: i + 1, since: tick, until: tick + 1800 });
    else c.until += 9000;
  });
  state.tables.forEach((t) => (t.state = 'taken'));
  const ids = [31, 12, 27];
  const dishes = ['soupe-de-legumes', 'tartine-grillee', 'soupe-de-legumes'];
  state.tickets = ids.map((id, i) => {
    const client = state.clients[i];
    const dish = dishes[i] ?? '';
    if (client === undefined) throw new Error('trop peu de clients');
    Object.assign(client, { dish, plain: i === 2 });
    return {
      id,
      client: client.id,
      dish,
      plain: i === 2,
      state: at,
      station: null,
      grade: 3,
      garnished: true,
      until: tick + 900,
      orphan: false,
      changed: false,
      rushed: false,
    };
  });
  return { sim, state, ids };
}

describe('choisir', () => {
  it('la cuisine choisit le ticket qu’elle cuit, dès une étoile; le plus ancien par défaut', () => {
    const { sim, state } = withTickets('todo');
    expect(state.stars).toBe(1);
    const stove = def().room.cook[0] ?? '';
    standAt(sim, 1, stove);
    expect(offerAt(sim, 1, stove)?.ticket).toBe(31);
    pick(sim, 1, 1);
    const second = offerAt(sim, 1, stove)?.ticket;
    expect(second).not.toBe(31);
    const view = serviceView(sim, 1);
    expect(
      view?.post === 'cuisine' && view.tickets.filter((t) => t.chosen).map((t) => t.number),
    ).toContain(second);
    pick(sim, 1, -1);
    expect(offerAt(sim, 1, stove)?.ticket).toBe(31);
    pick(sim, 1, 1);
    act(sim, 1, { type: 'act' });
    expect(state.tickets.find((t) => t.id === second)?.state).toBe('gesture');
  });

  it('la salle choisit l’assiette qu’elle prend au passe-plat', () => {
    const { sim, state } = withTickets('pass');
    standAt(sim, 0, def().room.pass);
    expect(offerAt(sim, 0, def().room.pass)?.ticket).toBe(31);
    pick(sim, 0, -1);
    expect(offerAt(sim, 0, def().room.pass)).toMatchObject({ act: 'pick-plate', ticket: 27 });
    act(sim, 0, { type: 'act' });
    expect(state.carry[0]).toEqual({ what: 'plate', ticket: 27 });
  });

  it('une assiette orpheline ne bouche rien, et se retire', () => {
    const { sim, state } = withTickets('pass');
    const [first] = state.tickets;
    const gone = state.clients[0];
    if (first === undefined || gone === undefined) throw new Error('vide');
    first.orphan = true;
    gone.state = 'gone';
    const pass = def().room.pass;
    standAt(sim, 0, pass);
    expect(offerAt(sim, 0, pass)?.ticket).toBe(12);
    for (const player of [0, 1] as const) expect(serviceView(sim, player)?.stale).toEqual([31]);
    pick(sim, 0, -1);
    expect(offerAt(sim, 0, pass)).toMatchObject({ act: 'toss', ticket: 31 });
    const dirty = state.plates.dirty;
    act(sim, 0, { type: 'act' });
    expect(state.tickets.map((t) => t.id)).toEqual([12, 27]);
    expect(state.plates.dirty).toBe(dirty + 1);
  });

  it('un client qui part prévient la cuisine: ticket rayé, ou assiette sans client', () => {
    for (const [at, started] of [
      ['todo', false],
      ['cooking', true],
    ] as const) {
      const { sim, state } = withTickets(at);
      const client = state.clients[0];
      if (client === undefined) throw new Error('vide');
      client.until = sim.world.tick;
      const events = act(sim, 0);
      expect(events.filter((e) => e.type === 'service_orphan')).toEqual([
        { type: 'service_orphan', ticket: 31, started },
      ]);
    }
  });
});

it('sur 28 graines, l’ordre des numéros ne suit pas celui des commandes, ni ne redit une table', () => {
  let rising = 0;
  let pairs = 0;
  for (let seed = 1; seed <= 28; seed++) {
    const sim = brasserieAt(content, NOON, { seed });
    takeAprons(sim);
    const state = stateOf(sim);
    // Dans l'ordre où les commandes les prendront.
    const drawn = [state.nextTicket, ...[...state.deck].reverse()].slice(0, state.clients.length);
    expect(new Set(drawn).size).toBe(drawn.length);
    expect(drawn.some((n) => state.tables.some((t) => t.id === n))).toBe(false);
    drawn.slice(1).forEach((n, i) => {
      pairs += 1;
      if (n > (drawn[i] ?? 0)) rising += 1;
    });
  }
  expect(rising / pairs).toBeGreaterThan(0.35);
  expect(rising / pairs).toBeLessThan(0.65);
}, 20_000);

describe('l’étoile jouée', () => {
  const played = (facts: Record<string, number>): { stars: number; eased: boolean } => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[4] });
    for (const [key, value] of Object.entries(facts)) fact(sim, key, value);
    return proposedStars(sim, def());
  };

  it('est la dernière réussie plus une, jamais plus que ce qui est ouvert', () => {
    expect(played({})).toEqual({ stars: 4, eased: false });
    expect(played({ reussie: 2, jouee: 2 })).toEqual({ stars: 3, eased: false });
    expect(played({ reussie: 4, jouee: 4 })).toEqual({ stars: 4, eased: false });
  });

  it('après deux services ratés de suite, le patron propose plus petit', () => {
    expect(played({ reussie: 2, jouee: 3, rates: 1 })).toEqual({ stars: 3, eased: false });
    expect(played({ reussie: 2, jouee: 3, rates: 2 })).toEqual({ stars: 2, eased: true });
    expect(played({ jouee: 1, rates: 5 })).toEqual({ stars: 1, eased: false });
  });

  it('se choisit au crochet parmi celles ouvertes, et le service s’ouvre à celle-là', () => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[3] });
    fact(sim, 'jouee', 3);
    fact(sim, 'rates', 2);
    standAt(sim, 0, HOOKS.salle);
    standAt(sim, 1, HOOKS.cuisine);
    const events = act(sim, 0, { type: 'act' });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'service_shout', moment: 'smaller' }),
    );
    expect(stateOf(sim).stars).toBe(2);
    pick(sim, 1, 1);
    pick(sim, 1, 1);
    expect(stateOf(sim).stars).toBe(3);
    for (let i = 0; i < 4; i++) pick(sim, 0, -1);
    expect(stateOf(sim).stars).toBe(1);
    act(sim, 1, { type: 'act' });
    expect(stateOf(sim)).toMatchObject({ phase: 'open', stars: 1 });
    expect(stateOf(sim).clients).toHaveLength(8);
  });
});

describe('la carte de fin', () => {
  /** Ferme le service au pas suivant, avec ce compte de clients servis. */
  function finish(
    sim: Sim,
    served: number,
    lost = 0,
  ): Extract<GameEvent, { type: 'service_ended' }> {
    const state = stateOf(sim);
    Object.assign(state.tally, { served, lost, tips: 90 });
    state.end = sim.world.tick + 1;
    const end = [...act(sim, 0), ...act(sim, 0)].find((e) => e.type === 'service_ended');
    if (end?.type !== 'service_ended') throw new Error('service sans fin');
    return end;
  }

  it('dit si c’est réussi, le seuil, qui attendait encore, et ce qui manque pour l’étoile', () => {
    const missed = brasserieAt(content, NOON);
    takeAprons(missed);
    // Cinq sont entrés: deux mangent, trois attendent; les trois autres n'ont pas poussé la porte.
    const states = ['eating', 'eating', 'waiting', 'calling', 'door'] as const;
    for (const [i, client] of stateOf(missed).clients.entries()) {
      client.state = states[i] ?? 'expected';
      client.until = missed.world.tick + 600;
    }
    expect(finish(missed, 4, 1)).toMatchObject({
      success: false,
      needed: 6,
      served: 4,
      lost: 1,
      left: 3,
      rise: null,
      next: { stars: 2, wins: 2 },
    });
    const won = brasserieAt(content, NOON);
    takeAprons(won);
    expect(finish(won, 6)).toMatchObject({ success: true, next: { stars: 2, wins: 1 } });
  });

  it('retient les ratés de suite; un service réussi les efface', () => {
    const sim = brasserieAt(content, NOON);
    takeAprons(sim);
    finish(sim, 2);
    const facts = (key: string): unknown =>
      recall(sim.world, `services.${SERVICE_ID}.${key}`)?.v ?? null;
    expect([facts('rates'), facts('jouee'), facts('reussie')]).toEqual([1, 1, null]);
    sim.world.common.day += 1;
    sim.world.minutes = NOON;
    takeAprons(sim);
    finish(sim, 8);
    expect([facts('rates'), facts('jouee'), facts('reussie')]).toEqual([0, 1, 1]);
  });

  it('une étoile se gagne à son niveau: rejouer plus bas ne débloque rien', () => {
    const wins = (stars: 1 | 2): unknown => {
      const sim = brasserieAt(content, NOON, { wins: STARS_AT[2] });
      fact(sim, 'reussie', stars === 1 ? 0 : 1);
      takeAprons(sim);
      expect(stateOf(sim).stars).toBe(stars);
      expect(finish(sim, 14)).toMatchObject({
        success: true,
        next: { stars: 3, wins: stars === 1 ? 2 : 1 },
      });
      return recall(sim.world, `services.${SERVICE_ID}.reussis`)?.v;
    };
    expect(wins(1)).toBe(STARS_AT[2]);
    expect(wins(2)).toBe(STARS_AT[2] + 1);
  });

  it('donne à chacun sa ligne de fierté, différente de celle de l’autre', () => {
    const sim = brasserieAt(content, NOON);
    takeAprons(sim);
    const by = stateOf(sim).tally.by;
    Object.assign(by[0], { served: 5, smiles: 4 });
    Object.assign(by[1], { smiles: 1, dishes: 6 });
    expect(finish(sim, 6).feats).toEqual([
      { what: 'smiles', n: 4 },
      { what: 'dishes', n: 6 },
    ]);
    const idle = brasserieAt(content, NOON);
    takeAprons(idle);
    expect(finish(idle, 0).feats[1]).toEqual({ what: 'steady', n: 0 });
  });
});

it('la cuisson plus longue de cinq étoiles se lit sous l’ardoise des deux postes', () => {
  const cards = (stars: Stars): (string | null | undefined)[] => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[stars] });
    takeAprons(sim);
    return [serviceView(sim, 0)?.card, serviceView(sim, 1)?.card];
  };
  expect(cards(4)).toEqual([null, null]);
  const [salle, cuisine] = cards(5);
  expect(salle).toContain('mijotent plus longtemps');
  expect(cuisine).toBe(salle);
});
