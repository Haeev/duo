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
  /**
   * Couloirs à trottoirs (`roadway`, `windows`, `stops`, `kinds` ou `sides` dans `foule.json`):
   * chaque passant suit sa propre ligne, parallèle à l'axe, et tourne aux coins sur cette ligne.
   */
  walk: {
    /** Écart gardé au bord du trottoir côté chaussée (m). */
    curb: 0.35,
    /**
     * Écart gardé à la façade sur un trottoir (m): les réverbères y sont plantés à 0,5 m du mur,
     * le corps d'un passant (0,25 m) passe à côté du fût.
     */
    wall: 0.9,
    /** Largeur d'un trottoir quand le couloir ne la donne pas (m): celle des rues d'Hautefonte. */
    sidewalk: 3,
    /** Biais pris pour changer de file (chaussée qui commence ou finit), au moins (m). */
    ramp: 2,
    /**
     * Un bout à moins de cette distance (m) d'une porte y entre: la file s'y resserre et le tracé
     * finit sur le seuil (le nœud du plan est souvent posé sur le trottoir, devant la porte).
     */
    doorReach: 2.5,
    /** Pas fait droit devant soi en sortant d'une porte (et avant d'y entrer), m. */
    doorstep: 1.2,
    /** Le regard tourne d'un tronçon à l'autre sur cette longueur (m) de part et d'autre du coin. */
    yawBlend: 0.9,
    /** Le pas s'éteint sur cette distance (m) avant un arrêt et revient après (pas de pieds figés en l'air). */
    easeSteps: 0.7,
    /** Temps (minutes de jeu) pour se tourner vers une vitrine, et pour s'en détourner. */
    turn: 0.3,
    /** Écart de cap (radians) de qui attend à un arrêt: on ne regarde pas tous la même brique. */
    waitYaw: 0.9,
    /** Pas de côté toujours permis de part et d'autre de sa file (m), même au bord du trottoir. */
    room: 0.35,
    /** Goût des vitrines quand le fichier ne déclare pas de types de passants (0 à 1). */
    browse: 0.25,
    /**
     * Trottoirs lus de la carte (`carte.ts`): on sonde chaque tronçon tous les 0,5 m, hors de
     * `skip` m à chaque bout (les carrefours), et chaque côté jusqu'à `sidewalkMax` m au-delà de
     * la bordure. Une chaussée qui s'étend à plus de `kerbMax` m de l'axe est une traversée: on
     * la passe en restant à `crossHalf` m de l'axe au plus (le passage piéton).
     */
    band: { skip: 2, sidewalkMax: 8, kerbMax: 12, crossHalf: 1.8, minWidth: 0.3 },
    /** Écart gardé à un meuble solide ou à un coin de mur (m): le corps (0,25) et un peu d'air. */
    solidMargin: 0.4,
    /** Écart (m) entre un trottoir et l'axe d'une voie ferrée: le gabarit d'un wagon, plus un pas. */
    railClearance: 2.2,
    /**
     * Écart (m) gardé à une voie de tram noyée dans la chaussée quand on la longe; on ne la
     * traverse que sur un passage piéton (une case de chemin posée sur la chaussée).
     */
    streetRail: 1.5,
    /**
     * Places d'attente autour d'un arrêt (au bout d'un couloir): au plus `count`, sur une grille
     * de `gap` m, à moins de `radius` m du nœud, chacune jointe à lui en ligne droite libre. Le
     * passant prend la place que lui donne son numéro de départ: deux voisins ne se superposent
     * jamais.
     */
    queue: { count: 160, gap: 0.7, radius: 10 },
    /** Pas (m) entre trois places devant une même vitrine, prises selon le numéro de départ. */
    windowGap: 0.9,
  },
} as const;

export type CrowdSettings = typeof CROWD;
