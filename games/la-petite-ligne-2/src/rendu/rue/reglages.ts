/**
 * Réglages du rendu des briques de la rue (`simulation/rue/`): les groupes animés qui accourent
 * quand on les nourrit (`fed`, champ `flock` de la brique `feed`) et le petit cadran de l'attente.
 *
 * Un groupe est nommé par la fiche du meuble (`"flock": "pigeons"`): ajouter des moineaux, c'est
 * ajouter une entrée ici, sans code. Un nom inconnu prend `FLOCK_FALLBACK`: rien ne manque à
 * l'écran, jamais de cas particulier par lieu.
 */

/** Allure d'un groupe d'oiseaux. Distances en mètres, durées en secondes de rendu. */
export interface FlockLook {
  /** Oiseaux qui viennent pour un seul joueur, et quand les deux ont nourri ensemble. */
  readonly count: number;
  readonly countTogether: number;
  /** Longueur du corps, du bec à la queue (m). */
  readonly length: number;
  /** Couleurs: dos et ventre, tête et cou, ailes (bande sombre), bec et pattes. */
  readonly colors: {
    readonly body: string;
    readonly head: string;
    readonly wing: string;
    readonly feet: string;
  };
  /** Arrivée: d'un cercle de `from` m autour des miettes, à `height` m, en `seconds` s. */
  readonly arrive: {
    readonly from: readonly [number, number];
    readonly height: readonly [number, number];
    readonly seconds: readonly [number, number];
    /** Écart entre deux oiseaux qui se posent (s, au plus). */
    readonly stagger: number;
  };
  /** Où ils se posent: dans un disque de `spread` m autour des miettes, à `gap` m l'un de l'autre au moins. */
  readonly spread: number;
  readonly gap: number;
  /** Aucun ne se pose plus près de qui nourrit (m): ni dans ses pieds ni sous ses pas. */
  readonly clear: number;
  /** Temps passé à picorer (s), entre les deux bornes. */
  readonly stay: readonly [number, number];
  /** Coups de bec: période (s) et inclinaison du corps (rad). */
  readonly peck: { readonly period: number; readonly tilt: number };
  /** Petits pas entre deux coups de bec (m, rayon de la flânerie). */
  readonly shuffle: number;
  /** Envol: distance et hauteur atteintes (m), en `seconds` s. */
  readonly leave: {
    readonly distance: number;
    readonly height: number;
    readonly seconds: number;
  };
  /** Battements d'ailes par seconde en vol. */
  readonly flap: number;
  /** Paraît et disparaît au loin en grandissant ou rapetissant (s): jamais d'oiseau qui surgit. */
  readonly pop: number;
}

const PIGEONS: FlockLook = {
  count: 5,
  countTogether: 9,
  // Un peu plus grand que nature (0,32 m): lisible à la caméra du jeu, à 18 m de large.
  length: 0.4,
  colors: { body: '#8f95a3', head: '#5d6a78', wing: '#6f7480', feet: '#c96a5a' },
  arrive: { from: [11, 15], height: [4, 6], seconds: [1.8, 2.6], stagger: 0.9 },
  spread: 1.2,
  gap: 0.32,
  clear: 0.55,
  stay: [9, 14],
  peck: { period: 0.55, tilt: 0.75 },
  shuffle: 0.18,
  leave: { distance: 14, height: 7, seconds: 2.4 },
  flap: 7,
  pop: 0.35,
};

const SPARROWS: FlockLook = {
  ...PIGEONS,
  count: 6,
  countTogether: 10,
  length: 0.2,
  colors: { body: '#a0805c', head: '#6b5340', wing: '#5a4634', feet: '#b08c6a' },
  arrive: { from: [9, 12], height: [3, 5], seconds: [1.2, 1.8], stagger: 0.6 },
  spread: 0.9,
  gap: 0.2,
  clear: 0.45,
  stay: [6, 10],
  peck: { period: 0.32, tilt: 0.6 },
  flap: 12,
};

/** Groupes nommés par la brique `feed` (`flock`). */
export const FLOCKS: Readonly<Record<string, FlockLook>> = {
  pigeons: PIGEONS,
  moineaux: SPARROWS,
};

/** Groupe d'un nom que ce fichier ne connaît pas encore. */
export const FLOCK_FALLBACK: FlockLook = PIGEONS;

export const STREET_LOOK = {
  feed: {
    /** Les miettes tombent à `ahead` m devant qui nourrit. */
    ahead: 0.9,
    /** Oiseaux à l'écran en même temps, tous groupes confondus (un seul lot). */
    maxBirds: 40,
    /** Groupes vivants en même temps; un de plus remplace le plus ancien. */
    maxFlocks: 6,
  },
  wait: {
    /** Cadran au-dessus de la tête: diamètre et hauteur de son centre au-dessus des pieds (m). */
    size: 0.42,
    height: 2.2,
    /** Hauteur de son centre au-dessus de l'assise pour qui attend assis (m). */
    seatedHeight: 1.7,
    /** Apparition et disparition (s). */
    popSeconds: 0.25,
    /** Couleurs: fond du cadran, encre (bord, aiguille), part du temps qui reste. */
    paper: '#f3ead8',
    ink: '#2b2622',
    left: '#d9a441',
  },
} as const;
