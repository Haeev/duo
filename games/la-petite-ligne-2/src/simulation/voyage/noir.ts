/**
 * L'image au noir d'un joueur (ouverture d'une partie, départ, arrivée), dite à l'hôte par sa
 * machine (intention `picture`). Tant que l'un des deux est au noir, l'histoire l'attend: aucun
 * temps minuté d'une scène ne court, aucune réplique ne passe sans lui. Un plafond évite qu'une
 * machine perdue retienne la partie. Une machine qui ne dit rien (essais, écran de repli) est
 * tenue pour éclairée.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { SimContext } from '../noyau/systemes';
import { SIM_HZ } from '../noyau/constantes';

/** On n'attend pas l'image d'un joueur plus longtemps que cela (s); le noir en dure 8 au plus. */
export const DARK_WAIT_SECONDS = 12;

/** La machine de ce joueur passe au noir (`ready` faux) ou montre de nouveau l'image. */
export function setPicture(sim: SimContext, player: PlayerIndex, ready: boolean): void {
  const { common, tick } = sim.world;
  const dark = common.dark ?? [null, null];
  if ((dark[player] === null) === ready) return;
  dark[player] = ready ? null : tick;
  if (dark[0] === null && dark[1] === null) delete common.dark;
  else common.dark = dark;
  sim.touch('common');
}

/** L'un des deux joueurs est-il au noir en ce moment (et depuis moins que le plafond) ? */
export function someoneInTheDark(world: Pick<ReadonlyWorld, 'common' | 'tick'>): boolean {
  const { dark } = world.common;
  return (
    dark?.some((since) => since !== null && world.tick - since < DARK_WAIT_SECONDS * SIM_HZ) ??
    false
  );
}
