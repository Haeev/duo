/** Mesures du relief en étages (ADR 0028): pentes et marches à taille humaine, celles du plan papier. */
export const REGLES_ETAGES = {
  /** Plus raide que cela (degrés), un talus est un mur, et un mur se déclare. */
  talusDegres: 35,
  /** Pente la plus forte d'une rampe (m par m). */
  rampe: 0.12,
  /** Contremarche et giron (m), au moins et au plus; marches d'une volée, au plus. */
  contremarche: [0.15, 0.18],
  giron: [0.27, 0.33],
  volee: 16,
  /** Écart permis entre un bout de liaison et le sol qu'il rejoint (m). */
  raccord: 0.05,
  /** Ce que le sol peut dépasser le plancher d'un bâtiment dans son emprise (m): un seuil, pas plus. */
  seuil: 0.05,
  /** Écart permis entre un bout de liaison et l'arête du graphe qui la suit (m). */
  arete: 1,
  /**
   * Muret au bord d'une rampe: part de ses cases qui la touchent à partir de laquelle il la suit, et
   * écart de cap (sinus) sous lequel une rampe est droite: ses cases font déjà un bord net.
   */
  borde: 0.3,
  droite: 0.01,
  /** Sous les marches, le sol passe au-dessous de la rampe des pieds (m): il ne les perce pas. */
  sousMarches: 0.2,
  /** Tolérance des pentes (m par m): l'arrondi des altitudes, pas un talus plus raide. */
  tolerance: 0.001,
} as const;
