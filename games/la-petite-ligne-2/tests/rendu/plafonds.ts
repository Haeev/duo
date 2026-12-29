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
 * (`tests/longues/budget-points-de-vue.longue.ts`, 2026-12-29, 5 h 05 UTC, tête 936150ae du
 * tramway fusionnée): 179 849 à Aubrune (tw5, 7 h 30; 176 878 à la porte de la forge, 18 h),
 * 112 274 à Hautefonte (bout du quai 9, 7 h 30; sans aucune rame de tramway). À Aubrune, il reste
 * 151 triangles sous la cible de 180 000: le prochain objet posé à tw5 la dépasse, il doit y
 * reprendre ce qu'il ajoute. Ces bornes ne se relèvent pas.
 */
export const DECOR_CEILING: Readonly<Record<string, number>> = {
  aubrune: INK_SETTINGS.budget.decor,
  hautefonte: 136_000,
};
