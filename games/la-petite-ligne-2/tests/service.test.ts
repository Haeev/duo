// Midi pile (hautefonte/02, section 3): le service du midi à deux postes. Un service entier joué
// par deux robots, ce que chaque poste voit, l'échange, l'invité, la reprise, l'aide partagée, les
// heures, et le gabarit d'un type de client.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { stripComments } from '../outils/nouveau';
import { loadContent, type Content } from '../src/donnees/charger';
import type { ServiceDef } from '../src/donnees/schemas/service';
import type { ServiceState } from '../src/etat/service';
import { recall } from '../src/simulation/regles/memoire';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { arrivalPlan, tipFor } from '../src/simulation/service/moteur';
import { withClients } from '../src/rendu/service/clients';
import { closedReason, serviceOf, serviceView } from '../src/simulation/service/lecture';
import { SERVICE } from '../src/simulation/service/reglages';
import { HAUTEFONTE, hautefonteFiles, resumed } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import { brasserieAt, brasserieOnly, HOOKS, SERVICE_ID, takeAprons } from './aides-midi';
import { playService, standAt } from './aides-service';

const NOON = 720;

type Files = Awaited<ReturnType<typeof hautefonteFiles>>;
/** Le lieu ne se fabrique qu'une fois pour tout le fichier; un essai en retouche une copie. */
let files: Files;
let content: Content;
/** La brasserie seule: même service, cinq fois moins de calcul (`service-brasserie-seule`). */
let alone: Content;
beforeAll(async () => {
  files = await hautefonteFiles();
  content = loadContent(files);
  alone = brasserieOnly(content);
}, 30_000);

/** Le jeu avec Hautefonte ouvert, après cette retouche de ses fiches. */
function edited(edit: (files: Files) => void): Content {
  const copy = structuredClone(files);
  edit(copy);
  return loadContent(copy);
}

function def(from: Content = content): ServiceDef {
  const found = from.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
}
function stateOf(sim: Sim): ServiceState {
  const found = sim.world.places[HAUTEFONTE]?.service;
  if (found === undefined) throw new Error('aucun service');
  return found;
}
type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;
const of = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Of<T>[] =>
  events.filter((e): e is Of<T> => e.type === type);
const refusals = (events: readonly GameEvent[]): string[] =>
  of(events, 'refused').map((e) => e.reason);

function opened(minutes = NOON, salle: 0 | 1 = 0, seed = 7): Sim {
  const sim = brasserieAt(alone, minutes, { seed });
  takeAprons(sim, salle);
  expect(stateOf(sim).phase).toBe('open');
  return sim;
}

/** Contrôle un service fini: tous servis ou presque, échange fait, pourboires dans les poches. */
function checkEnd(sim: Sim, events: readonly GameEvent[], money: readonly number[]): void {
  const [end] = of(events, 'service_ended');
  expect(end).toMatchObject({ finished: true, expected: 8, lost: 0, record: true });
  expect(end?.served).toBeGreaterThanOrEqual(6);
  const served = of(events, 'service_served');
  expect(served).toHaveLength(end?.served ?? -1);
  // Les pourboires sont ceux des tables, plus la prime de calme, partagés sans perte.
  const tables = served.reduce((sum, e) => sum + e.tip, 0);
  expect(end?.tips).toBe(tables + (end?.bonus ?? 0));
  expect((end?.shares[0] ?? 0) + (end?.shares[1] ?? 0)).toBe(end?.tips);
  expect(sim.world.players.map((p) => p.money)).toEqual(
    money.map((m, i) => m + (end?.shares[i] ?? 0)),
  );
  for (const e of served) {
    expect(e.tip).toBeGreaterThanOrEqual(def().tip.min);
    expect(e.tip).toBeLessThanOrEqual(def().tip.max);
  }
  expect(of(events, 'service_swap').filter((e) => e.what === 'done')).toHaveLength(1);
  expect(serviceOf(sim)).toBeNull();
}

describe('un service complet, à deux', () => {
  it('va des tabliers à 14 h, avec l’échange et les pourboires', () => {
    const sim = opened();
    const money = sim.world.players.map((p) => p.money);
    const { events } = playService(sim);
    checkEnd(sim, events, money);
    // 14 h, à la minute près.
    expect(sim.world.minutes).toBeGreaterThanOrEqual(839);
    expect(sim.world.minutes).toBeLessThan(841);
  }, 30_000);

  it('se joue aussi quand l’invité mène: il ouvre, tient la salle et lance l’échange', () => {
    const sim = opened(NOON, 1, 11);
    expect(stateOf(sim).posts).toEqual(['cuisine', 'salle']);
    const money = sim.world.players.map((p) => p.money);
    checkEnd(sim, playService(sim).events, money);
  }, 30_000);

  it('le numéro d’un ticket n’est jamais celui de sa table', () => {
    const sim = opened(NOON, 0, 3);
    playService(sim, undefined, (s) => {
      const state = serviceOf(s)?.state;
      for (const t of state?.tickets ?? []) {
        const table = state?.clients.find((c) => c.id === t.client)?.table;
        expect(t.id).not.toBe(table);
      }
      return false;
    });
    expect.hasAssertions();
  }, 30_000);
});

