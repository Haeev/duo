/**
 * Poser et lever le geste d'un joueur. Le rendu (et l'autre joueur) lit `player.gesture` dans l'état
 * partagé: un système qui annonce un geste (`gesture_started`) sans passer par ici n'a pas de clip
 * joué. Tout geste passe donc par `startGesture`, quel que soit le système qui l'émet.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { SimContext } from './systemes';

export interface GestureStart {
  readonly clip: string;
  readonly target: string | null;
  /** Pas où le geste finit de lui-même. */
  readonly until: number;
  /** Geste long: une direction l'interrompt. */
  readonly long: boolean;
}

/** Pose le geste dans l'état du joueur et l'annonce. */
export function startGesture(sim: SimContext, player: PlayerIndex, gesture: GestureStart): void {
  sim.world.players[player].gesture = { ...gesture };
  sim.touch('players');
  sim.emit({ type: 'gesture_started', player, clip: gesture.clip, target: gesture.target });
}

/** Lève le geste du joueur s'il joue ce clip (un autre système peut avoir pris la main entre-temps). */
export function endGestureOf(sim: SimContext, player: PlayerIndex, clip: string): void {
  const actor = sim.world.players[player];
  if (actor.gesture?.clip !== clip) return;
  actor.gesture = null;
  sim.touch('players');
}
