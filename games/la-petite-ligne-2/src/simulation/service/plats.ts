/**
 * Les plats d'un service: ce qu'une recette marquée `service` devient en cuisine. Le geste est
 * celui d'Aubrune (`cuisine/minijeu.ts`), une seule de ses étapes, ramenée à 3 à 6 secondes.
 */
import type { Content } from '../../donnees/charger';
import type { CookStep, CookStepKind, RecipeDef } from '../../donnees/schemas/recette';
import type { ServiceDef } from '../../donnees/schemas/service';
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

/**
 * L'étape jouée: le geste de la recette, à son allure, au nombre de fois qui tient dans la durée.
 * `aim`: durée visée (s), plus courte aux niveaux chargés (`gestureAim`).
 */
export function dishGesture(
  recipe: DeepReadonly<RecipeDef>,
  aim: number = SERVICE.gesture.aim,
): CookStep {
  const kind = gestureKind(recipe);
  const pace = recipe.steps?.find((s) => s.kind === kind)?.pace;
  const { min, max } = SERVICE.gesture;
  let best: CookStep | null = null;
  let gap = Number.POSITIVE_INFINITY;
  // L'allure de la recette d'abord; plus vive seulement si la durée visée le demande.
  const paces = [pace, ...SERVICE.gesture.paces.filter((p) => p > (pace ?? 1))];
  for (const speed of aim < SERVICE.gesture.aim ? paces : [pace])
    for (let count = 1; count <= 12; count++) {
      const step: CookStep = { kind, count, ...(speed === undefined ? {} : { pace: speed }) };
      const seconds = stepSeconds(step);
      if (seconds < min || seconds > max || gap - Math.abs(seconds - aim) <= 0.05) continue;
      gap = Math.abs(seconds - aim);
      best = step;
    }
  return best ?? { kind, count: 2 };
}

/** Le geste de la mise en place: des garnitures coupées d'avance, sans ticket. */
export const MISE: CookStep = SERVICE.garnish.step;

/** Durée visée du geste d'un plat (s). */
export function dishSeconds(recipe: DeepReadonly<RecipeDef>, aim?: number): number {
  return stepSeconds(dishGesture(recipe, aim));
}

/** Cuisson sur le feu à ce niveau (s). */
export function cookSeconds(def: DeepReadonly<ServiceDef>, stars: number): number {
  return def.levels.find((l) => l.stars === stars)?.cook ?? SERVICE.dish.cook;
}

/** Durée visée des gestes à ce niveau (s): la même chez l'hôte et sur la machine du cuisinier. */
export function gestureAim(def: DeepReadonly<ServiceDef>, stars: number): number {
  return def.levels.find((l) => l.stars === stars)?.aim ?? SERVICE.gesture.aim;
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

/** « La même chose que la dame au chapeau, mais avec citron »: la vignette de qui copie un voisin. */
export function copyText(
  recipe: DeepReadonly<RecipeDef>,
  plain: boolean,
  model: string,
  client: string,
): string {
  const garnish = recipe.service?.garnish ?? '';
  return `la même chose que ${model}, mais ${plain ? 'sans' : 'avec'} ${garnish}, pour ${client}`;
}

/** Ce que la salle lit d'un plat sur l'ardoise. */
export function boardHint(recipe: DeepReadonly<RecipeDef>): string {
  return recipe.service?.hint ?? '';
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
