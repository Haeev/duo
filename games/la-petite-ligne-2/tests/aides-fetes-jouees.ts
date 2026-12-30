// Les fêtes d'Aubrune jouées de bout en bout: ce que partagent la suite rapide (`fetes-aubrune.test.ts`)
// et la version longue (`longues/fetes-aubrune.longue.ts`).
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { evaluate } from '../src/simulation/regles/conditions';
import { remember } from '../src/simulation/regles/memoire';
import { equipBag, giveItem } from '../src/simulation/sac/actions';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { obstaclesOnly } from './aides-scenes';
import { visit } from './aides-visite';
import { newSim } from './aides';

type Json = Record<string, unknown>;

export const AUBRUNE = 'aubrune';
export const YEAR = 56;
/** Ce que la journée fête, lu dans l'agenda (`event_is`, commencé aujourd'hui): plus aucun fait à écrire. */
export const DAY_EVENTS: Record<string, string[]> = {
  barrieres: ['fete-des-barrieres-fleuries'],
  lumignons: ['nuit-des-lumignons'],
  soupe: ['concours-de-la-soupe'],
  'premier-train': ['veillee-du-premier-train'],
  'premiere-veillee': ['premiere-veillee-du-quai'],
  veillee: [
    'veillee-du-quai-printemps',
    'veillee-du-quai-ete',
    'veillee-du-quai-automne',
    'veillee-du-quai-hiver',
  ],
};
export const LONG_DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
/** Priorité des répliques de fête: au-dessus du quotidien et des souvenirs, sous toute étape (52 et plus). */
export const FEAST_PRIORITY = 45;
export const QUESTS = [
  'le-train-de-5h12',
  'la-minute-d-ecart',
  'ceux-qui-partent',
  'les-lettres-en-retard',
  'la-guerre-de-la-soupe',
  'la-baronne',
  'le-fantome-du-moulin',
  'la-fanfare-de-la-halte',
  'la-robe-et-la-cloche',
] as const;
export const RESIDENTS = [
  'firmin',
  'odette',
  'basile',
  'achille',
  'solange',
  'mado',
  'ambroise',
  'honorine',
  'marthe',
  'jeanne',
  'lucie',
  'colette',
  'armand',
  'paulin',
  'margot',
  'leon',
  'berthe',
  'barnabe',
  'martial',
] as const;
export const EVERYONE = [...RESIDENTS, 'rosalie', 'anatole'];

interface Feast {
  /** Valeur du fait du jour, et suffixe des dialogues `<habitant>-fete-<id>`. */
  readonly id: string;
  readonly event: string;
  readonly season: string;
  /** Jour de jeu de la première année (le 13 de la saison, un samedi). */
  readonly day: number;
  readonly quest: string;
  /** Où la fête se tient, et à combien de mètres de ce point tout le monde se range. */
  readonly point: string;
  readonly within: number;
  readonly opening: string;
  readonly closing: string;
  /** Point et minute de la clôture. */
  readonly closingAt: readonly [string, number];
  /** Objet à remettre (activité existante), à qui, et le dialogue de remerciement. */
  readonly bring: readonly [Record<string, number>, string, string];
  /** Ce qu'un habitant donne sur place pour l'activité (boutiques fermées): qui, dialogue, objet. */
  readonly supply: readonly [string, string, string] | null;
  /** Décision à deux: habitant, dialogue, option retenue, fait écrit. */
  readonly decide: readonly [string, string, string, string];
  /** Cadeau de chaque année (clôture) et objet de la première fois (fin de la suite), par joueur. */
  readonly yearly: string;
  readonly first: string | null;
}

