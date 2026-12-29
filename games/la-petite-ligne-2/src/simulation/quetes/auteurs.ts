/**
 * Qui a rempli la condition commune d'une étape: un fait du duo écrit par une conversation, une
 * récolte, un semis. Un fait garde son auteur dans la mémoire (`who`), donc dans la sauvegarde; les
 * gestes du potager et des récoltes vivent à côté du monde et s'oublient à la reprise.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { Effect } from '../../donnees/schemas/regles';
import type { SimContext } from '../noyau/systemes';
import { playerFactKey, recall } from '../regles/memoire';

interface Deed {
  /** Le dernier à y avoir touché. */
  readonly player: PlayerIndex;
  readonly tick: number;
  /** Tous ceux qui y ont touché depuis que l'étape le demande. */
  readonly players: ReadonlySet<PlayerIndex>;
}

const deeds = new WeakMap<object, Map<string, Deed>>();

function note(sim: SimContext, id: string, player: PlayerIndex): void {
  const known = deeds.get(sim.world) ?? new Map<string, Deed>();
  deeds.set(sim.world, known);
  const players = new Set([...(known.get(id)?.players ?? []), player]);
  known.set(id, { player, tick: sim.world.tick, players });
}

/** Les faits qu'écrit une conversation reviennent au joueur qui parle. */
export function noteSpoken(sim: SimContext, player: PlayerIndex, effects: readonly Effect[]): void {
  for (const e of effects) {
    if (e.type !== 'remember' && e.type !== 'bump') continue;
    const key = e.of === 'actor' ? playerFactKey(e.key, player) : e.key;
    note(sim, `fait:${key}`, player);
    const fact = sim.world.progress.memory[key];
    if (fact?.by !== 'duo' || fact.who === player) continue;
    fact.who = player;
    sim.touch('progress');
  }
}

/** Récoltes et cases du potager de ce pas: au joueur dont l'outil a porté. */
export function noteWork(sim: SimContext): void {
  for (const e of sim.events ?? [])
    if (e.type === 'plot_changed' || (e.type === 'work_hit' && e.done))
      note(sim, `objet:${e.target}`, e.player);
}

/** L'étape s'ouvre: le travail d'avant ne compte plus pour dire qu'on l'a faite à deux. */
export function forgetHelpers(sim: SimContext, step: QuestStepDef): void {
  const known = deeds.get(sim.world);
  if (known === undefined) return;
  for (const c of step.done) {
    if (c.type !== 'harvested' && c.type !== 'sown') continue;
    for (const id of c.objects) {
      const deed = known.get(`objet:${id}`);
      if (deed !== undefined)
        known.set(`objet:${id}`, { ...deed, players: new Set([deed.player]) });
    }
  }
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
  const who = fact === null ? undefined : fact.by === 'duo' ? fact.who : fact.by;
  if (who === undefined) return [spoken];
  return [{ player: who, tick: spoken?.tick ?? 0, players: new Set([who]) }];
}

/**
 * L'auteur du dernier geste qui a rempli l'étape (`null`: elle est commune, sans auteur), et si les
 * gestes connus viennent des deux joueurs.
 */
export function authorsOf(
  sim: SimContext,
  step: QuestStepDef,
): { readonly by: PlayerIndex | null; readonly shared: boolean } {
  let last: Deed | null = null;
  const players = new Set<PlayerIndex>();
  for (const deed of step.done.flatMap((c) => deedsOf(sim, c))) {
    if (deed === undefined) continue;
    for (const p of deed.players) players.add(p);
    if (last === null || deed.tick >= last.tick) last = deed;
  }
  return { by: last?.player ?? null, shared: players.size === 2 };
}
