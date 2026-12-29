/**
 * Départ des habitants (`leaves`). Avec une rame à quai, il y monte. Sans rame, il s'en va à pied,
 * sous les yeux des joueurs. Il ne s'efface sur place que si personne ne le voit, ou si l'heure a
 * sauté par-dessus son départ (nuit dormie): il était dans le train.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { VillagerDef } from '../../donnees/schemas/habitant';
import type { WorldState } from '../../etat/monde';
import type { Look } from '../briques/types';
import { trainFor } from '../monde/marchepied';
import { gameMinutes } from '../monde/trains-appeles';
import type { SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { recall } from '../regles/memoire';
import { VILLAGERS } from './reglages';

/** Lieu et heure de jeu au dernier pas, et pas du dernier saut. Hors de l'état: chez l'hôte seul. */
const clocks = new WeakMap<WorldState, { place: string; minutes: number; jumpedAt: number }>();

/** À appeler à chaque pas: note un saut d'heure. Une reprise ou un retour dans le lieu en est un. */
export function watchClock(sim: SimContext): void {
  const now = gameMinutes(sim);
  const known = clocks.get(sim.world);
  const { place } = sim.world.common;
  if (known?.place !== place) {
    clocks.set(sim.world, { place, minutes: now, jumpedAt: sim.world.tick });
    return;
  }
  if (Math.abs(now - known.minutes) > VILLAGERS.jumpMinutes) known.jumpedAt = sim.world.tick;
  known.minutes = now;
}

/** L'heure vient-elle de sauter ? Les faits du calendrier suivent un pas ou deux après. */
export function clockJumped(sim: SimContext): boolean {
  const { jumpedAt = Number.NEGATIVE_INFINITY } = clocks.get(sim.world) ?? {};
  return (sim.world.tick - jumpedAt) * sim.dt <= VILLAGERS.jumpSeconds;
}

/** L'histoire veut-elle qu'il parte ? */
export function mustLeave(sim: Look, def: VillagerDef): boolean {
  const leaves = def.life?.leaves ?? null;
  return (
    leaves !== null && evaluateAll({ world: sim.world, content: sim.content, actor: null }, leaves)
  );
}

/** Il s'en va: on ne lui parle plus, on ne lui donne plus rien, sinon il manquerait sa rame. */
export function isLeaving(
  villager: { readonly life?: { readonly presence: string } } | undefined,
): boolean {
  return villager?.life?.presence === 'leaving';
}

/** Fait du duo: les départs déjà faits par cet habitant, celui en cours compris. */
export function departuresKey(villager: string): string {
  return `habitants.${villager}.departs`;
}

/** Le tour de son congé: 0 (absent de l'événement) au premier départ, puis 1, 2... */
export function farewellTurn(sim: SimContext, villager: string): { readonly turn?: number } {
  const count = recall(sim.world, departuresKey(villager))?.v;
  const turn = typeof count === 'number' ? count - 1 : 0;
  return turn > 0 ? { turn } : {};
}

/** Son congé, lu par un joueur sans conversation ouverte avec lui. */
export function sayFarewell(
  sim: SimContext,
  player: PlayerIndex,
  villager: string,
  farewell: 'train' | 'foot',
): void {
  if (sim.world.players[player].talk !== null) return;
  sim.emit({ type: 'talk_ended', player, villager, farewell, ...farewellTurn(sim, villager) });
}

/** On lui parle pendant qu'il s'en va: il redit son congé sans s'arrêter. */
export function answerLeaving(sim: SimContext, player: PlayerIndex, villager: string): void {
  const place = sim.content.places[sim.world.common.place];
  const how = place !== undefined && trainFor(sim, place) === 'here' ? 'train' : 'foot';
  sayFarewell(sim, player, villager, how);
}

/** Quelqu'un doit-il encore monter dans la rame du lieu courant ? Elle l'attend. */
export function someoneBoards(sim: SimContext): boolean {
  const { place } = sim.world.common;
  const villagers = sim.world.places[place]?.villagers;
  return (sim.content.places[place]?.villagers ?? []).some((def) => {
    const presence = villagers?.[def.id]?.life?.presence;
    return presence !== undefined && presence !== 'away' && mustLeave(sim, def);
  });
}
