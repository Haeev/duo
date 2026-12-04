/**
 * Réglages de la fumée des cheminées (`fumees.ts`). Budget du PC de référence (graphique intégré
 * Intel UHD, 1536 x 864): 6 cheminées fumantes à l'écran au plus et 8 000 points couverts en tout
 * (0,6 % de l'écran), une lecture de texture par point, aucune passe. Les colonnes se règlent sur
 * le zoom: quand elles couvriraient trop de points, elles rapetissent, puis il en fume moins.
 */
export const SMOKE_SETTINGS = {
  /** Cheminées fumantes dessinées au plus (les plus proches du milieu de la vue). */
  maxChimneys: 6,
  /** Points couverts au plus par toutes les colonnes (trapèzes entiers, coins compris). */
  pixelBudget: 8000,
  /**
   * Pied de la colonne au-dessus du sommet du conduit (m): entre les pieds du chapeau de tôle
   * (0,24 m), d'où la fumée sort; le chapeau (0,55 m) cache le bas de la colonne, comme il le ferait.
   */
  start: 0.2,
  /** Hauteur de la colonne (m), où la fumée s'est défaite. */
  rise: 1.8,
  /** Largeur de la colonne au pied puis en haut (m): elle s'évase en montant. */
  width: [0.26, 0.62] as const,
  /** Part du vent qui couche la colonne (m de déport par m de hauteur et par unité de vent). */
  lean: 0.25,
  /** Défilement du bruit vers le haut (hauteurs de texture par seconde) et ondulation (part de la demi-largeur). */
  scroll: 0.16,
  sway: 0.22,
  /**
   * Quand les colonnes en vue dépassent le budget, elles rapetissent toutes jusqu'à cette part de
   * leur taille; au-delà, les plus lointaines du milieu ne fument plus.
   */
  minScale: 0.62,
  /** Teinte (multipliée par la lumière de l'heure), opacité au plus épais. */
  color: [0.8, 0.82, 0.88] as const,
  opacity: 0.9,
  /** Ton du bord des volutes (part de la teinte): un liseré plus sombre les détache du fond clair. */
  rim: 0.6,
  /** Plancher de la couleur quand l'heure est sombre: la fumée reste plus claire que le toit. */
  night: [0.3, 0.32, 0.38] as const,
  /** Texture de bruit commune (points): elle se répète, la fumée la fait défiler vers le haut. */
  textureSize: [64, 128] as const,
  /** Marge autour de la vue pour dire une colonne visible (part de la demi-largeur de l'image). */
  margin: 0.05,
} as const;
export type SmokeSettings = typeof SMOKE_SETTINGS;
