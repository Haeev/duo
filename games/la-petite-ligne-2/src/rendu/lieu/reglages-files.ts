/**
 * Données des files et des repères livrés (rendu encré des grands lieux): quelles cases portent
 * une haie, un talus ou un rang de culture, avec quels modules du manifeste des décors, et quel
 * modèle montre chaque nature de repère de la carte (`landmarks.kind`). Aucun nom de modèle dans
 * le moteur: une sorte de plus est une entrée ici (recette dans le README du dossier).
 *
 * Directions d'un module, dans son propre repère (avant la rotation): `w` et `e` le long de x,
 * `n` vers -z, `s` vers +z; `ne`, `nw`, `se`, `sw` pour les coins.
 */
import type { HillSlope } from './coteau';

export type Side4 = 'n' | 's' | 'e' | 'w';
export type Side8 = Side4 | 'ne' | 'nw' | 'se' | 'sw';

/** Un module d'une file: son modèle (ses variantes viennent du manifeste) et ses raccords. */
export interface RunModule {
  readonly model: string;
  /** Côtés où la file continue dans la case voisine (le profil ouvert du module). */
  readonly links: readonly Side4[];
  /**
   * Côtés (coins compris) qui doivent donner sur une nature de `facing` (l'eau d'un talus); un
   * côté dont seul un coin y touche compte à moitié (une berge en escalier).
   */
  readonly facing?: readonly Side8[];
  /** Peut se poser en miroir (est et ouest échangés): le bout d'un talus, à gauche comme à droite. */
  readonly mirror?: boolean;
}

/** Une sorte de file: les cases qu'elle prend et les modules qui la dessinent. */
export interface RunSort {
  readonly pourquoi: string;
  /** Natures dessinées des cases prises (`GroundField.names`). */
  readonly on: readonly string[];
  /** Au moins une des huit voisines (coins compris) est de l'une de ces natures. */
  readonly near?: readonly string[];
  /** Aucune des quatre voisines n'est de ces natures (elles ont leur propre habillage). */
  readonly notNear?: readonly string[];
  /** Une colonne (`x`) ou une rangée (`y`) sur `step`: les rangs du labour. */
  readonly every?: { readonly axis: 'x' | 'y'; readonly step: number };
  /** Natures vers lesquelles un module tourne ses côtés `facing`. */
  readonly facing?: readonly string[];
  /**
   * Du plus courant au plus rare: à égalité, le premier l'emporte. Vide: la sorte réserve ses
   * cases (ni boîte ni autre file) sans rien y poser, parce que le relief du sol les dessine.
   */
  readonly modules: readonly RunModule[];
  /** Modules grossis en travers de la file et en hauteur (parts; 1: tels que livrés). */
  readonly scale?: { readonly across: number; readonly up: number };
  /**
   * Ligne du dessus inégale: la hauteur de chaque sommet varie de `amount` (part) selon un bruit
   * lisse de `span` m tiré de sa place, continu d'un module à l'autre et d'une tuile à l'autre.
   */
  readonly crest?: { readonly amount: number; readonly span: number };
  /**
   * File construite par le moteur d'après ces mesures, sans modèle livré (`modules` vide): une
   * grille de fer forgé ou un mur de pierre de ville (`files-construites.ts`).
   */
  readonly built?: BuiltRun;
}

/**
 * Grille de fer forgé sur un mur bahut: barreaux à lance entre deux lisses, piliers de pierre à
 * chapeau aux bouts, aux angles et tous les `pillar.every` m le long de la file.
 */
export interface BuiltGrille {
  readonly kind: 'grille';
  /** Haut des lances au-dessus du sol (m). */
  readonly height: number;
  /** Mur bahut: hauteur, épaisseur (m), teinte de la pierre. */
  readonly sill: { readonly height: number; readonly width: number; readonly color: string };
  /** Barreaux: pas (m, compté sur la place: aucun doublon d'une case à l'autre), section (m). */
  readonly bar: { readonly pitch: number; readonly size: number };
  /** Lisses: hauteurs au-dessus du mur bahut et sous les lances (m), section (m). */
  readonly rail: { readonly low: number; readonly high: number; readonly size: number };
  /** Lance: hauteur et largeur de la pointe (m), posée de chant (45 degrés). */
  readonly spear: { readonly height: number; readonly width: number };
  readonly iron: string;
  /** Piliers: tous les `every` m (4 à 6), côté, dépassement au-dessus des lances, chapeau. */
  readonly pillar: {
    readonly every: number;
    readonly side: number;
    readonly above: number;
    readonly cap: { readonly height: number; readonly over: number; readonly color: string };
    readonly color: string;
  };
}

