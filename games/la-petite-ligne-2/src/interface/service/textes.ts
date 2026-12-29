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
      'Tu vois les tickets, pas les gens. Dis à la salle le numéro et le plat: elle trouvera la table.',
  },
  /** À partir de trois étoiles, ce qui est nouveau à chaque poste. */
  tricks: {
    salle: 'Un client s’impatiente ? Relance la cuisine depuis sa table.',
    cuisine: 'Deux tickets du même plat partent ensemble sur un feu. Les tickets pressés d’abord !',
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
  drop: 'lâcher',
  mise: 'Garnitures coupées d’avance',
  cancel: 'laisser',
  /** Au-dessus d'une table, vu de la salle. */
  over: { calling: 'Garçon !', eating: 'Miam', dirty: 'à débarrasser', bare: 'à dresser' },
  mood: { calm: 'Hum hum…', uneasy: 'Hé ho ?', angry: 'Pfff !' },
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
    salle: 'Cuisine relancée: le {n} passe en tête.',
    cuisine: 'La salle réclame le {n} !',
  },
  bellEaten: {
    salle: '« Je n’avais rien commandé. C’est très bon, rien. » +{sous}',
    cuisine: 'L’assiette oubliée a trouvé preneur.',
  },
  swap: {
    due: 'On change ! Va au crochet de ton côté.',
    mine: 'Casquette levée. {nom} a {s} s pour lever la sienne.',
    theirs: '{nom} lève sa casquette ! Va au crochet: {s} s',
    cancelled: { mine: 'Tu gardes ta casquette.', theirs: '{nom} garde sa casquette.' },
    expired: 'Trop tard: chacun garde son poste.',
    done: 'Casquettes échangées ! Tu passes en {poste}.',
  },
  end: {
    title: 'Fin du service',
    stopped: 'Service interrompu',
    served: '{n} clients servis sur {max}',
    servedOne: '1 client servi sur {max}',
    servedNone: 'Personne n’a mangé, sur {max} attendus',
    lost: '{n} partis sans manger',
    lostOne: '1 parti sans manger',
    tips: 'Pourboires',
    bonus: 'dont {sous} de prime de rapidité',
    share: 'Ta part',
    record: 'Votre meilleur service !',
    rise: '{etoiles} La brasserie passe à {n} étoiles !',
    close: 'continuer',
  },
  hidden: { salle: 'La cuisine: {nom} s’en occupe', cuisine: 'La salle: {nom} s’en occupe' },
} as const;