describe('chaque poste ne reçoit que ses informations', () => {
  it('la salle n’a pas le texte des tickets, la cuisine n’a ni tables ni clients', () => {
    const sim = opened();
    const place = content.places[HAUTEFONTE];
    const dishes = Object.values(content.recipes)
      .filter((r) => r.service !== undefined)
      .map((r) => r.name.toLowerCase());
    const people = Object.values(place?.clients ?? {}).flatMap((c) => [c.name, c.tic, c.arrival]);
    const furniture = def().room.tables.flatMap((t) => [t.table, t.seat]);
    expect(dishes.length).toBeGreaterThan(3);
    expect(people.length).toBeGreaterThan(3);
    let looked = 0;
    let withOrder = 0;
    let withTicket = 0;
    playService(sim, undefined, (s) => {
      if (s.world.tick % 15 !== 0) return false;
      for (const p of [0, 1] as const) {
        const view = serviceView(s, p);
        if (view === null) continue;
        looked += 1;
        const seen = JSON.stringify(view).toLowerCase();
        if (view.post === 'salle') {
          expect(view).not.toHaveProperty('tickets');
          expect(view).not.toHaveProperty('plates');
          for (const dish of dishes) expect(seen).not.toContain(dish);
          // Du passe-plat, elle n'a que des numéros.
          expect(view.pass.every((n) => typeof n === 'number')).toBe(true);
          if (view.tables.some((t) => (t.client?.order ?? null) !== null)) withOrder += 1;
        } else {
          expect(view).not.toHaveProperty('tables');
          expect(view).not.toHaveProperty('door');
          expect(view).not.toHaveProperty('tips');
          for (const word of [...people, ...furniture])
            expect(seen).not.toContain(word.toLowerCase());
          if (view.tickets.length > 0) withTicket += 1;
        }
      }
      return false;
    });
    // Le contrôle a bien porté sur des commandes et des tickets.
    expect(looked).toBeGreaterThan(800);
    expect(withOrder).toBeGreaterThan(50);
    expect(withTicket).toBeGreaterThan(50);
  }, 30_000);

  it('la cuisine ne voit aucun client dans la pièce, la salle les voit tous à leur table', () => {
    const sim = opened();
    let seated = 0;
    playService(sim, undefined, (s) => {
      const place = s.world.places[HAUTEFONTE];
      if (place === undefined || s.world.tick % 30 !== 0) return false;
      const people = Object.keys(place.villagers).length;
      for (const p of [0, 1] as const) {
        const drawn = Object.keys(withClients(content, s.world, place, p).villagers).length;
        const inside = stateOf(s).clients.filter(
          (c) => c.state !== 'expected' && c.state !== 'gone',
        ).length;
        expect(drawn - people).toBe(stateOf(s).posts[p] === 'salle' ? inside : 0);
        seated += inside;
      }
      return serviceOf(s)?.state.tally.served === 6;
    });
    expect(seated).toBeGreaterThan(50);
  }, 30_000);

  it('deux commandes ouvertes ensemble ne sont jamais la même', () => {
    for (const seed of [2, 5, 7]) {
      let together = 0;
      playService(opened(NOON, 0, seed), undefined, (s) => {
        const view = ([0, 1] as const)
          .map((p) => serviceView(s, p))
          .find((v) => v?.post === 'salle');
        if (view?.post !== 'salle') return false;
        const orders = view.tables.flatMap((t) =>
          t.client?.state === 'waiting' ? [(t.client.order ?? '').split(', pour ')[0]] : [],
        );
        if (orders.length > 1) together += 1;
        expect(new Set(orders).size, orders.join(' | ')).toBe(orders.length);
        return false;
      });
      // Le cas s'est bien présenté.
      expect(together).toBeGreaterThan(100);
    }
  }, 60_000);

  it('un plat emporté par la salle quitte les papiers de la cuisine', () => {
    const sim = opened();
    playService(sim, undefined, (s) => serviceOf(s)?.state.carry[0]?.what === 'plate');
    const carry = stateOf(sim).carry[0];
    const view = serviceView(sim, 1);
    if (carry?.what !== 'plate' || view?.post !== 'cuisine') throw new Error('mauvais moment');
    expect(view.tickets.map((t) => t.number)).not.toContain(carry.ticket);
  }, 30_000);
});

