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
import { trainsRoll } from '../monde/trains';
import {
  atGesture,
  awaitOf,
  idleFor,
  isThere,
  someoneWatches,
  thinkingTogether,
  untriedFor,
} from './attente';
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

/**
 * Cette scène retient-elle les joueurs à ce pas (besoins figés, cahier 4.3) ? Écart au mot
 * « figés » (accord de la maître, en attente de la question 70 au client): non quand personne n'est devant elle (une scène partie toute
 * seule), ni quand le geste demandé n'intéresse plus personne depuis `idleSeconds`, même sur
 * place. La nuit ne viendrait plus, et la scène qui a passé son heure ne s'abandonnerait jamais.
 * Troisième écart, en attente de la même réponse: devant un choix affiché, à leur poste tous les
 * deux, ils cherchent en se parlant, et tout reste figé sans limite de temps.
 */
export function sceneHolds(look: Pick<SimContext, 'world' | 'content' | 'dt'>): boolean {
  if (!sceneIsPlaying(look)) return false;
  const run = look.world.common.story?.scene ?? null;
  const def = run === null ? undefined : look.content.places[run.place]?.scenes[run.id];
  if (run === null || def === undefined) return false;
  if (!someoneWatches(look, def, run)) return false;
  const beat = awaitOf(def, run);
  if (beat === null || untriedFor(look, run) < SCENE_WAITING.idleSeconds) return true;
  return thinkingTogether(look, run, beat);
}

/**
 * L'horloge s'arrête-t-elle à ce pas (cahier 4.3) ? Avec les besoins, sauf tant qu'un train ou une
 * rame roule, appelé ou à son horaire (second écart, lui aussi en attente de la question 70): ses heures sont en
 * minutes de jeu, il se figerait en pleine voie, barrières baissées et cloche en marche. À l'arrêt
 * de tous, l'heure s'arrête, et aucun train neuf ne part avant la fin de la scène.
 */
export function clockStands(look: Pick<SimContext, 'world' | 'content' | 'dt'>): boolean {
  if (!sceneHolds(look) || calledTrainMoves(look)) return false;
  const place = look.content.places[look.world.common.place];
  return place === undefined || !trainsRoll(look, place);
}
