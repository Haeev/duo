/**
 * Moteur des suites de quêtes (cahier 4.10, technique 3.3). Une suite s'ouvre par ses `requires`
 * ou par l'effet `open_quest`; ses actes se jouent l'un après l'autre; dans un acte, une étape
 * s'ouvre quand ses étapes `after` sont franchies (par défaut: la précédente). La progression est
 * commune: une étape franchie par l'un l'est pour les deux. L'état tient dans `progress.quests`.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestLineDef, QuestStepDef } from '../../donnees/schemas/quete';
import type { ReadonlyWorld } from '../../etat/monde';
import type { ProgressState } from '../../etat/progression';
import type { SimContext } from '../noyau/systemes';
import type { Effect } from '../../donnees/schemas/regles';
import type { PlayerState } from '../../etat/joueur';
import { answerDelivery } from '../dialogues/conversation';
import { exchangeRefusal, type ExchangeRefusal } from '../dialogues/echanges';
import { givesAfterTalk, isDirty } from '../dialogues/proprete';
import { countAccepted, removeAccepted } from '../regles/belle-qualite';
import type { RuleContext } from '../regles/conditions';
import { forget, recall, remember } from '../regles/memoire';
import { STORY } from './reglages';
import { evaluateStepAll, playersTogether } from './conditions';
import { authorsOf, forgetWork, noteReadyDishes } from './auteurs';
import { applyStepEffects, type StoryHooks } from './effets';
import { deliveryKey, storyOf } from './faits';

type Chapter = QuestLineDef['chapters'][number];
type QuestState = ProgressState['quests'][string];

/** La suite et son lieu, cherchée dans tous les lieux (les identifiants de suite sont uniques). */
export function findQuest(
  content: Content,
  quest: string,
): { readonly place: string; readonly line: QuestLineDef } | null {
  for (const [place, data] of Object.entries(content.places)) {
    const line = data.quests[quest];
    if (line !== undefined) return { place, line };
  }
  return null;
}

/** Étapes à franchir avant `index` dans l'acte. */
export function prerequisites(chapter: Chapter, index: number): readonly string[] {
  const step = chapter.steps[index];
  if (step === undefined) return [];
  if (step.after !== undefined) return step.after;
  const previous = chapter.steps[index - 1];
  return previous === undefined ? [] : [previous.id];
}

/** L'acte en cours: le premier qui a une étape non franchie; `null`: suite finie. */
export function currentChapter(line: QuestLineDef, passed: readonly string[]): Chapter | null {
  return line.chapters.find((c) => c.steps.some((s) => !passed.includes(s.id))) ?? null;
}

/** Étapes ouvertes et non franchies d'une suite ouverte. */
export function activeSteps(line: QuestLineDef, passed: readonly string[]): QuestStepDef[] {
  const chapter = currentChapter(line, passed);
  if (chapter === null) return [];
  return chapter.steps.filter(
    (step, i) =>
      !passed.includes(step.id) && prerequisites(chapter, i).every((id) => passed.includes(id)),
  );
}

function passedOf(world: ReadonlyWorld, quest: string): readonly string[] {
  return world.progress.quests[quest]?.passed ?? [];
}

/** Recale `chapter` et `step` (la ligne affichée) sur l'avancement. */
function syncHeadline(sim: SimContext, line: QuestLineDef): void {
  const state = sim.world.progress.quests[line.id];
  if (state === undefined) return;
  const passed = state.passed ?? [];
  const chapter = currentChapter(line, passed);
  const first = activeSteps(line, passed)[0];
  if (chapter !== null && first !== undefined) {
    state.chapter = chapter.id;
    state.step = first.id;
  }
}

function startSteps(
  sim: SimContext,
  state: QuestState,
  steps: readonly QuestStepDef[],
  actor: PlayerIndex,
  hooks: StoryHooks,
): void {
  noteReadyDishes(sim, state, steps);
  for (const step of steps) applyStepEffects(sim, actor, step.onStart, hooks);
}

