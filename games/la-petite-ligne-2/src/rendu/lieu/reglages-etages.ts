/**
 * Aspect du relief en étages (ADR 0028): marches, garde-corps, murs de soutènement. Rien ici ne
 * change une altitude: elles viennent de la carte (`donnees/schemas/altitude-champ.ts`).
 */
export const STOREY_LOOK = {
  /** Écart (m) des points où se lit la pente du sol: les facettes d'un talus se fondent. */
  slopeSpan: 0.5,
  stairs: {
    color: '#b3a893',
    riserColor: '#8f8573',
    /** Nez de marche en saillie (m), et ce dont chaque marche descend sous le sol (m). */
    nosing: 0.02,
    skirt: 0.3,
    /** Limons de pierre, de chaque côté: largeur, et hauteur au-dessus des marches (m). */
    stringer: { width: 0.16, height: 0.14, color: '#a2977f' },
  },
  rail: {
    color: '#3d3a38',
    height: 0.95,
    /** Côté des poteaux et de la main courante (m), et pas des poteaux (m). */
    post: 0.05,
    bar: 0.06,
    step: 1.6,
  },
  wall: {
    color: '#9b917e',
    copingColor: '#b9ae99',
    /** Épaisseur du couronnement au-dessus de l'étage (m), quand le mur n'a pas de parapet. */
    coping: 0.06,
    /** Le bas de la face passe sous le sol (m). */
    bury: 0.15,
    /**
     * Mur d'une route en biais, tendu sur un fil: un point tous les `step` m, un tronçon d'au moins
     * `least` m; largeur du couronnement et avancée du pied depuis la route (m), et où se lit le sol
     * devant lui (m).
     */
    thread: {
      step: 0.4,
      least: 3,
      cope: 0.3,
      foot: 1,
      reach: [1, 1.3, 1.6],
      /** Sol au pied: ses lignes depuis la route (m), et de combien il passe sous l'herbe (m). */
      band: [0.7, 1, 1.3, 1.6, 1.9, 2.2],
      under: 0.03,
    },
    /** Sous cet écart (m), deux coins sont du même côté du mur. */
    flat: 0.35,
  },
  /**
   * Route en biais: son bord et ses murs sont un fil tendu à `reach` m au plus des cases, comme les
   * chemins de terre (`PATH_EDGES`), mais sans ondulation: des pavés posés au cordeau. On ne marche
   * toujours que sur les cases. `span`: pleine échelle de la texture que lit la teinte du sol.
   */
  roads: {
    natures: ['route', 'rue'] as readonly string[],
    /** Part des cases d'un mur qui touchent la route, à partir de laquelle il la borde. */
    along: 0.3,
    /** Écart (m) entre les deux diagonales d'une case à partir duquel son sol se plie. */
    bent: 0.02,
    /** Herbe prise entre ce mur et la route: à tant de cases du mur au plus. */
    gap: 2,
    edges: {
      pairs: [{ pourquoi: 'une route en biais n’a pas de marches', a: ['route', 'mur'], b: ['*'] }],
      straight: [],
      reach: 0.45,
      ragged: 0.08,
      steps: 2,
      passes: 600,
      across: true,
      unfold: 0.25,
      waves: [],
      finish: 0,
      carry: [0.9, 0.6, 0.3],
      span: 0.5,
    },
  },
  /** Soubassement d'une maison posée sur une pente: teinte, débord (m). */
  plinth: { color: '#8b8272', out: 0.04, bury: 0.2 },
} as const;