export const FEASTS: readonly Feast[] = [
  {
    id: 'barrieres',
    event: 'fete-des-barrieres-fleuries',
    season: 'spring',
    day: 13,
    quest: 'la-fete-des-barrieres-fleuries',
    point: 'pn-s',
    within: 16,
    opening: 'les-lisses-en-fleurs',
    closing: 'la-barriere-se-leve',
    closingAt: ['pn-s', 1025],
    bring: [{ coquelicot: 3 }, 'firmin', 'firmin-bouquet-fleurs#a1'],
    supply: null,
    decide: ['honorine', 'honorine-premier-passage', 'enfants', 'aubrune.barrieres.premier'],
    yearly: 'graines-tomate',
    first: 'omelette',
  },
  {
    id: 'lumignons',
    event: 'nuit-des-lumignons',
    season: 'summer',
    day: 27,
    quest: 'la-nuit-des-lumignons',
    point: 'pv',
    within: 20,
    opening: 'la-cire-et-la-meche',
    closing: 'le-lumignon-de-la-barriere',
    closingAt: ['pn-s', 1240],
    bring: [{ oeuf: 2 }, 'marthe', 'marthe-coquilles-merci#a1'],
    supply: null,
    decide: ['marthe', 'marthe-pour-qui', 'reviennent', 'aubrune.lumignons.pour'],
    yearly: 'pain',
    first: null,
  },
  {
    id: 'soupe',
    event: 'concours-de-la-soupe',
    season: 'autumn',
    day: 41,
    quest: 'le-concours-de-la-soupe',
    point: 'pl',
    within: 12,
    opening: 'les-marmites-de-la-place',
    closing: 'tous-premiers',
    closingAt: ['pl', 1025],
    bring: [{ 'soupe-de-legumes': 1 }, 'honorine', 'honorine-marmite-merci#a1'],
    supply: ['margot', 'margot-panier#a1', 'poireau'],
    decide: ['honorine', 'honorine-louche', 'moulin', 'aubrune.concours.laureate'],
    yearly: 'soupe-aux-herbes',
    first: 'soupe-aux-herbes',
  },
  {
    id: 'premier-train',
    event: 'veillee-du-premier-train',
    season: 'winter',
    day: 55,
    quest: 'la-veillee-d-hiver',
    point: 'quai',
    within: 20,
    opening: 'l-appel-du-registre',
    closing: 'la-lanterne-et-la-cloche',
    closingAt: ['quai', 1145],
    bring: [{ 'pomme-cuite': 2 }, 'colette', 'colette-pommes-merci#a1'],
    supply: ['odette', 'odette-pommes#a1', 'pomme'],
    decide: ['firmin', 'firmin-devise', 'de-la-place', 'aubrune.halte.devise'],
    yearly: 'billet-poinconne',
    first: 'tourte-du-quai',
  },
];

export function aubruneContent(): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
  });
}

export const content = aubruneContent();
/** Les mêmes obstacles, donc les mêmes chemins et les mêmes postes: un pas y coûte moins. */
export const town = obstaclesOnly(content);

export function placeOf(c: Content): NonNullable<Content['places'][string]> {
  const place = c.places[AUBRUNE];
  if (place === undefined) throw new Error(AUBRUNE);
  return place;
}

export function finish(sim: Sim, quest: string): void {
  const line = placeOf(sim.content).quests[quest];
  const last = line?.chapters[line.chapters.length - 1];
  sim.world.progress.quests[quest] = {
    chapter: last?.id ?? '',
    step: last?.steps[last.steps.length - 1]?.id ?? '',
    done: true,
    passed: line?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [],
  };
}

export function moveTo(sim: Sim, player: PlayerIndex, name: string): void {
  const at = placeOf(sim.content).map.points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  sim.world.players[player].body.x = at.x + (player === 0 ? -0.4 : 0.4);
  sim.world.players[player].body.y = at.y;
}

export function both(sim: Sim, name: string): void {
  moveTo(sim, 0, name);
  moveTo(sim, 1, name);
}

export function fact(sim: Sim, key: string): unknown {
  return sim.world.progress.memory[key]?.v;
}

/** La fête commencée aujourd'hui (clé de `DAY_EVENTS`), `aucune` sinon. */
export function dayOf(sim: Sim): string {
  const ctx = { world: sim.world, content: sim.content, actor: null };
  for (const [id, events] of Object.entries(DAY_EVENTS))
    if (evaluate(ctx, { type: 'event_is', events, when: 'begun' })) return id;
  return 'aucune';
}

/** La décision à deux que déclare une suite de fête, et ses options. */
export function decisionOf(quest: string): { id: string; options: readonly string[] } {
  for (const chapter of placeOf(content).quests[quest]?.chapters ?? [])
    for (const step of chapter.steps) if (step.decision !== undefined) return step.decision;
  throw new Error(`décision de ${quest}`);
}

/** Aubrune (`world`: allégée, sauf avis contraire) après l'histoire: les vingt sont là, tout est ouvert, les six suites sont finies. */
export function aubrune(extra: readonly string[] = [], world: Content = town): Sim {
  const sim = newSim(world);
  wait(sim, 0.5);
  for (const quest of QUESTS) finish(sim, quest);
  if (sim.world.common.story) sim.world.common.story.scene = null;
  const facts = ['acte1.fini', 'acte2.train', 'acte2.fini', 'acte3.train2', 'acte3.fini'];
  for (let n = 1; n <= 11; n++) facts.push(`verrou.v${String(n)}`);
  for (const key of [...facts, 'verrou.v2b', 'halte.pendule', 'soupe.fini', ...extra])
    remember(contextOf(sim), `aubrune.${key}`, true, 'duo');
  for (const p of [0, 1] as const) {
    expect(equipBag(contextOf(sim), p, 'besace')).toBe(true);
    sim.world.players[p].needs.hygiene = 100;
    sim.world.players[p].needs.sleep = 60;
  }
  both(sim, 'quai');
  sim.world.minutes = 420;
  wait(sim, 1);
  return sim;
}

/** Le matin d'un jour donné (le bourg range la fête de la veille), puis l'heure dite. */
export function dayAt(sim: Sim, day: number, minute: number): void {
  sim.world.common.day = day;
  sim.world.minutes = 370;
  wait(sim, 1);
  sim.world.minutes = minute;
  wait(sim, 2);
}

