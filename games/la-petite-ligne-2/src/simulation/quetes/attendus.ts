/**
 * Ce qu'une étape en cours attend dans les poches: à remettre à un habitant, ou à avoir sur soi.
 * La touche d'action ne le consomme jamais (le sac, lui, le permet: on le choisit). Une suite de
 * fête au repos n'attend rien jusqu'à la prochaine.
 */
import type { StepCondition } from '../../donnees/schemas/quete';
import type { Look } from '../briques/types';
import { acceptedFor } from '../regles/belle-qualite';
import { stepsToday } from './lecture';

function asks(look: Look, condition: StepCondition, item: string): boolean {
  return (
    (condition.type === 'deliver' || condition.type === 'item_in_bag') &&
    acceptedFor(look.content, condition.item).includes(item)
  );
}

export function awaitedByQuest(look: Look, item: string): boolean {
  return Object.keys(look.world.progress.quests).some((quest) =>
    stepsToday(look.world, look.content, quest).some((s) =>
      s.done.some((c) => asks(look, c, item)),
    ),
  );
}
