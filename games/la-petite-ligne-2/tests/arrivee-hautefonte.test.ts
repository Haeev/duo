// Hautefonte, début de la suite « Le bureau 512 » (hautefonte/05, étapes `arrivee` et `kiosque`):
// deux joueurs partent d'Aubrune par « En voiture », descendent voie 9 bis à 6 h 30, portent leurs
// valises à la consigne, trouvent Nanou à son kiosque et reçoivent chacun leur plan. Le lieu est
// fermé dans le jeu livré: tout est assemblé en mémoire (`aides-hautefonte.ts`).
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { talkView } from '../src/simulation/dialogues/conversation';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import { glanceTarget, journal } from '../src/simulation/quetes/lecture';
import { STORY } from '../src/simulation/quetes/reglages';
import { storyStates, unreachableQuestSpots, unreachableStoryElements } from './aides-acces';
import {
  ARRIVAL_MINUTE,
  askNanou,
  arrive,
  awaiting,
  BOTH,
  buyOver,
  HAUTEFONTE,
  KIOSK,
  openHautefonte,
  owned,
  passed,
  QUEST,
  read,
  recall,
  resumed,
  standAtCounter,
  storyFiles,
  throughArrival,
  walkTo,
} from './aides-hautefonte';
import { wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';

const SHOP = 'kiosque-de-la-gare';

let content: Content;
let place: PlaceContent;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  // Fabriquer le lieu prend 4 s seul, davantage quand toute la suite tourne.
}, 30_000);

const plans = (sim: Sim, p: PlayerIndex): number => owned(sim, p, 'plan-de-ville');

describe('l’arrivée à Hautefonte et le kiosque, à deux', () => {
  it('se jouent d’Aubrune jusqu’au plan de la ville', () => {
    const sim = arrive(content);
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
    // Le carnet dit la consigne, pas le quai où l'on est déjà.
    for (const p of BOTH)
      expect(journal(sim.world, content, p)[0]?.steps.map((s) => s.objective)).toContain(
        'Porte ta valise à la consigne, au bout du quai, côté hall.',
      );

    // La valise jusqu'à la consigne: tant que personne n'y est, l'étape attend.
    wait(sim, 2);
    expect(passed(sim.world)).toEqual([]);
    walkTo(sim, 1, 'consigne', 2);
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
    // Le guichet n'est pas ouvert: elle finit sur l'heure et sur la table de Suzon.
    expect(said.at(-3)).toContain('Les gardes ne paient pas le premier plan');
    expect(said.at(-2)).toContain('à la demie de huit heures');
    expect(said.at(-1)).toContain('dès sept heures');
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

  it('au kiosque, on vient du trottoir, on parle à Nanou par la tablette et on lui achète', () => {
    const sim = throughArrival(content);
    askNanou(sim, 0, 'plan');
    for (const p of BOTH) buyOver(sim, p, KIOSK, SHOP, 'journal');
  }, 20_000);

  it('l’invité mène l’étape: les deux machines ont la même progression', () => {
    const sim = throughArrival(content);
    standAtCounter(sim, 1, KIOSK);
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
    // L'absent tient chaque réplique 8 s, éprouvées dans `quetes`, `scene-repliques` et `scene-au-noir`:
    // deux suffisent ici, sinon la scène d'arrivée se simule près de trois minutes. Remis même en échec.
    const tuning = STORY as { soloReadSeconds: number };
    const patience = tuning.soloReadSeconds;
    tuning.soloReadSeconds = 2;
    onTestFinished(() => {
      tuning.soloReadSeconds = patience;
    });
    const sim = throughArrival(content, [0]);
    askNanou(sim, 0, 'plan');
    wait(sim, 0.5);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque']);
  }, 20_000);

  it('poches pleines: l’étape attend qu’il y ait de la place, le plan n’est pas perdu', () => {
    const sim = throughArrival(content);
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
    const start = arrive(content);
    read(start, awaiting(start));
    const sim = resumed(start);
    expect(sim.world.common.story?.scene?.id).toBe('terminus-pour-vous');
    walkTo(sim, 0, 'consigne', 2);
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
    const sim = arrive(content);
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
    const sim = throughArrival(content);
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
