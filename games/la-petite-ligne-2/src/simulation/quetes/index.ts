/**
 * Système « quêtes »: ouvre les suites, franchit les étapes faites (tous les `checkEveryTicks`
 * pas), et reçoit les intentions des quêtes.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Intent } from '../noyau/entrees';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { playerFactKey, remember } from '../regles/memoire';
import { forgetEatenDishes, noteWork } from './auteurs';
import { HOOKS } from './crochets';
import { payWaitingGifts } from './dons';
import { checkQuests, trackQuest } from './moteur';
import { STORY } from './reglages';

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (intent.type === 'quest_track') trackQuest(sim, player, intent.quest);
  if (intent.type === 'chapter_end_close') closeChapterEnd(sim, player);
  if (intent.type === 'story_read') markRead(sim, player, intent.place, intent.dialogue);
}

/** Fait « relu au carnet » d'une conversation, propre à chaque joueur et daté du jour. */
export function storyReadKey(place: string, dialogue: string, player: PlayerIndex): string {
  return playerFactKey(`relu.${place}.${dialogue}`, player);
}

/** Retient la relecture de celui qui l'envoie; un lieu ou un dialogue inconnu est ignoré. */
function markRead(sim: SimContext, player: PlayerIndex, place: string, dialogue: string): void {
  const known = Object.hasOwn(sim.content.places, place) ? sim.content.places[place] : undefined;
  if (known?.dialogues.some((d) => d.id === dialogue) !== true) return;
  remember(sim, storyReadKey(place, dialogue, player), true, player);
}

function closeChapterEnd(sim: SimContext, player: PlayerIndex): void {
  const story = sim.world.common.story;
  const ending = story?.ending;
  if (story === undefined || ending === undefined || ending.closed[player]) return;
  ending.closed[player] = true;
  if (ending.closed[0] && ending.closed[1]) delete story.ending;
  sim.touch('common');
}

export const questSystem: GameSystem = {
  id: 'quetes',
  step(sim) {
    if (sim.world.common.phase !== 'day') return;
    noteWork(sim);
    if (sim.world.tick % STORY.checkEveryTicks !== 0) return;
    checkQuests(sim, HOOKS);
    forgetEatenDishes(sim);
    payWaitingGifts(sim);
  },
  intent: onIntent,
};
