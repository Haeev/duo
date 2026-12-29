/**
 * Qui a fait une étape. Une seule règle: un geste ne s'inscrit que sur une étape OUVERTE qui
 * l'attend (`quests.<suite>.work.<étape>`): fait dit, semis, récolte, matériaux, argent ou marteau
 * d'un chantier. Ce qui est fait avant l'ouverture ne compte pas, et l'étape franchie n'en garde
 * rien. Un plat, lui, ne dit pas quelle remise il servira: ses cuisiniers se retiennent à part
 * (`plat-<objet>`, `duo-<objet>` s'il s'est fait à deux) et ne comptent qu'à la remise. Tout tient
 * dans la sauvegarde.
 */
import * as v from 'valibot';
import type { Content } from '../../donnees/charger';
import { IdSchema, type PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { WorldState } from '../../etat/monde';
import type { ProgressState } from '../../etat/progression';
import { housingFactKey } from '../logement/faits';
import type { SimContext } from '../noyau/systemes';
import { countStored } from '../regles/conditions';
import { playerFactKey, recall, signFact } from '../regles/memoire';
import { countItem } from '../sac/inventaire';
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
const cooksKey = (item: string): string => `plat-${item}`;
const duoCooksKey = (item: string): string => `duo-${item}`;
/** Plat déjà cuisiné dans une partie d'avant: à deux, noté à l'envers pour ne valoir qu'une remise. */
const OLD_DISH: PlayerIndex[] = [1, 0];

/** Le nom de ce plat laisse-t-il la place de son préfixe ? Une clé trop longue casserait la partie. */
export function cooksKeyFits(item: string): boolean {
  return v.is(IdSchema, cooksKey(item)) && v.is(IdSchema, duoCooksKey(item));
}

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
    const known = state.work?.[key] ?? [];
    // Un plat refait à deux dans une partie d'avant remplace son crédit.
    const cooks = known[0] === OLD_DISH[0] && known.length === 2 ? [] : known;
    const next: PlayerIndex[] = shared || cooks.some((p) => p !== player) ? [0, 1] : [player];
    if (next.length === cooks.length) continue;
    state.work = { ...state.work, [key]: next };
    sim.touch('progress');
  }
}

/**
 * Un plat vient d'être remis et d'autres étapes l'attendent encore. Si les deux en avaient cuisiné,
 * le porteur a donné le sien: ce qui reste vient de l'autre. Le plat fait à deux est parti s'il y en
 * avait aussi un fait seul; le crédit d'une partie d'avant (`OLD_DISH`) ne vaut qu'une remise.
 */
function takeDish(sim: SimContext, item: string, giver: PlayerIndex | null): void {
  const [own, duo] = [cooksKey(item), duoCooksKey(item)];
  const states = openSteps(sim).flatMap((o) => (delivered([o.step]).has(item) ? [o.state] : []));
  for (const state of new Set(states)) {
    const together = state.work?.[duo];
    const cooks = state.work?.[own] ?? [];
    if (together !== undefined && (cooks.length > 0 || together[0] === OLD_DISH[0]))
      dropWork(state, (key) => key === duo);
    else if (cooks.length === 2 && giver !== null)
      state.work = { ...state.work, [own]: cooks.filter((p) => p !== giver) };
    else continue;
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
      const keys = [cooksKey(item), duoCooksKey(item)].filter((key) => state.work?.[key]);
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
  const kept = new Set([...awaited].flatMap((item) => [cooksKey(item), duoCooksKey(item)]));
  const steps = new Set(open.map((s) => s.id));
  dropWork(state, (key) => key === step || (!steps.has(key) && !kept.has(key)));
  for (const item of delivered([passed])) takeDish(sim, item, giver);
}

/**
 * L'autre a-t-il part au plat que `giver` apporte ? Oui s'ils l'ont fait à deux, s'il l'a cuisiné et
 * que `giver` n'en a pas fait lui-même (chacun porte le sien), ou si chacun en a fait et qu'il en
 * faut plusieurs. Limite: un plat acheté ou reçu passe pour celui que l'autre a cuisiné.
 */
function cookedByOther(state: QuestState, step: QuestStepDef, giver: PlayerIndex): boolean {
  return flat(step.done).some((c) => {
    if (c.type !== 'deliver') return false;
    const { item } = c;
    if (state.work?.[duoCooksKey(item)] !== undefined) return true;
    const cooks = state.work?.[cooksKey(item)] ?? [];
    return cooks.length === 2 ? c.count > 1 : cooks.length > 0 && !cooks.includes(giver);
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
  const shared = players.size === 2 || (giver !== null && cookedByOther(state, step, giver));
  return { by: giver ?? hands.at(-1) ?? null, shared };
}

/** Cet objet sort-il d'une recette, quelle que soit sa qualité ? */
export function isDish(content: Pick<Content, 'recipes'>, item: string): boolean {
  return Object.values(content.recipes).some((r) =>
    [r.output, r.quality?.good, r.quality?.perfect].some((made) => made?.item === item),
  );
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
      const work: [string, PlayerIndex[]][] = [
        ...old.map((s): [string, PlayerIndex[]] => [s.id, [0, 1]]),
        ...dishes.map((item): [string, PlayerIndex[]] => [duoCooksKey(item), OLD_DISH]),
      ];
      if (work.length > 0) state.work = Object.fromEntries(work);
    }
}
