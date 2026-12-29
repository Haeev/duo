/**
 * Réglages communs à tous les jeux de café de la sorte `skittles` (conception
 * `docs/jeux/jeu-1/refonte/quilles-du-cafe.md`): la jauge, la visée, l'invitation, la caméra de la
 * partie, les aides, les durées d'affichage. Ce qui est propre à un jeu (planche, quilles, score,
 * mises, records) est dans sa fiche `donnees/lieux/<lieu>/jeux/<id>.json`.
 */
export const SKITTLES = {
  model: {
    /** Pas au plus d'une boule (8 s à 0,01 s). */
    maxSteps: 800,
    stopSpeed: 0.25,
    /** Part de la vitesse perdue selon la normale du choc, puis part de la vitesse gardée. */
    hitNormalLoss: 0.35,
    hitKeep: 0.9,
    /** Joint de la planche quand la fiche n'en donne pas, en part de sa longueur. */
    defaultJointShare: 0.52,
    /** Chute en chaîne: direction d'une quille touchée par une quille, part gardée de celle qui tombe puis part de la poussée (somme 1). */
    chainHeading: 0.5,
    chainRadial: 0.5,
    /** Choc de la boule: énergie = vitesse x (base + part selon l'alignement avec la poussée). */
    hitEnergyBase: 0.5,
    hitEnergyAlong: 0.5,
    /** Direction de chute d'une quille touchée par la boule: part radiale puis part de la trajectoire (somme 1). */
    hitRadial: 0.6,
    hitHeading: 0.4,
  },
  /** Partie: portée du tonneau (m), invitation (s et m), délai de la première boule. */
  reach: 2.5,
  invite: { seconds: 6, radius: 6 },
  /**
   * Après la fin affichée de l'invitation, l'hôte attend encore ce délai (s) avant de lancer seul:
   * l'écran de l'invité a du retard et compte ses 6 s depuis l'invitation reçue. Même ordre que
   * `gestureMaxAgeSeconds` de la pêche. Le décompte affiché reste à 0.
   */
  inviteGraceSeconds: 1.5,
  /** S'éloigner de plus de ce rayon autour du milieu de la planche quitte la partie (m). */
  leaveRadius: 9,
  /** Après le lâcher, la boule roule et les quilles tombent: la boule suivante attend (s). */
  settleSeconds: 0.8,
  /** Un lâcher reçu jusqu'à ce temps avant la fin de la boule précédente chez l'hôte compte (s). */
  earlyThrowSeconds: 0.6,
  /** Les quilles se relèvent en ce temps (s). */
  resetSeconds: 0.4,
  /** Rythme au plus des intentions de visée (par seconde). */
  aimPerSecond: 10,
  /** Visée: degrés par seconde tenue, pas de 0,1 degré. */
  aim: { degPerSecond: 4 },
  /**
   * Jauge: elle monte de 0 à 1 en `riseSeconds`, multiplié par l'aide du lanceur (`assistFactor`:
   * 1,6 s, 2,0 s ou 2,4 s), puis redescend au même rythme. Bandes: mou sous `soft`, doux sous
   * `gentle`, franc jusqu'au saut (`ball.jumpAbove` de la fiche), elle saute au-delà.
   */
  gauge: {
    riseSeconds: 1.6,
    bands: { soft: 0.3, gentle: 0.55 },
  },
  /** Trace du guetteur: force supposée tant que la jauge ne monte pas, pas d'un point (m). */
  trace: { restForce: 0.7, dotMeters: 0.12 },
  /** Répliques: un habitant parle s'il est à moins de ce rayon de la planche (m). */
  lineRadius: 12,
  /** Boule qui fait parler Jeanne: au moins ce nombre de quilles. */
  bigPins: 7,
  /** Caméra de la partie (conception, paragraphe 10). */
  /**
   * Caméra de la partie (conception, paragraphe 10): vers le sens du lancer (lacet 270 pour une
   * planche tournée vers l'ouest), visée à `focusU` m de la ligne (la visée est à hauteur de
   * buste: le milieu du sol à l'écran tombe un mètre plus loin, vers les quilles). 10,5 m de large
   * plutôt que 9: à 9 m, en 1536 x 864, les quilles passaient sous le haut de l'écran.
   */
  camera: { yawDeg: 270, width: 10.5, slideSeconds: 0.6, focusU: 1.8 },
  /**
   * Places pendant la partie (m, repère de la planche: `u` le long, `v` à droite du lanceur): le
   * lanceur juste derrière la ligne, le guetteur accroupi derrière lui, côté gauche.
   */
  spots: { thrower: [-0.4, 0] as const, watcher: [-0.9, -0.75] as const },
  /** Geste du lancer: clip existant (le geste de semer, bras qui balance vers l'avant). */
  throwClip: 'sow',
  throwSeconds: 0.9,
  /** Petite secousse au Grand train et au Départ (s). */
  shakeSeconds: 0.15,
  /** Mémoire du monde: préfixe des faits d'un jeu (`quilles.<jeu>.<clé>`). */
  memory: {
    prefix: 'quilles',
    /** Longueur au plus des noms gardés avec un record. */
    namesMax: 80,
    till: 'tronc',
    /** Mise payée, tant que la première boule n'est pas partie (un fait par joueur). */
    stake: 'mise',
    pairRecord: 'record-maison',
    pairNames: 'noms-maison',
    soloRecord: 'record-seul',
    soloNames: 'noms-seul',
    failed: 'ratees',
    help: 'coup-de-pouce',
    played: 'parties',
    chief: 'depart',
    allDown: 'grand-train',
    reward: 'quille-d-honneur',
  },
} as const;

/** Marques d'une boule, pour les bandeaux, les répliques et le son. */
export const BALL_SPECIALS = [
  'all-down',
  'chief',
  'announced',
  'gutter',
  'out',
  'soft',
  'jump',
  'butt',
  'big',
] as const;
export type BallSpecial = (typeof BALL_SPECIALS)[number];
