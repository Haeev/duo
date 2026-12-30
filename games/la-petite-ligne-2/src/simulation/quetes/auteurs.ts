/**
 * Qui a fait une étape. Une seule règle: un geste ne s'inscrit que sur une étape OUVERTE qui
 * l'attend (`quests.<suite>.work.<étape>`): fait dit, semis, récolte, matériaux, argent ou marteau
 * d'un chantier. Ce qui est fait avant l'ouverture ne compte pas, et l'étape franchie n'en garde
 * rien. Un plat, lui, ne dit pas quelle remise il servira: ses cuisiniers se retiennent à part
 * (`plat:<objet>`; `duo:<objet>` s'il s'est fait à deux; `avant:<objet>` s'il attendait déjà dans
 * une partie de la version 2) et ne comptent qu'à la remise. Tout tient
 * dans la sauvegarde.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { WorldState } from '../../etat/monde';
import type { ProgressState } from '../../etat/progression';
import { housingFactKey } from '../logement/faits';
import type { SimContext } from '../noyau/systemes';
import { countStored } from '../regles/conditions';
import { playerFactKey, recall, signFact } from '../regles/memoire';
import { countItem } from '../sac/inventaire';
import { recipeKey } from '../cuisine/recettes';
import { activeSteps } from './moteur';

type QuestState = ProgressState['quests'][string];

interface OpenStep {
  readonly state: QuestState;
  readonly step: QuestStepDef;
}

/** Les étapes ouvertes du lieu où l'on joue, chacune avec l'avancement de sa suite. */
function openSteps(look: { readonly world: WorldState; readonly content: Content }): OpenStep[] {
  const place = look.content.places[look.world.common.place];
  return Object.values(place?.quests ?? {}).flatMap((line) => {
    const state = look.world.progress.quests[line.id];
    if (state === undefined || state.done) return [];
    return activeSteps(line, state.passed ?? []).map((step) => ({ state, step }));
  });
}

/** Les conditions d'une étape, celles des groupes (`all`, `any`) comprises. */
function flat(conditions: readonly StepCondition[]): StepCondition[] {
  return conditions.flatMap((c) =>
    c.type === 'all' || c.type === 'any' ? flat(c.conditions) : [c],
  );
}

const awaitsFact =
  (key: string) =>
  (c: StepCondition): boolean =>
    (c.type === 'remembered' || c.type === 'fact_at_least') && c.of === undefined && c.key === key;

const awaitsWorkOn =
  (id: string) =>
  (c: StepCondition): boolean =>
    (c.type === 'harvested' || c.type === 'sown') && c.objects.includes(id);

/** Sous quelle clé de `work` se retient qui a cuisiné ce plat: chacun le sien, ou un même à deux. */
const cooksKey = (item: string): string => `plat:${item}`;
const duoCooksKey = (item: string): string => `duo:${item}`;
/** Fait dans une partie d'avant, sans auteur connu: aux deux, pour une seule remise. */
const oldDishKey = (item: string): string => `avant:${item}`;
const dishKeys = (item: string): string[] => [cooksKey(item), duoCooksKey(item), oldDishKey(item)];

/** Les objets que ces étapes attendent en remise. */
function delivered(steps: readonly QuestStepDef[]): Set<string> {
  return new Set(
    steps.flatMap((s) => flat(s.done).flatMap((c) => (c.type === 'deliver' ? [c.item] : []))),
  );
}

/**
 * Ce joueur a mis la main à ce que les étapes ouvertes attendent. `finished`: son geste a fini
 * quelque chose, il devient le dernier à avoir agi; sinon il compte, sans prendre cette place.
 */
function noteHand(
  sim: SimContext,
  player: PlayerIndex,
  awaits: (c: StepCondition) => boolean,
  finished: boolean,
): void {
  for (const { state, step } of openSteps(sim)) {
    if (!flat(step.done).some(awaits)) continue;
    const hands = state.work?.[step.id] ?? [];
    const others = hands.filter((p) => p !== player);
    const next = finished
      ? [...others, player]
      : hands.includes(player)
        ? hands
        : [player, ...hands];
    if (next.length === hands.length && next.every((p, i) => p === hands[i])) continue;
    state.work = { ...state.work, [step.id]: next };
    sim.touch('progress');
  }
}