/** Mur de pierre plein à chaperon (le mur d'une emprise, un mur de soutènement vu du haut). */
export interface BuiltWall {
  readonly kind: 'mur';
  readonly height: number;
  readonly thickness: number;
  readonly color: string;
  /** Chaperon: hauteur, débord de chaque côté (m), teinte. */
  readonly coping: { readonly height: number; readonly over: number; readonly color: string };
  /** Chaînes de pierre (pilastres) tous les `every` m: côté de plus, teinte. */
  readonly pier: { readonly every: number; readonly proud: number; readonly color: string };
}

export type BuiltRun = BuiltGrille | BuiltWall;

/**
 * Sortes de files, dans l'ordre de priorité: une case appartient à la première qui la prend
 * (une lisière au bord de l'eau est un talus, pas une haie; ce talus est une berge du relief,
 * `reglages-relief.ts`, les modules `bank*` du manifeste ne sont plus posés). Les clôtures de la voie restent à
 * `fenceRuns` (modèle `decor.fenceModel`).
 */
export const RUN_SORTS: Readonly<Record<string, RunSort>> = {
  talus: {
    pourquoi:
      "la berge d'une lisière qui touche l'eau: ni haie ni module, le relief du sol y descend en talus (terre, pierres, racines) le long de la ligne d'eau lissée, qu'un module d'un mètre posé d'équerre ne peut pas suivre",
    on: ['lisiere'],
    near: ['eau'],
    modules: [],
  },
  haie: {
    pourquoi: 'la lisière qui ferme un pré, partout où elle ne borde ni l’eau ni la voie',
    on: ['lisiere'],
    notNear: ['eau', 'voie'],
    modules: [
      { model: 'hedge', links: ['w', 'e'] },
      { model: 'hedge-end', links: ['w'] },
      { model: 'hedge-corner', links: ['w', 'n'] },
    ],
    crest: { amount: 0.28, span: 1.9 },
  },
  // Habillages déclarés par le plan (`habillages_rendus`, nature `lisiere-<nom>`): formes de
  // prototype faites des modules livrés, en attendant des modèles à eux (artiste 3D).
  grille: {
    pourquoi:
      'la grille de fer de la Compagnie autour de ses emprises (quai, cour, voies): barreaux à lance sur un mur bahut, piliers de pierre tous les 5 m; on voit au travers, on ne passe pas. Construite par le moteur (la barrière de bois livrée faisait une clôture de campagne)',
    on: ['lisiere-grille'],
    modules: [],
    built: {
      kind: 'grille',
      height: 2.1,
      sill: { height: 0.32, width: 0.34, color: '#B9B2A4' },
      // 16 cm d'axe en axe: 13 cm de jour entre deux barreaux, on n'y passe pas la tête.
      bar: { pitch: 0.16, size: 0.028 },
      rail: { low: 0.12, high: 0.22, size: 0.045 },
      spear: { height: 0.13, width: 0.06 },
      iron: '#2C3431',
      pillar: {
        every: 5,
        side: 0.5,
        above: 0.25,
        cap: { height: 0.12, over: 0.06, color: '#D2CBBB' },
        color: '#BDB5A5',
      },
    },
  },
  mur: {
    pourquoi:
      'un mur de pierre plein de 2,2 m à chaperon (mur d’emprise, mur de soutènement): il ferme la vue autant que le passage. Construit par le moteur',
    on: ['lisiere-mur'],
    modules: [],
    built: {
      kind: 'mur',
      height: 2.2,
      thickness: 0.45,
      color: '#B3A893',
      coping: { height: 0.14, over: 0.05, color: '#CFC7B6' },
      pier: { every: 5, proud: 0.08, color: '#C2B8A4' },
    },
  },
  cloture: {
    pourquoi: 'la clôture basse d’une propriété ou d’un chantier: la barrière livrée, à sa taille',
    on: ['lisiere-cloture'],
    modules: [{ model: 'fence', links: ['w', 'e'] }],
  },
  rang: {
    pourquoi:
      'les rangs nord-sud du labour, sur la crête d’un billon sur deux (on marche dans le creux), assez fournis pour se lire de la caméra de jeu',
    on: ['labour'],
    every: { axis: 'x', step: 2 },
    modules: [{ model: 'field-row', links: ['n', 's'] }],
    scale: { across: 1.7, up: 1.6 },
  },
};

