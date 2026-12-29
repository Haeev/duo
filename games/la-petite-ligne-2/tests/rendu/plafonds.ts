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
 * (`tests/longues/budget-points-de-vue.longue.ts`, 2026-12-29): 156 702 à Aubrune (tw5, 7 h 30),
 * 105 272 à Hautefonte (bout de la buvette, 7 h 30; sans aucune rame de tramway), 111 779 pendant
 * que la caméra y tourne. À Aubrune, caméra qui tourne aux points les plus chargés
 * (`budget-camera-tournee.longue.ts`): 171 347 au pire (tw5, en courant), 179 343 au même point le
 * zoom tenu au-delà de sa borne. Ces bornes ne se relèvent pas.
 */
export const DECOR_CEILING: Readonly<Record<string, number>> = {
  aubrune: INK_SETTINGS.budget.decor,
  hautefonte: 136_000,
};

/** La cible du décor à Aubrune, sous le plafond: à l'arrêt comme pendant que la caméra tourne (JH03). */
export const DECOR_TARGET = 180_000;
