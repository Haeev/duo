/**
 * Système « quêtes »: ouvre les suites, franchit les étapes faites (tous les `checkEveryTicks`
 * pas), retient qui a remis l'objet d'une livraison, et reçoit les intentions des quêtes.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Intent } from '../noyau/entrees';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { playerFactKey, remember } from '../regles/memoire';
import { HOOKS } from './crochets';
import { payWaitingGifts } from './dons';
import { checkQuests, findQuest, trackQuest } from './moteur';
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

/** Fait « a remis l'objet de cette étape »; son auteur (`by`) est celui qui l'a remis. */
export function handedKey(quest: string, step: string): string {
  return `remis.${quest}.${step}`;
}

/**
 * Retient qui a remis l'objet des livraisons franchies à ce pas: c'est à lui que l'habitant a tout
 * dit. L'auteur de l'étape, sauf s'il ne parlait pas à l'habitant et que l'autre si.
 */
function markHanded(sim: SimContext): void {
  for (const event of sim.events ?? []) {
    if (event.type !== 'quest_step_done') continue;
    const step = findQuest(sim.content, event.quest)
      ?.line.chapters.flatMap((c) => c.steps)
      .find((s) => s.id === event.step);
    const deliver = step?.done.find((c) => c.type === 'deliver');
    if (deliver === undefined) continue;
    const talks = (p: PlayerIndex): boolean =>
      sim.world.players[p].talk?.villager === deliver.villager;
    const other: PlayerIndex = event.by === 0 ? 1 : 0;
    const by = !talks(event.by) && talks(other) ? other : event.by;
    remember(sim, handedKey(event.quest, event.step), true, by);
  }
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
    if (sim.world.tick % STORY.checkEveryTicks !== 0) return;
    checkQuests(sim, HOOKS);
    markHanded(sim);
    payWaitingGifts(sim);
  },
  intent: onIntent,
};
