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
    /** Meilleurs pourboires, un par étoile (`record-<étoiles>`). */
    record: 'record-',
    reward: 'don-',
    /**
     * Services réussis (`success`) à la plus haute étoile ouverte, tous créneaux: ce sont eux qui
     * ouvrent la suivante.
     */
    success: 'reussis',
    /** Étoiles du dernier service joué, du dernier réussi, et services ratés de suite. */
    played: 'jouee',
    won: 'reussie',
    failed: 'rates',
    /** Étoiles de la proposition abaissée (0: elle ne l'est pas), et réussites de suite à ce niveau. */
    lowered: 'baisse',
    streak: 'suite',
    /** Plat oublié au passe-plat, et le nombre de services joués alors. */
    bell: 'cloche',
    bellAt: 'cloche-au',
  },
  /** Part des clients du niveau à servir pour qu'un service soit réussi (pris tard, il ne l'est pas). */
  success: 0.75,
  /** Après tant de services ratés de suite, le patron propose une étoile de moins. */
  easeAfter: 2,
  /** Et il s'y tient jusqu'à tant de réussites de suite à ce niveau. */
  riseAfter: 2,
  /**
   * L'assiette oubliée au passe-plat à la fermeture: elle ressort tant de services plus tard, passé
   * cette part du service. Qui n'a rien commandé la mange.
   */
  bell: { after: 2, at: 0.3 },
  /** Le patron annonce le plat imposé tant de secondes après l'ouverture, une fois celle-ci lue. */
  imposedAt: 8,
  /** Part du service où le patron porte son toast (créneaux `toast`). */
  toastAt: 0.7,
  /**
   * Arrivées: le premier client à `first` s, puis un toutes les `every` s (jamais moins de
   * `atLeast`: on attend alors moins de monde), le dernier au plus tard `tail` s avant la fin. Ils
   * viennent par vagues de deux: le second de chaque paire a `pull` s d'avance, au plus `pullShare`
   * de l'écart; ceux de la vague d'ouverture se suivent à `waveGap` s. Un niveau peut resserrer l'écart (`pace` de sa fiche).
   */
  arrivals: { first: 4, every: 29, atLeast: 22, tail: 42, pull: 9, pullShare: 0.4, waveGap: 3 },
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
    /** Patience perdue quand on lui apporte l'assiette d'un autre (une fois par assiette). */
    wrongPlate: 6,
    /**
     * Un client s'en va: Léonce offre un verre à ceux qui restent (s). Un coup de feu mal parti ne
     * fait pas fuir toute la salle.
     */
    solace: 5,
    /** Humeur: content au-dessus de `calm` de sa patience, inquiet au-dessus de `uneasy`, puis fâché. */
    mood: { calm: 0.5, uneasy: 0.2 },
  },
  /** Pendant un geste: à `gap` m du bord du meuble, et `inset` m en dedans de ses coins. */
  stand: { gap: 0.32, inset: 0.15 },
  /**
   * Travaux: chacun sa durée et son geste. Les clips sont ceux du service (`gestes.py`), jamais
   * ceux de la récolte ou de la toilette, dont ils prendraient les sons et les feuilles. La vaisselle
   * se quitte en marchant.
   */
  work: {
    order: { seconds: 1.2, clip: 'servir', long: false },
    bread: { seconds: 1, clip: 'servir', long: false },
    clear: { seconds: 1, clip: 'dresser', long: false },
    set: { seconds: 1.4, clip: 'dresser', long: false },
    fold: { seconds: 2, clip: 'servir', long: false },
    garnish: { seconds: 0.8, clip: 'dresser', long: false },
    wash: { seconds: 3, clip: 'laver-assiette', long: true },
  },
  gesture: {
    /** Un geste d'Aubrune raccourci: entre `min` et `max` s, au plus près de `aim`. */
    min: 3,
    max: 6,
    aim: 4.5,
    /** Allures essayées quand un niveau vise plus court (bornées par `CookStepSchema`: 1,5). */
    paces: [1.15, 1.3, 1.45],
    clip: 'cook-stir',
    /** Au-delà, l'hôte finit le geste avec la plus petite note (joueur parti, machine figée). */
    giveUp: 20,
    /** Part de la durée visée en dessous de laquelle une note n'est pas acceptée. */
    minFraction: 0.4,
  },
  /**
   * Mise en place: garnitures prêtes au départ, au plus, et ce que donne un geste au plan de
   * travail (couper en rythme, `count` coups). Le patron s'arrête à `helped`. C'est ce que fait la cuisine entre deux tickets.
   */
  garnish: { start: 1, max: 5, helped: 3, batch: 2, step: { kind: 'chop', count: 6 } },
  /**
   * Ce que fait la salle entre deux tables, au passe-plat: une serviette pliée d'avance (`max` au
   * plus) donne `patience` secondes au prochain client qui attend son plat; tant qu'il en reste, une
   * table se dresse en `set` s.
   */
  napkin: { max: 14, patience: 5, set: 0.6 },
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
  /**
   * L'échange: Léonce l'annonce à cette part du service (`SERVICE.half`, ou celle du niveau), le
   * bandeau le propose `call` s puis se fait petit. Nouvelle équipe: ceux qui attendent regagnent
   * `fresh` s; `hands` (centimes): la prime si chacun a servi et envoyé une assiette.
   */
  half: 0.5,
  swap: { call: 10, fresh: 5, hands: 50 },
  /**
   * La dernière demi-minute: plus personne n'entre, on range. Chaque table remise en état et chaque
   * assiette lavée rapporte `cents`, `max` fois au plus.
   */
  closing: { seconds: 30, cents: 5, max: 12 },
  /**
   * Le serveur de trop qui note, aux niveaux `help.spare`: seulement qui a perdu la moitié de sa patience d'appel, et pas plus
   * d'une commande toutes les `gap` s. Un filet, pas un remplaçant.
   */
  notes: { gap: 12, mood: 0.5 },
  /** Hors de la salle plus longtemps, le service s'arrête là. */
  leaveSeconds: 12,
  tip: {
    /** Part du pourboire: patience restante, soin du geste, plat qu'il aime. */
    patience: 0.5,
    grade: 0.35,
    liked: 0.15,
    /** Courbe de cette part: au-dessus de 1, le dernier sou se gagne plus cher que le premier. */
    curve: 1.8,
    /** Garniture oubliée ou de trop, assiette froide: pourboire réduit, jamais une amende. */
    wrongGarnish: 0.5,
    cold: 0.5,
    /** Arrondi (centimes). */
    round: 5,
  },
  /** Ligne de fierté de la carte de fin: ce que pèse chaque compte pour choisir le plus beau. */
  feats: { perfect: 3, smiles: 3, served: 2, dishes: 2, orders: 1.5, washed: 1 },
  /**
   * Numéros de ticket: un paquet mélangé entre ces bornes, sans ceux des tables. Le numéro n'apprend
   * rien sur l'ordre des commandes: il faut écouter la cuisine.
   */
  tickets: { from: 6, to: 40 },
} as const;
export type ServiceSettings = typeof SERVICE;
