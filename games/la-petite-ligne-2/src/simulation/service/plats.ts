/**
 * Les plats d'un service: ce qu'une recette marquée `service` devient en cuisine. Le geste est
 * celui d'Aubrune (`cuisine/minijeu.ts`), une seule de ses étapes, ramenée à 3 à 6 secondes.
 */
import type { Content } from '../../donnees/charger';
import type { CookStep, CookStepKind, RecipeDef } from '../../donnees/schemas/recette';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import { isKnown, stepSeconds } from '../cuisine/recettes';
import { SERVICE } from './reglages';

/** `cook`: sur un feu, puis il cuit seul; `prep`: au plan de travail, prêt aussitôt. */
export type DishStation = 'cook' | 'prep';

export function dishStation(recipe: DeepReadonly<RecipeDef>): DishStation {
  return recipe.station === 'counter' ? 'prep' : 'cook';
}

function gestureKind(recipe: DeepReadonly<RecipeDef>): CookStepKind {
  if (recipe.service?.gesture !== undefined) return recipe.service.gesture;
  const wanted: CookStepKind = dishStation(recipe) === 'cook' ? 'heat' : 'chop';
  const steps = recipe.steps ?? [];
  return steps.find((s) => s.kind === wanted)?.kind ?? steps[0]?.kind ?? 'heat';
}

/** L'étape jouée: le geste de la recette, à son allure, au nombre de fois qui tient dans la durée. */
export function dishGesture(recipe: DeepReadonly<RecipeDef>): CookStep {
  const kind = gestureKind(recipe);
  const pace = recipe.steps?.find((s) => s.kind === kind)?.pace;
  const { min, max, aim } = SERVICE.gesture;
  let best: CookStep | null = null;
  let gap = Number.POSITIVE_INFINITY;
  for (let count = 1; count <= 12; count++) {
    const step: CookStep = { kind, count, ...(pace === undefined ? {} : { pace }) };
    const seconds = stepSeconds(step);
    if (seconds < min || seconds > max || Math.abs(seconds - aim) >= gap) continue;
    gap = Math.abs(seconds - aim);
    best = step;
  }
  return best ?? { kind, count: 2 };
}

/** Le geste de la mise en place: des garnitures coupées d'avance, sans ticket. */
export const MISE: CookStep = SERVICE.garnish.step;

/** Durée visée du geste d'un plat (s). */
export function dishSeconds(recipe: DeepReadonly<RecipeDef>): number {
  return stepSeconds(dishGesture(recipe));
}

/** Le ticket de la cuisine, au mot près: « Sandre meunière, sans citron ». */
export function ticketText(recipe: DeepReadonly<RecipeDef>, plain: boolean): string {
  return plain ? `${recipe.name}, sans ${recipe.service?.garnish ?? ''}` : recipe.name;
}

/** La vignette de la salle: « un poisson, sans citron, pour la dame au chapeau ». */
export function hintText(recipe: DeepReadonly<RecipeDef>, plain: boolean, client: string): string {
  const hint = recipe.service?.hint ?? '';
  return plain
    ? `${hint}, sans ${recipe.service?.garnish ?? ''}, pour ${client}`
    : `${hint}, pour ${client}`;
}

/**
 * Plats simples que Léonce peut mettre à l'ardoise: marqués `service`, connus du duo. Le moteur
 * n'en nomme aucun: marquer une recette suffit à la voir paraître.
 */
export function knownDishes(
  content: Content,
  world: ReadonlyWorld,
  house: readonly string[],
): RecipeDef[] {
  return Object.values(content.recipes)
    .filter((r) => r.service !== undefined && !house.includes(r.id) && isKnown(world, r))
    .sort((a, b) => a.id.localeCompare(b.id));
}
