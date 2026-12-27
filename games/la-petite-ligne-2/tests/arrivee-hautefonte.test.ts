// Hautefonte, début de la suite « Le bureau 512 » (hautefonte/05, étapes `arrivee` et `kiosque`):
// deux joueurs partent d'Aubrune par « En voiture », descendent voie 9 bis à 6 h 30, portent leurs
// valises à la consigne, trouvent Nanou à son kiosque et reçoivent chacun leur plan. Le lieu est
// fermé dans le jeu livré: tout est assemblé en mémoire (`aides-hautefonte.ts`).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { talkView } from '../src/simulation/dialogues/conversation';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { glanceTarget, journal } from '../src/simulation/quetes/lecture';
import { recall as recallFact } from '../src/simulation/regles/memoire';
import { sceneView } from '../src/simulation/scenes/lecture';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { MEMBERS, newSim } from './aides';
import { storyStates, unreachableQuestSpots, unreachableStoryElements } from './aides-acces';
import { ARRIVAL_MINUTE, HAUTEFONTE, openHautefonte, storyFiles } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import { visit } from './aides-visite';

const QUEST = 'le-bureau-512';
const SHOP = 'kiosque-de-la-gare';
const BOTH = [0, 1] as const;

let content: Content;
let place: PlaceContent;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
});

const recall = (world: WorldState, key: string): unknown => recallFact(world, key)?.v;
const passed = (world: WorldState): readonly string[] => world.progress.quests[QUEST]?.passed ?? [];
const plans = (sim: Sim, p: PlayerIndex): number =>
  [...sim.world.players[p].toolbar, ...(sim.world.players[p].bag?.slots ?? [])].filter(
    (stack) => stack?.item === 'plan-de-ville',
  ).length;

/** Chacun de `readers` lit les répliques qui s'adressent à lui, jusqu'à `until`. */
function read(
  sim: Sim,
  until: () => boolean,
  readers: readonly PlayerIndex[] = BOTH,
  seconds = 90,
  heard: readonly [string[], string[]] = [[], []],
): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < seconds * 2 && !until(); i++) {
    events.push(...wait(sim, 0.5));
    for (const p of readers) {
      const view = sceneView(sim.world, content, p);
      if (view?.beat.kind !== 'say' || !view.beat.mine) continue;
      heard[p].push(view.beat.text);
      events.push(...act(sim, p, { type: 'scene_next' }));
    }
  }
  expect(until()).toBe(true);
  return events;
}

const awaiting = (sim: Sim) => (): boolean =>
  sceneView(sim.world, content, 0)?.beat.kind === 'await';

/** Ce joueur marche tout droit vers un point de la carte, comme au clavier. */
function walkTo(sim: Sim, player: PlayerIndex, point: string, near: number): void {
  const to = place.map.points[point];
  if (to === undefined) throw new Error(`point ${point}`);
  const { body } = sim.world.players[player];
  for (let i = 0; i < 600 && Math.hypot(to.x - body.x, to.y - body.y) > near; i++) {
    const go = Math.hypot(to.x - body.x, to.y - body.y);
    const input = idleInput(sim.world.tick);
    input.moveX = (to.x - body.x) / go;
    input.moveY = (to.y - body.y) / go;
    const idle = idleInput(sim.world.tick);
    wait(sim, 0.1, player === 0 ? [input, idle] : [idle, input]);
  }
  expect(Math.hypot(to.x - body.x, to.y - body.y)).toBeLessThanOrEqual(near);
}

/** Du quai d'Aubrune au quai 9 bis, par la vraie scène de départ. */
function arrive(): Sim {
  const sim = newSim(content);
  wait(sim, 0.2);
  const story = sim.world.common.story;
  if (story !== undefined) {
    story.scene = null;
    story.queue = [];
    story.tracked = ['le-train-de-5h12', 'le-train-de-5h12'];
  }
  expect(queueScene(contextOf(sim), 'en-voiture', 0, HOOKS)).toBe(true);
  read(sim, () => sim.world.common.phase === 'travel');
  for (const p of BOTH) act(sim, p, { type: 'place_loaded', place: HAUTEFONTE });
  for (const p of BOTH) act(sim, p, { type: 'act' });
  for (let i = 0; i < 100 && sim.world.common.phase !== 'day'; i++) wait(sim, 0.1);
  expect(sim.world.common).toMatchObject({ phase: 'day', place: HAUTEFONTE });
  return sim;
}

/** L'étape `arrivee` jouée jusqu'au bout: la scène, le quai, la consigne. */
function throughArrival(readers: readonly PlayerIndex[] = BOTH): Sim {
  const sim = arrive();
  read(sim, awaiting(sim), readers, 200);
  walkTo(sim, readers[0] ?? 0, 'tete-quais', 3);
  read(sim, () => passed(sim.world).includes('arrivee'), readers);
  return sim;
}

