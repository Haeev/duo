// Midi pile, relecture du 30 décembre 2026: service pris trop tard, prime et record par étoile,
// proposition qui reste abaissée, le soir, l'aide en plein service, la reprise au noir, la fin.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { ServiceDef } from '../src/donnees/schemas/service';
import type { AssistLevel } from '../src/etat/joueur';
import type { ServiceState } from '../src/etat/service';
import { createServiceScreen, type ServiceScreen } from '../src/interface/service/index';
import { SERVICE_TEXTS } from '../src/interface/service/textes';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall } from '../src/simulation/regles/memoire';
import { linesOf, proposedStars, serviceView } from '../src/simulation/service/lecture';
import { SERVICE } from '../src/simulation/service/reglages';
import { DARK_WAIT_SECONDS } from '../src/simulation/voyage/noir';
import { installDom } from './aides-dom';
import { Keys } from './aides-ecrans-tardifs';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import {
  brasserieAt,
  brasserieOnly,
  HOOKS,
  SERVICE_ID,
  STARS_AT,
  takeAprons,
  type Stars,
} from './aides-midi';
import { standAt } from './aides-service';

type Ended = Extract<GameEvent, { type: 'service_ended' }>;

const NOON = 720;
let content: Content;
beforeAll(async () => {
  content = brasserieOnly(await openHautefonte());
}, 30_000);
afterEach(() => {
  vi.unstubAllGlobals();
});

function def(): ServiceDef {
  const found = content.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
}
function stateOf(sim: Sim): ServiceState {
  const found = sim.world.places[HAUTEFONTE]?.service;
  if (found === undefined) throw new Error('aucun service');
  return found;
}
const fact = (sim: Sim, key: string): unknown =>
  recall(sim.world, `services.${SERVICE_ID}.${key}`)?.v ?? null;

/** Ferme le service au pas suivant, avec ce compte de clients servis. */
function finish(sim: Sim, served: number): Ended {
  const state = stateOf(sim);
  state.tally.served = served;
  state.end = sim.world.tick + 1;
  const end = [...act(sim, 0), ...act(sim, 0)].find((e) => e.type === 'service_ended');
  if (end?.type !== 'service_ended') throw new Error('service sans fin');
  return end;
}

/** Un service ouvert, tables dressées, joué jusqu'au premier client qui appelle. */
function calling(): Sim {
  const sim = brasserieAt(content, NOON);
  takeAprons(sim);
  for (const table of stateOf(sim).tables) table.state = 'set';
  while (!stateOf(sim).clients.some((c) => c.state === 'calling')) wait(sim, 0.1);
  return sim;
}

/** L'écran du service d'un joueur, et ce qu'il montre. */
function screenOf(sim: Sim, me: 0 | 1): { screen: ServiceScreen; text: () => string } {
  installDom();
  const layer = document.createElement('div');
  const screen = createServiceScreen({
    ...{ layer, content, keyTarget: new Keys(), keyLabel: (code: string) => code },
    world: () => sim.world,
    local: () => me,
    send: () => undefined,
  });
  return { screen, text: () => layer.textContent };
}
const frames = (screen: ServiceScreen, n: number): void => {
  for (let i = 0; i < n; i++) screen.frame(1000 / 30);
};
/** La carte de fin telle qu'un joueur la lit. */
function cardOf(sim: Sim, event: GameEvent): string {
  const { screen, text } = screenOf(sim, 0);
  screen.onEvent(event);
  frames(screen, 30);
  const card = text();
  screen.dispose();
  return card;
}

