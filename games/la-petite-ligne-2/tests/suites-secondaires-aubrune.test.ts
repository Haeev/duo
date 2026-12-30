// Suites secondaires d'Aubrune (cahier 6.4, `ecriture-suites-secondaires.md`): chacune s'ouvre à
// son étape de l'histoire principale et se joue de bout en bout par la simulation (dialogues,
// remises d'objets, scènes à deux rôles et leurs gestes, guets de nuit, récompenses).
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { countHeld } from '../src/simulation/regles/conditions';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { equipBag, giveItem } from '../src/simulation/sac/actions';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { visit } from './aides-visite';
import { playPair, rodInHand } from './aides-peche-a-deux';
import { countItem } from '../src/simulation/sac/inventaire';
import { shadowsNow, spotById } from '../src/simulation/peche/lecture';
import { eventsOn } from '../src/simulation/monde/agenda';
import { journal, objectiveText } from '../src/simulation/quetes/lecture';
import { newSim } from './aides';
import { obstaclesOnly } from './aides-scenes';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';
const MAIN = ['le-train-de-5h12', 'la-minute-d-ecart', 'ceux-qui-partent'] as const;
const ACT_3 = 'ceux-qui-partent';
const LONG_DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

/** Chaque suite, et l'étape de l'acte 3 qui l'ouvre (`null`: la fin de l'acte 2). */
const SUITES: Record<string, string | null> = {
  'les-lettres-en-retard': 'registre',
  'la-guerre-de-la-soupe': 'repas',
  'la-baronne': null,
  'le-fantome-du-moulin': 'registre-plein',
  'la-fanfare-de-la-halte': 'matin',
  'la-robe-et-la-cloche': 'marthe-sonne',
};

let loaded: Content | undefined;
/** Le contenu se charge une fois par fichier; les meubles traversables sont retirés, hors barrières et postes des plannings. */
function aubruneContent(): Content {
  loaded ??= obstaclesOnly(
    contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Json };
      settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
    }),
  );
  return loaded;
}

function stepsOf(sim: Sim, quest: string): string[] {
  const line = sim.content.places[AUBRUNE]?.quests[quest];
  if (line === undefined) throw new Error(`suite ${quest}`);
  return line.chapters.flatMap((c) => c.steps.map((s) => s.id));
}

function finish(sim: Sim, quest: string): void {
  const line = sim.content.places[AUBRUNE]?.quests[quest];
  const last = line?.chapters[line.chapters.length - 1];
  sim.world.progress.quests[quest] = {
    chapter: last?.id ?? '',
    step: last?.steps[last.steps.length - 1]?.id ?? '',
    done: true,
    passed: stepsOf(sim, quest),
  };
}

function moveTo(sim: Sim, player: PlayerIndex, name: string): void {
  const at = sim.content.places[AUBRUNE]?.map.points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  sim.world.players[player].body.x = at.x + (player === 0 ? -0.4 : 0.4);
  sim.world.players[player].body.y = at.y;
}

function both(sim: Sim, name: string): void {
  moveTo(sim, 0, name);
  moveTo(sim, 1, name);
}

/** Aubrune avec l'histoire principale tenue pour finie: tout le monde est là, tout est ouvert. */
function aubrune(only: string | null): Sim {
  const sim = newSim(aubruneContent());
  wait(sim, 0.5);
  for (const quest of MAIN) finish(sim, quest);
  for (const quest of Object.keys(SUITES)) if (quest !== only) finish(sim, quest);
  if (sim.world.common.story) sim.world.common.story.scene = null;
  const facts = ['acte1.fini', 'acte2.train', 'acte2.fini', 'acte3.train2', 'halte.pendule'];
  for (let n = 1; n <= 11; n++) facts.push(`verrou.v${n}`);
  for (const key of [...facts, 'verrou.v2b'])
    remember(contextOf(sim), `aubrune.${key}`, true, 'duo');
  for (const p of [0, 1] as const) {
    expect(equipBag(contextOf(sim), p, 'besace')).toBe(true);
    sim.world.players[p].needs.hygiene = 100;
    sim.world.players[p].needs.sleep = 60;
  }
  both(sim, 'quai');
  sim.world.minutes = 600;
  wait(sim, 1);
  return sim;
}

/** Mène un joueur à l'habitant comme un joueur: par les portes, puis à portée de la touche d'action. */
function nextTo(sim: Sim, player: PlayerIndex, villager: string): void {
  visit(sim, player, villager);
}

/** Parle à un habitant et suit le dialogue, en prenant l'option donnée (sinon la première visible). */
function talk(sim: Sim, player: PlayerIndex, villager: string, option?: string): string[] {
  nextTo(sim, player, villager);
  expect(startTalk(contextOf(sim), player, villager), `parler à ${villager}`).toBe(true);
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) {
    const talkState = sim.world.players[player].talk;
    if (talkState === null) break;
    seen.push(`${talkState.dialogue}#${talkState.node}`);
    wait(sim, 0.25);
    const view = talkView(sim.content, sim.world, player);
    const options = view?.options ?? [];
    if (options.length > 0) {
      const pick = options.find((o) => o.id === option) ?? options[0];
      act(sim, player, { type: 'talk_choose', option: pick?.id ?? '' });
    } else act(sim, player, { type: 'talk_next' });
  }
  if (sim.world.players[player].talk !== null) act(sim, player, { type: 'talk_close' });
  wait(sim, 0.3);
  return seen;
}

