/**
 * Système « cuisine»: recettes au poste, mini-jeu joué chez le joueur et noté par étape, repas à
 * deux sur deux postes de la même cuisine. L'hôte borne les notes, vérifie les ingrédients au
 * départ et à la fin (quitter ne coûte rien), puis donne le plat. Conception:
 * `docs/jeux/jeu-1/refonte/cuisine.md`.
 *
 * Les préparations en cours ne sont pas sauvegardées ni transmises (elles durent moins d'une
 * minute): elles vivent à côté du monde, chez l'hôte, et l'invité les suit par les événements.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { RecipeDef } from '../../donnees/schemas/recette';
import type { WorldState } from '../../etat/monde';
import type { Intent } from '../noyau/entrees';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { SIM_DT } from '../noyau/constantes';
import { giveItem } from '../sac/actions';
import { removeItem, stackAt } from '../sac/inventaire';
import { remember } from '../regles/memoire';
import {
  bestQuality,
  hasInputs,
  isKnown,
  outputFor,
  partOf,
  partSeconds,
  qualityOf,
  recipeKey,
  type Part,
} from './recettes';
import { COOKING } from './reglages';

interface Session {
  readonly recipe: string;
  readonly part: Part;
  readonly target: string;
  readonly startTick: number;
  readonly grades: number[];
}

interface PartDone {
  readonly player: PlayerIndex;
  readonly target: string;
  readonly grades: readonly number[];
  /** Jour où la part a été finie: le lendemain, elle ne vaut plus. */
  readonly day: number;
}

type DoneParts = readonly [PartDone | null, PartDone | null];

interface Kitchen {
  readonly cooks: [Session | null, Session | null];
  /**
   * Parts finies d'un repas à deux, par recette, en attente de l'autre (ou des ingrédients). Une
   * part abandonnée est oubliée le lendemain, quand son poste disparaît, ou quand un nouvel essai
   * réussit à partir sans elle.
   */
  readonly done: Map<string, DoneParts>;
}

const kitchens = new WeakMap<WorldState, Kitchen>();

function kitchenOf(world: WorldState): Kitchen {
  let kitchen = kitchens.get(world);
  if (kitchen === undefined) {
    kitchen = { cooks: [null, null], done: new Map() };
    kitchens.set(world, kitchen);
  }
  return kitchen;
}

/** Préparation en cours d'un joueur (lecture pour les tests et l'outillage de l'hôte). */
export function cookingOf(world: WorldState, player: PlayerIndex): Readonly<Session> | null {
  return kitchens.get(world)?.cooks[player] ?? null;
}

interface Station {
  readonly station: RecipeDef['station'];
  readonly x: number;
  readonly y: number;
}

