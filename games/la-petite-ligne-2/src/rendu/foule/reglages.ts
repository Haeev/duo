/**
 * Réglages du rendu de la foule (`couche.ts`, ADR 0026): évitement local, silhouette de
 * prototype, palette « foule » provisoire. Tout ce qui se voit se règle ici.
 */
export const CROWD_LOOK = {
  /**
   * Pas de côté (ADR 0026, décision 5): calculé à l'image dans le rendu, à partir des personnages
   * affichés; la simulation ne le lit jamais. Jamais de ralentissement (il décalerait l'horaire).
   */
  avoid: {
    /** Écart latéral voulu entre un passant et un joueur ou un habitant (m): `avoidRadius` d'Aubrune. */
    clearance: 0.9,
    /** Pas de côté le plus grand (m): l'écart admis entre les deux écrans reste borné. */
    maxSide: 0.8,
    /** Le passant s'écarte en entier de `near` m avant la personne à `near` m après elle... */
    near: { ahead: 1.6, behind: 0.5 },
    /** ...et commence à s'écarter `fade` m plus tôt (et finit de revenir `fade` m plus tard). */
    fade: 2.2,
    /** Personnes prises en compte au plus (joueurs, puis habitants proches). */
    maxObstacles: 16,
    /**
     * Vitesse de côté la plus grande (m/s): quand une personne coupe sa ligne, le passant change
     * de côté en glissant, sans saut d'une image à l'autre.
     */
    sideSpeed: 1.4,
    /**
     * Entre passants: chacun s'écarte d'un autre passant qui marche sur sa ligne (qui le double,
     * le croise ou sort du même tram), d'un écart plus court que devant un joueur. Deux corps
     * (0,25 m de rayon) ne se traversent pas.
     */
    crowd: { clearance: 0.6, near: { ahead: 0.9, behind: 0.4 }, fade: 1.2 },
  },
  /**
   * Heure affichée (comme celle des trains, `TRAIN_LOOK`): écart (minutes de jeu) au-delà duquel
   * elle se recale d'un coup sur l'état, et part de l'écart rattrapée à chaque image.
   */
  clock: { snapMinutes: 0.5, catchUp: 0.1 },
  /** Marge autour de la vue où l'on cherche les passants (m): ils entrent déjà posés. */
  viewMargin: 2,
  /**
   * Passants cherchés au plus dans le rectangle de la vue, avant de garder les `cap` du lieu les
   * plus proches du milieu (une vue large sur une place à la pointe en compte plus de 60).
   */
  gatherLimit: 192,
  /**
   * Silhouette de prototype (m): pas d'art final, des volumes simples sur les proportions des
   * personnages du jeu. Hanche et épaule sont les pivots des jambes et des bras.
   */
  body: {
    hip: 0.86,
    /** Genou: la jambe est faite de deux morceaux, pliés seulement assis. */
    knee: 0.43,
    shoulder: 1.4,
    leg: { width: 0.14, depth: 0.16, gap: 0.1 },
    torso: { width: 0.42, depth: 0.25, top: 1.47 },
    /** Pan de manteau sous la taille (le tronc descend jusque-là). */
    coatHem: 0.68,
    arm: { width: 0.1, depth: 0.12, length: 0.6 },
    head: { radius: 0.12, center: 1.59 },
    hat: { brim: 0.18, crown: 0.11, height: 0.11, base: 1.66 },
  },
  /** Ampleur du balancement des jambes et des bras (radians) à pleine marche. */
  swing: { legs: 0.42, arms: 0.36 },
  /**
   * Assis à une terrasse: hauteur du bassin (dessus d'une chaise, 0,45 m, plus la demi-cuisse),
   * bras tendus vers la table (radians), et de combien la main droite monte avec la tasse. Un
   * joueur ou un habitant à moins de `yield` m de la chaise la prend: le client n'y est pas dessiné.
   */
  sit: { hip: 0.53, arms: 0.9, sip: 0.22, yield: 0.5 },
  /** Corpulence: échelle en largeur et en hauteur tirées par passant. */
  build: { width: [0.9, 1.12], height: [0.93, 1.07] },
  /** Part des passants coiffés d'un chapeau (pièce masquable). */
  hatShare: 0.35,
  /**
   * Palette « foule » provisoire (bible à venir: `hautefonte/10` l.193): plus terne que les
   * habitants écrits, clarté L* de 35 à 65, rien à moins de 15 (CIE76) d'une couleur de profil
   * Duo, aucun rouge de store. Contrôlée par `tests/rendu/foule.test.ts`.
   */
  palette: {
    coats: [
      '#5f6b73',
      '#6e6658',
      '#4f5d58',
      '#7a6f63',
      '#5a5566',
      '#6b5a4c',
      '#556273',
      '#7d7a70',
      '#635c52',
      '#4e5a66',
      '#73695e',
      '#5e6a5c',
    ],
    legs: ['#52575f', '#5b5348', '#565a5e', '#4d5650', '#605a55', '#5a5753'],
    hats: ['#56534e', '#655d52', '#57534c', '#4f5560'],
    skins: ['#c69a7c', '#a87a5c', '#8d6248', '#d4ab8d', '#b58b6b'],
  },
} as const;

export type CrowdLook = typeof CROWD_LOOK;
