/**
 * Réglages du rendu du mode déco (maquette 4.1, `docs/jeux/jeu-1/refonte/maquettes/mode-deco/`):
 * caméra au-dessus de la pièce, grille de pose, contours du fantôme. Typés et réunis ici pour le
 * game designer et le technical artist. Budget du PC de référence (Intel UHD, 1536 x 864): aucune
 * passe en plus, la grille et les contours sont de minces bandes dans le rendu du lieu.
 */
export interface DecoViewSettings {
  /** Plongée de la caméra (degrés): plus haute que celle du jeu (50), jamais à la verticale. */
  readonly pitchDeg: number;
  /** Durée du glissement de la caméra à l'entrée et à la sortie (s). */
  readonly blendSeconds: number;
  /** Marge autour du morceau du logement montré (m de chaque côté). */
  readonly margin: number;
  /** Largeur de vue (m): bornes du cadrage du morceau montré. */
  readonly minWidth: number;
  readonly maxWidth: number;
  /** Hauteur dont se soulève le meuble tenu (m): son ombre se décale. */
  readonly lift: number;
  /**
   * Grille de pose: pas fin et trait fort (m), largeur des traits (m), rayon du disque montré
   * autour du meuble tenu (m), puis le fondu: les traits s'effacent par anneaux vers le bord
   * (`fade`: limites des anneaux en part du rayon, `alphas`: opacité de chaque anneau). Hauteur
   * au-dessus du sol. Mêlés à l'image sans trait d'encre: la grille reste légère.
   */
  readonly grid: {
    readonly step: number;
    readonly strongEvery: number;
    readonly fineWidth: number;
    readonly strongWidth: number;
    readonly radius: number;
    readonly fade: readonly number[];
    readonly color: string;
    readonly alphas: readonly number[];
    readonly lift: number;
  };
  /**
   * Contours au sol: fantôme posable (trait plein), refusé (pointillé et croix), tenu par l'autre
   * joueur (trait plein à sa teinte), meuble qui gêne (pointillé), meuble survolé ou choisi au
   * clavier (anneau de focus). Épaisseur, tirets et couleurs.
   */
  readonly marks: {
    readonly width: number;
    readonly dash: number;
    readonly gap: number;
    readonly lift: number;
    /** Flèche de façade: longueur et demi-largeur (m). */
    readonly arrow: { readonly length: number; readonly half: number };
    readonly colors: {
      readonly ok: string;
      readonly refused: string;
      readonly other: string;
      readonly blocker: string;
      readonly focus: string;
    };
  };
}

/**
 * Petit effet à la pose d'un meuble (maquette 4.1: « rebond et petite poussière, 200 ms »): un
 * rebond bref du meuble et un souffle de poussière. Budget du PC de référence: une seule série de
 * points (un appel de dessin), aucune passe, coupé par l'option basse des effets.
 */
export interface PlaceFxSettings {
  /** Rebond: durée (s, 0,2 au plus) et hauteur du saut (m). */
  readonly bounce: { readonly seconds: number; readonly height: number };
  readonly dust: {
    /** Durée du souffle (s). */
    readonly seconds: number;
    /** Points par pose (au plus `maxBursts` poses à la fois). */
    readonly puffs: number;
    readonly maxBursts: number;
    /** Dérive vers l'extérieur de l'emprise (m) et montée (m) sur la durée. */
    readonly spread: number;
    readonly rise: number;
    /** Diamètre d'un point (m), au début puis à la fin; opacité de départ; couleur. */
    readonly size: readonly [number, number];
    readonly opacity: number;
    readonly color: string;
    /** Au-dessus du sol (m). */
    readonly lift: number;
  };
  /** Un meuble posé dont l'état n'arrive pas (rangé aussitôt): l'effet est abandonné après (s). */
  readonly waitSeconds: number;
}

export const PLACE_FX: PlaceFxSettings = {
  bounce: { seconds: 0.18, height: 0.06 },
  dust: {
    seconds: 0.4,
    puffs: 7,
    maxBursts: 4,
    spread: 0.35,
    rise: 0.12,
    size: [0.08, 0.2],
    opacity: 0.5,
    color: '#efe6d2',
    lift: 0.05,
  },
  waitSeconds: 1,
};

export const DECO_VIEW: DecoViewSettings = {
  pitchDeg: 64,
  blendSeconds: 0.6,
  margin: 1.2,
  minWidth: 8,
  maxWidth: 26,
  lift: 0.12,
  grid: {
    step: 0.5,
    strongEvery: 2,
    fineWidth: 0.025,
    strongWidth: 0.045,
    radius: 3,
    fade: [0.55, 0.8, 1],
    color: '#fbf6e9',
    alphas: [0.8, 0.5, 0.22],
    lift: 0.025,
  },
  marks: {
    width: 0.06,
    dash: 0.16,
    gap: 0.1,
    lift: 0.07,
    arrow: { length: 0.22, half: 0.16 },
    colors: {
      ok: '#3f6453',
      refused: '#a4463b',
      other: '#8d6cff',
      blocker: '#a4463b',
      focus: '#24408e',
    },
  },
};
