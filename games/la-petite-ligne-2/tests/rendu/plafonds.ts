/** Plafonds du décor dans une vue (scène et ombre du soleil), sans la part des personnages. */
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';

/**
 * Appels: les 21 habitants (deux maillages chacun, dans la scène et dans l'ombre) tiennent dans le
 * reste du budget, même tous réunis sur la place.
 */
export const DECOR_CALLS = INK_SETTINGS.budget.calls - 21 * 2 * 2;

/**
 * Triangles: la part du décor (`INK_SETTINGS.budget.decor`); les personnages et les effets ont le
 * reste. Relevé de tous les points du graphe, vue de 28 m, quatre heures
 * (`tests/longues/budget-points-de-vue.longue.ts`, 2026-12-29): 177 478 à Aubrune (porte de la
 * forge, 18 h; 177 400 à tw5, 7 h 30), 114 108 à Hautefonte (bout du quai 9, 7 h 30). La marge est
 * pour ce qui reste à poser. Ces bornes ne se relèvent pas.
 */
export const DECOR_CEILING: Readonly<Record<string, number>> = {
  aubrune: INK_SETTINGS.budget.decor,
  hautefonte: 136_000,
};
