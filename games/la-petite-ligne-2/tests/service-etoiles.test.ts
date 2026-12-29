// Midi pile, étoiles 2 à 5 (hautefonte/02, section 3): ce qui les ouvre, le plat imposé, le soir et
// les fêtes, les manies des clients, l'assiette oubliée, les dons de Léonce, le tablier porté, l'aide
// partagée, la reprise en plein service, et le gabarit d'un client avec ses champs facultatifs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { stripComments } from '../outils/nouveau';
import { loadContent, type Content } from '../src/donnees/charger';
import type { ClientTypeDef, ServiceDef } from '../src/donnees/schemas/service';
import type { ServiceClient, ServiceState } from '../src/etat/service';
import { withClients, clientLook } from '../src/rendu/service/clients';
import { APRON, apronPost, withApron } from '../src/rendu/service/tablier';
import { bondOf } from '../src/simulation/dialogues/amitie';
import { botAct, createMinigame } from '../src/simulation/cuisine/minijeu';
import { isKnown } from '../src/simulation/cuisine/recettes';
import { SIM_DT, SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { hasPiece } from '../src/simulation/regles/recompenses';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import {
  closedReason,
  currentSlot,
  levelOf,
  serviceOf,
  serviceView,
} from '../src/simulation/service/lecture';
import { offerAt } from '../src/simulation/service/offres';
import { SERVICE } from '../src/simulation/service/reglages';
import { tipFor } from '../src/simulation/service/moteur';
import { HAUTEFONTE, hautefonteFiles, resumed } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import { brasserieAt, SERVICE_ID, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { ATTENTIVE, playService, standAt } from './aides-service';

const NOON = 720;
const EVENING = 1140;
const SATURDAY = 6;
/** Dimanche 14 de la première saison: jour de fête à Hautefonte. */
const FEAST = 14;

/** Le lieu ne se fabrique qu'une fois pour tout le fichier; un essai en retouche une copie. */
let files: Awaited<ReturnType<typeof hautefonteFiles>>;
let content: Content;
beforeAll(async () => {
  files = await hautefonteFiles();
  content = loadContent(files);
}, 30_000);

/**
 * Hautefonte dont il ne reste que les meubles autour de la brasserie: même carte, mêmes habitants,
 * même salle. Pour un service entier, dont personne ne sort.
 */
function brasserieOnly(): Content {
  const place = content.places[HAUTEFONTE];
  const pass = place?.map.objects.find((o) => o.id === def().room.pass);
  if (place === undefined || pass === undefined) throw new Error('brasserie absente');
  const objects = place.map.objects.filter((o) => Math.hypot(o.x - pass.x, o.y - pass.y) < 30);
  const map = { ...place.map, objects };
  return { ...content, places: { ...content.places, [HAUTEFONTE]: { ...place, map } } };
}

type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;
const of = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Of<T>[] =>
  events.filter((e): e is Of<T> => e.type === type);

function def(from: Content = content): ServiceDef {
  const found = from.places[HAUTEFONTE]?.services[SERVICE_ID];
  if (found === undefined) throw new Error('service absent');
  return found;
}
const typeOf = (id: string): ClientTypeDef => {
  const found = content.places[HAUTEFONTE]?.clients[id];
  if (found === undefined) throw new Error(`client ${id}`);
  return found;
};
function stateOf(sim: Sim): ServiceState {
  const found = sim.world.places[HAUTEFONTE]?.service;
  if (found === undefined) throw new Error('aucun service');
  return found;
}
const fact = (sim: Sim, key: string): unknown =>
  recall(sim.world, `services.${SERVICE_ID}.${key}`)?.v;
const table = (n: number): string => def().room.tables[n - 1]?.table ?? '';

function opened(
  stars: Stars,
  options: { minutes?: number; day?: number; seed?: number; salle?: 0 | 1; from?: Content } = {},
): Sim {
  const sim = brasserieAt(options.from ?? content, options.minutes ?? NOON, {
    seed: options.seed ?? 7,
    wins: STARS_AT[stars],
    ...(options.day === undefined ? {} : { day: options.day }),
  });
  takeAprons(sim, options.salle ?? 0);
  expect(stateOf(sim)).toMatchObject({ phase: 'open', stars });
  return sim;
}

/** Ferme le service au pas suivant, avec ce compte de clients servis. */
function finish(sim: Sim, served: number): GameEvent[] {
  const state = stateOf(sim);
  state.tally.served = served;
  state.end = sim.world.tick + 1;
  return wait(sim, 0.2);
}

/** Assoit ces clients aux premières tables, qui viennent d'appeler; personne d'autre ne viendra. */
function seatOnly(sim: Sim, types: readonly string[], dish: string): ServiceClient[] {
  const state = stateOf(sim);
  state.clients = types.map((type, i) => ({
    id: i + 1,
    type,
    dish,
    plain: false,
    state: 'calling',
    table: i + 1,
    since: sim.world.tick,
    until: sim.world.tick + 40 * SIM_HZ,
    bread: false,
    copies: null,
    refused: [],
  }));
  for (const t of state.tables) t.state = t.id <= types.length ? 'taken' : 'set';
  return state.clients;
}

function order(sim: Sim, n: number): GameEvent[] {
  standAt(sim, 0, table(n));
  return [...act(sim, 0, { type: 'act' }), ...wait(sim, SERVICE.work.order.seconds + 0.1)];
}

describe('les étoiles', () => {
  it('s’ouvrent au nombre de services réussis: 1, 2, 3, 4 puis 5, avec 8 à 21 clients', () => {
    const at = (wins: number): number[] => {
      const level = levelOf(brasserieAt(content, NOON, { wins }), def());
      return [level.stars, level.clients];
    };
    expect([0, 1, 2, 3, 4, 6, 7, 10, 11, 40].map(at)).toEqual([
      [1, 8],
      [1, 8],
      [2, 14],
      [2, 14],
      [3, 16],
      [3, 16],
      [4, 20],
      [4, 20],
      [5, 21],
      [5, 21],
    ]);
  });

  it('un service réussi compte et annonce l’étoile suivante; un service raté ne coûte rien', () => {
    const sim = opened(1);
    remember(contextOf(sim), `services.${SERVICE_ID}.reussis`, 1, 'duo');
    expect(of(finish(sim, 6), 'service_ended')[0]).toMatchObject({ stars: 1, rise: 2 });
    expect(fact(sim, 'reussis')).toBe(2);
    const missed = opened(1);
    expect(of(finish(missed, 5), 'service_ended')[0]).toMatchObject({ rise: null });
    expect(fact(missed, 'reussis')).toBe(0);
    expect(fact(missed, 'faits')).toBe(1);
  });

  it('quatre types à deux étoiles, six à partir de trois, tous attendus en un service', () => {
    const cast = (stars: Stars): string[] =>
      [...new Set(stateOf(opened(stars)).clients.map((c) => c.type))].sort();
    expect(cast(2)).toEqual(['amoureux', 'dame-au-chapeau', 'gourmand', 'petit-garcon']);
    const six = ['amoureux', 'critique', 'dame-au-chapeau', 'gourmand', 'petit-garcon', 'presse'];
    for (const stars of [3, 4, 5] as const) expect(cast(stars)).toEqual(six);
  });

  it('un plat imposé s’ajoute à l’ardoise à trois étoiles, connu ou non, et se voit aux deux postes', () => {
    expect(stateOf(opened(2)).imposed).toBeNull();
    const sim = opened(3);
    const { menu, imposed } = stateOf(sim);
    expect(menu).toHaveLength(4);
    expect(def().impose).toContain(imposed);
    expect(menu.at(-1)).toBe(imposed);
    const recipe = content.recipes[imposed ?? ''];
    const lines = ([0, 1] as const).map((p) => serviceView(sim, p)?.board.find((l) => l.imposed));
    expect(lines[0]?.text).toBe(recipe?.service?.hint);
    expect(lines[1]?.text).toBe(recipe?.name);
    const cries = of(wait(sim, SERVICE.imposedAt + 0.5), 'service_shout');
    expect(cries.map((e) => e.moment)).toContain('imposed');
  });
});

describe('le service du soir et la soirée spéciale', () => {
  const reason = (minutes: number, day: number, stars: Stars): string | null =>
    closedReason(brasserieAt(content, minutes, { day, wins: STARS_AT[stars] }), def());

  it('le soir en semaine, à quatre étoiles; le quatorze de la saison, la fête', () => {
    expect(reason(EVENING, 9, 4)).toBeNull();
    expect(reason(EVENING, 9, 3)).toBe('service-hours');
    expect(reason(EVENING, SATURDAY, 4)).toBe('service-hours');
    expect(reason(EVENING + 70, 9, 4)).toBe('service-too-late');
    const feast = brasserieAt(content, EVENING, { day: FEAST, wins: STARS_AT[4] });
    expect(currentSlot(feast, def())).toMatchObject({ session: { id: 'fete' }, reason: null });
    expect(reason(EVENING, FEAST + 7, 4)).toBe('service-hours');
  });

  it('midi puis soir le même jour, chacun une fois, et le soir finit à 21 h', () => {
    const sim = opened(4);
    finish(sim, 20);
    expect(closedReason(sim, def())).toBe('service-done-today');
    sim.world.minutes = EVENING;
    expect(closedReason(sim, def())).toBeNull();
    takeAprons(sim, 1);
    const state = stateOf(sim);
    expect(state.session).toBe('soir');
    expect((state.end - state.start) / SIM_HZ).toBeCloseTo(250, 0);
    expect(state.clients).toHaveLength(20);
    // Les cheminots dînent après le dernier train.
    expect(state.clients.some((c) => c.type === 'cheminot')).toBe(true);
    expect(serviceView(sim, 0)?.name).toBe('Service du soir');
    expect(of(finish(sim, 20), 'service_ended')[0]).toMatchObject({ finished: true });
    expect([fact(sim, 'faits'), fact(sim, 'faits-soir')]).toEqual([STARS_AT[4] + 1, 1]);
    expect(closedReason(sim, def())).toBe('service-done-today');
  });

  it('soirée spéciale: le toast de Léonce rend leur patience à tous ceux qui attendent', () => {
    const sim = opened(4, { minutes: EVENING, day: FEAST });
    const state = stateOf(sim);
    const [client] = seatOnly(sim, ['gourmand'], 'soupe-de-legumes');
    if (client === undefined) throw new Error('personne');
    client.until = sim.world.tick + 3 * SIM_HZ;
    state.start = sim.world.tick - Math.ceil((state.end - sim.world.tick) * 9);
    const events = wait(sim, 0.2);
    expect(of(events, 'service_shout').map((e) => e.moment)).toContain('toast');
    expect(client.until - sim.world.tick).toBeGreaterThan(40 * SIM_HZ);
    expect(state.toasted).toBe(true);
  });
});

describe('les clients et leurs manies', () => {
  it('chaque type a sa réplique d’arrivée, d’attente, servi, parti et perdu, toutes différentes', () => {
    const types = Object.values(content.places[HAUTEFONTE]?.clients ?? {});
    expect(types.length).toBeGreaterThanOrEqual(8);
    const said = types.flatMap((c) => [c.arrival, c.tic, c.served, c.departure, c.lost]);
    for (const line of said) expect(line?.length ?? 0).toBeGreaterThan(8);
    expect(new Set(said).size).toBe(said.length);
  });

  it('la dame au chapeau change d’avis une fois: ticket et vignette changent ensemble', () => {
    const sim = opened(2);
    const [lady] = seatOnly(sim, ['dame-au-chapeau'], 'sandre-meuniere');
    order(sim, 1);
    const events = wait(sim, 8);
    const [change] = of(events, 'service_changed');
    expect(change).toMatchObject({ plain: true, table: 1, to: 1 });
    expect(of(wait(sim, 8), 'service_changed')).toHaveLength(0);
    const salle = serviceView(sim, 0);
    const cuisine = serviceView(sim, 1);
    if (salle?.post !== 'salle' || cuisine?.post !== 'cuisine') throw new Error('postes');
    expect(lady?.plain).toBe(true);
    expect(salle.tables[0]?.client?.order).toBe('un poisson, sans citron, pour la dame au chapeau');
    expect(cuisine.tickets[0]).toMatchObject({
      text: 'Sandre meunière, sans citron',
      changed: true,
    });
  });

  it('le petit garçon prend « la même chose que la dame », à la garniture près', () => {
    const sim = opened(2);
    const [lady, kid] = seatOnly(sim, ['dame-au-chapeau', 'petit-garcon'], 'sandre-meuniere');
    order(sim, 1);
    order(sim, 2);
    expect(kid).toMatchObject({ dish: lady?.dish, plain: !(lady?.plain ?? true), copies: 1 });
    const view = serviceView(sim, 0);
    if (view?.post !== 'salle') throw new Error('poste');
    expect(view.tables[1]?.client?.order).toBe(
      'la même chose que la dame au chapeau, mais sans citron, pour le petit garçon',
    );
    // La dame partie, la vignette redit le plat.
    if (lady !== undefined) lady.state = 'gone';
    const after = serviceView(sim, 0);
    expect(after?.post === 'salle' && after.tables[1]?.client?.order).toBe(
      'un poisson, sans citron, pour le petit garçon',
    );
  });

  it('le pressé s’entend jusqu’en cuisine, et la salle peut relancer un autre ticket', () => {
    const sim = opened(3);
    const clients = seatOnly(sim, ['gourmand', 'presse', 'critique'], 'soupe-de-legumes');
    for (const n of [1, 2, 3]) order(sim, n);
    const state = stateOf(sim);
    const ticketOf = (n: number): number =>
      state.tickets.find((t) => t.client === clients[n - 1]?.id)?.id ?? 0;
    const stove = def().room.cook[0] ?? '';
    // Le pressé est marqué, mais c'est la cuisine qui décide: le plus ancien par défaut.
    const marked = (): number[] => {
      const view = serviceView(sim, 1);
      if (view?.post !== 'cuisine') throw new Error('pas en cuisine');
      return view.tickets.filter((t) => t.rushed).map((t) => t.number);
    };
    expect(marked()).toEqual([ticketOf(2)]);
    expect(offerAt(sim, 1, stove)?.ticket).toBe(ticketOf(1));
    standAt(sim, 1, stove);
    act(sim, 1, { type: 'service_pick', step: 1 });
    expect(offerAt(sim, 1, stove)?.ticket).toBe(ticketOf(2));
    act(sim, 1, { type: 'service_pick', step: 1 });
    expect(offerAt(sim, 1, stove)?.ticket).toBe(ticketOf(3));
    const critic = clients[2];
    if (critic === undefined) throw new Error('personne');
    critic.since = sim.world.tick - 30 * SIM_HZ;
    critic.until = sim.world.tick + 10 * SIM_HZ;
    standAt(sim, 0, table(3));
    expect(offerAt(sim, 0, table(3))).toMatchObject({ act: 'rush' });
    expect(of(act(sim, 0, { type: 'act' }), 'service_rushed')[0]).toMatchObject({ to: 1 });
    // La relance se voit en cuisine; elle ne fait rien passer devant.
    expect(state.tickets.find((t) => t.id === ticketOf(3))?.rushed).toBe(true);
    expect(marked()).toEqual([ticketOf(2), ticketOf(3)]);
    state.pick[1] = null;
    expect(offerAt(sim, 1, stove)?.ticket).toBe(ticketOf(1));
  });

  it('la cuisine peut cuire le deuxième ticket avant le premier, qui reste offert ensuite', () => {
    const sim = opened(3);
    const clients = seatOnly(sim, ['gourmand', 'presse'], 'soupe-de-legumes');
    for (const n of [1, 2]) order(sim, n);
    const state = stateOf(sim);
    const [first, second] = clients.map((c) => state.tickets.find((t) => t.client === c.id));
    if (first === undefined || second === undefined) throw new Error('tickets absents');
    // Deux plats: à trois étoiles, deux tickets du même plat partiraient ensemble.
    second.dish = 'tartine-grillee';
    const [stove = '', other = ''] = def().room.cook;
    standAt(sim, 1, stove);
    act(sim, 1, { type: 'service_pick', step: 1 });
    act(sim, 1, { type: 'act' });
    expect([first.state, second.state]).toEqual(['todo', 'gesture']);
    act(sim, 1, { type: 'service_gesture_cancel' });
    second.state = 'cooking';
    second.station = stove;
    expect(offerAt(sim, 1, other)).toMatchObject({ act: 'start-dish', ticket: first.id });
  });

  it('deux tickets du même plat partent d’un seul geste, à partir de trois étoiles', () => {
    for (const [stars, both] of [
      [2, false],
      [3, true],
    ] as const) {
      const sim = opened(stars);
      seatOnly(sim, ['gourmand', 'amoureux'], 'soupe-de-legumes');
      order(sim, 1);
      order(sim, 2);
      const state = stateOf(sim);
      // Même plat, garniture différente: les commandes restent distinctes.
      for (const [i, t] of state.tickets.entries())
        Object.assign(t, { dish: 'soupe-de-legumes', plain: i === 1 });
      standAt(sim, 1, def().room.cook[0] ?? '');
      act(sim, 1, { type: 'act' });
      expect(state.tickets.every((t) => t.state === 'gesture')).toBe(both);
      wait(sim, 4);
      act(sim, 1, { type: 'service_gesture', grade: 3 });
      expect(state.tickets.filter((t) => t.state === 'cooking')).toHaveLength(both ? 2 : 1);
    }
  });

  it('le critique: tout ou rien, et son mot à la fermeture', () => {
    const best = { patience: 0.3, grade: 3, liked: false, garnishOk: true, cold: false } as const;
    expect(tipFor(def(), { ...best, strict: true })).toBe(def().tip.max);
    expect(tipFor(def(), { ...best, grade: 2, strict: true })).toBe(def().tip.min);
    expect(typeOf('critique').quirks?.strict).toBe(true);
    const sim = opened(3);
    stateOf(sim).review = { type: 'critique', good: true };
    expect(of(finish(sim, 16), 'service_ended')[0]?.review).toEqual({
      type: 'critique',
      good: true,
    });
  });

  it('les deux amoureux s’assoient face à face, chacun son visage', () => {
    const sim = opened(2);
    seatOnly(sim, ['amoureux'], 'soupe-de-legumes');
    const place = sim.world.places[HAUTEFONTE];
    if (place === undefined) throw new Error('lieu absent');
    const drawn = Object.entries(withClients(content, sim.world, place, 0).villagers).filter(
      ([id]) => id.startsWith('client.amoureux'),
    );
    expect(drawn).toHaveLength(2);
    const [a, b] = drawn;
    if (a === undefined || b === undefined) throw new Error('couple');
    expect(Math.abs(a[1].body.y - b[1].body.y)).toBeGreaterThan(1);
    expect(clientLook(content, HAUTEFONTE, a[0])?.look).not.toEqual(
      clientLook(content, HAUTEFONTE, b[0])?.look,
    );
    // En cuisine, on ne les voit pas.
    expect(withClients(content, sim.world, place, 1)).toBe(place);
  });
});

describe('l’assiette oubliée', () => {
  it('reste sous sa cloche, ressort deux services plus tard, et nourrit qui n’a rien commandé', () => {
    const sim = opened(1);
    const plate = { dish: 'soupe-de-legumes', plain: false, state: 'pass', station: null } as const;
    stateOf(sim).tickets.push({
      ...plate,
      id: 5,
      client: 1,
      grade: 3,
      garnished: true,
      until: 0,
      orphan: false,
      changed: false,
      rushed: false,
    });
    finish(sim, 6);
    expect(fact(sim, 'cloche')).toBe('soupe-de-legumes');
    const again = (): ServiceState => {
      sim.world.common.day += 1;
      sim.world.minutes = NOON;
      takeAprons(sim);
      return stateOf(sim);
    };
    expect(again().bell).toBeNull();
    finish(sim, 6);
    const state = again();
    expect(state.bell).toEqual({ dish: 'soupe-de-legumes', state: 'hidden' });
    seatOnly(sim, ['gourmand'], 'sandre-meuniere');
    state.start = sim.world.tick - 150 * SIM_HZ;
    expect(of(wait(sim, 0.2), 'service_bell').map((e) => e.what)).toEqual(['out']);
    expect(serviceView(sim, 1)?.bell).toBe(true);
    standAt(sim, 0, def().room.pass);
    act(sim, 0, { type: 'act' });
    expect(state.carry[0]).toEqual({ what: 'bell' });
    // Lâchée, elle retourne sous sa cloche: elle a l'habitude d'attendre.
    act(sim, 0, { type: 'service_drop' });
    expect(state.bell?.state).toBe('pass');
    act(sim, 0, { type: 'act' });
    standAt(sim, 0, table(1));
    const eaten = of(act(sim, 0, { type: 'act' }), 'service_bell');
    expect(eaten[0]).toMatchObject({ what: 'eaten', tip: def().tip.min, table: 1 });
    expect(state).toMatchObject({ tickets: [], tally: { served: 1 }, bell: { state: 'eaten' } });
    expect(state.clients[0]?.state).toBe('eating');
    expect(fact(sim, 'cloche')).toBeUndefined();
  });
});

describe('ce que Léonce donne', () => {
  it('le croque après le troisième midi en jeu libre, et il se cuisine', () => {
    const recipe = content.recipes['croque-du-terminus'];
    if (recipe === undefined) throw new Error('recette absente');
    const early = opened(1);
    remember(contextOf(early), `services.${SERVICE_ID}.faits`, 2, 'duo');
    finish(early, 8);
    expect(isKnown(early.world, recipe)).toBe(false);
    const sim = opened(1);
    remember(contextOf(sim), `services.${SERVICE_ID}.faits`, 3, 'duo');
    finish(sim, 8);
    expect(isKnown(sim.world, recipe)).toBe(true);
    // Au feu de la brasserie, une fois le service fini, avec de vrais gestes.
    const stove = def().room.cook[0] ?? '';
    const me = sim.world.players[0];
    for (const { item, count } of recipe.inputs) addItem(content, me, item, count);
    standAt(sim, 0, stove);
    const events = act(sim, 0, { type: 'cook_start', target: stove, recipe: recipe.id });
    const [started] = of(events, 'cook_started');
    if (started === undefined) throw new Error(`pas de départ: ${JSON.stringify(events)}`);
    const game = createMinigame({
      steps: recipe.steps ?? [],
      seed: started.seed,
      windowScale: 1,
    });
    for (let i = 0; i < 60 * SIM_HZ && !game.view().finished; i++) {
      botAct(game);
      const grade = game.update(SIM_DT);
      if (grade === null) wait(sim, SIM_DT);
      else act(sim, 0, { type: 'cook_step', grade });
    }
    expect(countItem(me, 'croque-du-terminus')).toBe(1);
  });

  it('le tablier du Terminus aux deux joueurs, et son amitié à chaque service', () => {
    const sim = opened(1);
    remember(contextOf(sim), `services.${SERVICE_ID}.reussis`, 2, 'duo');
    const before = ([0, 1] as const).map((p) => bondOf(sim, 'leonce', p));
    finish(sim, 10);
    const { finished, success } = def().bond ?? { finished: 0, success: 0 };
    expect(finished + success).toBeGreaterThan(0);
    for (const p of [0, 1] as const) {
      expect(hasPiece(sim.world, APRON.piece, p)).toBe(true);
      // Le bien-être du joueur y ajoute sa part (`addBond`).
      expect(bondOf(sim, 'leonce', p) - (before[p] ?? 0)).toBeGreaterThanOrEqual(
        finished + success,
      );
    }
  });

  it('pendant le service, chacun porte le tablier de son poste, chez les deux joueurs', () => {
    const sim = opened(1);
    expect(content.catalogue.pieces.some((p) => p.id === APRON.piece)).toBe(true);
    expect(([0, 1] as const).map((p) => apronPost(content, sim.world, p))).toEqual([
      'salle',
      'cuisine',
    ]);
    const look = { shape: 'adult-f-slim', skin: 0, pieces: [] };
    const scarf = { slot: 'accessory' as const, id: 'accessory-scarf', colors: [0, 0] };
    const worn = withApron({ ...look, pieces: [scarf] }, 'salle');
    expect(worn.pieces.map((p) => p.id)).toEqual([APRON.piece]);
    expect(withApron(look, 'cuisine').pieces[0]?.colors).not.toEqual(worn.pieces[0]?.colors);
    finish(sim, 6);
    expect(apronPost(content, sim.world, 0)).toBeNull();
    expect(withApron(look, null)).toBe(look);
  });
});

describe('à deux machines', () => {
  it('aide partagée: le plus haut réglage des deux, le même chiffre à l’écran des deux', () => {
    const sim = brasserieAt(content, NOON, { wins: STARS_AT[3] });
    const bench = createBench(sim, content, FAST, 5);
    const [host, guest] = bench.sides;
    host.send({ type: 'set_assist', level: 'nudge' });
    guest.send({ type: 'set_assist', level: 'big' });
    bench.run(500);
    takeAprons(sim, 1);
    bench.run(500);
    const seen = guest.world();
    if (seen === null) throw new Error('invité sans monde');
    expect(stateOf(sim).patience).toBe(1.5);
    expect(serviceView(sim, 0)?.assist).toBe(50);
    expect(serviceView({ content, world: seen }, 1)?.assist).toBe(50);
    expect(seen.places[HAUTEFONTE]?.service).toEqual(stateOf(sim));
    bench.dispose();
    const light = brasserieAt(content, NOON);
    act(light, 1, { type: 'set_assist', level: 'nudge' });
    takeAprons(light);
    expect(stateOf(light).patience).toBe(1.25);
  }, 20_000);

  it('trois étoiles, l’invité mène: sauvé en plein coup de feu, repris au même point, fini à 14 h', () => {
    const start = opened(3, { salle: 1, seed: 3, from: brasserieOnly() });
    const first = playService(start, ATTENTIVE, (s) => {
      const state = serviceOf(s)?.state;
      return state !== undefined && state.tickets.length >= 2 && state.tally.served >= 6;
    });
    const before = structuredClone(stateOf(start));
    const sim = resumed(start);
    expect(stateOf(sim)).toEqual(before);
    const second = playService(sim, ATTENTIVE);
    const [end] = of(second.events, 'service_ended');
    expect(end).toMatchObject({ finished: true, expected: 16, stars: 3 });
    expect(end?.served).toBeGreaterThanOrEqual(15);
    const served = of([...first.events, ...second.events], 'service_served');
    const bell = of([...first.events, ...second.events], 'service_bell');
    expect(served.length + bell.filter((e) => e.what === 'eaten').length).toBe(end?.served);
  }, 20_000);
});

describe('le gabarit d’un type de client', () => {
  it('avec ses champs facultatifs: il vient à ses étoiles, copie, et parle à la première bouchée', () => {
    const template = JSON.parse(
      stripComments(
        readFileSync(
          path.join(import.meta.dirname, '../donnees/_gabarits/client-type.jsonc'),
          'utf8',
        ),
      ),
    ) as Record<string, unknown>;
    const added = loadContent({
      ...files,
      [`lieux/${HAUTEFONTE}/clients/exemple-client.json`]: {
        ...template,
        served: 'Je note: chaud.',
        stars: { from: 3, to: 3 },
      },
    });
    const has = (stars: Stars): boolean => {
      const sim = brasserieAt(added, NOON, { wins: STARS_AT[stars] });
      takeAprons(sim);
      return stateOf(sim).clients.some((c) => c.type === 'exemple-client');
    };
    expect([has(2), has(3), has(4)]).toEqual([false, true, false]);
  }, 20_000);

  it('une manie mal remplie se dit au chargement', () => {
    const file = `lieux/${HAUTEFONTE}/clients/gourmand.json`;
    // Les deux fautes d'un coup: le chargement les dit toutes, et ne se refait pas.
    const load = (): Content =>
      loadContent({
        ...files,
        [file]: { ...files[file], quirks: { copies: 'personne', whim: 5 } },
      });
    let said = '';
    try {
      load();
    } catch (error) {
      said = String(error);
    }
    expect(said).toContain('copie un type de client inconnu');
    expect(said).toContain('sans le dire');
  }, 20_000);
});
