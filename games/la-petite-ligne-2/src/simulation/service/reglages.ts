/**
 * Réglages communs à tous les services de restaurant (hautefonte/02, section 3), en secondes
 * réelles sauf mention. Ce qui est propre à un service (créneau, tables, niveaux, pourboires) est
 * dans sa fiche; ce qui est propre à un client ou à un plat, dans la sienne. Valeurs retenues
 * après la mesure du rythme par deux robots (`tests/service-rythme.test.ts`).
 */
export const SERVICE = {
  /** Clés de mémoire: `services.<id>.<clé>`. */
  memory: {
    head: 'services',
    /** Services menés à leur terme, jour du dernier, clients servis au dernier, meilleurs pourboires. */
    done: 'faits',
    day: 'jour',
    served: 'servis',
    record: 'record',
    reward: 'don-',
  },
  /**
   * Arrivées: le premier client à `first` s, puis un toutes les `every` s (jamais moins de
   * `atLeast`: on attend alors moins de monde), le dernier au plus tard `tail` s avant la fin. Ils
   * viennent par vagues de deux: le second de chaque paire a `pull` s d'avance.
   */
  arrivals: { first: 4, every: 29, atLeast: 22, tail: 42, pull: 9 },
  client: {
    /** De la porte à sa chaise, puis il lit l'ardoise avant d'appeler. */
    door: 1.5,
    read: 3,
    eat: 8,
    /** Part des clients qui demandent leur plat sans la garniture. */
    plainShare: 0.45,
    /**
     * Deux commandes ouvertes ne sont jamais la même (plat et variante) tant que l'ardoise le
     * permet: sinon la salle n'a plus à demander quel numéro va à quelle table.
     */
    distinctOrders: true as boolean,
    /** Patience rendue par la corbeille de pain (s), une fois par client qui attend son plat. */
    bread: 8,
    /** Patience perdue quand on lui apporte l'assiette d'un autre. */
    wrongPlate: 6,
    /** Humeur: content au-dessus de `calm` de sa patience, inquiet au-dessus de `uneasy`, puis fâché. */
    mood: { calm: 0.5, uneasy: 0.2 },
  },
  /** Travaux: chacun sa durée et son animation. La vaisselle se quitte en marchant. */
  work: {
    order: { seconds: 1.2, clip: 'reach', long: false },
    bread: { seconds: 1, clip: 'reach', long: false },
    clear: { seconds: 1, clip: 'reach', long: false },
    set: { seconds: 1.4, clip: 'reach', long: false },
    garnish: { seconds: 0.8, clip: 'reach', long: false },
    wash: { seconds: 3, clip: 'wash', long: true },
  },
  gesture: {
    /** Un geste d'Aubrune raccourci: entre `min` et `max` s, au plus près de `aim`. */
    min: 3,
    max: 6,
    aim: 4.5,
    clip: 'cuisiner',
    /** Au-delà, l'hôte finit le geste avec la plus petite note (joueur parti, machine figée). */
    giveUp: 20,
    /** Part de la durée visée en dessous de laquelle une note n'est pas acceptée. */
    minFraction: 0.4,
  },
  /**
   * Mise en place: garnitures prêtes au départ, au plus, et ce que donne un geste au plan de
   * travail (couper en rythme, `count` coups). C'est ce que fait la cuisine entre deux tickets.
   */
  garnish: { start: 1, max: 5, batch: 2, step: { kind: 'chop', count: 6 } },
  dish: {
    /** Sur le feu après le geste; trop cuit au-delà de `over` (un cran de moins). */
    cook: 6,
    over: 14,
    /** Une assiette dressée refroidit. */
    cold: 30,
  },
  /**
   * Au départ: deux assiettes propres, et la vaisselle du matin dans l'évier. Elle dure tout le
   * service: entre deux tickets, la cuisine a toujours de quoi faire.
   */
  plates: { clean: 2, dirty: 21 },
  /** Assiettes que porte le passe-plat. */
  passCapacity: 4,
  /** Échange de postes: l'autre a ce délai pour passer sa casquette au crochet. */
  swapSeconds: 5,
  /** Hors de la salle plus longtemps, le service s'arrête là. */
  leaveSeconds: 12,
  tip: {
    /** Part du pourboire: patience restante, soin du geste, plat qu'il aime. */
    patience: 0.5,
    grade: 0.35,
    liked: 0.15,
    /** Garniture oubliée ou de trop, assiette froide: pourboire réduit, jamais une amende. */
    wrongGarnish: 0.5,
    cold: 0.5,
    /** Arrondi (centimes). */
    round: 5,
  },
  /** Premier numéro de ticket: tiré entre ces bornes. */
  firstTicket: { from: 4, to: 9 },
} as const;
export type ServiceSettings = typeof SERVICE;
