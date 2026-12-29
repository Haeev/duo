/**
 * Qui a rempli la condition commune d'une étape: un fait du duo écrit par une conversation ou un
 * chantier, une récolte, un semis. Tout tient dans la sauvegarde: un fait garde son auteur (`who`),
 * une étape ouverte garde ceux qui y ont mis la main (`work`).
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { ProgressState } from '../../etat/progression';
import type { SimContext } from '../noyau/systemes';
import { playerFactKey, recall, signFact } from '../regles/memoire';

type QuestState = ProgressState['quests'][string];

export interface OpenStep {
  readonly state: QuestState;
  readonly step: QuestStepDef;
}

/** Le pas où un fait a été dit: départage deux faits du même jour (perdu à la reprise). */
const spokenAt = new WeakMap<object, Map<string, number>>();

/** Les faits qu'écrit une conversation reviennent au joueur qui parle. */
export function noteSpoken(sim: SimContext, player: PlayerIndex, effects: readonly Effect[]): void {
  const ticks = spokenAt.get(sim.world) ?? new Map<string, number>();
  spokenAt.set(sim.world, ticks);
  for (const e of effects) {
    if (e.type !== 'remember' && e.type !== 'bump') continue;
    const key = e.of === 'actor' ? playerFactKey(e.key, player) : e.key;
    ticks.set(key, sim.world.tick);
    // Un compteur monté par l'un puis par l'autre est aux deux.
    const known = recall(sim.world, key)?.who;
    const both = e.type === 'bump' && known !== undefined && known !== player;
    signFact(sim, key, both ? 'duo' : player);
  }
}

/** Les conditions d'une étape, celles des groupes (`all`, `any`) comprises. */
function flat(conditions: readonly StepCondition[]): StepCondition[] {
  return conditions.flatMap((c) =>
    c.type === 'all' || c.type === 'any' ? flat(c.conditions) : [c],
  );
}

function asksWorkOn(step: QuestStepDef, id: string): boolean {
  return flat(step.done).some(
    (c) => (c.type === 'harvested' || c.type === 'sown') && c.objects.includes(id),
  );
}

/**
 * Récoltes et cases du potager de ce pas, pour les étapes ouvertes qui les demandent. Chaque coup
 * d'outil compte; seul l'ouvrage fini désigne le dernier à avoir agi. Le travail d'avant
 * l'ouverture d'une étape ne lui est jamais compté.
 */
export function noteWork(sim: SimContext, openSteps: () => readonly OpenStep[]): void {
  const strokes = (sim.events ?? []).flatMap((e) =>
    // Un arrosage ne compte que s'il a mouillé une case (`plot_changed`).
    (e.type === 'work_hit' && e.action !== 'water') || e.type === 'plot_changed' ? [e] : [],
  );
  if (strokes.length === 0) return;
  const steps = openSteps();
  for (const e of strokes)
    for (const { state, step } of steps) {
      if (!asksWorkOn(step, e.target)) continue;
      const hands = state.work?.[step.id] ?? [];
      const others = hands.filter((p) => p !== e.player);
      const done = e.type === 'plot_changed' || e.done;
      const next = done
        ? [...others, e.player]
        : hands.includes(e.player)
          ? hands
          : [e.player, ...hands];
      if (next.length === hands.length && next.every((p, i) => p === hands[i])) continue;
      state.work = { ...state.work, [step.id]: next };
      sim.touch('progress');
    }
}

/** L'étape est franchie: ceux qui y ont travaillé n'ont plus à être retenus. */
export function forgetWork(state: QuestState, step: string): void {
  const rest = Object.entries(state.work ?? {}).filter(([id]) => id !== step);
  if (rest.length === 0) delete state.work;
  else state.work = Object.fromEntries(rest);
}

interface Deed {
  readonly who: PlayerIndex | 'duo';
  readonly day: number;
  readonly tick: number;
}

/** Les faits du duo que l'étape attend, écrits depuis son ouverture, chacun avec son auteur. */
function factDeeds(sim: SimContext, step: QuestStepDef): Deed[] {
  const opened = step.onStart.flatMap((e) =>
    e.type === 'remember' && e.of === undefined ? [recall(sim.world, e.key)?.day ?? 1] : [],
  );
  const since = Math.min(...opened, sim.world.common.day);
  // Le même jour, l'ordre d'écriture de la mémoire dit ce qui était là avant l'ouverture.
  const written = Object.keys(sim.world.progress.memory);
  const start = Math.min(
    ...step.onStart.flatMap((e) =>
      e.type === 'remember' && e.of === undefined ? [written.indexOf(e.key)] : [],
    ),
  );
  const before = (key: string, day: number): boolean =>
    opened.length > 0 && (day < since || (day === since && written.indexOf(key) < start));
  return flat(step.done).flatMap((c) => {
    if ((c.type !== 'remembered' && c.type !== 'fact_at_least') || c.of !== undefined) return [];
    const fact = recall(sim.world, c.key);
    const who = fact?.by === 'duo' ? fact.who : fact?.by;
    if (fact === null || who === undefined || before(c.key, fact.day)) return [];
    return [{ who, day: fact.day, tick: spokenAt.get(sim.world)?.get(c.key) ?? 0 }];
  });
}

/**
 * L'auteur du dernier geste qui a rempli l'étape (`null`: elle est commune, sans auteur), et si les
 * gestes connus viennent des deux joueurs. `giver`: qui apporte ce qui restait à remettre, le dernier.
 */
export function authorsOf(
  sim: SimContext,
  state: QuestState,
  step: QuestStepDef,
  giver: PlayerIndex | null = null,
): { readonly by: PlayerIndex | null; readonly shared: boolean } {
  const facts = factDeeds(sim, step).sort((a, b) => a.day - b.day || a.tick - b.tick);
  const hands = state.work?.[step.id] ?? [];
  const said = facts.at(-1)?.who ?? null;
  const last = giver ?? hands.at(-1) ?? (said === 'duo' ? null : said);
  const each = facts.flatMap((f): PlayerIndex[] => (f.who === 'duo' ? [0, 1] : [f.who]));
  const players = new Set([...each, ...hands]);
  if (giver !== null) players.add(giver);
  return { by: last, shared: players.size === 2 };
}
