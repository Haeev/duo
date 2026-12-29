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
    /**
     * Arrêt accordé aux vraies rames: qui n'en aurait pas dans ces minutes de jeu ne vient pas (la
     * nuit, on n'attend pas le tram du matin), et l'on ne part pas tous ensemble vers les portes. À `doorRoom` m d'elles, on marche droit.
     */
    tram: { patience: 14, boardSpread: 1.5, doorRoom: 0.8 },
    /** Pas (m) entre deux places voisines devant une même vitrine. */
    windowGap: 0.9,
    /**
     * Places devant une vitrine, prises selon le numéro de départ `j`: `j` et `j + windowSlots`
     * partagent la même. Leur file dans le trottoir suit la suite de Weyl du nombre d'or (`u`),
     * donc elles s'écartent de la distance de `windowSlots` × 0,618 à l'entier le plus proche:
     * 0,15 pour 3 places (les deux passants l'un dans l'autre), 0,47 pour 4, le plus grand écart
     * possible. Quatre places de 0,9 m tiennent dans 2,7 m de devanture.
     */
    windowSlots: 4,
  },
} as const;

export type CrowdSettings = typeof CROWD;

/**
 * Terrasses de café (`terrasses.ts`): ce qui vaut pour toutes. Heures en minutes du jour, durées
 * en minutes de jeu (2 s réelles environ), distances en mètres.
 */
export const TERRACE = {
  /** Heures d'ouverture (un lieu peut donner les siennes: `terraces` de `foule.json`): personne ne s'assoit avant, tout le monde est levé après. */
  opens: 420,
  closes: 1380,
  /**
   * Part des tablées qui viennent, selon l'heure: café du matin, presse de midi, creux, sortie
   * des bureaux, soirée plus calme qui dure jusqu'à la fermeture. Lue à l'arrivée: qui déjeune à midi un
   * quart est venu une demi-heure plus tôt.
   */
  keys: [
    { minute: 0, density: 0 },
    { minute: 420, density: 0.3 },
    { minute: 510, density: 0.5 },
    { minute: 600, density: 0.3 },
    { minute: 650, density: 0.5 },
    { minute: 680, density: 1 },
    { minute: 810, density: 1 },
    { minute: 870, density: 0.45 },
    { minute: 960, density: 0.5 },
    { minute: 985, density: 1 },
    { minute: 1140, density: 1 },
    { minute: 1200, density: 0.7 },
    { minute: 1290, density: 0.6 },
    { minute: 1355, density: 0.5 },
    { minute: 1380, density: 0 },
  ],
  /**
   * Une tablée à la fois par table: une toutes les `cycle` minutes au plus, retardée au hasard de
   * `jitter`, qui reste de `stay.min` à `stay.max` (moins, jusqu'à
   * `stay.least`, quand la fermeture approche). `slack` couvre les derniers arrivés et le
   * temps de se lever: la somme tient dans le cycle, deux tablées ne se croisent pas à table. Les
   * tables voisines se relaient (`terrasses.ts`): elles ne sont pas vides en même temps.
   */
  cycle: 64,
  jitter: 3,
  stay: { min: 40, max: 54, least: 18 },
  slack: 7,
  /** Écart entre deux personnes d'une tablée (elles marchent l'une derrière l'autre). */
  follow: 0.7,
  /** Temps pour passer de debout à assis. */
  settle: 0.7,
  /**
   * Chaise prise par un joueur ou un habitant: le client s'écarte à la cadence où un personnage
   * se pose (`smoothHalfLife` du rendu, s), puis s'en va à pied après `yieldSeconds` (s réelles).
   */
  yieldHalfLife: 0.05,
  yieldSeconds: 0.45,
  /** Allure (m/s réelles), plus lente que la foule pressée. */
  speed: { min: 1.4, max: 1.65 },
  /** Freinage avant la chaise (m) et longueur d'un cycle de marche (m, comme `CROWD.stride`). */
  ease: 0.7,
  stride: 1.5,
  /** Durée d'un cycle de gestes à table (porter sa tasse, la reposer). */
  gesture: 4,
  /** Pas de côté permis en longeant un trottoir; aucun entre les tables. */
  room: 0.35,
  /** Table à moins de ceci d'un immeuble à boutiques (l'autre bord d'une contre-allée compris). */
  shopReach: 12.5,
  /** Un pas devant une chaise, on est sur la table qu'elle regarde. */
  chairReach: 1,
  /** Où l'on se tient à côté de sa chaise, et recul du bassin sur l'assise. */
  stand: 0.8,
  back: 0.06,
  body: 0.24,
  /**
   * Du trottoir à la chaise: au plus `laneReach` en ligne libre; traverser la chaussée coûte
   * comme `roadCost` m de plus; un couloir plus loin de `detour` m que le meilleur ne sert pas;
   * au plus `longest` m de marche depuis le bout du couloir.
   */
  laneReach: 16,
  roadCost: 12,
  detour: 5,
  longest: 260,
} as const;

export type TerraceSettings = typeof TERRACE;