/** Les faits qu'écrit une conversation reviennent au joueur qui parle. */
export function noteSpoken(sim: SimContext, player: PlayerIndex, effects: readonly Effect[]): void {
  for (const e of effects) {
    if (e.type !== 'remember' && e.type !== 'bump') continue;
    signFact(sim, e.of === 'actor' ? playerFactKey(e.key, player) : e.key, player);
    if (e.of === undefined) noteHand(sim, player, awaitsFact(e.key), true);
  }
}

/**
 * Matériaux portés, argent versé ou marteau pris sur une pièce: une part du fait « restaurée ».
 * `finished` à faux: le marteau tenu, pas après pas (il compte sans reprendre la dernière place).
 */
export function noteBuilding(
  sim: SimContext,
  player: PlayerIndex,
  restored: string,
  finished = true,
): void {
  noteHand(sim, player, awaitsFact(restored), finished);
}

/** Ce plat est fait: ses cuisiniers, dans chaque suite dont une étape ouverte en attend un. */
function noteDish(sim: SimContext, player: PlayerIndex, item: string, shared: boolean): void {
  const key = shared ? duoCooksKey(item) : cooksKey(item);
  for (const { state, step } of openSteps(sim)) {
    if (!delivered([step]).has(item)) continue;
    const cooks = state.work?.[key] ?? [];
    const next: PlayerIndex[] = shared || cooks.some((p) => p !== player) ? [0, 1] : [player];
    if (next.length === cooks.length) continue;
    // Refait à deux, il prend la place du crédit d'avant: jamais les deux clés ensemble.
    if (shared) dropWork(state, (known) => known === oldDishKey(item));
    state.work = { ...state.work, [key]: next };
    sim.touch('progress');
  }
}

/**
 * Un plat vient d'être remis et d'autres étapes l'attendent encore. Le crédit d'une partie d'avant ne
 * vaut que cette remise, sauf si le porteur en avait cuisiné un lui-même: il a donné celui-là. Le porteur qui n'en a plus, quand l'autre en a cuisiné aussi, a donné le
 * sien: ce qui reste vient de l'autre.
 */
function takeDish(sim: SimContext, item: string, giver: PlayerIndex | null): void {
  for (const state of awaiting(sim, item))
    if (state.work?.[oldDishKey(item)] !== undefined) {
      const own = giver !== null && state.work[cooksKey(item)]?.includes(giver) === true;
      // Il a donné le sien: ce qu'il lui reste est le plat d'avant.
      if (own) dropCook(sim, state, item, giver);
      else {
        dropWork(state, (key) => key === oldDishKey(item));
        sim.touch('progress');
      }
    } else if (giver !== null && state.work?.[cooksKey(item)]?.length === 2)
      leaveCooks(sim, state, item, giver);
}

/** Les suites dont une étape ouverte attend ce plat. */
function awaiting(sim: SimContext, item: string): Set<QuestState> {
  return new Set(openSteps(sim).flatMap((o) => (delivered([o.step]).has(item) ? [o.state] : [])));
}

/** Ce joueur n'a plus de ce plat sur lui: il quitte ses cuisiniers. */
function leaveCooks(sim: SimContext, state: QuestState, item: string, player: PlayerIndex): void {
  if (state.work?.[cooksKey(item)]?.includes(player) !== true) return;
  if (countItem(sim.world.players[player], item) === 0) dropCook(sim, state, item, player);
}

function dropCook(sim: SimContext, state: QuestState, item: string, player: PlayerIndex): void {
  const rest = (state.work?.[cooksKey(item)] ?? []).filter((p) => p !== player);
  if (rest.length === 0) dropWork(state, (key) => key === cooksKey(item));
  else state.work = { ...state.work, [cooksKey(item)]: rest };
  sim.touch('progress');
}

/**
 * L'étape s'ouvre sur un plat déjà fait (l'œuf montré à Honorine, avant Marthe): le fait de sa
 * recette dit qui l'a cuisiné en dernier, `duo` compris. Un geste d'avant, le seul qui compte, car le
 * plat est encore là.
 */