describe('un service pris trop tard (GD04)', () => {
  it('se dit avant, pour l’étoile choisie, et un service à l’heure ne dit rien', () => {
    const banner = (minutes: number): string => {
      const sim = brasserieAt(content, minutes);
      standAt(sim, 0, HOOKS.salle);
      act(sim, 0, { type: 'act' });
      return [0, 1]
        .map((me) => {
          const { screen, text } = screenOf(sim, me === 0 ? 0 : 1);
          frames(screen, 1);
          const seen = text();
          screen.dispose();
          return seen;
        })
        .join('|');
    };
    const [mine, theirs] = banner(780).split('|');
    for (const seen of [mine, theirs])
      expect(seen).toContain(
        'Il est tard : il viendra 4 clients. Service d’entraînement, il ne compte pas pour l’étoile.',
      );
    expect(banner(NOON)).not.toContain('Il est tard');
  });

  it('annonce juste le nombre qui vient, minute par minute, à chaque étoile', () => {
    for (const stars of [1, 2, 3, 4, 5] as const)
      for (const minutes of [NOON, 750, 766, 780]) {
        const sim = brasserieAt(content, minutes, { wins: STARS_AT[stars] });
        standAt(sim, 0, HOOKS.salle);
        standAt(sim, 1, HOOKS.cuisine);
        act(sim, 0, { type: 'act' });
        const { screen, text } = screenOf(sim, 0);
        frames(screen, 1);
        const said = /il viendra (\d+) client/.exec(text())?.[1];
        screen.dispose();
        act(sim, 1, { type: 'act' });
        const { clients } = stateOf(sim);
        const level = def().levels.find((l) => l.stars === stars);
        const needed = Math.ceil(SERVICE.success * (level?.clients ?? 0));
        const at = `${String(stars)} étoiles, ${String(minutes)}`;
        expect(said, at).toBe(clients.length < needed ? String(clients.length) : undefined);
      }
  });

  it('ne compte ni comme réussi ni comme raté, et la carte ne reproche rien', () => {
    const sim = brasserieAt(content, 780, { wins: STARS_AT[2] });
    takeAprons(sim);
    const before = ['reussis', 'jouee', 'rates', 'reussie', 'baisse'].map((k) => fact(sim, k));
    const end = finish(sim, stateOf(sim).clients.length);
    expect(end).toMatchObject({ success: false, nudge: false });
    expect(end.expected).toBeLessThan(end.needed);
    expect(['reussis', 'jouee', 'rates', 'reussie', 'baisse'].map((k) => fact(sim, k))).toEqual(
      before,
    );
    const card = cardOf(sim, end);
    expect(card).toContain(SERVICE_TEXTS.end.training);
    expect(card).not.toContain('Il fallait');
  });
});

describe('prime et record par étoile (GD01)', () => {
  const played = (stars: Stars, served: number): { sim: Sim; end: Ended } => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[stars] });
    takeAprons(sim);
    return { sim, end: finish(sim, served) };
  };

  it('la prime du niveau s’ajoute au service réussi, jamais au raté, et se lit sur la carte', () => {
    const prime = def().levels.find((l) => l.stars === 5)?.prime ?? 0;
    expect(prime).toBeGreaterThan(def().levels.find((l) => l.stars === 4)?.prime ?? 0);
    const won = played(5, 16);
    expect(won.end).toMatchObject({ success: true, prime });
    expect(won.end.tips - prime).toBe(played(5, 15).end.tips);
    expect(played(5, 15).end).toMatchObject({ success: false, prime: 0 });
    expect(won.end.shares[0] + won.end.shares[1]).toBe(won.end.tips);
    expect(cardOf(won.sim, won.end)).toContain('service à 5 étoiles');
  });

  it('le record se tient étoile par étoile', () => {
    const { sim, end } = played(5, 16);
    expect(end.record).toBe(true);
    expect([fact(sim, 'record-5'), fact(sim, 'record-4')]).toEqual([end.tips, null]);
    sim.world.common.day += 1;
    sim.world.minutes = NOON;
    standAt(sim, 0, HOOKS.salle);
    standAt(sim, 1, HOOKS.cuisine);
    act(sim, 0, { type: 'act' });
    act(sim, 0, { type: 'service_pick', step: -1 });
    act(sim, 1, { type: 'act' });
    expect(stateOf(sim).stars).toBe(4);
    const lower = finish(sim, 15);
    expect(lower.tips).toBeLessThan(end.tips);
    expect(lower.record, 'le premier à quatre étoiles').toBe(true);
    expect(fact(sim, 'record-5')).toBe(end.tips);
  });
});

it('GD02: la proposition reste abaissée jusqu’à deux réussites de suite, les flèches restent libres', () => {
  const sim = brasserieAt(content, NOON, { wins: STARS_AT[3] });
  const next = (served: 'raté' | 'réussi', choose = 0): number => {
    const { stars } = proposedStars(sim, def());
    standAt(sim, 0, HOOKS.salle);
    standAt(sim, 1, HOOKS.cuisine);
    act(sim, 0, { type: 'act' });
    expect(stateOf(sim).stars).toBe(stars);
    for (let i = 0; i < choose; i++) act(sim, 0, { type: 'service_pick', step: 1 });
    act(sim, 1, { type: 'act' });
    finish(sim, served === 'réussi' ? 24 : 0);
    sim.world.common.day += 1;
    sim.world.minutes = NOON;
    return stars;
  };
  expect([next('raté'), next('raté')]).toEqual([3, 3]);
  // Une réussite ne suffit pas, et un raté remet le compte à zéro.
  expect([next('réussi'), next('raté'), next('réussi'), next('réussi')]).toEqual([2, 2, 2, 2]);
  expect(next('raté')).toBe(3);
  expect(next('raté')).toBe(3);
  // Aux flèches, le duo tente plus haut et réussit: la proposition remonte aussitôt.
  expect(next('réussi', 1)).toBe(2);
  expect(proposedStars(sim, def())).toEqual({ stars: 3, eased: false });
});

