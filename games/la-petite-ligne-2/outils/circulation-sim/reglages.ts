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
    /** Au-delà (m/s), celle de devant roule: elle laisse sa place à la sortie d'un bloc. */
    roule: 1.5,
    /** Longueurs de voiture pour quitter sa file ou la reprendre: elle braque, jamais de côté. */
    ranger: 1.6,
  },
  passage: {
    /**
     * La foule est prévenue tant de secondes avant: ceux qui traversent finissent. C'est le moins;
     * un passage plus long prend le temps qu'y met le passant le plus lent, et `marge`, sans
     * dépasser `plafond`: au-delà, c'est quelqu'un qui longe la file.
     */
    prevenir: 5,
    marge: 1,
    plafond: 10,
    /** Après une voiture, les piétons ont le passage au moins tant de secondes. */
    pietons: 5,
    /** Une voiture suit dans la même fermeture, si elle dure depuis moins (s). */
    convoi: 10,
    /** Celle qui attend depuis `attend` s suit encore, si la fermeture dure depuis moins de `fermee` s. */
    convoiLong: { attend: 20, fermee: 20 },
    relais: 2,
    /** Un passant gêne la file s'il en traverse l'axe à moins de tant de mètres. */
    portee: 1.3,
    /**
     * Un joueur arrêté jusqu'à tant de mètres après la sortie compte aussi: elle attend dehors, au
     * lieu de s'arrêter la queue dans le carrefour.
     */
    aval: 4,
  },
  /** Le temps d'arrêt se règle sur la voiture de devant, entre ces parts du temps prévu. */
  arret: {
    ...{ court: 0.5, long: 2, ecart: 0.6 },
    /** Une autre attend derrière elle depuis tant de secondes: son temps fait, elle repart. */
    presse: 5,
    /** Au carrefour de la Lampisterie, tant de voitures déjà en attente: elle reste jusqu'à `reste` s de plus. */
    afflux: { x: 121, y: 418, rayon: 24, voitures: 2, reste: 30 },
  },
  /**
   * Un seul compte par voiture, tous joueurs confondus. `repart`: elle sonne, attend `annonce`, puis
   * avance: à son allure tant que le joueur est à plus de `loin` mètres, à `approche` ensuite, à `pas`
   * quand elle le touche (cinq fois moins vite qu'un joueur qui court: on glisse, on n'est pas
   * renversé). Le compte s'efface quand elle a roulé `oubli` mètres sans personne devant, ou à un
   * arrêt; jamais au milieu d'un bloc qu'elle a pris en poussant. Déjà sur un passage, elle n'attend
   * que `surPassage`: la foule est au bord. Le temps passé à l'arrêt, quelle qu'en soit la cause,
   * compte, même quand le joueur s'écarte un instant; il garde `preavis` et un coup de sonnette, sauf
   * devant une voiture qui attend depuis plus de `tour` secondes. Passé `tour`, elle garde aussi son
   * tour au carrefour.
   */
  patience: {
    parle: 5,
    repart: 10,
    surPassage: 8,
    annonce: 0.5,
    approche: 1.5,
    loin: 4,
    preavis: 4,
    pas: 0.6,
    pousse: 0.5,
    oubli: 4,
    /** Arrêtée pour autre chose, elle oublie un joueur parti depuis tant de secondes. */
    absent: 20,
    /** Sous cette part de son allure, derrière un joueur qui marche, sa patience court comme à l'arrêt. */
    trotte: 0.8,
    /** Mètres roulés au pas derrière lui sans s'arrêter: le compte s'efface, comme devant une route vide. */
    suit: 10,
    tour: 20,
    /**
     * La rue se souvient: qui vient d'être poussé est prévenu pour les voitures suivantes, tant de
     * secondes et à moins de tant de mètres de là. Sans cela, chacune repayait dix secondes à la
     * sortie du carrefour, la queue dedans, et la file derrière elle les additionnait.
     */
    memoire: 60,
    memoireLoin: 6,
    /** Ce qu'il reste alors au joueur pour s'écarter (s), coup de sonnette compris. */
    memoireReste: 2,
  },
  passant: { rattrape: 0.9, devant: 0.65, travers: 0.45 },
  /** Place d'un passant debout au bord (m²), et longueur de bordure où un coin s'étale (m). */
  corps: { surface: 0.4, bord: 3, joueur: 0.3 },
  /**
   * Sonnette, décidée par l'hôte: `lieu` le même passage, `voiture` la même voiture (s); `portee`
   * d'oreille (m); au plus `parMinute` à portée de n'importe quelle oreille; `gens`: à moins de tant
   * de mètres du passage, quelqu'un l'entend.
   */
  sonnette: { lieu: 60, voiture: 60, portee: 60, parMinute: 3, gens: 8 },
  /** Où l'on écoute: le milieu de la place de la Gare. */
  oreille: { x: 121, y: 364 },
} as const;