/**
 * Une sorte de lit de voie: un module d'un mètre (profil en travers, long de z) posé bout à bout
 * sous les rails et les traverses du jeu, le long du tracé réel des voies (`rails` de la carte).
 */
export interface TrackBedSort {
  readonly pourquoi: string;
  readonly model: string;
  /** Posé à moins de cette distance (m, le long de la voie) d'une bouche de tunnel; absent: partout. */
  readonly nearTunnel?: number;
  /**
   * Talus du profil (sommets à plus de `from` m de l'axe): il monte de rien à sa pleine hauteur
   * sur `ramp` m depuis le bout de la sorte, sans bout de talus coupé à l'endroit où elle commence.
   * Un talus est de la terre du coteau, pas un ouvrage: il prend la nature et la teinte du sol
   * qu'il recouvre, sa hauteur ondule de `swell` (part) le long de la voie, et son revers (au-delà
   * de la crête, à `crest` m de l'axe dans le modèle) s'étale de `spread` fois sa largeur, plus
   * ou moins selon l'endroit (ondulation de `wave` m): son pied se perd dans le pré au lieu de
   * tirer un trait droit.
   */
  readonly talus?: {
    readonly from: number;
    readonly ramp: number;
    readonly crest: number;
    readonly swell: number;
    readonly spread: readonly [number, number];
    readonly wave: number;
  };
}

/** Lits de voie: sortes (la première qui convient l'emporte) et pose sur le sol. */
export const TRACK_BED = {
  pourquoi:
    'le ballast qui porte les traverses, les fossés secs qui le drainent; en tranchée à l’approche du tunnel, la voie entre dans le coteau',
  sorts: [
    {
      pourquoi: 'les derniers mètres avant le tunnel: la voie est entaillée dans le coteau',
      model: 'rail-cutting',
      nearTunnel: 26,
      talus: { from: 3.15, ramp: 10, crest: 5.5, swell: 0.16, spread: [1.3, 2.5], wave: 19 },
    },
    {
      pourquoi: 'partout ailleurs: la voie au ras du pré, entre deux fossés',
      model: 'rail-bed',
    },
  ] as readonly TrackBedSort[],
  /**
   * Natures de sol où le lit se montre. Ailleurs (route d'un passage à niveau, quai, rue, cour,
   * ponceau, bâtiment), il n'est pas posé sous l'axe et ses sommets passent sous le sol.
   */
  over: [
    'voie',
    'herbe',
    'champ',
    'lisiere',
    'pre',
    'friche',
    'friche-rocheuse',
    'herbe-rase',
    'prairie-humide',
    'lande',
    'sous-bois',
    'hors-jeu',
  ] as readonly string[],
  /**
   * Fossés. Un fossé de voie draine le ballast: il est sec, tapissé d'herbe rase et de terre, sauf
   * là où le plan met de l'eau sous lui (nature en eau de la carte). Les modèles livrés le peignent
   * en eau: hors de l'eau du plan, il prend cette teinte. `bare`: natures sans herbe, où
   * l'épaulement prend la teinte et la matière du sol, au lieu d'un ruban d'herbe vive.
   */
  ditch: { dry: '#7a7648', bare: ['friche-rocheuse'] as readonly string[] },
  /** Longueur d'un module (m): ceux d'un tronçon sont étirés pour en couvrir la longueur exacte. */
  step: 1,
  /** Lit levé au-dessus du sol en relief (m): ses fossés ne se battent pas avec lui. */
  lift: 0.015,
  /**
   * Enfoncement (m) des sommets du bord extérieur et de ceux qui tombent hors des natures `over`:
   * le lit finit sous l'herbe, jamais en lame posée dessus.
   */
  sink: 0.12,
  /**
   * Deux voies qui se séparent (aiguillage): la seconde dans l'ordre de la carte garde son seul
   * ballast (`crown` m de l'axe) dans le lit de la première, levé de `above` m; ses fossés y
   * passent sous le sol.
   */
  junction: { crown: 1.62, above: 0.008 },
  /**
   * Petits repères posés au bord de la voie (la grue à eau, le sémaphore: emprise de `small` m de
   * côté au plus): le fossé et l'épaulement s'arrêtent sous leur pied, grandi de `margin` m, au
   * lieu de passer dessous.
   */
  clear: { small: 3, margin: 0.25 },
  /** Lissage de la direction de la voie aux angles du tracé (m de part et d'autre). */
  smooth: 1.5,
} as const;

