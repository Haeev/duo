/**
 * Textes du mode déco (maquette 4.1, tutoiement, espace insécable avant « : ; ! ? »). Les accolades
 * se remplissent par `fill`: `{meuble}` le meuble en main, `{autre}` celui qui gêne, `{nom}` le
 * prénom de l'autre joueur, `{pieces}` les pièces qui l'accueilleraient.
 */
import type { PlacementRefusal } from '../../simulation/logement/pose';

export const DECO_TEXTS = {
  title: 'Décorer',
  comfort: 'Confort : {niveau}',
  levels: ['Nue', 'Habitable', 'Accueillante', 'Douillette', 'Chaleureuse'] as readonly string[],
  stock: 'Inventaire de la maison',
  empty: 'Tout est posé. Clique droit sur un meuble pour le ranger ici.',
  stockHelp:
    'Clique sur une vignette pour sortir le meuble, ou clique droit sur un meuble pour le ranger ici.',
  /** Onglets de l'inventaire (au-delà d'une dizaine de types de meubles), par identifiant d'onglet. */
  tabs: {
    all: 'Tout',
    seats: 'Sièges',
    tables: 'Tables',
    storage: 'Rangements',
    room: 'Chambre',
    decor: 'Décor',
    other: 'Divers',
  } as Readonly<Record<string, string>>,
  tabsLabel: 'Familles de meubles',
  tabsHint: 'Famille : {maj} + {a} ou {e}',
  exit: 'Sortir du mode déco',
  help: 'Aide',
  presence: '{nom} décore aussi',
  /** Bulle du fantôme posable. */
  ok: 'Ça va ici. Clique pour poser.',
  okKeys: 'Ça va ici. {espace} pour poser.',
  /** Étiquette du meuble survolé: objets posés dessus. */
  onTop: ['', '+ 1 objet posé dessus', '+ {n} objets posés dessus'] as readonly string[],
  heldBy: '{nom} tient déjà ce meuble',
  heldByAdvice: 'Attends que {nom} le pose, ou prends-en un autre.',
  inUse: 'Quelqu’un s’en sert',
  inUseAdvice: 'Attends qu’il soit libre.',
  houseFull: 'La maison est pleine',
  houseFullAdvice: 'Range un meuble avant d’en poser un autre.',
  stowedList: 'Sorti de ton sac : {meubles}',
  stowed: '{meuble} : rangé à la maison',
  trophy: 'Collection complète : {meuble} t’attend dans l’inventaire de la maison',
  rotate: 'Tourner',
  /** Barre des gestes, selon ce qu'on fait. */
  hints: {
    idle: [
      ['{clic}', 'Prendre'],
      ['{tab}', 'Meuble suivant'],
      ['{a} {e}', 'Inventaire'],
      ['{retour}', 'Sortir'],
    ],
    holding: [
      ['{clic}', 'Poser'],
      ['{molette} {w} {x}', 'Tourner'],
      ['{clicDroit} {suppr}', 'Ranger'],
      ['{retour}', 'Le remettre où il était'],
    ],
  } as const,
  keys: { clic: 'Clic', clicDroit: 'Clic droit', molette: 'Molette', maj: 'Maj' },
  welcome: {
    title: 'Tu peux tout déplacer',
    take: 'Clique sur un meuble pour le prendre, clique ailleurs pour le poser.',
    turn: 'Molette, ou {w} {x} : tourne-le.',
    store: 'Clic droit : range-le dans l’inventaire de la maison.',
    keyboard: 'Tout se fait aussi au clavier : {tab} choisit un meuble, {espace} le prend.',
    ok: 'Compris',
  },
};

/** Une bulle de refus: la raison en gras, puis quoi faire. */
export interface RefusalText {
  readonly title: string;
  readonly advice: string;
}

export const REFUSAL_TEXTS: Readonly<Record<PlacementRefusal, RefusalText>> = {
  outside: { title: 'Hors de la maison', advice: 'Reste dans la maison ou le jardin.' },
  'room-not-ready': {
    title: 'Pièce pas encore restaurée',
    advice: 'Finis les travaux ici d’abord.',
  },
  'wrong-room': { title: 'Pas dans cette pièce', advice: 'Il va dans : {pieces}.' },
  'wrong-zone': { title: 'Pas à cet endroit', advice: '{ou}' },
  wall: { title: 'Dans un mur', advice: 'Recule ce meuble d’une case.' },
  overlap: { title: 'Ça traverse « {autre} »', advice: 'Pose ce meuble à côté.' },
  'no-surface': { title: 'À poser sur un meuble', advice: 'Mets-le sur une table ou un buffet.' },
  'no-wall': { title: 'À accrocher au mur', advice: 'Approche-le d’un mur libre, dos au mur.' },
  'no-back-wall': {
    title: 'Contre un mur seulement',
    advice: 'Colle « {meuble} » à un mur, la façade vers la pièce.',
  },
  'no-side-wall': {
    title: 'Un côté contre un mur',
    advice: 'Approche « {meuble} » d’un mur, jamais au milieu.',
  },
  'no-against': {
    title: 'Contre un mur ou un meuble',
    advice: 'Range « {meuble} » le long d’un mur ou d’un meuble.',
  },
  'not-near': { title: 'À côté {voisin}', advice: 'Approche-le {voisin}.' },
  'too-many': {
    title: 'Il y en a déjà un',
    advice: 'Range « {autre} » d’abord, ou choisis une autre pièce.',
  },
  door: { title: 'Devant une porte', advice: 'Laisse un mètre libre devant la porte.' },
  'blocks-path': {
    title: 'Ça bloque le passage',
    advice: 'Laisse de quoi aller de la porte au lit.',
  },
};

/** Ce que dit `wrong-zone` selon le meuble (`deco.where`, couche murale). */
export const ZONE_TEXTS = {
  indoor: 'Il se pose dans la maison, pas au jardin.',
  outdoor: 'Il se pose au jardin, pas dans la maison.',
  wall: 'Il s’accroche à un mur de la maison.',
};

/** Le voisin attendu par `near` (famille de pose), pour « À côté d’un lit ». */
export const NEAR_TEXTS: Readonly<Record<string, string>> = {
  lit: 'd’un lit',
  table: 'd’une table',
};
export const NEAR_DEFAULT = 'de son voisin';