/** Parle à Nanou et suit la conversation jusqu'à sa dernière page. */
function askNanou(sim: Sim, player: PlayerIndex, choice: string): string[] {
  visit(sim, player, 'nanou');
  act(sim, player, { type: 'act' });
  wait(sim, 0.5);
  const said: string[] = [];
  for (let i = 0; i < 20; i++) {
    const view = talkView(content, sim.world, player);
    if (view === null) break;
    if (view.options.length === 0) {
      said.push(view.text ?? '');
      act(sim, player, { type: 'talk_next' });
    } else {
      const option = view.options.find((o) => o.id === choice) ?? view.options.at(-1);
      if (option === undefined) throw new Error('choix vide');
      act(sim, player, { type: 'talk_choose', option: option.id });
    }
    wait(sim, 0.3);
  }
  expect(talkView(content, sim.world, player)).toBeNull();
  return said;
}

function resumed(sim: Sim): Sim {
  const snapshot = snapshotOf(sim.world, content);
  const data = JSON.parse(JSON.stringify(snapshot.data)) as unknown;
  const result = restoreWorld(content, { dataSchema: snapshot.dataSchema, data }, MEMBERS);
  if (!result.ok) throw new Error(result.reason);
  return createSim(content, result.world);
}

describe('l’arrivée à Hautefonte et le kiosque, à deux', () => {
  it('se jouent d’Aubrune jusqu’au plan de la ville', () => {
    const sim = arrive();
    // Ils suivaient une suite d'Aubrune: celle du lieu où ils arrivent prend la main.
    wait(sim, 0.5);
    expect(sim.world.common.story?.tracked).toEqual([QUEST, QUEST]);
    expect(sim.world.minutes).toBeGreaterThanOrEqual(ARRIVAL_MINUTE);
    expect(sim.world.minutes).toBeLessThan(ARRIVAL_MINUTE + 5);

    // L'autorail est à quai, le Contrôleur descend du marchepied; la scène donne à chacun sa moitié.
    wait(sim, 1);
    expect(recall(sim.world, 'hautefonte.acte1.arrivee')).toBe('ouvert');
    const heard: [string[], string[]] = [[], []];
    read(sim, awaiting(sim), BOTH, 90, heard);
    const only = (p: PlayerIndex): string[] =>
      heard[p].filter((text) => !heard[p === 0 ? 1 : 0].includes(text));
    expect([only(0), only(1)]).toEqual([
      [expect.stringContaining('aiguille')],
      [expect.stringContaining('horaire')],
    ]);
    expect(heard[0]).toContain('« Départs: néant. »');

    // La valise jusqu'à la consigne: tant que personne n'y est, l'étape attend.
    wait(sim, 2);
    expect(passed(sim.world)).toEqual([]);
    walkTo(sim, 1, 'tete-quais', 3);
    const events = read(sim, () => passed(sim.world).includes('arrivee'));
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'quest_step_done', step: 'arrivee' }),
    );

    // Le carnet des deux donne la suite, et le coup d'œil mène à Nanou.
    for (const p of BOTH) {
      const entry = journal(sim.world, content, p).find((e) => e.quest === QUEST);
      expect(JSON.stringify(entry)).toContain('Demande ton chemin à la kiosquière');
      expect(glanceTarget(sim.world, content, p)?.target).toMatchObject({ id: 'nanou' });
    }

    expect(plans(sim, 0) + plans(sim, 1)).toBe(0);
    const said = askNanou(sim, 0, 'siege');
    expect(said.at(-1)).toContain('Les gardes ne paient pas le premier plan');
    wait(sim, 0.5);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque']);
    expect(recall(sim.world, 'hautefonte.acte1.kiosque')).toBe('fait');
    // La récompense est aux deux, même si un seul a parlé.
    expect([plans(sim, 0), plans(sim, 1)]).toEqual([1, 1]);

    // L'autre peut parler à Nanou: elle a sa vie, pas une seconde fois l'accueil ni un second plan.
    const daily = askNanou(sim, 1, 'leave');
    expect(daily.length).toBeGreaterThan(0);
    expect(daily).not.toContain(said[0]);
    expect(plans(sim, 1)).toBe(1);
  }, 20_000);

  it('l’invité mène l’étape: les deux machines ont la même progression', () => {
    const sim = throughArrival();
    visit(sim, 1, 'nanou');
    const bench = createBench(sim, content, FAST, 5);
    const guest = bench.sides[1];
    guest.send({ type: 'act' });
    bench.run(600);
    for (let i = 0; i < 20 && sim.world.players[1].talk !== null; i++) {
      const world = guest.world();
      const view = world === null ? null : talkView(content, world, 1);
      const option = view?.options.at(-1);
      if (option !== undefined) guest.send({ type: 'talk_choose', option: option.id });
      else if (view !== null) guest.send({ type: 'talk_next' });
      bench.run(500);
    }
    // L'invité reçoit la progression un instant après.
    bench.run(3000, () => guest.world()?.progress.quests[QUEST]?.done === true);
    const seen = guest.world();
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque']);
    expect(seen?.progress.quests[QUEST]).toEqual(sim.world.progress.quests[QUEST]);
    expect([plans(sim, 0), plans(sim, 1)]).toEqual([1, 1]);
    bench.dispose();
  }, 20_000);

  it('un joueur seul franchit les deux étapes (CA-31)', () => {
    const sim = throughArrival([0]);
    askNanou(sim, 0, 'plan');
    wait(sim, 0.5);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque']);
  }, 20_000);

  it('poches pleines: l’étape attend qu’il y ait de la place, le plan n’est pas perdu', () => {
    const sim = throughArrival();
    const { toolbar } = sim.world.players[1];
    const before = toolbar.map((stack) => (stack === null ? null : { ...stack }));
    toolbar.forEach((_, i) => (toolbar[i] = { item: 'journal', count: 1 }));
    sim.world.players[1].bag = null;
    askNanou(sim, 0, 'plan');
    wait(sim, 1);
    expect(passed(sim.world)).toEqual(['arrivee']);
    before.forEach((stack, i) => (toolbar[i] = stack));
    toolbar[0] = null;
    wait(sim, 1);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque']);
    expect(plans(sim, 1)).toBe(1);
  }, 20_000);
});

