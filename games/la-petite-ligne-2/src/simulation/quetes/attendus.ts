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

/**
 * Une condition qui dit si l'habitant prendrait le plat: déjà donné, trop tôt, hors saison, ou un autre
 * plat déjà en poche (il prendrait celui-là). L'heure, la fête et le nombre n'en sont pas: le plat se
 * garde le matin d'une fête, et quand on n'en a pas encore assez.
 */
function decides(condition: Condition): boolean {
  if (condition.type === 'not')
    return condition.condition.type === 'item_in_bag' || decides(condition.condition);
  if (condition.type === 'any' || condition.type === 'all')
    return condition.conditions.every(decides);
  return ['remembered', 'days_since', 'season_is'].includes(condition.type);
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
            evaluateAll({ ...look, actor: player }, ask.when.filter(decides)),
        ),
    );
  });
}