export function noteReadyDishes(
  sim: SimContext,
  state: QuestState,
  steps: readonly QuestStepDef[],
): void {
  for (const item of delivered(steps)) {
    if (dishKeys(item).some((key) => state.work?.[key]) || !dishLeft(sim.world, item)) continue;
    const cooked = recipesOf(sim.content, item)
      .map((recipe) => recall(sim.world, recipeKey(recipe)))
      .filter((fact) => fact !== null && typeof fact.v === 'number' && fact.v > 0)
      .sort((a, b) => (b?.day ?? 0) - (a?.day ?? 0))[0];
    if (cooked === undefined || cooked === null) continue;
    const { by } = cooked;
    state.work = {
      ...state.work,
      ...(by === 'duo' ? { [duoCooksKey(item)]: [0, 1] } : { [cooksKey(item)]: [by] }),
    };
    sim.touch('progress');
  }
}

/** Reste-t-il un de ces plats quelque part: poches, coffres, sol ? */
function dishLeft(world: WorldState, item: string): boolean {
  return (
    world.players.some((p) => countItem(p, item) > 0) ||
    countStored(world, item) > 0 ||
    Object.values(world.places).some((place) => place.ground.some((g) => g.stack.item === item))
  );
}

/** Le dernier plat est mangé, vendu ou remis: ses cuisiniers n'ont plus rien à remettre. */
export function forgetEatenDishes(sim: SimContext): void {
  for (const { state, step } of openSteps(sim)) {
    if (state.work === undefined) continue;
    for (const item of delivered([step])) {
      const keys = dishKeys(item).filter((key) => state.work?.[key]);
      if (keys.length === 0 || dishLeft(sim.world, item)) continue;
      dropWork(state, (key) => keys.includes(key));
      sim.touch('progress');
    }
  }
}

/** Récoltes, cases du potager et plats de ce pas. Chaque coup d'outil compte. */
export function noteWork(sim: SimContext): void {
  for (const e of sim.events ?? []) {
    if (e.type === 'plot_changed') noteHand(sim, e.player, awaitsWorkOn(e.target), true);
    // Un arrosage ne compte que s'il a mouillé une case (`plot_changed`).
    if (e.type === 'work_hit' && e.action !== 'water')
      noteHand(sim, e.player, awaitsWorkOn(e.target), e.done);
    if (e.type === 'dish_cooked') noteDish(sim, e.player, e.item, e.shared);
    // Mangé ou vendu, son dernier plat ne sera pas remis: celui qu'il portera vient de l'autre.
    if (e.type === 'ate' || e.type === 'shop_sold')
      for (const state of awaiting(sim, e.item)) leaveCooks(sim, state, e.item, e.player);
  }
}

function dropWork(state: QuestState, gone: (key: string) => boolean): void {
  const rest = Object.entries(state.work ?? {}).filter(([key]) => !gone(key));
  if (rest.length === 0) delete state.work;
  else state.work = Object.fromEntries(rest);
}

/**
 * L'étape est franchie: ceux qui y ont travaillé n'ont plus à être retenus. `open`: ce qui reste
 * ouvert dans la suite; `giver`: qui a remis, `null` si personne en particulier.
 */
export function forgetWork(
  sim: SimContext,
  state: QuestState,
  passed: QuestStepDef,
  open: readonly QuestStepDef[],
  giver: PlayerIndex | null,
): void {
  const step = passed.id;
  const awaited = delivered(open);
  const kept = new Set([...awaited].flatMap(dishKeys));
  const steps = new Set(open.map((s) => s.id));
  dropWork(state, (key) => key === step || (!steps.has(key) && !kept.has(key)));
  for (const item of delivered([passed])) takeDish(sim, item, giver);
}

/**
 * L'autre a-t-il part au plat que `giver` apporte ? Oui s'ils l'ont fait à deux, ou s'il l'a cuisiné
 * et que `giver` n'en a pas fait lui-même. Si les deux en ont cuisiné, `giver` donne d'abord le sien;
 * ses derniers comptent celui de l'autre quand l'autre n'en a plus sur lui: il le lui a donné.
 */
function cookedByOther(
  sim: SimContext,
  state: QuestState,
  step: QuestStepDef,
  giver: PlayerIndex,
): boolean {
  const other: PlayerIndex = giver === 0 ? 1 : 0;
  return flat(step.done).some((c) => {
    if (c.type !== 'deliver') return false;
    const { item } = c;
    if (state.work?.[duoCooksKey(item)] !== undefined) return true;
    const cooks = state.work?.[cooksKey(item)] ?? [];
    // Celui qu'il vient de cuisiner passe avant le plat d'une partie d'avant.
    if (state.work?.[oldDishKey(item)] !== undefined && !cooks.includes(giver)) return true;
    if (!cooks.includes(other)) return false;
    if (!cooks.includes(giver)) return true;
    const last = countItem(sim.world.players[giver], item) <= c.count;
    return last && countItem(sim.world.players[other], item) === 0;
  });
}