/** Le poste d'une instance du lieu courant (carte ou posée), s'il déclare la brique `cook`. */
function stationAt(sim: SimContext, target: string): Station | null {
  const place = sim.world.common.place;
  const instance =
    sim.content.places[place]?.map.objects.find((object) => object.id === target) ??
    sim.world.places[place]?.placed.find((prop) => prop.id === target);
  if (instance === undefined) return null;
  const brick = sim.content.props[instance.type]?.bricks.find((b) => b.brick === 'cook');
  return brick?.brick === 'cook' ? { station: brick.station, x: instance.x, y: instance.y } : null;
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function refuse(sim: SimContext, player: PlayerIndex, reason: string, target: string | null): void {
  sim.emit({ type: 'refused', player, reason, target });
}

const NOTHING_DONE: DoneParts = [null, null];

function sessionOf(kitchen: Kitchen, recipe: string, part?: Part): Session | null {
  return (
    kitchen.cooks.find((s) => s?.recipe === recipe && (part === undefined || s.part === part)) ??
    null
  );
}

/**
 * Les parts finies qui comptent encore pour un essai à ce poste. Sont écartées celles dont le poste
 * a disparu, qui datent d'un autre jour ou qui sont dans une autre cuisine, sauf si une préparation
 * en cours s'appuie dessus.
 */
function keptParts(sim: SimContext, kitchen: Kitchen, recipe: string, at: Station): DoneParts {
  const done = kitchen.done.get(recipe) ?? NOTHING_DONE;
  if (sessionOf(kitchen, recipe) !== null) return done;
  const keep = (part: PartDone | null): PartDone | null => {
    if (part?.day !== sim.world.common.day) return null;
    const station = stationAt(sim, part.target);
    if (station === null) return null;
    return distance(station.x, station.y, at.x, at.y) > COOKING.kitchenRadius ? null : part;
  };
  return [keep(done[0]), keep(done[1])];
}

/**
 * Garde ces parts et oublie les autres. L'auteur d'une part oubliée qui l'attend devant l'écran
 * (il ne cuisine rien d'autre) l'apprend; `starter`, celui qui relance la recette, le sait déjà.
 */
function storeParts(
  sim: SimContext,
  kitchen: Kitchen,
  recipe: string,
  parts: DoneParts,
  starter: PlayerIndex | null,
): void {
  const before = kitchen.done.get(recipe) ?? NOTHING_DONE;
  const forgotten = new Set(
    before.flatMap((part) => (part === null || parts.includes(part) ? [] : [part.player])),
  );
  for (const player of forgotten)
    if (player !== starter && kitchen.cooks[player] === null)
      sim.emit({ type: 'cook_cancelled', player, recipe });
  if (parts[0] === null && parts[1] === null) kitchen.done.delete(recipe);
  else kitchen.done.set(recipe, parts);
}

/**
 * La part que ce poste peut lancer: la première si personne ne l'a prise, sinon la seconde. Une
 * première part finie se refait à son poste, par son auteur, tant que rien n'est en cours: l'autre
 * qui s'y trompe de poste doit le lire, pas l'effacer.
 */
function partToCook(
  kitchen: Kitchen,
  recipe: RecipeDef,
  done: DoneParts,
  station: Station['station'],
  player: PlayerIndex,
): Part | null {
  const taken = (part: Part): boolean =>
    done[part] !== null || sessionOf(kitchen, recipe.id, part) !== null;
  if (!taken(0)) return 0;
  if (
    done[0]?.player === player &&
    done[1] === null &&
    sessionOf(kitchen, recipe.id) === null &&
    station === recipe.station &&
    station !== recipe.second?.station
  )
    return 0;
  if (recipe.second !== undefined && !taken(1)) return 1;
  return null;
}

/**
 * Pourquoi les ingrédients ne suffisent pas pour ces parts, `null` s'ils y sont. Un joueur qui fait
 * les deux parts doit avoir la somme des deux.
 */
function shortage(
  sim: SimContext,
  recipe: RecipeDef,
  parts: readonly { readonly player: PlayerIndex; readonly part: Part }[],
  asking: PlayerIndex,
): 'missing-ingredients' | 'other-missing-item' | null {
  const lacks = (player: PlayerIndex): boolean => {
    const needed = new Map<string, number>();
    for (const made of parts)
      if (made.player === player)
        for (const { item, count } of partOf(recipe, made.part)?.inputs ?? [])
          needed.set(item, (needed.get(item) ?? 0) + count);
    const inputs = [...needed].map(([item, count]) => ({ item, count }));
    return !hasInputs(sim.world.players[player], inputs);
  };
  if (lacks(asking)) return 'missing-ingredients';
  return lacks(asking === 0 ? 1 : 0) ? 'other-missing-item' : null;
}

/** Les deux parts sont prêtes: le plat se sert sans rejouer, si les ingrédients sont là. */
function serveDone(
  sim: SimContext,
  player: PlayerIndex,
  target: string,
  recipe: RecipeDef,
  parts: readonly [PartDone, PartDone],
): void {
  if (finishDish(sim, recipe, parts, player, target)) kitchenOf(sim.world).done.delete(recipe.id);
}

function start(sim: SimContext, player: PlayerIndex, target: string, id: string): void {
  const kitchen = kitchenOf(sim.world);
  const recipe = sim.content.recipes[id];
  const station = stationAt(sim, target);
  const body = sim.world.players[player].body;
  if (recipe === undefined || station === null) {
    refuse(sim, player, 'cannot-cook', target);
    return;
  }
  if (kitchen.cooks[player] !== null) {
    refuse(sim, player, 'already-cooking', target);
    return;
  }
  if (distance(body.x, body.y, station.x, station.y) > COOKING.reach) {
    refuse(sim, player, 'too-far', target);
    return;
  }
  const done = keptParts(sim, kitchen, recipe.id, station);
  const [first, second] = done;
  if (first !== null && second !== null && sessionOf(kitchen, recipe.id) === null) {
    if (station.station !== recipe.station && station.station !== recipe.second?.station)
      refuse(sim, player, 'wrong-station', target);
    else serveDone(sim, player, target, recipe, [first, second]);
    return;
  }
  const part = partToCook(kitchen, recipe, done, station.station, player);
  if (part === null) {
    refuse(sim, player, 'meal-busy', target);
    return;
  }
  if (part === 0 && !isKnown(sim.world, recipe) && recipe.learn?.trial !== true) {
    refuse(sim, player, 'recipe-unknown', target);
    return;
  }
  const def = partOf(recipe, part);
  if (def?.station !== station.station) {
    refuse(sim, player, 'wrong-station', target);
    return;
  }
  const otherPart: Part = part === 0 ? 1 : 0;
  const mate = done[otherPart] ?? null;
  const session = sessionOf(kitchen, recipe.id, otherPart);
  const mateTarget = mate?.target ?? session?.target ?? null;
  if (part === 1 || mateTarget !== null) {
    const at = mateTarget === null ? null : stationAt(sim, mateTarget);
    if (at === null || distance(at.x, at.y, station.x, station.y) > COOKING.kitchenRadius) {
      refuse(sim, player, 'other-kitchen', target);
      return;
    }
  }
  const matePlayer =
    mate?.player ?? (session === null ? null : kitchen.cooks[0] === session ? 0 : 1);
  const parts = [{ player, part }];
  if (matePlayer !== null) parts.push({ player: matePlayer, part: otherPart });
  const short = shortage(sim, recipe, parts, player);
  if (short !== null) {
    refuse(sim, player, short, target);
    return;
  }
  storeParts(sim, kitchen, recipe.id, done, player);
  if (def.steps.length === 0) {
    finishDish(sim, recipe, [{ player, target, grades: [] }], player, target);
    return;
  }
  kitchen.cooks[player] = {
    recipe: recipe.id,
    part,
    target,
    startTick: sim.world.tick,
    grades: [],
  };
  const seed = sim.random.int(0, 0x7fffffff);
  sim.emit({ type: 'cook_started', player, recipe: recipe.id, part, target, seed });
}

/** L'étape `after` de la première part est-elle faite ? */
function firstStepDone(kitchen: Kitchen, recipe: string, after: number): boolean {
  const done = kitchen.done.get(recipe)?.[0];
  if (done !== undefined && done !== null) return true;
  const session = kitchen.cooks.find((s) => s?.recipe === recipe && s.part === 0);
  return (session?.grades.length ?? 0) > after;
}

/** Sert le plat; faute d'ingrédients, ferme l'écran de qui le reçoit et dit pourquoi aux deux. */
function serve(
  sim: SimContext,
  recipe: RecipeDef,
  parts: readonly PartDone[],
  player: PlayerIndex,
): boolean {
  const target = parts[0]?.target ?? '';
  if (finishDish(sim, recipe, parts, player, target)) return true;
  sim.emit({ type: 'cook_cancelled', player, recipe: recipe.id });
  // L'autre attend ce plat: il lit aussi pourquoi, de son côté (à lui, ou à l'autre).
  const mate: PlayerIndex = player === 0 ? 1 : 0;
  const short = parts.some((part) => part.player === mate)
    ? shortage(sim, recipe, madeOf(parts), mate)
    : null;
  if (short !== null) refuse(sim, mate, short, target);
  return false;
}

function stepDone(sim: SimContext, player: PlayerIndex, grade: number): void {
  const kitchen = kitchenOf(sim.world);
  const session = kitchen.cooks[player];
  const recipe = session === null ? undefined : sim.content.recipes[session.recipe];
  const def = session === null || recipe === undefined ? null : partOf(recipe, session.part);
  if (session === null || recipe === undefined || def === null) return;
  const index = session.grades.length;
  const step = def.steps[index];
  if (step === undefined) return;
  let bounded = Math.max(1, Math.min(3, Math.round(grade)));
  const early =
    session.part === 1 &&
    step.after !== undefined &&
    !firstStepDone(kitchen, session.recipe, step.after);
  if (early) bounded = Math.max(1, bounded - 1);
  session.grades.push(bounded);
  sim.emit({
    type: 'cook_step_done',
    player,
    recipe: session.recipe,
    part: session.part,
    step: index,
    grade: bounded,
    early,
    kind: step.kind,
  });
  if (session.grades.length < def.steps.length) return;
  kitchen.cooks[player] = null;
  const elapsed = (sim.world.tick - session.startTick) * SIM_DT;
  // Marteler les touches n'est pas refusé: la part compte, mais sans mérite.
  const hasty = elapsed < COOKING.minFraction * partSeconds(def.steps);
  const grades = hasty ? session.grades.map(() => COOKING.hastyGrade) : session.grades;
  const finished: PartDone = {
    player,
    target: session.target,
    grades,
    day: sim.world.common.day,
  };
  if (recipe.second === undefined) {
    serve(sim, recipe, [finished], player);
    return;
  }
  const done = kitchen.done.get(recipe.id) ?? NOTHING_DONE;
  const next: DoneParts = session.part === 0 ? [finished, done[1]] : [done[0], finished];
  kitchen.done.set(recipe.id, next);
  const [first, second] = next;
  // Une part en train d'être refaite se fait attendre.
  if (first === null || second === null || sessionOf(kitchen, recipe.id) !== null) {
    sim.emit({ type: 'cook_part_done', player, recipe: recipe.id, part: session.part });
    return;
  }
  if (serve(sim, recipe, [first, second], player)) kitchen.done.delete(recipe.id);
}

/** Qui a fait quelle part, dans l'ordre des parts. */
function madeOf(parts: readonly Pick<PartDone, 'player'>[]): { player: PlayerIndex; part: Part }[] {
  return parts.map((done, index) => ({ player: done.player, part: index === 0 ? 0 : 1 }));
}

/**
 * Retire les ingrédients de chaque part chez qui l'a faite, donne le plat à `receiver`. `false` s'il
 * en manque: rien n'est retiré.
 */
function finishDish(
  sim: SimContext,
  recipe: RecipeDef,
  parts: readonly Omit<PartDone, 'day'>[],
  receiver: PlayerIndex,
  target: string,
): boolean {
  const made = madeOf(parts);
  const short = shortage(sim, recipe, made, receiver);
  if (short !== null) {
    refuse(sim, receiver, short, target);
    return false;
  }
  for (const { player, part } of made)
    for (const portion of partOf(recipe, part)?.inputs ?? [])
      removeItem(sim.world.players[player], portion.item, portion.count);
  const quality = qualityOf(parts.flatMap((done) => done.grades));
  const wasKnown = isKnown(sim.world, recipe);
  const best = bestQuality(sim.world, recipe.id);
  const first = best === 0;
  const shared = new Set(parts.map((done) => done.player)).size > 1;
  remember(sim, recipeKey(recipe.id), Math.max(best, quality), shared ? 'duo' : receiver);
  if (!wasKnown)
    sim.emit({ type: 'recipe_learned', player: receiver, recipe: recipe.id, how: 'trial' });
  const portion = outputFor(recipe, quality);
  giveItem(sim, receiver, portion.item, portion.count);
  sim.touch('players');
  for (const player of new Set([receiver, ...parts.map((done) => done.player)]))
    sim.emit({
      type: 'dish_cooked',
      player,
      recipe: recipe.id,
      quality,
      item: portion.item,
      count: portion.count,
      first,
      shared,
    });
  return true;
}

function cancel(sim: SimContext, player: PlayerIndex): void {
  const kitchen = kitchenOf(sim.world);
  const session = kitchen.cooks[player];
  if (session === null) return;
  kitchen.cooks[player] = null;
  sim.emit({ type: 'cook_cancelled', player, recipe: session.recipe });
  // Première part relancée puis laissée, l'autre finie entre-temps: l'ancienne vaut toujours, et le
  // plat que l'autre attend est complet.
  const recipe = sim.content.recipes[session.recipe];
  const [first, second] = kitchen.done.get(session.recipe) ?? NOTHING_DONE;
  if (recipe === undefined || first === null || second === null) return;
  if (sessionOf(kitchen, recipe.id) !== null) return;
  if (serve(sim, recipe, [first, second], second.player)) kitchen.done.delete(recipe.id);
}

function read(
  sim: SimContext,
  player: PlayerIndex,
  intent: Extract<Intent, { type: 'cook_read' }>,
): void {
  const stack = stackAt(sim.world.players[player], intent.from);
  let learned = 0;
  for (const recipe of Object.values(sim.content.recipes)) {
    if (stack === null || recipe.learn?.book !== stack.item || isKnown(sim.world, recipe)) continue;
    remember(sim, recipeKey(recipe.id), 0, 'duo');
    sim.emit({ type: 'recipe_learned', player, recipe: recipe.id, how: 'book' });
    learned += 1;
  }
  if (learned === 0) refuse(sim, player, 'nothing-to-learn', null);
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (intent.type === 'cook_start') start(sim, player, intent.target, intent.recipe);
  else if (intent.type === 'cook_step') stepDone(sim, player, intent.grade);
  else if (intent.type === 'cook_cancel') cancel(sim, player);
  else if (intent.type === 'cook_read') read(sim, player, intent);
}

/** Parts finies d'un autre jour ou d'un poste disparu, sans préparation en cours: oubliées. */
function forgetStale(sim: SimContext, kitchen: Kitchen): void {
  for (const [recipe, done] of [...kitchen.done]) {
    if (sessionOf(kitchen, recipe) !== null) continue;
    const keep = (part: PartDone | null): PartDone | null =>
      part?.day === sim.world.common.day && stationAt(sim, part.target) !== null ? part : null;
    const kept: DoneParts = [keep(done[0]), keep(done[1])];
    if (kept[0] !== done[0] || kept[1] !== done[1]) storeParts(sim, kitchen, recipe, kept, null);
  }
}

/** S'éloigner du poste arrête la préparation (rien n'est perdu). */
function stepKitchen(sim: SimContext): void {
  const kitchen = kitchens.get(sim.world);
  if (kitchen === undefined) return;
  forgetStale(sim, kitchen);
  for (const player of [0, 1] as const) {
    const session = kitchen.cooks[player];
    if (session === null) continue;
    const station = stationAt(sim, session.target);
    const body = sim.world.players[player].body;
    if (station === null || distance(body.x, body.y, station.x, station.y) > COOKING.reach * 1.5)
      cancel(sim, player);
  }
}

export const cookingSystem: GameSystem = {
  id: 'cuisine',
  intent: onIntent,
  step: stepKitchen,
};