describe('la sauvegarde', () => {
  it('reprend en pleine scène d’arrivée, puis entre les étapes, puis après la récompense', () => {
    const start = arrive();
    read(start, awaiting(start));
    const sim = resumed(start);
    expect(sim.world.common.story?.scene?.id).toBe('terminus-pour-vous');
    walkTo(sim, 0, 'tete-quais', 3);
    read(sim, () => passed(sim.world).includes('arrivee'));

    const between = resumed(sim);
    expect(passed(between.world)).toEqual(['arrivee']);
    expect(recall(between.world, 'hautefonte.acte1.kiosque')).toBe('ouvert');
    askNanou(between, 0, 'plan');
    wait(between, 0.5);

    const after = resumed(between);
    expect(after.world.progress.quests[QUEST]).toMatchObject({ passed: ['arrivee', 'kiosque'] });
    expect([plans(after, 0), plans(after, 1)]).toEqual([1, 1]);
    // Reprise: la scène ne se rejoue pas et rien n'est redonné.
    wait(after, 3);
    expect(after.world.common.story?.scene ?? null).toBeNull();
    expect([plans(after, 0), plans(after, 1)]).toEqual([1, 1]);
  }, 20_000);
});

describe('le monde autour', () => {
  it('l’autorail repart dans la matinée et ne revient pas le lendemain; la rame de 6 h 31, si', () => {
    const sim = arrive();
    wait(sim, 1);
    const at = (minutes: number): string[] => {
      const pool: TrainPose[] = [];
      const n = trainPoses(sim, HAUTEFONTE, minutes, pool);
      return pool.slice(0, n).map((t) => t.event);
    };
    expect(at(392)).toEqual(expect.arrayContaining(['autorail-du-premier-matin', 'rame-de-6h31']));
    expect(at(390)).not.toContain('rame-de-6h31');
    expect(at(424)).toEqual([]);
    sim.world.common.day += 1;
    expect(at(400)).toEqual(['rame-de-6h31']);
    expect(at(12 * 60)).toEqual([]);
  }, 20_000);

  it('le Contrôleur remonte à la fin de la scène; Nanou suit ses heures', () => {
    const sim = throughArrival();
    wait(sim, 8);
    expect(sim.world.places[HAUTEFONTE]?.villagers.anatole?.life?.presence).not.toBe('here');
    const openAt = (minutes: number, day: number): boolean => {
      sim.world.minutes = minutes;
      sim.world.common.day = day;
      wait(sim, 6);
      return isShopOpen(sim, SHOP);
    };
    // Le jour 1 est un lundi: le jour 7 est un dimanche (kiosque de 6 h à 13 h).
    expect(openAt(8 * 60, 8)).toBe(true);
    expect(openAt(21 * 60 + 30, 8)).toBe(false);
    expect(openAt(10 * 60, 14)).toBe(true);
    expect(openAt(15 * 60, 14)).toBe(false);
  }, 20_000);

  it('tout point de l’histoire s’atteint à pied depuis l’arrivée', () => {
    expect(storyStates(place).length).toBeGreaterThan(0);
    expect(unreachableQuestSpots(content, place)).toEqual([]);
    expect(unreachableStoryElements(content, place)).toEqual([]);
  });

  it('les textes tiennent dans le bandeau, sans tiret long ni secret dévoilé (CA-26, CA-H10)', () => {
    const texts: string[] = [];
    const collect = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(collect);
      else if (typeof value === 'object' && value !== null)
        for (const [key, v] of Object.entries(value))
          if (['text', 'hint', 'objective'].includes(key) && typeof v === 'string') texts.push(v);
          else collect(v);
    };
    collect(storyFiles());
    expect(texts.length).toBeGreaterThan(20);
    for (const text of texts) {
      expect(text.length, text).toBeLessThanOrEqual(150);
      expect(text).not.toMatch(/[\u2013\u2014]|Combe-Veilleuse|vivant/);
    }
  });
});