/**
 * L'aller et retour en draisine, joué pour de vrai: on la sort à la porte de la remise, chacun
 * monte de son côté, coups de balancier alternés jusqu'au passage de l'Église, frein, sens
 * inversé, retour à la halte, frein.
 */
function rideDraisine(sim: Sim): void {
  const state = (): { s: number; speed: number; stop: string | null; dir: number } => {
    const vehicle = sim.world.places[AUBRUNE]?.vehicles?.draisine;
    if (vehicle === undefined) throw new Error('draisine sans état');
    return vehicle;
  };
  const braking: [StepInput, StepInput] = [{ ...idleInput(0), run: true }, idleInput(0)];
  const pumpUntil = (reached: () => boolean): void => {
    for (let i = 0; i < 1800 && !reached(); i++)
      if (i % 14 === 0) act(sim, i % 28 === 0 ? 0 : 1, { type: 'act' });
      else wait(sim, 1 / 30);
  };
  Object.assign(sim.world.players[0].body, { x: 219.3, y: 92.5, facing: 0 });
  act(sim, 0, { type: 'act' });
  expect(state().stop).toBe('halte');
  for (const p of [0, 1] as const) {
    const x = state().s + (p === 0 ? 0.9 : -0.9);
    Object.assign(sim.world.players[p].body, { x, y: 98.6, facing: -Math.PI / 2 });
    act(sim, p, { type: 'act' });
  }
  expect(sim.world.places[AUBRUNE]?.vehicles?.draisine?.riders).toEqual([0, 1]);
  pumpUntil(() => state().s >= 253);
  wait(sim, 4, braking);
  expect(state()).toMatchObject({ speed: 0, stop: 'eglise' });
  wait(sim, 0.2);
  wait(sim, 0.1, braking);
  wait(sim, 0.2);
  expect(state().dir).toBe(-1);
  pumpUntil(() => state().s <= 221);
  wait(sim, 4, braking);
  expect(state()).toMatchObject({ speed: 0, stop: 'halte' });
  wait(sim, 0.5);
  // À l'arrêt, une direction fait descendre chacun de son côté.
  const south = { ...idleInput(0), moveY: 1 };
  wait(sim, 0.1, [south, south]);
  expect(sim.world.places[AUBRUNE]?.vehicles?.draisine?.riders).toEqual([null, null]);
  wait(sim, 0.2);
}

function holding(...players: PlayerIndex[]): [StepInput, StepInput] {
  return [
    { ...idleInput(0), act: players.includes(0) },
    { ...idleInput(0), act: players.includes(1) },
  ];
}

/**
 * Joue la scène en cours: chaque rôle va où son attente l'envoie, tient ou appuie quand un geste
 * est demandé (ceux qui tiennent d'abord, puis l'appui de l'autre), et lit ses répliques.
 */
function playScene(sim: Sim, id: string): void {
  expect(sim.world.common.story?.scene?.id, `scène ${id}`).toBe(id);
  const def = sim.content.places[AUBRUNE]?.scenes[id];
  for (let i = 0; i < 400 && sim.world.common.story?.scene?.id === id; i++) {
    const run = sim.world.common.story.scene;
    const beat = def?.beats[run.beat];
    if (beat?.do === 'await') {
      const holders: PlayerIndex[] = [];
      const pressers: PlayerIndex[] = [];
      let seconds = 0;
      for (const part of beat.parts) {
        const who: PlayerIndex = part.role === 'b' ? (run.roleA === 0 ? 1 : 0) : run.roleA;
        for (const c of part.done) if (c.type === 'reach') moveTo(sim, who, c.point);
        if (part.gesture?.type === 'press') pressers.push(who);
        else if (part.gesture !== undefined && part.gesture.type !== 'choose') {
          if (part.gesture.type === 'stand') moveTo(sim, who, part.gesture.point);
          else holders.push(who);
          seconds = Math.max(seconds, part.gesture.seconds);
        }
      }
      if (holders.length + pressers.length > 0) {
        wait(sim, 0.2);
        if (holders.length > 0) wait(sim, seconds + 0.3, holding(...holders));
        wait(sim, 0.15, holding(...holders, ...pressers));
        wait(sim, 0.15, holding(...holders));
      }
    }
    for (const p of [0, 1] as const) act(sim, p, { type: 'scene_next' });
    wait(sim, 0.25);
  }
  expect(sim.world.common.story?.scene?.id ?? null, `fin de ${id}`).not.toBe(id);
  wait(sim, 0.5);
}

function passed(sim: Sim, quest: string): readonly string[] {
  return sim.world.progress.quests[quest]?.passed ?? [];
}

/** Vide les poches d'un joueur, puis lui donne ces objets (ce qu'il aurait récolté, pêché ou cuisiné). */
function carry(sim: Sim, player: PlayerIndex, items: Record<string, number>): void {
  const state = sim.world.players[player];
  state.toolbar.fill(null);
  state.bag?.slots.fill(null);
  for (const [item, count] of Object.entries(items))
    expect(giveItem(contextOf(sim), player, item, count), item).toBe(count);
}

function held(sim: Sim, player: PlayerIndex, item: string): boolean {
  const state = sim.world.players[player];
  return [...state.toolbar, ...(state.bag?.slots ?? [])].some((s) => s?.item === item);
}

/** Distance d'un habitant à un point de la carte (m). */
function distance(sim: Sim, villager: string, point: string): number {
  const body = sim.world.places[AUBRUNE]?.villagers[villager]?.body;
  const at = sim.content.places[AUBRUNE]?.map.points[point];
  if (body === undefined || at === undefined) throw new Error(`${villager}, ${point}`);
  return Math.hypot(body.x - at.x, body.y - at.y);
}

