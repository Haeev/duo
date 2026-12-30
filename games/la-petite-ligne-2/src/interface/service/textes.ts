/** Textes de l'écran du service (tutoiement). `{x}`: mot remplacé. */
export const SERVICE_TEXTS = {
  posts: { salle: 'Salle', cuisine: 'Cuisine' },
  /** Avant l'ouverture: un tablier est pris, il manque l'autre. */
  mine: { salle: 'Tu as le tablier de salle.', cuisine: 'Tu as le tablier de cuisine.' },
  waiting: {
    salle: '{nom}, prends celui de la salle !',
    cuisine: '{nom}, prends celui de la cuisine !',
  },
  offered: {
    salle: '{nom} a pris la salle. À toi le tablier de cuisine !',
    cuisine: '{nom} a pris la cuisine. À toi le tablier de salle !',
  },
  /** Au début de chaque poste: qui voit quoi. */
  brief: {
    salle:
      'Tu vois les gens, pas les tickets. Écoute la cuisine: elle te dit quel plat porte quel numéro.',
    cuisine:
      'Tu vois les tickets, pas les gens. Dis à la salle le numéro et le plat. Chaque plat a sa garniture, sauf si le ticket dit « sans ».',
  },
  /** À partir de trois étoiles, ce qui est nouveau à chaque poste. */
  tricks: {
    salle: 'Dis à la cuisine qui passe d’abord. Tu peux aussi la relancer depuis une table.',
    cuisine:
      'Deux tickets du même plat partent ensemble sur un feu. Demande à la salle qui presse !',
  },
  /** Tablier pris trop tard: dit avant de commencer. */
  training: {
    one: 'Il est tard : il viendra 1 client. Service d’entraînement, il ne compte pas pour l’étoile.',
    many: 'Il est tard : il viendra {n} clients. Service d’entraînement, il ne compte pas pour l’étoile.',
  },
  /** Taille unique: elle ne va jamais aux deux. */
  tooBig: 'Il est trop grand pour toi. Léonce dit: « Tu grandiras. »',
  board: 'Ardoise',
  imposed: 'imposé',
  assist: 'Aide partagée: {n} %',
  orders: 'Commandes',
  noOrder: 'Aucune commande en cours',
  tickets: 'Tickets',
  noTicket: 'Pas de ticket. La plonge t’attend.',
  table: 'Table {n}',
  pass: 'Au passe-plat',
  passEmpty: 'rien',
  bell: 'une cloche oubliée',
  door: { one: '1 client attend une table', many: '{n} clients attendent une table' },
  served: '{n} servis',
  servedOne: '1 servi',
  plates: 'Assiettes propres',
  dirty: 'À laver',
  garnishes: 'Garnitures',
  napkins: 'Serviettes',
  /** Où en est un ticket. */
  state: {
    todo: { cook: 'à cuire', prep: 'à préparer' },
    gesture: 'en cours',
    cooking: 'sur le feu',
    ready: 'à dresser !',
    over: 'ça brûle !',
    plated: 'en main',
  },
  changed: 'il a changé d’avis !',
  rushed: 'pressé !',
  withGarnish: '+ {garniture}',
  carryPlate: 'En main: le {n}',
  carryDirty: 'En main: vaisselle sale',
  carryBell: 'En main: l’assiette oubliée. Trouve quelqu’un qui n’a rien commandé.',
  /** Les flèches choisissent. */
  pick: { salle: 'choisir l’assiette', cuisine: 'choisir le ticket', etoiles: 'changer' },
  stars: { one: 'Service à 1 étoile', many: 'Service à {n} étoiles' },
  stale: 'client parti',
  orphans: {
    started: 'Le {n} n’a plus de client. Retire-le, ou garde-le au cas où.',
    crossed: 'Le {n} est rayé: le client est parti.',
  },
  /** Ce que fait X, selon ce qu'on porte: une assiette lâchée est perdue. */
  drop: { plate: 'jeter: plat à refaire', dirty: 'reposer', bell: 'reposer' },
  dropped: 'Le {n} est jeté: plat à refaire.',
  missing: 'il manque: {garniture} (plan de travail)',
  plain: 'sans {garniture}: prête',
  away: {
    mine: 'Reviens à la brasserie: {s} s',
    theirs: '{nom} est dehors. Le service s’arrête dans {s} s.',
  },
  mise: 'Garnitures coupées d’avance',
  cancel: 'laisser',
  /** Au-dessus d'une table, vu de la salle. */
  over: {
    calling: 'Garçon !',
    callingAgain: 'Garçon !!',
    eating: 'Miam',
    dirty: 'à débarrasser',
    bare: 'à dresser',
  },
  mood: { calm: 'Hum hum…', uneasy: 'Hé ho ?', angry: 'Pfff !' },
  /** La même humeur, en mots, sur les papiers de la salle. */
  waits: { calm: '', uneasy: 's’impatiente', angry: 'va partir !' },
  closing: 'On range ! Chaque table et chaque assiette: +{sous}',
  verdicts: {
    good: { cuisine: 'Le {n} est servi.', salle: '+{sous}' },
    garnish: {
      cuisine: 'Le {n} revient de loin: mauvaise garniture.',
      salle: '« C’est pas ma garniture ! » +{sous}',
    },
    cold: { cuisine: 'Le {n} est arrivé froid.', salle: '« C’est froid. » +{sous}' },
  },
  wrong: '« Ce n’est pas à moi, ça. »',
  lost: 'Table {n}: parti sans manger',
  changes: {
    salle: 'Table {n} change d’avis: {quoi}. Dis-le à la cuisine !',
    cuisine: 'Le {n} change d’avis: {quoi}.',
  },
  withIt: 'avec {garniture}',
  withoutIt: 'sans {garniture}',
  rushes: {
    salle: 'Cuisine relancée pour la table {n}.',
    cuisine: 'La salle réclame le {n} !',
  },
  bellEaten: {
    salle: '« Je n’avais rien commandé. C’est très bon, rien. » +{sous}',
    cuisine: 'L’assiette oubliée a trouvé preneur.',
  },
  swap: {
    due: 'On change ? Nouvelle équipe: les clients patientent mieux, et une prime si chacun a servi et cuisiné. Va au crochet.',
    mine: 'Casquette levée. {nom} a {s} s pour lever la sienne.',
    theirs: '{nom} lève sa casquette ! Va au crochet: {s} s',
    cancelled: { mine: 'Tu gardes ta casquette.', theirs: '{nom} garde sa casquette.' },
    expired: 'Trop tard: chacun garde son poste.',
    done: 'Casquettes échangées ! Tu passes en {poste}.',
  },
  end: {
    title: 'Fin du service',
    stopped: 'Service interrompu',
    leftBy: '{nom} a quitté la brasserie.',
    again: 'Vous pouvez reprendre vos tabliers.',
    served: '{n} clients servis sur {max}',
    servedOne: '1 client servi sur {max}',
    servedNone: 'Personne n’a mangé, sur {max} attendus',
    lost: '{n} partis sans manger',
    lostOne: '1 parti sans manger',
    left: '{n} attendaient encore à la fermeture',
    leftOne: '1 attendait encore à la fermeture',
    won: 'Service réussi !',
    /** Le seuil, toujours dit; ce n'est jamais une faute. */
    missed: 'Il fallait servir {n} clients. Rien n’est perdu : on recommence {quand}.',
    tomorrow: 'demain',
    tonight: 'ce soir à {h} h',
    /** Pris trop tard pour le seuil: rien à reprocher. */
    training: 'C’était un service d’entraînement : il ne compte pas pour l’étoile.',
    /** Deux ratés de suite, l'aide n'étant pas au plus haut. */
    nudge:
      'Envie de souffler ? Dans le carnet, aux Réglages, un coup de pouce rend les clients plus patients pour vous deux.',
    next: 'Encore {n} services réussis à {niveau} pour la {etoile} étoile.',
    nextOne: 'Encore 1 service réussi à {niveau} pour la {etoile} étoile.',
    level: { one: '1 étoile', many: '{n} étoiles' },
    ordinal: ['', 'première', 'deuxième', 'troisième', 'quatrième', 'cinquième'],
    tips: 'Pourboires',
    /** Les primes, et de quoi elles sont faites. */
    bonus: 'dont {sous} de primes: {quoi}',
    primes: {
      calm: 'rapidité',
      tidy: 'rangement',
      hands: 'à quatre mains',
      level: 'service à {niveau}',
    },
    share: 'Ta part',
    record: { won: 'Votre meilleur service !', tips: 'Record de pourboires' },
    /** Une ligne pour chacun: ce qu'il a fait de bien, jamais un classement. */
    feats: {
      smiles: { one: 'Tu as servi 1 client souriant.', many: 'Tu as servi {n} clients souriants.' },
      served: { one: 'Tu as servi 1 table.', many: 'Tu as servi {n} tables.' },
      orders: { one: 'Tu as noté 1 commande.', many: 'Tu as noté {n} commandes.' },
      perfect: { one: 'Tu as réussi 1 plat parfait.', many: 'Tu as réussi {n} plats parfaits.' },
      dishes: { one: 'Tu as envoyé 1 assiette.', many: 'Tu as envoyé {n} assiettes.' },
      washed: { one: 'Tu as lavé 1 assiette.', many: 'Tu as lavé {n} assiettes.' },
      steady: { one: 'Tu as tenu ton poste.', many: 'Tu as tenu ton poste.' },
    },
    rise: '{etoiles} La brasserie passe à {n} étoiles !',
    close: 'continuer',
  },
  hidden: { salle: 'La cuisine: {nom} s’en occupe', cuisine: 'La salle: {nom} s’en occupe' },
} as const;