/**
 * Ouvre une suite (sans effet si elle l'est déjà). Le joueur qui ne suit rien la suit d'office,
 * comme celui qui suit encore une suite d'un autre lieu: elle ne le guide plus là où il est.
 */
export function openQuest(
  sim: SimContext,
  quest: string,
  hooks: StoryHooks,
  actor: PlayerIndex = 0,
): boolean {
  if (quest in sim.world.progress.quests) return false;
  const found = findQuest(sim.content, quest);
  const first = found?.line.chapters[0];
  const firstStep = first?.steps[0];
  if (found === null || first === undefined || firstStep === undefined) return false;
  const opened: QuestState = {
    chapter: first.id,
    step: firstStep.id,
    done: false,
    passed: [],
  };
  sim.world.progress.quests[quest] = opened;
  syncHeadline(sim, found.line);
  sim.touch('progress');
  const story = storyOf(sim.world);
  for (const p of [0, 1] as const) {
    const tracked = story.tracked[p];
    if (tracked === null || findQuest(sim.content, tracked)?.place !== sim.world.common.place)
      story.tracked[p] = quest;
  }
  sim.touch('common');
  sim.emit({ type: 'quest_opened', quest });
  startSteps(sim, opened, activeSteps(found.line, []), actor, hooks);
  return true;
}

/** Retire des poches les objets des conditions `deliver` de l'étape; `true` si l'un l'a été. */
function takeDelivered(
  content: Content,
  players: readonly [PlayerState, PlayerState],
  step: QuestStepDef,
  actor: PlayerIndex,
): boolean {
  let changed = false;
  for (const c of step.done) {
    if (c.type !== 'deliver') continue;
    const order: PlayerIndex[] = actor === 0 ? [0, 1] : [1, 0];
    for (const p of order) {
      const player = players[p];
      if (player.talk?.villager !== c.villager) continue;
      if (removeAccepted(content, player, c.item, c.count)) {
        changed = true;
        break;
      }
    }
  }
  return changed;
}

/** Remet à l'habitant les objets des conditions `deliver` de l'étape. */
function handOver(sim: SimContext, step: QuestStepDef, actor: PlayerIndex): void {
  if (takeDelivered(sim.content, sim.world.players, step, actor)) sim.touch('players');
}

/**
 * Le don de l'étape (`give_item` de `onDone`) tiendrait-il dans les poches, une fois les objets
 * remis à l'habitant ? Rejoué sur une copie des deux joueurs; `null`: il passe (ou rien à donner).
 */
export function stepGiftRefusal(
  look: { readonly world: ReadonlyWorld; readonly content: Content },
  step: QuestStepDef,
  actor: PlayerIndex,
): ExchangeRefusal | null {
  const gifts: Effect[] = [];
  for (const e of step.onDone) if (e.type === 'give_item') gifts.push(e);
  if (gifts.length === 0) return null;
  const players: [PlayerState, PlayerState] = [
    structuredClone(look.world.players[0]) as PlayerState,
    structuredClone(look.world.players[1]) as PlayerState,
  ];
  takeDelivered(look.content, players, step, actor);
  return exchangeRefusal(
    { world: { ...look.world, players }, content: look.content },
    actor,
    gifts,
  );
}

/**
 * À qui vont les effets d'une étape franchie sans auteur (remise à deux): à qui a sur soi ce qu'elle
 * reprend (`take_item`), et qui reçoit donc ce qu'elle rend. Un don sans `to` après une scène ou un
 * geste commun: à qui a la place; si les deux l'ont, chacun son jour, jamais toujours au même.
 */
