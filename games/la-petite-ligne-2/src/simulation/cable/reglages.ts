/**
 * Réglages du prototype gris S1 (fiche: `docs/jeux/jeu-1/refonte/combe-veilleuse/14-fiche-prototype-s1.md`).
 * Durées en secondes, distances en mètres. La mention « choix » signale une valeur que la fiche ne donne pas.
 */

/** A: le son du câble sort de la seule machine de celui qui tient. B: des deux. */
export const SOUND_SETTINGS = ['A', 'B'] as const;
export type SoundSetting = (typeof SOUND_SETTINGS)[number];

/** Les temps de la fiche, comptés depuis l'ouverture de la scène. */
export const TIMES = {
  /** La poignée frémit, sans aucun son. */
  tremble: 20,
  /** Premier coup. */
  pulls: 22,
  /** On cesse de tirer. */
  slackens: 107,
  /** Huit secondes où seuls le poêle et la flamme bougent. */
  silence: 109,
  /** Le choix commun, sans délai. */
  choice: 117,
} as const;

/** Un coup: l'effort, puis le mou. Si c'est trop long, la fiche prévoit 3,5 s, jamais moins de coups. */
export const STROKE = { period: 4.5, effort: 1.5 } as const;

/**
 * Ce que pèse chaque coup dans la main (0 à 1): de plus en plus, puis de moins en moins. Sa longueur
 * est le nombre de coups, que rien n'affiche ni n'envoie. Choix.
 */
export const LOADS: readonly number[] = [
  0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95, 1, 0.94, 0.87, 0.8, 0.72, 0.62, 0.5, 0.41, 0.32, 0.24, 0.14,
  0.1,
];

/** Les trois sons du dehors s'éteignent un à un: début de l'extinction. Choix. */
export const AMBIENCE = {
  volet: 5,
  ruisseau: 10.5,
  vent: 16,
  /** Durée de chaque extinction: tout est muet à 20 s. */
  fade: 4,
} as const;

/** Les gestes: « maintenir » pour prendre et pour poser; relâcher la touche, c'est lâcher. */
export const HANDS = {
  /** Assez court pour échanger les places pendant un mou de 3 s. Choix. */
  take: 0.4,
  /** Deux appuis comptent ensemble à moins d'une seconde. */
  together: 1,
  /** Au choix final, les mains vides aussi longtemps finissent la scène; avant, on peut reprendre. Choix. */
  letGo: 3,
} as const;

/** Le coup rendu. */
export const ANSWER = {
  /** Le mou se rattrape lentement. Choix. */
  slack: 2.5,
  hook: 3,
  /** Puis plus rien, le temps de lire. Choix. */
  after: 4,
  load: 0.6,
} as const;

export const READING = {
  /** Le texte du Cornet vient lettre à lettre: lâcher le coupe au milieu de la phrase. Choix. */
  lettersPerSecond: 40,
  /** Ce que lit celui qui tient reste affiché. Choix. */
  feel: 2.6,
} as const;

export const SOUND = {
  /** La poignée bouge d'abord, le son vient ensuite. Choix. */
  delay: 0.2,
  attack: 0.25,
  /** Le son est éteint quand l'effort finit. Choix. */
  release: 0.4,
  /** Sous l'ambiance d'avant le silence. */
  belowAmbience: 3,
  /** Niveau efficace de chaque son du dehors (1: pleine échelle). Choix. */
  levels: { volet: 0.04, ruisseau: 0.045, vent: 0.06 },
} as const;

/** Le balancement de la poignée libre: oscillateur amorti. Choix. */
export const SWING = { stiffness: 14, damping: 1.1, push: 9 } as const;

export const ROOM = {
  width: 6,
  height: 2.6,
  /** Les couchettes, l'une sur l'autre, au fond: loin de la poignée. */
  bunks: { x: 0.25, width: 1.75 },
  stove: 2.65,
  window: 3.75,
  lamp: 5.55,
  /** Le câble descend du plafond; la poignée pend au-dessus des têtes, pour que personne ne la cache. */
  handle: { x: 4.75, y: 0.86 },
  reach: 0.75,
  speed: 1.5,
  starts: [1.1, 1.9],
} as const;