/**
 * Laisse au bourg ce temps (s) au plus pour y être, puis dix secondes: qui ne faisait que passer est
 * reparti quand l'essai regarde.
 */
export function waitUntil(sim: Sim, seconds: number, there: () => boolean): void {
  let spent = 0;
  for (; spent < seconds - 10 && !there(); spent++) wait(sim, 1);
  wait(sim, 10);
}

/** Parle à un habitant et suit le dialogue, en prenant l'option donnée (sinon la première visible). */
export function talk(sim: Sim, player: PlayerIndex, villager: string, option?: string): string[] {
  visit(sim, player, villager);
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

export function holding(...players: PlayerIndex[]): [StepInput, StepInput] {
  return [
    { ...idleInput(0), act: players.includes(0) },
    { ...idleInput(0), act: players.includes(1) },
  ];
}

/** Joue la scène en cours: ceux qui tiennent d'abord, puis l'appui de l'autre; chacun lit ses répliques. */
export function playScene(sim: Sim, id: string): void {
  expect(sim.world.common.story?.scene?.id, `scène ${id}`).toBe(id);
  const def = placeOf(sim.content).scenes[id];
  for (let i = 0; i < 400 && sim.world.common.story?.scene?.id === id; i++) {
    const run = sim.world.common.story.scene;
    const beat = def?.beats[run.beat];
    if (beat?.do === 'await') {
      const holders: PlayerIndex[] = [];
      const pressers: PlayerIndex[] = [];
      let seconds = 0;
      for (const part of beat.parts) {
        const who: PlayerIndex = part.role === 'b' ? (run.roleA === 0 ? 1 : 0) : run.roleA;
        if (part.gesture?.type === 'press') pressers.push(who);
        else if (part.gesture?.type === 'hold') {
          holders.push(who);
          seconds = Math.max(seconds, part.gesture.seconds);
        }
      }
      wait(sim, 0.2);
      if (holders.length > 0) wait(sim, seconds + 0.3, holding(...holders));
      wait(sim, 0.15, holding(...holders, ...pressers));
      wait(sim, 0.15, holding(...holders));
    }
    for (const p of [0, 1] as const) act(sim, p, { type: 'scene_next' });
    wait(sim, 0.25);
  }
  expect(sim.world.common.story?.scene?.id ?? null, `fin de ${id}`).not.toBe(id);
  wait(sim, 0.5);
}

/** Vide les poches d'un joueur, puis lui donne ces objets (ce qu'il aurait cueilli, pondu ou cuisiné). */
export function carry(sim: Sim, player: PlayerIndex, items: Record<string, number>): void {
  const state = sim.world.players[player];
  state.toolbar.fill(null);
  state.bag?.slots.fill(null);
  for (const [item, count] of Object.entries(items))
    expect(giveItem(contextOf(sim), player, item, count), item).toBe(count);
}

export function count(sim: Sim, player: PlayerIndex, item: string): number {
  const state = sim.world.players[player];
  let total = 0;
  for (const slot of [...state.toolbar, ...(state.bag?.slots ?? [])])
    if (slot?.item === item) total += slot.count;
  return total;
}

export function present(sim: Sim, villager: string): boolean {
  return sim.world.places[AUBRUNE]?.villagers[villager]?.life?.presence !== 'away';
}

/** Distance d'un habitant à un point de la carte (m). */
export function distance(sim: Sim, villager: string, point: string): number {
  const body = sim.world.places[AUBRUNE]?.villagers[villager]?.body;
  const at = placeOf(sim.content).map.points[point];
  if (body === undefined || at === undefined) throw new Error(`${villager}, ${point}`);
  return Math.hypot(body.x - at.x, body.y - at.y);
}

/**
 * Ce que ce dialogue fait entendre en `wanted` conversations, les deux joueurs à tour de rôle. Ce
 * qu'un habitant avait de plus pressé à dire une fois à chacun (première rencontre, cadeau) passe
 * d'abord, comme en jeu.
 */
export function hears(sim: Sim, villager: string, dialogue: string, wanted: number): string[] {
  const heard: string[] = [];
  for (let i = 0; i < 12 && heard.length < wanted; i++) {
    const seen = talk(sim, i % 2 === 0 ? 0 : 1, villager);
    const node = seen.find((s) => s.startsWith(`${dialogue}#`));
    if (node !== undefined) heard.push(node);
  }
  return heard;
}

/** Les trois répliques de la tournante. */
export function threeLines(sim: Sim, villager: string, dialogue: string): void {
  expect(new Set(hears(sim, villager, dialogue, 3)), villager).toEqual(
    new Set([`${dialogue}#l1`, `${dialogue}#l2`, `${dialogue}#l3`]),
  );
}

export function linesOf(id: string): string[] {
  const dialogue = placeOf(content).dialogues.find((d) => d.id === id);
  if (dialogue === undefined) throw new Error(`dialogue ${id}`);
  return Object.values(dialogue.nodes).flatMap((n) => (n.kind === 'line' ? [n.text] : []));
}
