/**
 * Réglages des ardoises de boutique (`ardoises.ts`, `ardoises-dessin.ts`): ce que la craie écrit
 * et comment. Une seule petite image par ardoise, redessinée quand ce qu'elle dit change.
 */
export interface SlateSettings {
  /** Image de la face, en points: le rapport de la face `slate-face` du modèle (0,46 x 0,736 m). */
  readonly texture: { readonly width: number; readonly height: number };
  /** Nom du nœud plan du modèle qui porte l'écriture. */
  readonly faceNode: string;
  /**
   * Couleur de la craie (teinte d'écran); dans le pictogramme, part de la couleur de l'article et
   * opacité des aplats (le trait d'encre est en craie pleine).
   */
  readonly chalk: string;
  readonly pictoTint: number;
  readonly pictoFill: number;
  /** Grain de la craie: l'opacité de chaque point tombe au plus de cette part. */
  readonly grain: number;
  /** Police embarquée (Grandstander, lettrage du jeu) et repli si elle manque. */
  readonly font: { readonly family: string; readonly fallback: string; readonly weight: number };
  /**
   * Mise en page (points de l'image): ligne du bonus, pictogramme, nom de l'article. À la caméra
   * du jeu la face fait environ 40 x 50 points d'écran: le pictogramme porte la lecture, le nom et
   * le bonus se lisent de près.
   */
  readonly layout: {
    readonly margin: number;
    readonly bonus: { readonly y: number; readonly size: number };
    readonly picto: { readonly y: number; readonly size: number };
    readonly name: { readonly y: number; readonly size: number; readonly minSize: number };
    readonly closed: { readonly size: number; readonly tiltDeg: number };
  };
  /** Textes à la craie; `{facteur}`: le coefficient du besoin du jour (`dailyNeedFactor`). */
  readonly texts: { readonly bonus: string; readonly closed: string };
  /** Ce que l'ardoise dit est relu toutes les tant de minutes du jeu (ouverture, fermeture). */
  readonly recheckMinutes: number;
}

export const SLATE_SETTINGS: SlateSettings = {
  texture: { width: 160, height: 256 },
  faceNode: 'slate-face',
  chalk: '#f4f1e8',
  pictoTint: 0.5,
  pictoFill: 0.75,
  grain: 0.25,
  font: { family: 'Ardoise Grandstander', fallback: 'cursive', weight: 800 },
  layout: {
    margin: 8,
    bonus: { y: 24, size: 38 },
    picto: { y: 44, size: 140 },
    name: { y: 222, size: 34, minSize: 18 },
    closed: { size: 46, tiltDeg: -8 },
  },
  texts: { bonus: '×{facteur}', closed: 'Fermé' },
  recheckMinutes: 10,
};