it('JP03: raté plus haut, choisi aux flèches, la proposition abaissée ne remonte pas', () => {
  const sim = brasserieAt(content, NOON, { wins: STARS_AT[4] });
  const miss = (choose: number): number => {
    standAt(sim, 0, HOOKS.salle);
    standAt(sim, 1, HOOKS.cuisine);
    act(sim, 0, { type: 'act' });
    const { stars } = stateOf(sim);
    for (let i = 0; i < choose; i++) act(sim, 0, { type: 'service_pick', step: 1 });
    act(sim, 1, { type: 'act' });
    finish(sim, 0);
    sim.world.common.day += 1;
    sim.world.minutes = NOON;
    return stars;
  };
  // Quatre, quatre, puis trois et deux ratés: la proposition descend. À quatre, elle y reste.
  expect([miss(0), miss(0), miss(0), miss(2)]).toEqual([4, 4, 3, 2]);
  expect(proposedStars(sim, def()).stars).toBe(2);
  expect(fact(sim, 'baisse')).toBe(2);
});

describe('le soir (GD05, GD06)', () => {
  it('l’ouverture dit le créneau puis le niveau, et midi garde son mot', () => {
    const start = (stars: number, session: string | null): string =>
      linesOf(def(), stars, session).start;
    expect(start(5, 'soir')).toMatch(/^Dix-neuf heures !.*mijote plus longtemps/);
    expect(start(5, 'soir')).not.toContain('Midi');
    expect(start(5, null)).toMatch(/^Midi ! Cinq étoiles.*mijote plus longtemps/);
    expect(start(1, 'soir')).toMatch(/^Dix-neuf heures !/);
    expect(start(1, null)).toMatch(/^Midi ! Trois couverts/);
  });

  it('raté à midi, on recommence ce soir s’il y a service, demain sinon', () => {
    const missed = (wins: number, day: number, minutes = NOON): string => {
      const sim = brasserieAt(content, minutes, { wins, day });
      takeAprons(sim);
      const end = finish(sim, 0);
      const card = cardOf(sim, end);
      return /on recommence ([^.]*)\./.exec(card)?.[1] ?? 'rien';
    };
    expect(missed(STARS_AT[4], 9)).toBe('ce soir à 19 h');
    expect(missed(STARS_AT[4], 9, 1140)).toBe('demain');
    expect(missed(STARS_AT[3], 9), 'pas de soir avant quatre étoiles').toBe('demain');
    // Un samedi: le service du soir se tient en semaine.
    expect(missed(STARS_AT[4], 6)).toBe('demain');
  });
});

describe('l’aide de patience (GD03)', () => {
  const assist = (sim: Sim, level: AssistLevel): void => {
    act(sim, 1, { type: 'set_assist', level });
  };

  it('prise en plein service, elle vaut pour les attentes à venir, pas pour celles en cours', () => {
    const sim = calling();
    const first = stateOf(sim).clients.find((c) => c.state === 'calling');
    const until = first?.until;
    assist(sim, 'big');
    wait(sim, 0.1);
    expect(stateOf(sim).patience).toBe(1.5);
    expect(serviceView(sim, 0)?.assist).toBe(50);
    expect(first?.until).toBe(until);
    const later = (): ServiceState['clients'][number] | undefined =>
      stateOf(sim).clients.find((c) => c !== first && c.state === 'calling');
    while (later() === undefined) wait(sim, 0.1);
    const client = later();
    const type = content.places[HAUTEFONTE]?.clients[client?.type ?? ''];
    expect(((client?.until ?? 0) - (client?.since ?? 0)) / SIM_HZ).toBeCloseTo(
      (type?.patience ?? 0) * 1.5,
      0,
    );
  });

  it('deux ratés de suite: la carte rappelle le coup de pouce, sauf s’il est déjà au plus haut', () => {
    const cards = (level: AssistLevel): boolean[] => {
      const sim = brasserieAt(content, NOON);
      assist(sim, level);
      return [1, 2].map(() => {
        takeAprons(sim);
        const end = finish(sim, 0);
        const said = cardOf(sim, end).includes(SERVICE_TEXTS.end.nudge);
        sim.world.common.day += 1;
        sim.world.minutes = NOON;
        return said;
      });
    };
    expect(cards('normal')).toEqual([false, true]);
    expect(cards('big')).toEqual([false, false]);
  });
});