export function stepActor(
  look: { readonly world: ReadonlyWorld; readonly content: Content },
  step: QuestStepDef,
  by: PlayerIndex | null,
): PlayerIndex {
  if (by !== null) return by;
  const taken = step.onDone.filter((e) => e.type === 'take_item');
  if (taken.length === 0) {
    // Les dons partagés comptent aussi: ils prennent de la place avant ou après celui-ci.
    const gifts = step.onDone.filter((e) => e.type === 'give_item');
    if (gifts.every((e) => e.to === 'duo') || step.done.some((c) => c.type === 'deliver')) return 0;
    const turn: PlayerIndex = look.world.common.day % 2 === 0 ? 1 : 0;
    const hasRoom = exchangeRefusal(look, turn, gifts) === null;
    return hasRoom ? turn : turn === 0 ? 1 : 0;
  }
  const holds = (p: PlayerIndex): boolean =>
    taken.every((e) => countAccepted(look.content, look.world.players[p], e.item) >= e.count);
  return !holds(0) && holds(1) ? 1 : 0;
}

/** Range une suite, finie ou passée d'heure (`until`): plus rien ne l'attend, personne ne la suit. */
function finish(sim: SimContext, quest: string, state: QuestState): void {
  state.done = true;
  const story = storyOf(sim.world);
  for (const p of [0, 1] as const) if (story.tracked[p] === quest) story.tracked[p] = null;
  sim.touch('progress');
  sim.touch('common');
}

/** Franchit une étape ouverte, pour les deux joueurs. */
export function passStep(
  sim: SimContext,
  line: QuestLineDef,
  step: QuestStepDef,
  by: PlayerIndex | null,
  hooks: StoryHooks,
  shared = false,
): void {
  const actor = stepActor(sim, step, by);
  const state = sim.world.progress.quests[line.id];
  if (state === undefined || state.done) return;
  const before = activeSteps(line, state.passed ?? []).map((s) => s.id);
  if (!before.includes(step.id)) return;
  const givers = giversOf(sim, step);
  handOver(sim, step, actor);
  answerGivers(sim, step, givers);
  state.passed = [...(state.passed ?? []), step.id];
  forgetWork(sim, state, step, activeSteps(line, state.passed), by);
  sim.touch('progress');
  sim.emit({
    type: 'quest_step_done',
    quest: line.id,
    step: step.id,
    by,
    ...(shared ? { shared: true } : {}),
  });
  // Qui a remis: le carnet le lit, même quand l'autre avait ouvert la demande.
  const giver = givers.length === 2 && by === null ? 'duo' : by;
  if (giver !== null && step.done.some((c) => c.type === 'deliver'))
    remember(sim, deliveryKey(line.id, step.id), true, giver);
  applyStepEffects(sim, actor, step.onDone, hooks);
  const after = activeSteps(line, state.passed);
  if (after.length === 0) {
    finish(sim, line.id, state);
    sim.emit({ type: 'quest_done', quest: line.id });
    return;
  }
  syncHeadline(sim, line);
  startSteps(
    sim,
    state,
    after.filter((s) => !before.includes(s.id)),
    actor,
    hooks,
  );
}

/** La remise prise, chacun de ceux qui l'ont faite lit la réponse de l'habitant. */
function answerGivers(sim: SimContext, step: QuestStepDef, givers: readonly PlayerIndex[]): void {
  const taken = new Map<string, Set<string>>();
  for (const c of step.done)
    if (c.type === 'deliver')
      taken.set(c.villager, (taken.get(c.villager) ?? new Set<string>()).add(c.item));
  for (const [villager, items] of taken)
    for (const player of givers) answerDelivery(sim, player, villager, items);
}

/** Les joueurs qui tiennent, devant l'habitant, au moins un des objets que l'étape attend. */
function giversOf(sim: SimContext, step: QuestStepDef): PlayerIndex[] {
  const { world, content } = sim;
  return ([0, 1] as const).filter((actor) =>
    step.done.some((c) => c.type === 'deliver' && evaluateStepAll({ world, content, actor }, [c])),
  );
}

