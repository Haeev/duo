/**
 * La touche d'action est-elle à la scène, pour ce joueur ? Seulement s'il est là où se fait son geste:
 * ailleurs en ville, il parle, ouvre, monte, mange et pêche comme tous les jours, même si une scène
 * laissée en route attend encore. La même mesure que l'envoi des touches (`gestureAsked`,
 * `choiceTakesKeys`), plus le geste de se tenir quelque part. Vaut chez l'hôte et l'invité.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look } from '../briques/types';
import { atGesture, awaitOf, isThere } from './attente';
import { playerOfRole } from './roles';

/** Chacun est-il là où son geste se fait (ou l'a-t-il déjà réussi) ? Faux si aucun n'est demandé. */
export function allAtGesture(look: Look): boolean {
  const run = look.world.common.story?.scene ?? null;
  const def = run === null ? undefined : look.content.places[run.place]?.scenes[run.id];
  const beat = run === null || def === undefined ? null : awaitOf(def, run);
  if (run === null || beat?.parts.some((part) => part.gesture !== undefined) !== true) return false;
  return beat.parts.every((part, i) => {
    if (run.parts[i] === true) return true;
    const player = playerOfRole(run, part.role);
    const there = isThere(look, run, part);
    if (there !== null || part.gesture === undefined || player === null) return there !== false;
    return atGesture(look, run, part.role, player);
  });
}

export function gestureInReach(look: Look, player: PlayerIndex): boolean {
  const run = look.world.common.story?.scene ?? null;
  const def = run === null ? undefined : look.content.places[run.place]?.scenes[run.id];
  const beat = run === null || def === undefined ? null : awaitOf(def, run);
  if (run === null || beat === null) return false;
  return beat.parts.some(
    (part) =>
      part.gesture !== undefined &&
      playerOfRole(run, part.role) === player &&
      (isThere(look, run, part) ?? atGesture(look, run, part.role, player)),
  );
}
