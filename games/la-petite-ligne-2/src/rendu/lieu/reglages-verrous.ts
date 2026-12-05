/**
 * Réglages du rendu des obstacles de verrou (`verrous.ts`, `verrous-transition.ts`). Rendu
 * seulement: la collision et la phrase au choc restent celles de la simulation.
 */
export const LOCK_LOOK = {
  /**
   * Repli tant que le modèle du verrou n'est pas livré au catalogue des décors: la fiche
   * `obstacle-de-verrou` dessine ce module de barrière (2 m) sur chaque tronçon de l'obstacle,
   * d'un bout à l'autre de l'emprise. Rappelé ici pour les tests et l'Atelier.
   */
  fallback: 'fence',
  /** Suffixe de l'identifiant du volume des restes, une fois levé (rien de visé ni de bloquant). */
  openSuffix: '-ouvert',
  /** Hauteur prise pour l'effacement devant le joueur quand le modèle ne la donne pas (m). */
  height: 1.2,
  /**
   * Transition à l'ouverture (s): l'obstacle s'affaisse et disparaît, les restes montent du sol.
   * Courte, pour que le changement se voie sans retarder le passage (la collision, elle, est
   * levée au pas même de la simulation).
   */
  transition: { seconds: 0.6, sink: 0.35 },
} as const;