function fact(sim: Sim, key: string): unknown {
  return sim.world.progress.memory[key]?.v;
}

/** Une nuit de sommeil, puis le matin (le saut de nuit est le lot des besoins: simulé ici). */
function nightThenMorning(sim: Sim, minute = 540): void {
  for (const p of [0, 1] as const) sim.world.players[p].needs.sleep = 100;
  wait(sim, 0.5);
  sim.world.common.day += 1;
  sim.world.minutes = minute;
  wait(sim, 0.5);
}

describe('écriture des suites secondaires d’Aubrune', () => {
  it('chaque page tient dans le bandeau, chaque étape a son repère, chaque suite a 4 étapes au moins', () => {
    const place = aubruneContent().places[AUBRUNE];
    if (place === undefined) throw new Error(AUBRUNE);
    const pages: string[] = [];
    for (const id of Object.keys(SUITES)) {
      const quest = place.quests[id];
      expect(quest?.kind, id).toBe('side');
      const steps = quest?.chapters.flatMap((c) => c.steps) ?? [];
      expect(steps.length, id).toBeGreaterThanOrEqual(4);
      for (const step of steps) {
        pages.push(step.objective);
        expect(step.target, `${id}, ${step.id}`).not.toBeNull();
      }
    }
    expect(pages.filter((t) => t.length > 150)).toEqual([]);
    expect(pages.filter((t) => LONG_DASHES.test(t))).toEqual([]);
  });

  it('chaque suite attend son étape de l’histoire principale, puis s’ouvre sans rien lui demander', () => {
    const sim = newSim(aubruneContent());
    wait(sim, 0.5);
    if (sim.world.common.story) sim.world.common.story.scene = null;
    finish(sim, MAIN[0]);
    wait(sim, 1);
    for (const quest of Object.keys(SUITES))
      expect(sim.world.progress.quests[quest], quest).toBeUndefined();
    // Aucune étape de l'histoire principale ne cite une suite secondaire.
    const place = sim.content.places[AUBRUNE];
    for (const quest of MAIN)
      for (const side of Object.keys(SUITES))
        expect(JSON.stringify(place?.quests[quest]).includes(`"${side}"`), quest).toBe(false);
    for (const [quest, trigger] of Object.entries(SUITES)) {
      const requires = place?.quests[quest]?.requires ?? [];
      expect(requires, quest).toEqual([
        trigger === null
          ? { type: 'quest_step', quest: MAIN[1] }
          : { type: 'quest_step', quest: ACT_3, step: trigger },
      ]);
      expect(trigger === null || stepsOf(sim, ACT_3).includes(trigger), quest).toBe(true);
    }
    // Leurs dialogues passent toujours après ceux de l'histoire principale (priorité 60 et plus):
    // un habitant qui a les deux à dire commence par l'histoire principale.
    const prefixes = ['lettres', 'soupe', 'baronne', 'fantome', 'fanfare', 'robe'];
    const side = (place?.dialogues ?? []).filter((d) =>
      prefixes.some((p) => JSON.stringify(d.when).includes(`"aubrune.${p}.`)),
    );
    expect(side.length).toBeGreaterThanOrEqual(80);
    expect(side.filter((d) => d.priority >= 60).map((d) => d.id)).toEqual([]);
  });

  it('« Les lettres en retard »: la consigne, six lettres rendues, la clé de la draisine, l’aller et retour', () => {
    const Q = 'les-lettres-en-retard';
    const sim = aubrune(Q);
    expect(sim.world.progress.quests[Q]?.done).toBe(false);

    // La consigne: Lucie, le franc de garde de Firmin, le sac sorti à deux (gestes tenus ensemble).
    expect(talk(sim, 0, 'lucie', 'ouvrir')).toContain('lucie-consigne#fin');
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-consigne#n1');
    carry(sim, 0, { 'vieille-piece': 1 });
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-consigne-merci#a1');
    expect(held(sim, 0, 'vieille-piece')).toBe(false);
    both(sim, 'halte-p-guichet');
    wait(sim, 0.5);
    playScene(sim, 'le-sac-postal');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('six-lettres');

    // Six lettres: cinq fils menés en parallèle, à partager entre les deux joueurs.
    expect(talk(sim, 0, 'basile', 'jamais')).toContain('basile-lettre#fin');
    expect(talk(sim, 1, 'odette', 'repondre')).toContain('odette-lettre#fin');
    expect(talk(sim, 1, 'marthe')).toContain('marthe-dette#fin');
    carry(sim, 1, { mures: 4 });
    expect(talk(sim, 1, 'honorine')[0]).toBe('honorine-interets-merci#a1');
    expect(talk(sim, 1, 'marthe')).toContain('marthe-recu#fin');
    expect(talk(sim, 0, 'colette', 'four')).toContain('colette-recette#fin');
    carry(sim, 0, { oeuf: 2 });
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-oeufs-merci#a1');
    expect(held(sim, 0, 'livre-de-cuisine')).toBe(true);
    // La part de tarte: une par joueur, une seule fois.
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-tarte#n1');
    expect(talk(sim, 1, 'colette')[0]).toBe('colette-tarte#n1');
    expect(held(sim, 0, 'tarte-aux-pommes') && held(sim, 1, 'tarte-aux-pommes')).toBe(true);
    expect(talk(sim, 0, 'colette')[0]).not.toBe('colette-tarte#n1');
    expect(talk(sim, 0, 'firmin', 'poster')).toContain('firmin-mutation#fin');
    expect(talk(sim, 1, 'achille', 'promesse')).toContain('achille-noel#fin');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('la-sixieme');

    // La sixième: remise en mains propres, puis la draisine pompée à deux; Firmin accourt.
    expect(talk(sim, 0, 'lucie', 'nous')).toContain('lucie-sixieme#fin');
    nextTo(sim, 1, 'lucie');
    wait(sim, 0.5);
    playScene(sim, 'la-sixieme-lettre');
    expect(fact(sim, 'aubrune.draisine.cle')).toBe(true);
    const money = sim.world.players.map((p) => p.money);
    both(sim, 'n2');
    wait(sim, 0.5);
    playScene(sim, 'la-draisine');
    expect(fact(sim, 'aubrune.draisine.sortie')).toBe(true);
    // La suite ne s'arrête plus à la scène: l'aller et retour se joue sur la vraie voie.
    wait(sim, 0.5);
    expect(sim.world.progress.quests[Q]).toMatchObject({ step: 'aller', done: false });
    rideDraisine(sim);
    expect(fact(sim, 'aubrune.draisine.retour')).toBe(true);
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(passed(sim, Q)).toHaveLength(stepsOf(sim, Q).length);
    expect(sim.world.players.map((p, i) => p.money - (money[i] ?? 0))).toEqual([1200, 1200]);
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-souvenir-draisine#souvenir');
  });

  it('« La guerre de la soupe »: deux marmites, le guet de nuit, la soupe à quatre mains', () => {
    const Q = 'la-guerre-de-la-soupe';
    const sim = aubrune(Q);

    // Deux marmites: le défi, puis une paire de bras par cuisinière (potager, pêche).
    expect(talk(sim, 0, 'odette', 'colette')).toContain('odette-vexee#fin');
    expect(talk(sim, 1, 'colette', 'meres')).toContain('colette-defi#fin');
    carry(sim, 0, { radis: 4 });
    expect(talk(sim, 0, 'odette')[0]).toBe('odette-radis-merci#a1');
    carry(sim, 1, { truite: 1 });
    expect(talk(sim, 1, 'colette')[0]).toBe('colette-truite-merci#a1');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('le-sel');

    // Le sel: au matin les deux soupes sont salées; la nuit suivante, une marmite par joueur.
    nightThenMorning(sim);
    expect(talk(sim, 0, 'odette')).toContain('odette-sel#fin');
    expect(talk(sim, 1, 'colette')).toContain('colette-sel#fin');
    sim.world.minutes = 1295;
    wait(sim, 90);
    expect(distance(sim, 'honorine', 'pl')).toBeLessThan(3);
    expect(talk(sim, 0, 'honorine')[0]).toBe('honorine-etoiles#n1');
    sim.world.minutes = 1352;
    wait(sim, 1);
    playScene(sim, 'la-main-dans-le-sel');
    expect(fact(sim, 'aubrune.soupe.coupable')).toBe(true);
    expect(sim.world.progress.quests[Q]?.chapter).toBe('quatre-mains');

    // Quatre mains: le cahier, les légumes de Margot (un panier par joueur), une soupe par cuisinière.
    nightThenMorning(sim);
    expect(talk(sim, 0, 'honorine', 'sel')).toContain('honorine-sel#fin');
    expect(talk(sim, 0, 'margot')).toContain('margot-legumes#fin');
    expect(talk(sim, 1, 'margot')).toContain('margot-legumes#fin');
    for (const item of ['carotte', 'poireau', 'pomme-de-terre'])
      expect(held(sim, 0, item) && held(sim, 1, item), item).toBe(true);
    expect(talk(sim, 0, 'margot')).toContain('margot-legumes#a1');
    carry(sim, 0, { 'soupe-de-legumes': 1 });
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-soupe-merci#a1');
    carry(sim, 1, { 'soupe-de-legumes': 1 });
    expect(talk(sim, 1, 'odette')[0]).toBe('odette-soupe-merci#a1');
    const money = sim.world.players.map((p) => p.money);
    sim.world.minutes = 700;
    both(sim, 'pl');
    wait(sim, 1);
    playScene(sim, 'la-soupe-a-quatre-mains');
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(passed(sim, Q)).toHaveLength(stepsOf(sim, Q).length);
    expect(sim.world.players.map((p, i) => p.money - (money[i] ?? 0))).toEqual([800, 800]);
    expect(held(sim, 0, 'soupe-de-legumes') && held(sim, 1, 'soupe-de-legumes')).toBe(true);
    expect(talk(sim, 0, 'honorine')[0]).toBe('honorine-souvenir-sel#souvenir');
  });

  it.each(['ferme sur le panier', 'a déjà les trois légumes', 'a déjà eu et vidé son panier'])(
    'les légumes de Margot: qui %s franchit quand même l’étape (BM01)',
    (how) => {
      const Q = 'la-guerre-de-la-soupe';
      const sim = aubrune(Q);
      const steps = stepsOf(sim, Q);
      const state = sim.world.progress.quests[Q];
      if (state === undefined) throw new Error(Q);
      state.passed = steps.slice(0, steps.indexOf('legumes'));
      wait(sim, 0.4);
      expect(passed(sim, Q)).not.toContain('legumes');
      if (how === 'a déjà les trois légumes')
        carry(sim, 0, { carotte: 1, poireau: 1, 'pomme-de-terre': 1 });
      // Une partie arrêtée là: le panier retenu, rien d'écrit pour le duo.
      if (how === 'a déjà eu et vidé son panier')
        remember(contextOf(sim), 'aubrune.soupe.panier.j0', true, 0);
      visit(sim, 0, 'margot');
      expect(startTalk(contextOf(sim), 0, 'margot')).toBe(true);
      const first = sim.world.players[0].talk?.node;
      if (first === 'n1') act(sim, 0, { type: 'talk_next' });
      expect([first, sim.world.players[0].talk?.node]).toEqual(
        how === 'ferme sur le panier'
          ? ['n1', 'n3']
          : how === 'a déjà les trois légumes'
            ? ['a1', 'a1']
            : ['deja', 'deja'],
      );
      act(sim, 0, { type: 'talk_close' });
      wait(sim, 0.4);
      expect(passed(sim, Q)).toContain('legumes');
    },
  );

  it('« La guerre de la soupe »: par beau temps, Achille dépanne en truite après deux jours', () => {
    const Q = 'la-guerre-de-la-soupe';
    const sim = aubrune(Q);
    expect(talk(sim, 0, 'odette', 'colette')).toContain('odette-vexee#fin');
    expect(talk(sim, 1, 'colette', 'meres')).toContain('colette-defi#fin');
    sim.world.common.weather = 'clear';
    carry(sim, 0, {});
    carry(sim, 1, {});

    // Avant deux jours: ni Colette ni Achille ne parlent de recours.
    expect(talk(sim, 1, 'colette')).not.toContain('colette-truite-patience#n1');
    expect(talk(sim, 0, 'achille')).not.toContain('achille-truite-secours#n1');

    // Deux jours passés sans truite: Colette renvoie à Achille, qui en donne une, une seule fois.
    sim.world.common.day += 2;
    expect(talk(sim, 1, 'colette')[0]).toBe('colette-truite-patience#n1');
    expect(talk(sim, 0, 'achille', 'plus-tard')).toContain('achille-truite-secours#plus-tard-1');
    expect(held(sim, 0, 'truite')).toBe(false);
    expect(talk(sim, 0, 'achille', 'prendre')).toContain('achille-truite-secours#merci');
    expect(held(sim, 0, 'truite')).toBe(true);
    expect(fact(sim, 'aubrune.soupe.truite-achille')).toBe(true);
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-truite-merci#a1');
    expect(passed(sim, Q)).toContain('truite');
  });

  it('« La guerre de la soupe » en hiver: Achille donne la truite dès le premier jour', () => {
    const Q = 'la-guerre-de-la-soupe';
    const sim = aubrune(Q);
    talk(sim, 0, 'odette', 'colette');
    talk(sim, 1, 'colette', 'meres');
    carry(sim, 0, {});
    carry(sim, 1, {});
    // Le premier hiver, le jour même où l'étape s'ouvre: la truite n'y mord jamais.
    sim.world.common.day = 45;
    remember(contextOf(sim), 'aubrune.soupe.truite', 'ouvert', 'duo');
    expect(talk(sim, 1, 'colette')[0]).toBe('colette-truite-patience#n1-hiver');
    const later = talk(sim, 0, 'achille', 'plus-tard-hiver');
    expect(later[0]).toBe('achille-truite-secours#n1-hiver');
    expect(later).toContain('achille-truite-secours#plus-tard-2');
    expect(talk(sim, 0, 'achille', 'prendre')).toContain('achille-truite-secours#merci');
    expect(held(sim, 0, 'truite')).toBe(true);
    // Ni soleil, ni pluie, ni ciel gris dans ce qu'on y lit l'hiver.
    for (const [id, nodes] of [
      ['colette-truite-patience', ['n1-hiver', 'n2']],
      ['achille-truite-secours', ['n1-hiver', 'n2-hiver', 'plus-tard-2', 'merci']],
    ] as const) {
      const dialogue = sim.content.places.aubrune?.dialogues.find((d) => d.id === id);
      for (const node of nodes)
        expect(JSON.stringify(dialogue?.nodes[node]), `${id}#${node}`).not.toMatch(
          /soleil|pluie|ciel/,
        );
    }
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-truite-merci#a1');
    expect(passed(sim, Q)).toContain('truite');
  });

  it('« La Baronne »: l’heure, l’appât, la touche à deux, la décision', () => {
    const Q = 'la-baronne';
    const sim = aubrune(Q);
    expect(talk(sim, 0, 'achille', 'aider')).toContain('achille-baronne#fin');
    expect(talk(sim, 0, 'jeanne', 'pari')).toContain('jeanne-baronne#fin');
    expect(talk(sim, 1, 'colette')).toContain('colette-baronne#fin');
    carry(sim, 0, { goujon: 2 });
    expect(talk(sim, 0, 'achille')[0]).toBe('achille-goujons-merci#a1');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('la-touche');

    // Le soir, Achille quitte le bourg pour la fosse; la touche se joue à deux (canne, épuisette).
    sim.world.minutes = 1085;
    wait(sim, 110);
    expect(distance(sim, 'achille', 'i2')).toBeLessThan(3);
    sim.world.minutes = 1150;
    both(sim, 'peche-fosse');
    wait(sim, 1);
    playScene(sim, 'la-baronne-mord');
    expect(fact(sim, 'aubrune.baronne.sortie')).toBeUndefined();

    // La touche, au vrai mini-jeu: 0 à la canne amorcée d'un goujon, 1 à l'épuisette.
    const bank = sim.content.places[AUBRUNE]?.map.points['peche-fosse'];
    if (bank === undefined) throw new Error('peche-fosse');
    const north = -Math.PI / 2;
    rodInHand(sim, 0, { x: bank.x + 1, y: bank.y, facing: north });
    sim.world.players[1].body = { x: bank.x + 2.5, y: bank.y, facing: north, speed: 0 };
    expect(countItem(sim.world.players[0], 'goujon')).toBe(2);
    const cast = act(sim, 0, { type: 'fish_cast', x: bank.x + 2, y: bank.y - 4, bait: 'goujon' });
    expect(cast.find((e) => e.type === 'refused')).toBeUndefined();
    expect(sim.world.places[AUBRUNE]?.fishing?.lines[0]?.catch).toBe('baronne');
    const events = playPair(sim, 0, { wrongNets: 1 });
    expect(events.filter((e) => e.type === 'fish_net_missed')).toHaveLength(1);
    expect(events.find((e) => e.type === 'fish_caught')).toMatchObject({
      catch: 'baronne',
      together: true,
    });
    // Le goujon a servi d'appât; la Baronne reste à l'épuisette (la décision dira où elle va).
    expect(countItem(sim.world.players[0], 'goujon')).toBe(1);
    expect(held(sim, 0, 'baronne')).toBe(false);
    expect(fact(sim, 'aubrune.baronne.sortie')).toBe(true);
    wait(sim, 0.5);
    expect(passed(sim, Q)).toContain('affut');
    playScene(sim, 'la-baronne-alliance');

    // La décision à deux: en parler d'abord ne tranche rien; une seule voix attend l'autre; deux
    // avis invitent à se mettre d'accord; le même choix des deux la prend.
    expect(talk(sim, 0, 'achille', 'attendre')).not.toContain('achille-decision#fin');
    expect(talk(sim, 1, 'achille', 'friture')).toContain('achille-decision#une-voix');
    expect(talk(sim, 0, 'achille', 'relacher')).toContain('achille-decision#desaccord');
    expect(passed(sim, Q)).not.toContain('decision');
    expect(fact(sim, 'aubrune.baronne.sort')).toBeUndefined();
    expect(talk(sim, 0, 'achille', 'friture')).toContain('achille-decision#fin');
    expect(fact(sim, 'aubrune.baronne.sort')).toBe('friture');
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-epilogue#a1');
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    for (const p of [0, 1] as const) {
      expect(talk(sim, p, 'achille')[0]).toBe('achille-canne-fine#n1');
      expect(held(sim, p, 'canne-fine')).toBe(true);
    }
  });

  it('« La Baronne »: sortie par l’ancienne scène (sauvegarde d’avant), elle ne revient pas', () => {
    const sim = aubrune('la-baronne');
    sim.world.minutes = 1170;
    wait(sim, 0.2);
    const spot = spotById(sim.content, sim.world, 'fosse');
    if (spot === null) throw new Error('fosse');
    const baronne = (): boolean =>
      shadowsNow(sim.content, sim.world, spot).some((s) => s.catch === 'baronne');
    remember(contextOf(sim), 'aubrune.baronne.affut', 'ouvert', 'duo');
    expect(baronne()).toBe(true);
    // L'ancienne scène écrivait ce fait: c'est celui de la prise unique.
    remember(contextOf(sim), 'aubrune.baronne.sortie', true, 'duo');
    expect(baronne()).toBe(false);
  });

  it('« La Baronne »: relâchée, Colette raconte l’autre fin', () => {
    const Q = 'la-baronne';
    const sim = aubrune(Q);
    const state = sim.world.progress.quests[Q];
    if (state === undefined) throw new Error(Q);
    state.passed = ['legende', 'heure', 'appat', 'goujons', 'affut'];
    state.chapter = 'la-touche';
    state.step = 'decision';
    remember(contextOf(sim), 'aubrune.baronne.legende', 'fait', 'duo');
    remember(contextOf(sim), 'aubrune.baronne.decision', 'ouvert', 'duo');
    wait(sim, 0.5);
    expect(talk(sim, 0, 'achille', 'relacher')).not.toContain('achille-decision#fin');
    expect(talk(sim, 1, 'achille', 'relacher')).toContain('achille-decision#fin');
    expect(talk(sim, 1, 'colette')[0]).toBe('colette-epilogue#n1');
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
  });

  it('« Le fantôme du moulin »: deux nuits de guet, les pas blancs, Barnabé la tête haute', () => {
    const Q = 'le-fantome-du-moulin';
    const sim = aubrune(Q);
    expect(talk(sim, 0, 'berthe', 'fantome')).toContain('berthe-fantome#fin');
    expect(talk(sim, 0, 'leon')).toContain('leon-geant#fin');
    expect(talk(sim, 1, 'jeanne')).toContain('jeanne-geant#fin');
    carry(sim, 0, { mures: 4 });
    expect(talk(sim, 0, 'leon')[0]).toBe('leon-mures-merci#a1');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('deux-nuits');

    // Première nuit: on se tait ensemble, Berthe éternue, le géant file.
    sim.world.minutes = 1385;
    both(sim, 'guet-moulin');
    wait(sim, 1);
    playScene(sim, 'le-geant-pale');
    nightThenMorning(sim);
    moveTo(sim, 0, 'gr6');
    wait(sim, 0.5);
    playScene(sim, 'les-pas-blancs');
    expect(talk(sim, 0, 'mado', 'barnabe')).toContain('mado-pas-blancs#fin');

    // Seconde nuit: une personne à la porte, l'autre au portillon.
    sim.world.minutes = 1385;
    both(sim, 'guet-moulin');
    wait(sim, 1);
    playScene(sim, 'la-main-dans-la-pate');
    expect(fact(sim, 'aubrune.fantome.demasque')).toBe(true);

    // La tête haute: Achille prend l'apprenti, Barnabé entre par devant.
    nightThenMorning(sim);
    expect(talk(sim, 1, 'achille', 'prends')).toContain('achille-apprenti#fin');
    expect(talk(sim, 0, 'barnabe', 'quatre')).toContain('barnabe-tablier#fin');
    playScene(sim, 'la-tete-haute');
    expect(talk(sim, 0, 'berthe')).toContain('berthe-brioche#fin');
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(talk(sim, 1, 'berthe')[0]).toBe('berthe-brioche#n1');
    expect(held(sim, 0, 'farine') && held(sim, 1, 'farine')).toBe(true);
    // Barnabé pétrit désormais au fournil avant l'aube.
    sim.world.minutes = 305;
    // Le temps du trajet, 140 s au plus; puis il y reste.
    for (let i = 0; i < 140 && distance(sim, 'barnabe', 'gr4') >= 3; i++) wait(sim, 1);
    wait(sim, 5);
    expect(distance(sim, 'barnabe', 'gr4')).toBeLessThan(3);
  });

  it('« La fanfare de la halte »: trois instruments, la répétition, le trac, le concert', () => {
    const Q = 'la-fanfare-de-la-halte';
    const sim = aubrune(Q);
    expect(talk(sim, 0, 'armand', 'diriger')).toContain('armand-fanfare#fin');
    expect(talk(sim, 0, 'barnabe')).toContain('barnabe-bugle#fin');
    carry(sim, 1, { pierre: 3 });
    expect(talk(sim, 1, 'mado')[0]).toBe('mado-caisse-merci#a1');
    sim.world.minutes = 600;
    both(sim, 'peche-fosse');
    wait(sim, 1);
    playScene(sim, 'le-trombone-du-bief');
    carry(sim, 0, { 'vieille-piece': 2 });
    expect(talk(sim, 0, 'solange')[0]).toBe('solange-boutons-merci#a1');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('la-repetition');

    sim.world.minutes = 600;
    both(sim, 'gr5');
    wait(sim, 1);
    playScene(sim, 'la-repetition-de-la-fanfare');
    nightThenMorning(sim);
    expect(sim.world.progress.quests[Q]?.chapter).toBe('le-trac');

    // Le trac: Solange sait où il est; on le retrouve au lavoir, puis le concert face au train.
    expect(talk(sim, 0, 'solange', 'ou')).toContain('solange-chef-disparu#fin');
    moveTo(sim, 0, 'lv');
    wait(sim, 0.5);
    playScene(sim, 'le-chef-des-grenouilles');
    const money = sim.world.players.map((p) => p.money);
    both(sim, 'quai');
    wait(sim, 1);
    const seeds = (): number[] => sim.world.players.map((p) => countHeld(p, 'graines-oeillet'));
    const seedsBefore = seeds();
    playScene(sim, 'le-concert-du-quai');
    // Deux graines d'œillet chacun, pas trois au même joueur (BW02).
    expect(seeds().map((n, i) => n - (seedsBefore[i] ?? 0))).toEqual([2, 2]);
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(fact(sim, 'aubrune.train.en-gare')).toBeUndefined();
    expect(sim.world.players.map((p, i) => p.money - (money[i] ?? 0))).toEqual([1000, 1000]);
  });

  it('« La Fêlée sonne »: jamais un soir de Nuit des lumignons, le parvis est plein (IK07)', () => {
    const Q = 'la-robe-et-la-cloche';
    const sim = aubrune(Q);
    const state = sim.world.progress.quests[Q];
    if (state === undefined) throw new Error(Q);
    const steps = stepsOf(sim, Q);
    state.passed = steps.slice(0, steps.indexOf('guet'));
    remember(contextOf(sim), 'aubrune.robe.guet', 'ouvert', 'duo');
    remember(contextOf(sim), 'aubrune.acte3.fini', true, 'duo');
    const feast = Array.from({ length: 80 }, (_, d) => d + 1).find((d) =>
      eventsOn(sim, AUBRUNE, d).some((e) => e.id === 'nuit-des-lumignons'),
    );
    if (feast === undefined) throw new Error('fête absente');
    const evening = (day: number): readonly [boolean, string | undefined] => {
      sim.world.common.day = day;
      sim.world.minutes = 1330;
      // La fête a ses propres scènes: seule compte celle de la cloche.
      const story = sim.world.common.story;
      if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
      both(sim, 'pv');
      wait(sim, 1);
      const rings =
        story?.scene?.id === 'la-felee-sonne' ||
        story?.queue.some((q) => JSON.stringify(q).includes('la-felee-sonne')) === true;
      const objective = journal(sim.world, sim.content, 0)
        .find((q) => q.quest === Q)
        ?.steps.find((s) => s.id === 'guet')?.objective;
      return [rings, objective];
    };
    expect(evening(feast)).toEqual([false, expect.stringMatching(/^C'est la fête/)]);
    expect(evening(feast + 1)).toEqual([true, expect.stringMatching(/^Cette nuit/)]);
  });

  it('« La robe et la cloche »: le constat de nuit, le clocher, la coulée', () => {
    const Q = 'la-robe-et-la-cloche';
    const sim = aubrune(Q);
    expect(talk(sim, 0, 'marthe', 'vent')).toContain('marthe-felee#fin');
    expect(talk(sim, 0, 'honorine')).toContain('honorine-cloche#fin');
    expect(talk(sim, 0, 'marthe')).toContain('marthe-robe#fin');
    sim.world.minutes = 1330;
    both(sim, 'pv');
    wait(sim, 1);
    playScene(sim, 'la-felee-sonne');
    expect(sim.world.progress.quests[Q]?.chapter).toBe('le-clocher');

    // Le clocher: le coffre se lève à deux; la ficelle mène à Jeanne.
    nightThenMorning(sim);
    both(sim, 'clocher-vue');
    wait(sim, 0.5);
    playScene(sim, 'la-robe-dans-le-clocher');
    expect(talk(sim, 1, 'jeanne', 'combien')).toContain('jeanne-ficelle#fin');
    expect(talk(sim, 0, 'marthe')).toContain('marthe-mot#fin');
    expect(talk(sim, 1, 'honorine')).toContain('honorine-mot#fin');

    // La coulée: quatre bûches pour Mado, puis soufflet et louche devant les deux sœurs.
    carry(sim, 0, { buche: 4 });
    expect(talk(sim, 0, 'mado')[0]).toBe('mado-coulee-merci#a1');
    sim.world.minutes = 600;
    both(sim, 'mado-enclume');
    wait(sim, 1);
    const claws = (): number[] => sim.world.players.map((p) => countHeld(p, 'griffes-de-muguet'));
    const before = claws();
    playScene(sim, 'la-coulee');
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    // Une griffe de muguet chacun, un seul cadre pour la maison (BW02).
    expect(claws().map((n, i) => n - (before[i] ?? 0))).toEqual([1, 1]);
    expect(sim.world.players.reduce((n, p) => n + countHeld(p, 'cadre-portrait'), 0)).toBe(1);
    expect(fact(sim, 'aubrune.cloche.refondue')).toBe(true);
    for (const p of [0, 1] as const) {
      expect(talk(sim, p, 'jeanne')[0]).toBe('jeanne-pari-gagne#n1');
      expect(held(sim, p, 'fossile-coquille')).toBe(true);
    }
  });

  it('hors saison, le pot de confiture de mûres de Rosalie paie Honorine et Léon (décision du client, 2026-12-04)', () => {
    const sim = aubrune(null);
    // Les deux étapes qui demandent des mûres sont ouvertes; le train est en gare, Rosalie au quai.
    remember(contextOf(sim), 'aubrune.lettres.interets', 'ouvert', 'duo');
    remember(contextOf(sim), 'aubrune.fantome.mures', 'ouvert', 'duo');
    remember(contextOf(sim), 'aubrune.train.en-gare', true, 'duo');
    wait(sim, 1);
    // Ce qu'elle a de plus pressé passe d'abord (le sifflet de la fin de l'acte 2).
    for (const p of [0, 1] as const)
      expect(talk(sim, p, 'rosalie')[0]).toBe('rosalie-don-sifflet#don');
    carry(sim, 0, {});
    carry(sim, 1, {});
    sim.world.players[0].money = 500;
    sim.world.players[1].money = 100;
    // Sans les deux euros, rien ne passe.
    expect(talk(sim, 1, 'rosalie', 'prendre')).toContain('rosalie-confiture#refus');
    expect(sim.world.players[1].money).toBe(100);
    // Deux euros le pot, de la bourse de qui parle.
    expect(talk(sim, 0, 'rosalie', 'prendre')).toContain('rosalie-confiture#merci');
    expect(sim.world.players[0].money).toBe(300);
    expect(held(sim, 0, 'confiture-de-mures')).toBe(true);
    // Un pot en poche: Rosalie n'insiste pas.
    expect(talk(sim, 0, 'rosalie')).not.toContain('rosalie-confiture#n1');
    expect(talk(sim, 0, 'honorine')[0]).toBe('honorine-interets-sinon-confiture#a1');
    expect(fact(sim, 'aubrune.lettres.interets-payes')).toBe('confiture');
    expect(talk(sim, 0, 'rosalie', 'prendre')).toContain('rosalie-confiture#merci');
    expect(talk(sim, 0, 'leon')[0]).toBe('leon-mures-sinon-confiture#a1');
    expect(fact(sim, 'aubrune.fantome.mures-payees')).toBe('confiture');
    expect(held(sim, 0, 'confiture-de-mures')).toBe(false);
    // Les bocaux décoratifs d'Odette ne paient plus: une seule solution, celle du client.
    for (const id of ['honorine-interets-sinon-confiture', 'leon-mures-sinon-confiture'])
      expect(
        JSON.stringify(sim.content.places[AUBRUNE]?.dialogues.find((d) => d.id === id)),
      ).not.toContain('bocaux');
  });

  it('le carnet annonce le devis de la cuisine et tient le compte du duo', () => {
    const sim = aubrune(null);
    const line = sim.content.places[AUBRUNE]?.quests['la-cuisine-d-emile'];
    const step = line?.chapters[0]?.steps[0];
    if (step === undefined) throw new Error('la cuisine d’Émile');
    expect(line?.requires).toEqual([
      { type: 'quest_step', quest: 'la-minute-d-ecart', step: 'cuisine' },
    ]);
    sim.world.players[0].money = 1234;
    sim.world.players[1].money = 66;
    sim.world.common.chest = 3000;
    const nbsp = String.fromCharCode(0xa0);
    const text = objectiveText(sim.world, sim.content, 0, step.objective);
    expect(text).toContain(`150,00${nbsp}€`);
    expect(text).toContain(`Vous avez 43,00${nbsp}€.`);
    expect(text).not.toContain('{');
  });
});
