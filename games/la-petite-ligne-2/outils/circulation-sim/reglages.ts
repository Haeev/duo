/** Réglages du simulateur: ce que l'amendement de l'ADR 0026 propose, à changer ici pour essayer. */
export const REGLAGES = {
  /** Pas de la simulation (s): celui du jeu. */
  dt: 1 / 30,
  /** Les passants se relèvent un pas sur tant. */
  foulePas: 3,
  voiture: {
    accelere: 1.2,
    freine: 2,
    /** Écart gardé avec la voiture de devant, et avec une personne (m). */
    ecart: 1.5,
    personne: 2,
    /** Deux files plus écartées que cela ne se gênent pas (m, d'axe à axe). */
    travers: 1.8,
    regard: 14,
  },
  passage: {
    /**
     * La foule est prévenue tant de secondes avant: ceux qui traversent finissent. C'est le moins;
     * un passage plus long prend le temps qu'y met le passant le plus lent, et `marge`,
     * sans dépasser `plafond`: au-delà, c'est quelqu'un qui longe la file.
     */
    prevenir: 5,
    marge: 0.5,
    plafond: 7,
    /** Après une voiture, les piétons ont le passage au moins tant de secondes. */
    pietons: 5,
    /** Deux voitures qui se suivent passent dans la même fermeture, si elle dure moins (s). */
    convoi: 14,
    relais: 2,
    /** Un passant gêne la file s'il en traverse l'axe à moins de tant de mètres. */
    portee: 1.3,
  },
  /** Le temps d'arrêt se règle sur la voiture de devant, entre ces parts du temps prévu. */
  arret: { court: 0.5, long: 2, ecart: 0.6 },
  /** Borne en amont: arrêtée par un joueur depuis tant de secondes, une voiture retient les suivantes à leur arrêt. */
  amont: { depuis: 3 },
  patience: { parle: 5, repart: 20, pas: 0.4 },
  passant: { rattrape: 0.9, devant: 0.65, travers: 0.45 },
  /** Place d'un passant debout au bord (m²), et longueur de bordure où un coin s'étale (m). */
  corps: { surface: 0.4, bord: 3 },
  /** Sonnette: `lieu` le même groupe de passage, `voiture` la même voiture (s); `portee` d'oreille (m). */
  sonnette: { lieu: 60, voiture: 60, portee: 60, parMinute: 3 },
  /** Où l'on écoute: le milieu de la place de la Gare. */
  oreille: { x: 121, y: 364 },
} as const;