/** Qui a franchi l'étape (`by`, `null`: personne en particulier); `null`: pas encore faite. */
function stepDoer(
  sim: SimContext,
  state: ProgressState['quests'][string],
  step: QuestStepDef,
): { readonly by: PlayerIndex | null; readonly shared?: boolean } | null {
  if (step.together && !playersTogether(sim.world)) return null;
  const done = (actor: PlayerIndex | null): boolean =>
    evaluateStepAll({ world: sim.world, content: sim.content, actor }, step.done);
  const [first, second] = [done(0), done(1)];
  // Vraie pour un seul: c'est lui. Pour les deux: une condition commune, à l'auteur du geste.
  if (first !== second) return authorsOf(sim, state, step, first ? 0 : 1);
  // Ni l'un ni l'autre seul: conditions partagées (l'un apporte, l'autre est au rendez-vous).
  if (!first && !done(null)) return null;
  // Une remise est à qui parle à l'habitant, l'objet en poche; à deux ensemble, à personne seul.
  const givers = giversOf(sim, step);
  if (givers.length === 2) return { by: null };
  return authorsOf(sim, state, step, givers[0] ?? null);
}

/**
 * Une étape ouverte a toujours écrit les faits de son ouverture (`remember` de `onStart`): une
 * sauvegarde d'avant un remaniement de l'ordre des étapes peut en avoir une ouverte sans qu'elle ait
 * jamais commencé, et les dialogues qui lisent ce fait resteraient muets.
 */
function healOpening(sim: SimContext, step: QuestStepDef, hooks: StoryHooks): void {
  const missing = step.onStart.filter(
    (e) => e.type === 'remember' && e.of === undefined && recall(sim.world, e.key) === null,
  );
  if (missing.length > 0) applyStepEffects(sim, 0, missing, hooks);
}

/** Ouvre ce qui doit l'être et franchit ce qui est fait, dans le lieu où l'on joue. */
export function checkQuests(sim: SimContext, hooks: StoryHooks): void {
  const place = sim.content.places[sim.world.common.place];
  if (place === undefined) return;
  const either: RuleContext = { world: sim.world, content: sim.content, actor: null };
  for (const line of Object.values(place.quests)) {
    const over = line.until !== undefined && evaluateStepAll(either, line.until);
    if (!(line.id in sim.world.progress.quests)) {
      if (!over && evaluateStepAll(either, line.requires)) openQuest(sim, line.id, hooks);
      continue;
    }
    const state = sim.world.progress.quests[line.id];
    if (state === undefined || state.done) continue;
    if (over) {
      // L'habitant ne propose plus rien: ses répliques lisent les faits d'ouverture (« ouvert »).
      for (const step of activeSteps(line, passedOf(sim.world, line.id)))
        for (const e of step.onStart)
          if (e.type === 'remember' && e.of === undefined) forget(sim, e.key);
      finish(sim, line.id, state);
      continue;
    }
    for (const step of activeSteps(line, passedOf(sim.world, line.id))) {
      healOpening(sim, step, hooks);
      const doer = stepDoer(sim, state, step);
      if (doer === null) continue;
      const actor = stepActor(sim, step, doer.by);
      // Sale, on a écouté, mais on ne reçoit rien: l'habitant le dit à la fin (`heldByDirt`).
      if (givesAfterTalk(step) && isDirty(sim.world, actor)) continue;
      // Un don d'étape ne tombe jamais au sol: l'étape attend qu'il y ait de la place.
      const refused = stepGiftRefusal(sim, step, actor);
      if (refused === null) passStep(sim, line, step, doer.by, hooks, doer.shared === true);
      else if (sim.world.tick % STORY.giftReminderTicks < STORY.checkEveryTicks) {
        const target = sim.world.players[actor].talk?.villager ?? null;
        sim.emit({ type: 'refused', player: actor, reason: refused, target });
      }
    }
  }
}

/** Intention « suivre cette suite » (`null`: ne plus rien suivre). */
export function trackQuest(sim: SimContext, player: PlayerIndex, quest: string | null): void {
  if (quest !== null) {
    const state = sim.world.progress.quests[quest];
    if (state === undefined || state.done) return;
  }
  const story = storyOf(sim.world);
  if (story.tracked[player] === quest) return;
  story.tracked[player] = quest;
  sim.touch('common');
}
