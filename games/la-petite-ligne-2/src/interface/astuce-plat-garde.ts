/**
 * Rappel « depuis le carnet », une seule fois par machine: au premier refus d'un plat gardé pour
 * l'histoire, le refus dit pourquoi en quatre mots, et cet avis dit comment le manger quand même.
 * Le souvenir passe par le même stockage que le rappel de course (`astuce-course.ts`).
 */
import type { HintStorage } from './astuce-course';

const STORAGE_KEY = 'la-petite-ligne-2.rappel-plat-garde';

export interface MealHint {
  /** Vrai la première fois, puis plus jamais sur cette machine. */
  first(): boolean;
}

export function createMealHint(storage: HintStorage | null): MealHint {
  let seen = false;
  try {
    seen = storage?.getItem(STORAGE_KEY) === 'vu';
  } catch {
    // Pas de souvenir lisible: le rappel vient une fois dans cette partie.
  }
  return {
    first() {
      if (seen) return false;
      seen = true;
      try {
        storage?.setItem(STORAGE_KEY, 'vu');
      } catch {
        // Le souvenir ne s'écrit pas: `seen` suffit pour cette partie.
      }
      return true;
    },
  };
}
