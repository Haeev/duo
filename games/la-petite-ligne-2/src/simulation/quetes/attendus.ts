/**
 * Ce qu'une étape en cours attend dans les poches: à remettre à un habitant, à avoir sur soi, ou pris
 * par un dialogue (`plats-attendus.ts`). La touche d'action ne le consomme jamais (le sac, lui, le
 * permet: on le choisit). Une suite de fête au repos n'attend rien jusqu'à la prochaine. Seules les
 * étapes d'histoire comptent: une petite demande d'habitant ne garde pas le plat (`briques/README.md`).
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { StepCondition } from '../../donnees/schemas/quete';
import type { Condition } from '../../donnees/schemas/regles';
import type { Look } from '../briques/types';
import { acceptedFor } from '../regles/belle-qualite';
import { evaluateAll } from '../regles/conditions';
import { stepsToday } from './lecture';
import { findQuest } from './moteur';
import { mealsAsked } from './plats-attendus';

function asks(look: Look, condition: StepCondition, item: string): boolean {
  return (
    (condition.type === 'deliver' || condition.type === 'item_in_bag') &&
    acceptedFor(look.content, condition.item).includes(item)
  );
}

/** Une condition de mémoire: elle dit si le plat a déjà été donné, pas l'heure ni la poche. */
function remembers(condition: Condition): boolean {
  return (
    condition.type === 'remembered' ||
    (condition.type === 'not' && condition.condition.type === 'remembered')
  );
}

export function awaitedByQuest(look: Look, player: PlayerIndex, item: string): boolean {
  return Object.keys(look.world.progress.quests).some((quest) => {
    const place = findQuest(look.content, quest)?.place ?? '';
    return stepsToday(look.world, look.content, quest).some(
      (step) =>
        step.done.some((c) => asks(look, c, item)) ||
        mealsAsked(look.content, place, step).some(
          (ask) =>
            acceptedFor(look.content, ask.item).includes(item) &&
            evaluateAll({ ...look, actor: player }, ask.dialogue.when.filter(remembers)),
        ),
    );
  });
}
