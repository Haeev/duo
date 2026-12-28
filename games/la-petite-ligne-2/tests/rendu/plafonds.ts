/** Plafonds du décor dans une vue (scène et ombre du soleil), sans la part des personnages. */
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';

/**
 * Appels: les 21 habitants (deux maillages chacun, dans la scène et dans l'ombre) tiennent dans le
 * reste du budget, même tous réunis sur la place.
 */
export const DECOR_CALLS = INK_SETTINGS.budget.calls - 21 * 2 * 2;

/**
 * Triangles: la part du décor est `INK_SETTINGS.budget.decor` (les personnages et les effets ont le
 * reste). Elle n'est pas tenue partout: ces bornes suivent la pire vue de 28 m du balayage
 * (`tests/longues/budget-points-de-vue.longue.ts`, 2026-12-28: 297 057 à Aubrune, point n1 à 7 h 30;
 * 288 697 à Hautefonte, bout du quai 9 à 18 h, depuis que la ville continue derrière les palissades), à 1 % près: les tuiles gardées dépendent du chemin suivi.
 * Elles ne se relèvent pas, elles ne peuvent que descendre vers la part.
 */
export const DECOR_CEILING: Readonly<Record<string, number>> = {
  aubrune: 300_000,
  hautefonte: 292_000,
};
