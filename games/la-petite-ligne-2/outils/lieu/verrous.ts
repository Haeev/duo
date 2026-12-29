/** Les noms que la chaîne écrit d'elle-même pour un verrou: aucun plan ne les cite. */

/** Fiche de meuble des obstacles de verrou (`donnees/commun/meubles/obstacle-de-verrou.json`). */
export const VERROU_TYPE = 'obstacle-de-verrou';

/** Modèle de ce qui reste d'un obstacle levé, sauf si le plan en nomme un autre. */
export const restesDe = (modele: string): string => `${modele}-open`;
