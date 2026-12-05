/**
 * Ce que le rendu montre de l'attente (brique `wait`): qui attend, à quel meuble, la part du temps
 * qui reste avant le passage, et s'il attend assis (le banc de l'abri l'a assis: la brique `sit`
 * du même meuble) ou debout. Lu dans l'état partagé: les deux machines montrent le même cadran.
 * Pur, testé dans Node.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { findProp } from '../../simulation/noyau/obstacles';
import { minutesUntil } from '../../simulation/rue/lecture';

export interface WaitShown {
  /** Meuble où il attend. */
  target: string;
  /** Minute du jour du passage attendu. */
  at: number;
  /** Part de l'intervalle entre deux passages qui reste à attendre (1: il vient de partir). */
  left: number;
  /** Assis sur une place du lieu (banc d'abri), sinon debout. */
  seated: boolean;
}

export function emptyWait(): WaitShown {
  return { target: '', at: 0, left: 0, seated: false };
}

/**
 * L'attente de ce joueur dans le lieu courant, écrite dans `out` (réutilisé à chaque image);
 * `false` s'il n'attend pas.
 */
export function waitShown(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
  out: WaitShown,
): boolean {
  const place = world.places[world.common.place];
  const placeContent = content.places[world.common.place];
  if (place === undefined || placeContent === undefined) return false;
  let seated = false;
  for (const id in place.objects)
    if (place.objects[id]?.sit?.includes(player) === true) seated = true;
  for (const id in place.objects) {
    const at = place.objects[id]?.wait?.[player];
    if (at === null || at === undefined) continue;
    const prop = findProp(placeContent, place, id);
    const brick = prop === null ? undefined : content.props[prop.type]?.bricks;
    const wait = brick?.find((b) => b.brick === 'wait');
    const every = wait?.brick === 'wait' ? wait.every : 1;
    out.target = id;
    out.at = at;
    out.left = Math.min(1, Math.max(0, minutesUntil(world.minutes, at) / every));
    out.seated = seated;
    return true;
  }
  return false;
}
