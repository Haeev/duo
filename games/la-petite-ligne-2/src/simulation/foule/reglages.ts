/**
 * Réglages de la foule d'ambiance (`index.ts`, ADR 0026). Les couloirs, leurs capacités et les
 * densités horaires sont dans les données du lieu (`foule.json`); ici, ce qui vaut pour tous les
 * passants de toutes les villes.
 */
export const CROWD = {
  /**
   * Vitesse de marche (m/s réelles), tirée par passant: plus vite que les habitants d'Aubrune
   * (1,4) et que les joueurs au pas (1,5), ils les doublent (`hautefonte/10` l.71). Moyenne 1,75:
   * critère C3c.
   */
  speed: { min: 1.6, max: 1.9 },
  /** Longueur d'un cycle de marche (deux pas, m): la phase suit le chemin fait, sans patiner. */
  stride: 1.5,
  /**
   * Départs d'un sens d'un couloir: réguliers, chacun décalé au hasard d'au plus cette part de
   * l'intervalle de part et d'autre (une file trop régulière se lirait comme un tapis roulant).
   */
  departureJitter: 0.4,
  /**
   * Trottoir de chaque sens (m depuis l'axe du couloir): du bord intérieur jusqu'à la largeur
   * moins `edge`. Chacun marche à sa droite.
   */
  lane: { inner: 0.3, edge: 0.45 },
  /**
   * Coude d'un couloir: la direction passe d'un tronçon à l'autre sur au plus cette longueur (m)
   * de part et d'autre du nœud. Le décalage de trottoir tourne avec elle, sans saut de position.
   */
  cornerBlend: 2.5,
} as const;

export type CrowdSettings = typeof CROWD;