describe('l’échange de postes', () => {
  function atHooks(): Sim {
    const sim = opened();
    standAt(sim, 0, HOOKS.salle);
    standAt(sim, 1, HOOKS.cuisine);
    return sim;
  }

  it('se fait quand les deux lèvent leur casquette dans les cinq secondes', () => {
    const sim = atHooks();
    act(sim, 0, { type: 'act' });
    expect(serviceView(sim, 1)?.swap).toMatchObject({ mine: false });
    wait(sim, SERVICE.swapSeconds - 0.5);
    expect(of(act(sim, 1, { type: 'act' }), 'service_swap').map((e) => e.what)).toEqual(['done']);
    expect(stateOf(sim).posts).toEqual(['cuisine', 'salle']);
  });

  it('tombe au bout de cinq secondes si l’autre ne suit pas', () => {
    const sim = atHooks();
    expect(SERVICE.swapSeconds).toBe(5);
    act(sim, 0, { type: 'act' });
    const events = wait(sim, SERVICE.swapSeconds + 0.1);
    expect(of(events, 'service_swap').map((e) => e.what)).toEqual(['expired']);
    // L'appui en retard ne fait que relancer une demande.
    expect(of(act(sim, 1, { type: 'act' }), 'service_swap').map((e) => e.what)).toEqual(['asked']);
    expect(stateOf(sim).posts).toEqual(['salle', 'cuisine']);
  });
});

describe('en réseau et après une reprise', () => {
  it('l’invité prend son tablier le premier, sert et voit la même chose que l’hôte', () => {
    const sim = brasserieAt(content, NOON);
    standAt(sim, 0, HOOKS.cuisine);
    standAt(sim, 1, HOOKS.salle);
    const bench = createBench(sim, content, FAST, 5);
    const [host, guest] = bench.sides;
    const ended: GameEvent[] = [];
    guest.onEvent = (e) => {
      if (e.type.startsWith('service_')) ended.push(e);
    };
    bench.run(500);
    guest.send({ type: 'act' });
    bench.run(500);
    expect(guest.world()?.places[HAUTEFONTE]?.service?.posts).toEqual([null, 'salle']);
    host.send({ type: 'act' });
    bench.run(500);
    expect(of(ended, 'service_opened')).toHaveLength(1);
    // Il dresse la première table.
    const table = def().room.tables[0]?.table ?? '';
    standAt(sim, 1, table);
    bench.run(500);
    guest.send({ type: 'act' });
    bench.run(3000);
    expect(stateOf(sim).tables[0]?.state).not.toBe('bare');
    const world = guest.world();
    if (world === null) throw new Error('invité sans monde');
    expect(world.places[HAUTEFONTE]?.service).toEqual(stateOf(sim));
    expect(serviceView({ content, world }, 1)).toMatchObject({ post: 'salle' });
    expect(serviceView({ content, world }, 0)).toMatchObject({ post: 'cuisine' });
    // Il demande l'échange, l'hôte suit.
    standAt(sim, 1, HOOKS.salle);
    bench.run(500);
    guest.send({ type: 'act' });
    bench.run(500);
    host.send({ type: 'act' });
    bench.run(500);
    expect(guest.world()?.places[HAUTEFONTE]?.service?.posts).toEqual(['salle', 'cuisine']);
    bench.dispose();
  }, 30_000);

  it('une partie sauvée en plein service reprend au même point et finit à 14 h', () => {
    const start = opened();
    const money = start.world.players.map((p) => p.money);
    const first = playService(start, undefined, (s) => {
      const state = serviceOf(s)?.state;
      return state !== undefined && state.tickets.length > 0 && state.tally.served >= 3;
    });
    const before = structuredClone(stateOf(start));
    const sim = resumed(start);
    expect(stateOf(sim)).toEqual(before);
    const second = playService(sim);
    checkEnd(sim, [...first.events, ...second.events], money);
  }, 30_000);
});

