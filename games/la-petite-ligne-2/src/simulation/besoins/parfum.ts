/**
 * Savon parfumé (cahier 4.4): à la fin d'une toilette qui prend le savon (douche, bain: brique
 * `relieve` à `soap`), un savon du sac s'use et le bonus « Soigné » de l'hygiène porte l'amitié à
 * la valeur `soap.bond` de l'objet tant que la jauge reste dans son palier de bonus. Comme le
 * repas spécial (`repas.ts`), l'effet vit dans la mémoire des faits, une clé par joueur:
 * sauvegardé, envoyé à l'invité, lisible par les dialogues.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { PlayerState } from '../../etat/joueur';
import type { ReadonlyWorld } from '../../etat/monde';
import type { SimContext } from '../noyau/systemes';
import { remember } from '../regles/memoire';
import { removeItem } from '../sac/inventaire';

export function scentKey(player: PlayerIndex): string {
  return `besoins.parfum.j${String(player)}`;
}

/** Facteur d'amitié du savon en cours pour ce joueur, ou `null`. */
export function scentOf(world: ReadonlyWorld, player: PlayerIndex): number | null {
  const value = world.progress.memory[scentKey(player)]?.v;
  return typeof value === 'number' ? value : null;
}

/** Le premier savon des poches (barre, puis sac), ou `null`. */
function soapIn(content: Content, player: PlayerState): { item: string; bond: number } | null {
  const zones = player.bag === null ? [player.toolbar] : [player.toolbar, player.bag.slots];
  for (const slots of zones)
    for (const stack of slots) {
      const soap = stack === null ? undefined : content.items[stack.item]?.soap;
      if (stack !== null && soap !== undefined) return { item: stack.item, bond: soap.bond };
    }
  return null;
}

/**
 * Fin d'une toilette savonnée: un savon du sac s'use et parfume. Rien sans savon, ni quand le
 * parfum en cours vaut déjà autant (on ne gâche pas un savon).
 */
export function useSoap(sim: SimContext, player: PlayerIndex): boolean {
  const state = sim.world.players[player];
  const soap = soapIn(sim.content, state);
  if (soap === null) return false;
  const current = scentOf(sim.world, player);
  if (current !== null && current >= soap.bond) return false;
  removeItem(state, soap.item, 1);
  remember(sim, scentKey(player), soap.bond, 'duo');
  sim.touch('players');
  return true;
}

/** Le parfum s'en va quand l'hygiène quitte son palier de bonus: appelé à chaque pas. */
export function expireScents(sim: SimContext): void {
  for (const player of [0, 1] as const) {
    if (scentOf(sim.world, player) === null) continue;
    if (sim.world.players[player].tiers.hygiene === 'bonus') continue;
    remember(sim, scentKey(player), false, 'duo');
  }
}
