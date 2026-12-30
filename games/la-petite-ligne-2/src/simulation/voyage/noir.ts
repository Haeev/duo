/**
 * L'image au noir d'un joueur (ouverture d'une partie, départ, arrivée), dite à l'hôte par sa
 * machine (intention `picture`). Tant que l'un des deux est au noir, l'histoire l'attend: aucun
 * temps minuté d'une scène ou d'un trajet ne court, aucune réplique ne passe sans lui. Un plafond évite qu'une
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

/** Ce joueur est-il au noir en ce moment, si longtemps que ce soit ? */
export function inTheDark(world: Pick<ReadonlyWorld, 'common'>, player: PlayerIndex): boolean {
  return (world.common.dark?.[player] ?? null) !== null;
}

/** L'un des deux joueurs est-il au noir en ce moment (et depuis moins que le plafond) ? */
export function someoneInTheDark(world: Pick<ReadonlyWorld, 'common' | 'tick'>): boolean {
  const { dark } = world.common;
  return (
    dark?.some((since) => since !== null && world.tick - since < DARK_WAIT_SECONDS * SIM_HZ) ??
    false
  );
}

/** Une suite de minuteries que le noir suspend (une scène, un trajet). */
interface Holdable {
  heldAt?: number;
}

/**
 * Suspend `held` tant que quelqu'un est au noir. Rend de combien de pas décaler ses minuteries
 * quand la lumière revient (0 sinon), et si elles sont suspendues en ce moment.
 */
export function holdInTheDark(
  sim: SimContext,
  held: Holdable,
): { readonly held: boolean; readonly shift: number } {
  const { tick } = sim.world;
  if (someoneInTheDark(sim.world)) {
    if (held.heldAt === undefined) {
      held.heldAt = tick;
      sim.touch('common');
    }
    return { held: true, shift: 0 };
  }
  if (held.heldAt === undefined) return { held: false, shift: 0 };
  const shift = tick - held.heldAt;
  delete held.heldAt;
  sim.touch('common');
  return { held: false, shift };
}
