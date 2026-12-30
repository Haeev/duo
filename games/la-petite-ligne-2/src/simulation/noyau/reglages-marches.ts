export interface StairTuning {
  readonly nature: string;
  readonly pace: number;
  readonly plan: number;
  readonly run: boolean;
}

/** Marche dans les escaliers du dehors (ADR 0028, question 3): ressenti raide, sans être lent. */
export const STAIRS: StairTuning = {
  /** Nature de sol des marches. */
  nature: 'escalier',
  /** Part du pas de marche, le long de la pente. */
  pace: 0.8,
  /**
   * Un mètre de pente vaut tant en plan, pour des marches à taille humaine et leurs paliers
   * (17 m en plan pour les 19 m de l'escalier A au plan papier, 18,8 m mesurés): le corps avance
   * en plan, il en fait d'autant moins.
   */
  plan: 0.895,
  /** On ne court pas dans les marches. */
  run: false,
};
