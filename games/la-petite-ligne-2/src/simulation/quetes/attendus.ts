/**
 * Ce qu'une étape en cours attend dans les poches: à remettre à un habitant, ou à avoir sur soi.
 * La touche d'action ne le consomme jamais (le sac, lui, le permet: on le choisit).
 */
import type { StepCondition } from '../../donnees/schemas/quete';
import type { Look } from '../briques/types';
import { acceptedFor } from '../regles/belle-qualite';
import { activeSteps, findQuest } from './moteur';

function asks(look: Look, condition: StepCondition, item: string): boolean {
  return (
    (condition.type === 'deliver' || condition.type === 'item_in_bag') &&
    acceptedFor(look.content, condition.item).includes(item)
  );
}

export function awaitedByQuest(look: Look, item: string): boolean {
  return Object.entries(look.world.progress.quests).some(([quest, { done, passed }]) => {
    const line = done ? undefined : findQuest(look.content, quest)?.line;
    if (line === undefined) return false;
    return activeSteps(line, passed ?? []).some((s) => s.done.some((c) => asks(look, c, item)));
  });
}
