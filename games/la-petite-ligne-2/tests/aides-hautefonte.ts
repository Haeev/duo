/**
 * Hautefonte dans les tests: le lieu n'est pas livré, on l'assemble en mémoire comme le jeu le
 * lira. La carte sort du plan (la chaîne de `pnpm lieu`), l'histoire du dossier
 * `donnees-src/lieux/hautefonte/` (un sous-dossier par type de contenu, comme dans `donnees/`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { standUp } from '../src/simulation/briques/postures';
import { aimOf } from '../src/simulation/briques/visee';
import { talkView } from '../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { recall as recallFact } from '../src/simulation/regles/memoire';
import { sceneView } from '../src/simulation/scenes/lecture';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../outils/lieu/source';
import { loadContent, type Content } from '../src/donnees/charger';
import { gameDataFiles, MEMBERS, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';

export const HAUTEFONTE = 'hautefonte';
/** L'autorail de nuit dépose ses voyageurs à 6 h 30 (cahier 4.1 bis). */
export const ARRIVAL_MINUTE = 390;

const SOURCE = path.join(PAQUET, 'donnees-src', 'lieux', HAUTEFONTE);

type Json = Record<string, unknown>;

function readJson(file: string): Json {
  return JSON.parse(readFileSync(file, 'utf8')) as Json;
}

/** Les fichiers d'histoire du lieu (tout sous-dossier sauf le plan), par chemin de `donnees/`. */
export function storyFiles(): Record<string, Json> {
  const files: Record<string, Json> = {};
  for (const dir of readdirSync(SOURCE, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name === 'plan') continue;
    for (const name of readdirSync(path.join(SOURCE, dir.name)))
      if (name.endsWith('.json'))
        files[`lieux/${HAUTEFONTE}/${dir.name}/${name}`] = readJson(
          path.join(SOURCE, dir.name, name),
        );
  }
  return files;
}

/**
 * Pose dans `files` le lieu entier, comme le jeu le lira: la carte fabriquée, l'histoire et les
 * commerces, et sa fiche (fermé, comme dans le jeu livré).
 */
export function addHautefonte(files: Record<string, unknown>, fab: Fabrication): void {
  for (const [chemin, texte] of fab.fichiers)
    files[`lieux/${HAUTEFONTE}/${chemin}`] = JSON.parse(texte) as Json;
  Object.assign(files, storyFiles());
  files[`lieux/${HAUTEFONTE}/lieu.json`] = readJson(path.join(SOURCE, 'lieu-du-jeu.json'));
}

/** La ville sort du plan une seule fois par fichier d'essais (4 s): chacun relit ses textes et les retouche. */
let fabrication: Promise<Fabrication> | null = null;

/** Les fichiers du jeu avec Hautefonte ouvert, au départ d'Aubrune au matin de « En voiture ». */
export async function hautefonteFiles(): Promise<Record<string, Json>> {
  const files = gameDataFiles() as Record<string, Json>;
  fabrication ??= fabriquer(
    lirePlan(dossierPlan(HAUTEFONTE)),
    chargerContexte(HAUTEFONTE),
    undefined,
    { brut: true },
  );
  const fab = await fabrication;
  if (fab.rapport.erreurs.length > 0) throw new Error(fab.rapport.erreurs.join('\n'));
  addHautefonte(files, fab);
  const place = `lieux/${HAUTEFONTE}/lieu.json`;
  files[place] = { ...files[place], open: true };
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: 'aubrune', minute: 313 };
  return files;
}

/** Le jeu avec Hautefonte ouvert, après retouche des fichiers par le test. */
export async function openHautefonte(
  edit: (files: Record<string, Json>) => void = () => undefined,
): Promise<Content> {
  const files = await hautefonteFiles();
  edit(files);
  return loadContent(files);
}

// ---- Jouer le début de la suite, comme deux joueurs

/** La suite principale du lieu. */
export const QUEST = 'le-bureau-512';
export const BOTH = [0, 1] as const;

export const recall = (world: WorldState, key: string): unknown => recallFact(world, key)?.v;
export const passed = (world: WorldState): readonly string[] =>
  world.progress.quests[QUEST]?.passed ?? [];
/** Exemplaires de cet objet dans les poches et le sac de ce joueur. */
export const owned = (sim: Sim, p: PlayerIndex, item: string): number =>
  [...sim.world.players[p].toolbar, ...(sim.world.players[p].bag?.slots ?? [])].filter(
    (stack) => stack?.item === item,
  ).length;

/** Chacun de `readers` lit les répliques qui s'adressent à lui, jusqu'à `until`. */
export function read(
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
      const view = sceneView(sim.world, sim.content, p);
      if (view?.beat.kind !== 'say' || !view.beat.mine) continue;
      heard[p].push(view.beat.text);
      events.push(...act(sim, p, { type: 'scene_next' }));
    }
  }
  expect(until()).toBe(true);
  return events;
}

/** « Onze portes » sur le palier, jusqu'au bout: l'un compte au fond du couloir, l'autre lit le plan. */
export function countDoors(sim: Sim): GameEvent[] {
  const points = sim.content.places[HAUTEFONTE]?.map.points ?? {};
  const events = read(sim, awaiting(sim));
  const run = sim.world.common.story?.scene;
  if (run === null || run === undefined) throw new Error('aucune scène');
  Object.assign(sim.world.players[run.roleA].body, points['couloir-511']);
  wait(sim, 0.1);
  for (const p of BOTH) events.push(...act(sim, p, { type: 'scene_choose', option: 1 }));
  events.push(...read(sim, () => sim.world.common.story?.scene?.id !== run.id));
  return events;
}