describe('partie reprise en plein service (GE01)', () => {
  /** Un service ouvert, un client qui appelle, puis l'image de l'invité au noir `seconds` s. */
  function darkFor(seconds: number): { sim: Sim; before: ServiceState } {
    const sim = calling();
    const before = structuredClone(stateOf(sim));
    act(sim, 1, { type: 'picture', ready: false });
    wait(sim, seconds);
    return { sim, before };
  }

  it('au noir, personne ne perd patience; ensuite tout part plus tard d’autant', () => {
    const { sim, before } = darkFor(8);
    const shown = (): number | undefined => {
      const view = serviceView(sim, 0);
      return view?.post === 'salle'
        ? view.tables.find((t) => t.client?.state === 'calling')?.client?.left
        : undefined;
    };
    const held = shown();
    wait(sim, 1);
    expect(shown(), 'à l’écran non plus').toBe(held);
    act(sim, 1, { type: 'picture', ready: true });
    act(sim, 0);
    const state = stateOf(sim);
    const shift = state.end - before.end;
    expect(shift / SIM_HZ).toBeCloseTo(9, 0);
    expect(state.heldAt).toBeUndefined();
    expect(state.clients.map((c) => c.until - shift)).toEqual(before.clients.map((c) => c.until));
    expect(state.start - before.start).toBe(shift);
    expect(shown()).toBeCloseTo(held ?? 0, 1);
  });

  it('une machine perdue ne retient pas le service plus de douze secondes', () => {
    const { sim, before } = darkFor(DARK_WAIT_SECONDS + 5);
    const shift = (stateOf(sim).end - before.end) / SIM_HZ;
    expect(stateOf(sim).heldAt).toBeUndefined();
    expect(shift).toBeGreaterThan(DARK_WAIT_SECONDS - 0.5);
    expect(shift).toBeLessThan(DARK_WAIT_SECONDS + 0.5);
  });

  it('le service dure autant qu’il devait: quatorze heures attend le temps passé au noir', () => {
    const { sim, before } = darkFor(8);
    act(sim, 1, { type: 'picture', ready: true });
    const planned = before.end - before.start;
    act(sim, 0);
    const { start } = stateOf(sim);
    let end = sim.world.tick;
    while (sim.world.places[HAUTEFONTE]?.service !== undefined) {
      end = sim.world.tick;
      wait(sim, 0.5);
    }
    expect((end - start) / planned).toBeGreaterThan(0.99);
  }, 20_000);

  /** L'hôte au travail, l'invité au noir `seconds` s, puis la lumière revient. */
  function workThrough(seconds: number, start: (sim: Sim) => void): Sim {
    const sim = calling();
    start(sim);
    act(sim, 1, { type: 'picture', ready: false });
    wait(sim, seconds);
    return sim;
  }
  const light = (sim: Sim): void => {
    act(sim, 1, { type: 'picture', ready: true });
    act(sim, 0);
  };

  it('le travail de celui qui voit attend avec le service, et finit (JP01)', () => {
    const sim = workThrough(8, (s) => {
      const table = stateOf(s).clients.find((c) => c.state === 'calling')?.table ?? 0;
      standAt(s, 0, def().room.tables[table - 1]?.table ?? '');
      act(s, 0, { type: 'act' });
      expect(stateOf(s).work[0]?.kind).toBe('order');
    });
    expect(sim.world.players[0].gesture?.clip).toBe(SERVICE.work.order.clip);
    light(sim);
    const work = stateOf(sim).work[0];
    expect(work?.kind).toBe('order');
    expect(sim.world.players[0].gesture?.until).toBe(work?.until);
    expect(stateOf(sim).tickets).toHaveLength(0);
    wait(sim, SERVICE.work.order.seconds + 0.1);
    expect(stateOf(sim).tickets).toHaveLength(1);
    expect(stateOf(sim).tally.by[0].orders).toBe(1);
    expect(sim.world.players[0].gesture).toBeNull();
  });

  /** Un plat à cuire, et l'hôte en cuisine qui en commence le geste. */
  function cooking(s: Sim): void {
    const state = stateOf(s);
    state.posts = ['cuisine', 'salle'];
    const dish = Object.values(content.recipes).find(
      (r) => r.service !== undefined && r.station !== 'counter',
    );
    state.tickets.push({
      ...{ id: 30, client: 99, dish: dish?.id ?? '', plain: false, state: 'todo', station: null },
      ...{ grade: 0, garnished: false, until: 0, orphan: false, changed: false, rushed: false },
    });
    standAt(s, 0, def().room.cook[0] ?? '');
    act(s, 0, { type: 'act' });
    expect(state.work[0]?.kind).toBe('gesture');
  }

  it('le mini-jeu commencé garde sa clé: il ne repart pas de zéro (JP01)', () => {
    let since = 0;
    const sim = workThrough(DARK_WAIT_SECONDS - 2, (s) => {
      cooking(s);
      since = stateOf(s).work[0]?.since ?? 0;
      // Presque au bout du délai: le geste se lèverait pendant le noir.
      const work = stateOf(s).work[0];
      if (work === null) throw new Error('aucun travail');
      work.until = s.world.tick + 2 * SIM_HZ;
      Object.assign(s.world.players[0].gesture ?? {}, { until: work.until + 1 });
    });
    light(sim);
    expect(stateOf(sim).work[0]).toMatchObject({ kind: 'gesture', since });
    expect(stateOf(sim).tickets.find((t) => t.id === 30)?.state).toBe('gesture');
  });

  it('une note rendue au noir compte, et le plat cuit sa durée une fois la lumière revenue (JP02)', () => {
    const sim = workThrough(5, cooking);
    act(sim, 0, { type: 'service_gesture', grade: 3 });
    wait(sim, 4);
    const ticket = stateOf(sim).tickets.find((t) => t.id === 30);
    expect(ticket).toMatchObject({ state: 'cooking', grade: 3 });
    light(sim);
    const cook = (ticket?.until ?? 0) - sim.world.tick;
    expect(cook / SIM_HZ).toBeCloseTo(SERVICE.dish.cook, 0);
  });

  it('l’appui de celui qui voit attend, et le dit', () => {
    const { sim } = darkFor(1);
    const [table] = def().room.tables;
    if (table === undefined) throw new Error('aucune table');
    standAt(sim, 0, table.table);
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'service-held' }),
    );
    expect(stateOf(sim).work[0]).toBeNull();
  });
});