/**
 * L'auteur du dernier geste qui a rempli l'étape (`null`: elle est commune, sans auteur), et si les
 * gestes viennent des deux joueurs. `giver`: qui apporte ce qui restait à remettre, le dernier.
 */
export function authorsOf(
  sim: SimContext,
  state: QuestState,
  step: QuestStepDef,
  giver: PlayerIndex | null = null,
): { readonly by: PlayerIndex | null; readonly shared: boolean } {
  let hands: readonly PlayerIndex[] = state.work?.[step.id] ?? [];
  // Un fait écrit par un joueur en son nom (brique, collection) dit lui-même de qui il vient.
  if (hands.length === 0)
    hands = flat(step.done).flatMap((c) => {
      if ((c.type !== 'remembered' && c.type !== 'fact_at_least') || c.of !== undefined) return [];
      const by = recall(sim.world, c.key)?.by;
      return by === 0 || by === 1 ? [by] : [];
    });
  const players = new Set(giver === null ? hands : [...hands, giver]);
  const shared = players.size === 2 || (giver !== null && cookedByOther(sim, state, step, giver));
  return { by: giver ?? hands.at(-1) ?? null, shared };
}

/** Les recettes qui donnent cet objet, quelle que soit la qualité du plat. */
function recipesOf(content: Pick<Content, 'recipes'>, item: string): string[] {
  return Object.values(content.recipes).flatMap((r) =>
    [r.output, r.quality?.good, r.quality?.perfect].some((made) => made?.item === item)
      ? [r.id]
      : [],
  );
}

/** Cet objet sort-il d'une recette ? */
export function isDish(content: Pick<Content, 'recipes'>, item: string): boolean {
  return recipesOf(content, item).length > 0;
}

/** Ce que cette condition attend a-t-il commencé dans cette partie ? */
function begun(world: WorldState, content: Content, place: string, c: StepCondition): boolean {
  const state = world.places[place];
  if (c.type === 'harvested' || c.type === 'sown')
    return c.objects.some((id) => {
      const object = state?.objects[id];
      const harvest = object?.harvest;
      return (
        (harvest !== undefined && (harvest.back !== null || harvest.work > 0)) ||
        object?.field?.cells.some((cell) => cell !== null) === true
      );
    });
  if ((c.type !== 'remembered' && c.type !== 'fact_at_least') || c.of !== undefined) return false;
  if (recall(world, c.key) !== null) return true;
  return Object.values(content.places[place]?.housings ?? {}).some((def) =>
    def.rooms.some((room) => {
      if (housingFactKey(place, def.id, room.id) !== c.key) return false;
      const progress = state?.housing?.[def.id]?.rooms[room.id];
      return (
        progress !== undefined &&
        (progress.work > 0 || progress.paid > 0 || Object.keys(progress.delivered).length > 0)
      );
    }),
  );
}

/**
 * Une partie de la version 2 ne dit pas qui a fait la part déjà faite: elle est aux deux, jamais à un
 * seul à tort. Un plat attendu et déjà cuisiné compte de même, tant qu'il en reste un. Seules les étapes ouvertes et entamées sont touchées; les autres suites restent telles
 * quelles, sans `work`.
 */
export function creditOldWork(world: WorldState, content: Content): void {
  for (const [place, { quests }] of Object.entries(content.places))
    for (const line of Object.values(quests)) {
      const state = world.progress.quests[line.id];
      if (state === undefined || state.done) continue;
      const open = activeSteps(line, state.passed ?? []);
      const old = open.filter((s) => flat(s.done).some((c) => begun(world, content, place, c)));
      const dishes = [...delivered(open)].filter((i) => isDish(content, i) && dishLeft(world, i));
      const keys = [...old.map((s) => s.id), ...dishes.map(oldDishKey)];
      if (keys.length > 0) state.work = Object.fromEntries(keys.map((key) => [key, [0, 1]]));
    }
}
