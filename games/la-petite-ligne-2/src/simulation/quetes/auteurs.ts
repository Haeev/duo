/**
 * Qui a fait une étape. Une seule règle: un geste ne s'inscrit que sur une étape OUVERTE qui
 * l'attend (`quests.<suite>.work.<étape>`): fait dit, semis, récolte, matériaux, argent ou marteau
 * d'un chantier, plat cuisiné pour une remise. Ce qui est fait avant l'ouverture ne compte pas, et
 * l'étape franchie n'en garde rien. Tout tient dans la sauvegarde.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { WorldState } from '../../etat/monde';
import type { ProgressState } from '../../etat/progression';
import { housingFactKey } from '../logement/faits';
import type { SimContext } from '../noyau/systemes';
import { playerFactKey, recall, signFact } from '../regles/memoire';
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

const awaitsDish =
  (item: string) =>
  (c: StepCondition): boolean =>
    c.type === 'deliver' && c.item === item;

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

/** Récoltes, cases du potager et plats de ce pas. Chaque coup d'outil compte. */
export function noteWork(sim: SimContext): void {
  for (const e of sim.events ?? []) {
    if (e.type === 'plot_changed') noteHand(sim, e.player, awaitsWorkOn(e.target), true);
    // Un arrosage ne compte que s'il a mouillé une case (`plot_changed`).
    if (e.type === 'work_hit' && e.action !== 'water')
      noteHand(sim, e.player, awaitsWorkOn(e.target), e.done);
    if (e.type !== 'dish_cooked') continue;
    if (e.shared) noteHand(sim, e.player === 0 ? 1 : 0, awaitsDish(e.item), true);
    noteHand(sim, e.player, awaitsDish(e.item), true);
  }
}

/** L'étape est franchie: ceux qui y ont travaillé n'ont plus à être retenus. */
export function forgetWork(state: QuestState, step: string): void {
  const rest = Object.entries(state.work ?? {}).filter(([id]) => id !== step);
  if (rest.length === 0) delete state.work;
  else state.work = Object.fromEntries(rest);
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
  return { by: giver ?? hands.at(-1) ?? null, shared: players.size === 2 };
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
 * seul à tort. La migration a laissé `work` vide pour le demander; une partie d'aujourd'hui ne l'est jamais.
 */
export function creditOldWork(world: WorldState, content: Content): void {
  for (const [place, { quests }] of Object.entries(content.places))
    for (const line of Object.values(quests)) {
      const state = world.progress.quests[line.id];
      if (state?.work === undefined || Object.keys(state.work).length > 0) continue;
      const steps = state.done ? [] : activeSteps(line, state.passed ?? []);
      const old = steps.filter((s) => flat(s.done).some((c) => begun(world, content, place, c)));
      state.work = Object.fromEntries(old.map((s) => [s.id, [0, 1]]));
    }
  // Rien d'entamé, ou une suite que le jeu n'a plus: la question posée par la migration s'efface.
  for (const state of Object.values(world.progress.quests))
    if (state.work !== undefined && Object.keys(state.work).length === 0) delete state.work;
}