it('GE07: la fin annoncée, le geste de cuisine ne se rouvre pas sur l’état d’avant', () => {
  const sim = brasserieAt(content, NOON);
  takeAprons(sim, 1);
  const { tick } = sim.world;
  stateOf(sim).work[0] = {
    ...{ kind: 'gesture', target: def().room.prep[0] ?? '', ticket: null, seed: 5 },
    ...{ since: tick, until: tick + 9999 },
  };
  const { screen, text } = screenOf(sim, 0);
  frames(screen, 1);
  expect(text()).toContain(SERVICE_TEXTS.mise);
  // Chez l'invité, l'événement arrive avant l'état: le service y est encore ouvert.
  const other = brasserieAt(content, NOON);
  takeAprons(other);
  screen.onEvent(finish(other, 0));
  for (let i = 0; i < 40; i++) {
    frames(screen, 1);
    expect(text()).not.toContain(SERVICE_TEXTS.mise);
  }
  screen.dispose();
});

it('GD07: tours de main et patience de secours se règlent dans la fiche', () => {
  const brief = (tricks: number): string => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[2] });
    takeAprons(sim);
    const place = content.places[HAUTEFONTE];
    const sheet = { ...def(), tricks };
    const changed = {
      ...content,
      places: {
        ...content.places,
        [HAUTEFONTE]: { ...place, services: { [SERVICE_ID]: sheet } },
      },
    } as Content;
    installDom();
    const layer = document.createElement('div');
    const screen = createServiceScreen({
      ...{ layer, content: changed, keyTarget: new Keys(), keyLabel: (code: string) => code },
      world: () => sim.world,
      local: () => 0,
      send: () => undefined,
    });
    frames(screen, 1);
    const seen = layer.textContent;
    screen.dispose();
    return seen;
  };
  expect(brief(3)).toContain(SERVICE_TEXTS.brief.salle);
  expect(brief(2)).toContain(SERVICE_TEXTS.tricks.salle);
  const sim = brasserieAt(content, NOON);
  takeAprons(sim);
  const [client] = stateOf(sim).clients;
  if (client === undefined) throw new Error('personne');
  Object.assign(client, {
    type: 'type-disparu',
    state: 'reading',
    table: 1,
    until: sim.world.tick,
  });
  act(sim, 0);
  expect(client.state).toBe('calling');
  expect((client.until - client.since) / SIM_HZ).toBe(def().patience);
});