describe('règles', () => {
  it('l’aide la plus forte des deux joueurs allonge la patience de tous les clients', () => {
    const plain = opened();
    const helped = brasserieAt(content, NOON);
    act(helped, 1, { type: 'set_assist', level: 'big' });
    takeAprons(helped);
    expect(stateOf(plain).patience).toBe(1);
    expect(stateOf(helped).patience).toBe(1.5);
  });

  it('un client perdu ne coûte rien: personne ne sert, rien n’est retiré', () => {
    const sim = opened();
    const money = sim.world.players.map((p) => p.money);
    standAt(sim, 0, def().room.tables[0]?.table ?? '');
    act(sim, 0, { type: 'act' });
    const events: GameEvent[] = [];
    for (let i = 0; i < 300 && serviceOf(sim) !== null; i++) events.push(...wait(sim, 1));
    const [end] = of(events, 'service_ended');
    expect(end?.lost).toBeGreaterThan(0);
    expect(end).toMatchObject({ served: 0, tips: 0, shares: [0, 0], record: false });
    expect(sim.world.players.map((p) => p.money)).toEqual(money);
  }, 30_000);

  it('se refuse hors du créneau, trop tard, sans la consigne, et deux fois le même jour', () => {
    const reason = (sim: Sim): string | null => closedReason(sim, def());
    expect(reason(brasserieAt(content, 600))).toBe('service-hours');
    expect(reason(brasserieAt(content, 790))).toBe('service-too-late');
    expect(reason(brasserieAt(content, NOON, { briefed: false }))).toBe('service-locked');
    const early = brasserieAt(content, 600);
    standAt(early, 0, HOOKS.salle);
    expect(refusals(act(early, 0, { type: 'act' }))).toEqual(['service-hours']);
    expect(serviceOf(early)).toBeNull();
    const sim = opened();
    stateOf(sim).end = sim.world.tick + 1;
    wait(sim, 0.2);
    expect(reason(sim)).toBe('service-done-today');
    // Jeu libre: le lendemain midi, il se rejoue.
    sim.world.common.day += 1;
    sim.world.minutes = NOON;
    expect(reason(sim)).toBeNull();
  });

  it('un joueur sorti plus de douze secondes arrête le service, sans perdre les pourboires', () => {
    const sim = opened();
    stateOf(sim).tally.tips = 200;
    const money = sim.world.players.map((p) => p.money);
    const door =
      content.places[HAUTEFONTE]?.map.points[content.places[HAUTEFONTE].def.station.arrival];
    if (door === undefined) throw new Error('quai absent');
    Object.assign(sim.world.players[1].body, { x: door.x, y: door.y });
    expect(of(wait(sim, SERVICE.leaveSeconds - 1), 'service_ended')).toHaveLength(0);
    const [end] = of(wait(sim, 2), 'service_ended');
    expect(end).toMatchObject({ finished: false, tips: 200, shares: [100, 100] });
    expect(sim.world.players.map((p) => p.money)).toEqual(money.map((m) => m + 100));
    expect(recall(sim.world, 'services.midi-pile.faits')).toBeNull();
  });

  it('les pourboires restent entre les bornes de la fiche, jamais négatifs', () => {
    const best = { patience: 1, grade: 3, liked: true, garnishOk: true, cold: false };
    const worst = { patience: 0, grade: 1, liked: false, garnishOk: false, cold: true };
    expect(tipFor(def(), best)).toBe(def().tip.max);
    expect(tipFor(def(), worst)).toBe(def().tip.min);
    expect(tipFor(def(), { ...best, garnishOk: false })).toBeLessThan(def().tip.max);
  });

  it('un service commencé en retard attend moins de clients', () => {
    expect(arrivalPlan(8, 250).count).toBe(8);
    const late = arrivalPlan(8, 180);
    expect(late.count).toBeLessThan(8);
    expect(late.count).toBeGreaterThanOrEqual(5);
  });
});

describe('le gabarit d’un type de client', () => {
  it('copié tel quel dans clients/, il paraît en service sans autre changement', () => {
    const template = JSON.parse(
      stripComments(
        readFileSync(
          path.join(import.meta.dirname, '../donnees/_gabarits/client-type.jsonc'),
          'utf8',
        ),
      ),
    ) as Record<string, unknown>;
    const added = edited((files) => {
      files[`lieux/${HAUTEFONTE}/clients/exemple-client.json`] = template;
    });
    const sim = brasserieAt(brasserieOnly(added), NOON);
    takeAprons(sim);
    let seen: string | null = null;
    const { events } = playService(sim, undefined, (s) => {
      for (const p of [0, 1] as const) {
        const view = serviceView(s, p);
        if (view?.post !== 'salle') continue;
        const client = view.tables.find((t) => t.client?.name === template.name)?.client;
        const order = client?.order ?? null;
        if (order !== null) seen = order;
      }
      return false;
    });
    expect(of(events, 'service_client').some((e) => e.kind === 'exemple-client')).toBe(true);
    expect(seen).toContain('pour le notaire');
    expect(of(events, 'service_ended')[0]?.served).toBeGreaterThanOrEqual(6);
  }, 60_000);
});
