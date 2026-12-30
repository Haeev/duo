import type { ShadowSize } from '../../donnees/schemas/peche';

/**
 * Réglages des ombres de poissons (`ombres-de-poissons.ts`): une silhouette vue du dessus, juste
 * sous la surface. Longueurs plus grandes que nature (une ablette de douze centimètres ferait six
 * points à la caméra du jeu), dans le même ordre que les prises: la taille se lit d'un coup d'œil.
 */
export const FISH_SHADOWS = {
  /** Longueur, du nez à la queue (m). */
  length: { small: 0.54, medium: 0.8, large: 1.15, huge: 1.65 } satisfies Record<
    ShadowSize,
    number
  >,
  /** Ombres dessinées au plus (les coins d'un lieu en ont trois à huit). */
  max: 16,
  /** Au-dessus de la nappe d'eau (m): la nappe est opaque, l'ombre l'assombrit. */
  lift: 0.015,
  /** Ce que l'ombre laisse passer de la couleur de l'eau, au plus foncé (rouge, vert, bleu). */
  tint: [0.42, 0.55, 0.6] as const,
  /** Une ombre paraît ou s'enfonce en ce temps (s): elle remonte du fond, puis y replonge. */
  fadeSeconds: 0.9,
  /** Battement de queue: tours par seconde, et déport du bout (part de la longueur). */
  wagHertz: 1.1,
  wag: 0.09,
  /** L'horloge affichée rattrape celle de l'hôte (part par seconde); au-delà de `snap` (s), elle y saute. */
  catchUp: 4,
  snap: 0.6,
  /**
   * Allure la plus vive (m/s): une ligne rangée rend l'ombre à sa ronde, elle y retourne en
   * nageant.
   */
  dash: 3,
  /** Marge autour de la vue (m) où un coin de pêche est encore tenu à jour. */
  margin: 6,
} as const;