/** Comment un repère s'oriente, d'après les données du lieu. */
export type LandmarkFacing =
  /** Avant (+z) vers le point le plus proche d'une voie à ciel ouvert. */
  | { readonly rule: 'toward-rail' }
  /** Axe z le long de la voie à ciel ouvert la plus proche, avant tourné vers elle (bouche d'un tunnel). */
  | { readonly rule: 'along-rail' }
  /** Axe x le long de l'eau autour du repère (`radius` cases), avant (+z) vers le sud (la caméra). */
  | { readonly rule: 'along-water'; readonly radius: number }
  /** Cap fixe (radians): la face que le modèle montre déjà au sud. */
  | { readonly rule: 'fixed'; readonly yaw: number };

/** Le modèle d'une nature de repère, sa pose et son emprise. */
export interface LandmarkLook {
  readonly pourquoi: string;
  readonly model: string;
  readonly facing: LandmarkFacing;
  /** Cap arrondi au quart de tour le plus proche (un ouvrage parallèle au bourg). */
  readonly snap?: boolean;
  /** Enfoncement sous le sol (m), en plus de celui du relief: rien ne flotte sur une pente. */
  readonly sink: number;
  /** Mis à la hauteur du repère (`height` de la carte) au lieu de la sienne. */
  readonly fitHeight?: boolean;
  /**
   * Pied drapé sur le relief (m): les sommets plus bas que cette hauteur suivent le sol sous eux
   * (en plein au ras du sol, plus du tout à cette hauteur). Un grand modèle (un coteau) se raccorde
   * ainsi au terrain tout autour, sans lame qui flotte ni bord enterré trop bas.
   */
  readonly drape?: number;
  /** Le coteau où l'ouvrage est bâti, autour de lui (`coteau.ts`). Rendu seulement. */
  readonly slope?: HillSlope;
  /**
   * Le sol des abords va jusqu'au pied de l'ouvrage: autour du repère (`radius` m), les cases
   * `over` à `cells` cases au plus de la nature `nature` la prennent. Rendu seulement.
   */
  readonly forecourt?: {
    readonly nature: string;
    readonly over: readonly string[];
    readonly cells: number;
    readonly radius: number;
  };
}

/** Natures de repère (`landmarks.kind` de la carte) dessinées par un modèle livré. */
export const LANDMARK_LOOKS: Readonly<Record<string, LandmarkLook>> = {
  'chateau-d-eau': {
    pourquoi: 'réservoir des locomotives: sa vidange regarde la voie',
    model: 'water-tower',
    facing: { rule: 'toward-rail' },
    snap: true,
    sink: 0.1,
  },
  'grue-a-eau': {
    pourquoi:
      'en face du château d’eau, au bord de la voie: son bras pivote au-dessus de la locomotive',
    model: 'water-crane',
    facing: { rule: 'toward-rail' },
    snap: true,
    sink: 0.05,
  },
  signal: {
    pourquoi: 'le sémaphore montre son bras à la voie qu’il ferme',
    model: 'semaphore',
    facing: { rule: 'toward-rail' },
    snap: true,
    sink: 0.1,
  },
  roue: {
    pourquoi: 'la roue tourne dans le courant: son axe en travers du bief, sa face au sud',
    model: 'mill-wheel',
    facing: { rule: 'along-water', radius: 6 },
    snap: true,
    sink: 0,
  },
  portail: {
    pourquoi: 'la voie entre dans l’arc: la bouche regarde la ligne qui arrive',
    model: 'tunnel-portal',
    facing: { rule: 'along-rail' },
    sink: 0.3,
    drape: 3,
    // Le gravier de la tranchée bute sur les ailes et sur le coteau: une bande d'herbe entre les
    // deux se lirait comme un pré où l'on devrait marcher.
    forecourt: { nature: 'friche-rocheuse', over: ['hors-jeu'], cells: 3, radius: 15 },
    slope: {
      pourquoi:
        'la voie est entaillée dans le coteau: la terre coupée tient à sa pente, haute contre l’ouvrage, plus basse en s’éloignant; elle dit aussi qu’on ne passe pas',
      over: ['hors-jeu'],
      height: 4.2,
      reach: 40,
      toward: [0, 1],
      behind: 14,
      pitch: 1,
      toe: 0.75,
      smooth: 1.5,
    },
  },
  pigeonnier: {
    pourquoi: 'la lucarne d’envol est au sud, au soleil',
    model: 'dovecote',
    facing: { rule: 'fixed', yaw: 0 },
    sink: 0.1,
  },
};