export const awaiting = (sim: Sim) => (): boolean =>
  sceneView(sim.world, sim.content, 0)?.beat.kind === 'await';

/** Ce joueur marche tout droit vers un point de la carte, comme au clavier. */
export function walkTo(sim: Sim, player: PlayerIndex, point: string, near: number): void {
  const to = sim.content.places[HAUTEFONTE]?.map.points[point];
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
export function arrive(content: Content): Sim {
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
export function throughArrival(content: Content, readers: readonly PlayerIndex[] = BOTH): Sim {
  const sim = arrive(content);
  read(sim, awaiting(sim), readers, 200);
  walkTo(sim, readers[0] ?? 0, 'consigne', 2);
  read(sim, () => passed(sim.world).includes('arrivee'), readers);
  return sim;
}

/**
 * Appuie sur la touche d'action (ce joueur vise déjà quelqu'un ou son guichet) et suit la
 * conversation jusqu'à sa dernière page; rend les répliques lues.
 */
export function converse(sim: Sim, player: PlayerIndex, choice: string): string[] {
  act(sim, player, { type: 'act' });
  wait(sim, 0.5);
  expect(talkView(sim.content, sim.world, player)).not.toBeNull();
  const said: string[] = [];
  for (let i = 0; i < 20; i++) {
    const view = talkView(sim.content, sim.world, player);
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
  expect(talkView(sim.content, sim.world, player)).toBeNull();
  return said;
}

/**
 * Au comptoir, du côté du public (façade au sud): à 1 m, face au plateau, là où un joueur tient et
 * peut venir. Jamais derrière, à la place de qui le tient.
 */
export function standAtCounter(sim: Sim, player: PlayerIndex, counter: string): void {
  const desk = sim.content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === counter);
  if (desk?.rotation !== 0) throw new Error(`comptoir ${counter} absent ou tourné`);
  const blockers = currentBlockers(sim.content, sim.world);
  if (blockers === null) throw new Error('obstacles absents');
  standUp(contextOf(sim), player);
  const y = desk.y + 1;
  expect(bodyCollides(blockers, desk.x, y, sim.content.settings.movement.radius)).toBe(false);
  put(sim, player, desk.x, y, -Math.PI / 2);
}

export const KIOSK = 'ville-tablette-kiosque';

/** Va parler à Nanou, par la tablette de son kiosque. */
export function askNanou(sim: Sim, player: PlayerIndex, choice: string): string[] {
  standAtCounter(sim, player, KIOSK);
  return converse(sim, player, choice);
}

/**
 * Achète comme un joueur: il vient du trottoir à pied, tout droit vers le comptoir, qui l'arrête du
 * côté du public, parle au commerçant, choisit de voir la boutique, puis achète un article.
 */
export function buyOver(
  sim: Sim,
  player: PlayerIndex,
  counter: string,
  shop: string,
  item: string,
): void {
  standAtCounter(sim, player, counter);
  const me = sim.world.players[player];
  const from = { x: me.body.x, y: me.body.y };
  put(sim, player, from.x, from.y + 1.5, -Math.PI / 2);
  for (let i = 0; i < 30; i++) {
    const forward = { ...idleInput(sim.world.tick), moveY: -1 };
    const idle = idleInput(sim.world.tick);
    wait(sim, 0.1, player === 0 ? [forward, idle] : [idle, forward]);
  }
  expect(Math.abs(me.body.x - from.x)).toBeLessThan(0.5);
  expect(me.body.y).toBeGreaterThan(from.y - 0.6);
  expect(aimOf(sim, player)).toMatchObject({ id: counter, verb: 'Parler', refusal: null });

  const events: GameEvent[] = [...act(sim, player, { type: 'act' })];
  for (let i = 0; i < 20; i++) {
    const view = talkView(sim.content, sim.world, player);
    if (view === null) break;
    const option = view.options.find((o) => o.id === DIALOGUES.shopOffer.open);
    if (view.options.length > 0 && option === undefined) throw new Error('boutique non proposée');
    events.push(
      ...act(
        sim,
        player,
        option === undefined ? { type: 'talk_next' } : { type: 'talk_choose', option: option.id },
      ),
      ...wait(sim, 0.3),
    );
  }
  expect(events).toContainEqual({ type: 'shop_opened', player, shop });
  const price = sim.content.places[HAUTEFONTE]?.shops[shop]?.sells.find((l) => l.item === item);
  if (price === undefined) throw new Error(`${shop} ne vend pas ${item}`);
  me.money = 1000;
  const had = owned(sim, player, item);
  act(sim, player, { type: 'shop_buy', shop, item, count: 1, chest: false });
  expect(owned(sim, player, item)).toBe(had + 1);
  expect(me.money).toBe(1000 - price.price);
}

export function resumed(sim: Sim): Sim {
  const snapshot = snapshotOf(sim.world, sim.content);
  const data = JSON.parse(JSON.stringify(snapshot.data)) as unknown;
  const result = restoreWorld(sim.content, { dataSchema: snapshot.dataSchema, data }, MEMBERS);
  if (!result.ok) throw new Error(result.reason);
  return createSim(sim.content, result.world);
}
