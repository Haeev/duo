/**
 * Une scène d'histoire se joue-t-elle en ce moment ? Pendant ce temps, rien ne doit coûter aux
 * joueurs (cahier 4.3: horloge et besoins figés). Lectures pures, chez l'hôte.
 *
 * `sceneIsPlaying`, le contrat:
 * - vrai pendant tout temps raconté (réplique, marche, regard, fondu, rame, effets);
 * - vrai pendant une attente à geste, si chaque joueur encore attendu est là où le geste se fait;
 * - faux pour un rendez-vous où quelqu'un manque, une attente sans geste, un geste délaissé depuis
 *   `SCENE_WAITING.idleSeconds`, une scène d'un autre lieu, et sans scène.
 *
 * `calledTrainMoves`: la rame qu'une scène a appelée roule. Ses heures sont en minutes de jeu
 * (`trains.ts`): qui fige l'horloge doit la laisser courir pendant ce temps, sinon elle n'arrive
 * (ou ne repart) jamais. À quai, elle attend sans rien demander à l'horloge.
 */
import { calledTrain, gameMinutes } from '../monde/trains-appeles';
import type { SimContext } from '../noyau/systemes';
import { atGesture, awaitOf, idleFor, isThere } from './attente';
import { SCENE_WAITING } from './reglages';
import { playerOfRole } from './roles';

export function sceneIsPlaying(look: Pick<SimContext, 'world' | 'content' | 'dt'>): boolean {
  const run = look.world.common.story?.scene;
  if (run?.place !== look.world.common.place) return false;
  const def = look.content.places[run.place]?.scenes[run.id];
  if (def?.beats[run.beat] === undefined) return false;
  const beat = awaitOf(def, run);
  if (beat === null) return true;
  if (idleFor(look, run) >= SCENE_WAITING.idleSeconds) return false;
  let asked = false;
  for (const [i, part] of beat.parts.entries()) {
    if (part.gesture !== undefined) asked = true;
    if (run.parts[i] === true) continue;
    const there = isThere(look, run, part);
    if (there === false) return false;
    const player = playerOfRole(run, part.role);
    if (there === null && part.gesture !== undefined && player !== null)
      if (!atGesture(look, run, part.role, player)) return false;
  }
  return asked;
}

export function calledTrainMoves(look: Pick<SimContext, 'world' | 'content'>): boolean {
  const called = calledTrain(look, look.world.common.place);
  if (called === null) return false;
  // Une fois partie, elle est oubliée (`stepCalledTrain`): tant qu'elle est là, elle roule encore.
  return called.to !== null || gameMinutes(look) < called.from;
}
