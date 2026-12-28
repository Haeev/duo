/**
 * Qui a rempli la condition commune d'une étape: un fait du duo écrit par une conversation, une
 * récolte, un semis. L'état ne le dit pas (`by: "duo"`), et l'étape passe au plus quelques pas après
 * le geste: ce carnet vit donc à côté du monde et ne se sauvegarde pas.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { SimContext } from '../noyau/systemes';
import { playerFactKey, recall } from '../regles/memoire';

interface Deed {
  readonly player: PlayerIndex;
  readonly tick: number;
}

const deeds = new WeakMap<object, Map<string, Deed>>();

function note(sim: SimContext, id: string, player: PlayerIndex): void {
  const known = deeds.get(sim.world) ?? new Map<string, Deed>();
  deeds.set(sim.world, known);
  known.set(id, { player, tick: sim.world.tick });
}

/** Les faits qu'écrit une conversation reviennent au joueur qui parle. */
export function noteSpoken(sim: SimContext, player: PlayerIndex, effects: readonly Effect[]): void {
  for (const e of effects)
    if (e.type === 'remember' || e.type === 'bump')
      note(sim, `fait:${e.of === 'actor' ? playerFactKey(e.key, player) : e.key}`, player);
}

/** Récoltes et cases du potager de ce pas: au joueur dont l'outil a porté. */
export function noteWork(sim: SimContext): void {
  for (const e of sim.events ?? [])
    if (e.type === 'plot_changed' || (e.type === 'work_hit' && e.done))
      note(sim, `objet:${e.target}`, e.player);
}

function deedsOf(sim: SimContext, c: StepCondition): (Deed | undefined)[] {
  const known = deeds.get(sim.world);
  if (c.type === 'all' || c.type === 'any')
    return c.conditions.flatMap((inner) => deedsOf(sim, inner));
  if (c.type === 'harvested' || c.type === 'sown')
    return c.objects.map((id) => known?.get(`objet:${id}`));
  if ((c.type !== 'remembered' && c.type !== 'fact_at_least') || c.of !== undefined) return [];
  const spoken = known?.get(`fait:${c.key}`);
  const fact = recall(sim.world, c.key);
  if (spoken !== undefined || fact === null || fact.by === 'duo') return [spoken];
  return [{ player: fact.by, tick: 0 }];
}

/** L'auteur du dernier geste qui a rempli l'étape, `null`: elle est commune, sans auteur. */
export function authorOf(sim: SimContext, step: QuestStepDef): PlayerIndex | null {
  let last: Deed | null = null;
  for (const deed of step.done.flatMap((c) => deedsOf(sim, c)))
    if (deed !== undefined && (last === null || deed.tick >= last.tick)) last = deed;
  return last?.player ?? null;
}
