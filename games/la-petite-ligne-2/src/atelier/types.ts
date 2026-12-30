/**
 * L'Atelier (outils A1 et A2 de `docs/production/atelier.md`): ce que la page expose sous
 * `window.atelier` et ce que le pilote (`outils/atelier/`) échange avec elle. Tout ici est du JSON
 * simple: une commande, une image et un diagnostic. Les noms des champs sont en français, ce sont
 * les textes que les membres tapent et lisent.
 *
 * Repère: quand un intérieur est ouvert, toutes les coordonnées données et rendues sont celles de
 * l'intérieur (comme dans son fichier `interieurs/<id>.json`); quand un lieu est ouvert, celles
 * de la carte du lieu. x vers l'est, y vers le sud, en mètres. Rotation en quarts de tour: 0
 * façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest.
 */

export type Quarter = 0 | 1 | 2 | 3;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** `jeu`: la caméra du jeu; `dessus`: plan à l'échelle; `libre`: orbite; `oeil`: à hauteur d'œil. */
export type ViewKind = 'jeu' | 'dessus' | 'libre' | 'oeil';
export const VIEW_KINDS: readonly ViewKind[] = ['jeu', 'dessus', 'libre', 'oeil'];

export const SEASON_NAMES = ['printemps', 'ete', 'automne', 'hiver'] as const;
export type SeasonName = (typeof SEASON_NAMES)[number];

export const WEATHER_NAMES = ['clair', 'couvert', 'pluie', 'brume', 'neige', 'orage'] as const;
export type WeatherName = (typeof WEATHER_NAMES)[number];

/** Valeur d'un fait de progression (`progress.memory`). */
export type FactValue = string | number | boolean;

/**
 * Le moment de la partie à montrer. Tout est facultatif: ce qui manque garde sa valeur courante
 * (au départ: jour 1, 12 h, temps clair, acte 1, pièces et verrous tels qu'au début de la partie).
 */
export interface MomentOptions {
  /**
   * Acte de l'histoire du lieu: les suites principales des actes précédents sont tenues pour
   * finies et leurs faits (`remember`) sont posés. Approximation à plat, sans les choix des
   * joueurs: les instantanés du robot (outil D2) donneront les vrais états.
   */
  readonly acte?: number;
  /** Jour de la partie (1: premier lundi du printemps); avec `saison`, jour dans la saison. */
  readonly jour?: number;
  /** `hh:mm`, ou minutes depuis minuit. */
  readonly heure?: string | number;
  readonly saison?: SeasonName;
  readonly meteo?: WeatherName;
  /** Faits de progression posés en plus (clé de `progress.memory`, valeur). */
  readonly faits?: Readonly<Record<string, FactValue>>;
  /** Pièces de logement restaurées: `depart`, `toutes`, ou la liste des pièces. */
  readonly pieces?: 'depart' | 'toutes' | readonly string[];
  /** Verrous d'histoire levés: `depart`, `tous`, ou la liste des verrous. */
  readonly verrous?: 'depart' | 'tous' | readonly string[];
}

/** Le moment en vigueur, tel que le diagnostic le rend. */
export interface MomentReport {
  readonly acte: number;
  readonly jour: number;
  readonly heure: string;
  readonly saison: SeasonName;
  readonly meteo: WeatherName;
  readonly pieces: 'depart' | 'toutes' | readonly string[];
  readonly verrous: 'depart' | 'tous' | readonly string[];
  readonly faits: Readonly<Record<string, FactValue>>;
}

export interface CameraOptions {
  readonly vue?: ViewKind;
  /** Point visé au sol (repère ouvert). Absent: le milieu de la pièce, ou le point d'arrivée du lieu. */
  readonly cible?: Point;
  /** Objet visé (son identifiant): la cible devient son centre. */
  readonly objet?: string;
  /** Largeur de vue au sol (m). Absente: celle du jeu (`jeu`), ou ce qui cadre l'espace. */
  readonly largeur?: number;
  /** Lacet en degrés: 0, le haut de l'écran est au nord; 90, à l'est. */
  readonly lacet?: number;
  /** Plongée en degrés au-dessus de l'horizon (vue `libre`; 90: à la verticale). */
  readonly hauteur?: number;
  /** Vue `oeil`: le témoin dont on prend le regard (0 ou 1). Absent: la cible et le lacet. */
  readonly temoin?: 0 | 1;
}

export interface CameraReport {
  readonly vue: ViewKind;
  readonly cible: Point;
  readonly lacet: number;
  readonly hauteur: number;
  readonly largeur: number;
  /** Pixels par mètre au sol, le long de l'axe horizontal de l'écran. */
  readonly pxParMetre: number;
  /** Rectangle du sol dans le cadre (repère ouvert), borné à l'espace ouvert. */
  readonly cadre: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  };
}

/** Un personnage témoin: debout à un point, assis ou couché sur un meuble, ou rangé. */
export type WitnessOptions =
  | {
      readonly temoin?: 0 | 1;
      readonly pose: 'debout';
      readonly x: number;
      readonly y: number;
      readonly cap?: number;
      /** Geste joué (clip de body.glb, `dig`, `wash`...) et instant où le figer (s, 0 par défaut). */
      readonly geste?: string;
      readonly instant?: number;
      /** Objet de la case choisie de la barre (l'outil paraît dans la main), absent: mains vides. */
      readonly enMain?: string;
      /** Vitesse au sol (m/s): le témoin marche ou court dans cette pose, 0 par défaut. */
      readonly vitesse?: number;
    }
  | {
      readonly temoin?: 0 | 1;
      /** `a-bord`: `objet` est un véhicule de voie du lieu (la draisine), sorti à son départ. */
      readonly pose: 'assis' | 'couche' | 'a-bord';
      readonly objet: string;
      readonly place?: number;
    }
  | { readonly temoin?: 0 | 1; readonly pose: 'range' };

export interface WitnessReport {
  readonly temoin: 0 | 1;
  readonly pose: 'debout' | 'assis' | 'couche' | 'range';
  /** Où est le corps selon la simulation (repère ouvert), `null` s'il est rangé. */
  readonly x: number | null;
  readonly y: number | null;
  /** Cap en degrés: 0 vers l'est, 90 vers le sud. */
  readonly cap: number | null;
  readonly objet: string | null;
  readonly place: number | null;
  /** Hauteur de l'assise ou du couchage (m), d'après la fiche et le modèle. */
  readonly assise: number | null;
  readonly alertes: readonly string[];
}

/** D'où vient un objet: le fichier de données qui le pose (chemin relatif à `donnees/`). */
export interface ObjectSource {
  readonly fichier: string;
  /** `objects` d'une carte ou d'un intérieur, `furnished` d'un logement. */
  readonly liste: 'objects' | 'furnished';
  readonly index: number;
}

/** La fiche d'un objet posé (meuble, élément du décor). */
export interface ObjectSheet {
  readonly id: string;
  readonly type: string;
  readonly nom: string;
  readonly modele: string;
  /** Centre de l'emprise (repère ouvert). */
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  /** Emprise au sol une fois tourné (m): `l` le long de x, `p` le long de y. */
  readonly emprise: { readonly l: number; readonly p: number };
  readonly solide: boolean;
  /** Couche de pose: `sol`, `tapis`, `dessus` (sur un meuble), `mur`. */
  readonly couche: 'sol' | 'tapis' | 'dessus' | 'mur' | 'plafond';
  readonly briques: readonly string[];
  /** Posé sur ce meuble, ou à cette hauteur (m). */
  readonly sur?: string | number;
  readonly groupe?: string;
  /** Faux: meuble conditionné (`when`) absent au moment choisi. */
  readonly present: boolean;
  /** Intérieur où il se trouve, `null`: dehors. */
  readonly espace: string | null;
  readonly pourquoi?: string;
  /** `null`: objet déduit (porte posée d'office à un seuil), qui ne se modifie pas. */
  readonly source: ObjectSource | null;
}

/** Un mur ou un côté, par point cardinal (nord en haut du plan, y vers le sud). */
export type Side = 'nord' | 'est' | 'sud' | 'ouest';
export const SIDES: readonly Side[] = ['nord', 'est', 'sud', 'ouest'];

/** Côté d'un voisin: cardinal, ou relatif à sa façade (devant, derrière, à sa gauche, à sa droite). */
export type NeighbourSide = Side | 'devant' | 'derriere' | 'gauche' | 'droite';
export const NEIGHBOUR_SIDES: readonly NeighbourSide[] = [
  ...SIDES,
  'devant',
  'derriere',
  'gauche',
  'droite',
];

/** Coin d'une pièce, ou son centre. */
export type Corner = 'centre' | 'nord-ouest' | 'nord-est' | 'sud-ouest' | 'sud-est';
export const CORNERS: readonly Corner[] = [
  'centre',
  'nord-ouest',
  'nord-est',
  'sud-ouest',
  'sud-est',
];

/**
 * Une place dite en relations plutôt qu'en coordonnées: l'Atelier la résout (`relations.ts`) et
 * rend les coordonnées trouvées avec l'explication. Tout est facultatif et se combine: la base
 * (`sur`, `aCoteDe`, `piece`, sinon x et y ou la place actuelle), puis le mur (qui fixe la
 * profondeur), puis le décalage, puis l'aimantation.
 */
export interface Placement {
  /** Dos à ce mur (de la pièce nommée par `piece`, sinon de l'intérieur). */
  readonly contreMur?: Side;
  /** Position du centre le long du mur, en m depuis son bout ouest ou nord; `milieu` par défaut. */
  readonly leLong?: number | 'milieu';
  /** À côté de ce meuble, du côté `cote` (est par défaut), à `ecart` m de son bord (0 par défaut). */
  readonly aCoteDe?: string;
  readonly cote?: NeighbourSide;
  readonly ecart?: number;
  /** Tourné vers ce meuble (sa façade le regarde). */
  readonly faceA?: string;
  /** Posé sur le plateau de ce meuble (au centre, puis `decaler`). */
  readonly sur?: string;
  /** Dans cette pièce (nom de `pieces` du plan), à ce coin ou au centre. */
  readonly piece?: string;
  readonly coin?: Corner;
  /** Un pas dans une direction, en m, appliqué à la fin. */
  readonly decaler?: { readonly vers: Side; readonly m: number };
  /** Faux: pas d'aimantation (demi-case, murs, bords des voisins). Vrai par défaut. */
  readonly aimanter?: boolean;
}

/** Comment une place dite en relations a été résolue (repère ouvert). */
export interface PlacementReport {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly sur?: string;
  /** Les étapes, en français: « dos au mur est: x = 5,5 », « aimanté au bord de cafe-table-2 ». */
  readonly explication: readonly string[];
  /** Ce qui reste douteux: chevauchement d'un voisin, hors de la pièce. */
  readonly alertes: readonly string[];
}

/**
 * Une modification en mémoire, telle qu'un membre la tape. Les coordonnées sont dans le repère
 * ouvert (intérieur ou lieu). `interieur` ne sert qu'à `poser` sans rien d'ouvert. `place` dit la
 * position en relations (x et y deviennent alors facultatifs).
 */
export type Operation =
  | {
      readonly op: 'poser';
      readonly id: string;
      readonly type: string;
      readonly x?: number;
      readonly y?: number;
      readonly rotation?: Quarter;
      readonly pourquoi?: string;
      readonly sur?: string | number;
      readonly groupe?: string;
      /**
       * Condition de présence nommée (`dehors/conditions.json` du plan: une fête, un fait de
       * l'histoire), écrite en `quand` à l'enregistrement. Dehors seulement; en mémoire l'objet
       * reste montré, il suit sa condition une fois enregistré.
       */
      readonly quand?: string;
      /** Intérieur visé (repère de cet intérieur); absent: l'espace ouvert. */
      readonly interieur?: string;
      /** Lieu visé; absent: le lieu ouvert. */
      readonly lieu?: string;
      readonly place?: Placement;
    }
  | {
      readonly op: 'deplacer';
      readonly id: string;
      /** Nouvelle position, ou décalage (`dx`, `dy`) depuis l'actuelle. */
      readonly x?: number;
      readonly y?: number;
      readonly dx?: number;
      readonly dy?: number;
      readonly rotation?: Quarter;
      readonly lieu?: string;
      /** Nouveau « pourquoi », si la raison de la place change avec elle. */
      readonly pourquoi?: string;
      /**
       * Condition de présence nommée (`dehors/conditions.json` du plan: une fête, un fait de
       * l'histoire), écrite (ou remplacée) en `quand` à l'enregistrement. Dehors seulement; en mémoire l'objet
       * reste montré, il suit sa condition une fois enregistré.
       */
      readonly quand?: string;
      readonly place?: Placement;
    }
  | {
      readonly op: 'tourner';
      readonly id: string;
      /** Rotation visée, ou nombre de quarts de tour à ajouter (`quarts`, 1 par défaut). */
      readonly rotation?: Quarter;
      readonly quarts?: number;
      readonly lieu?: string;
      /** Tourné vers ce meuble. */
      readonly faceA?: string;
    }
  | { readonly op: 'retirer'; readonly id: string; readonly lieu?: string };

/**
 * La même modification, résolue contre la source: le fichier de données touché et les valeurs
 * dans le repère de CE fichier (celui d'un intérieur pour ses meubles, celui du lieu pour la carte
 * et les logements). C'est la liste que la mission d'édition (outil A3) écrira dans la source.
 */
export type SourceOperation =
  | {
      readonly op: 'poser';
      readonly fichier: string;
      readonly liste: 'objects';
      readonly objet: {
        readonly id: string;
        readonly type: string;
        readonly x: number;
        readonly y: number;
        readonly rotation: Quarter;
        readonly pourquoi?: string;
        readonly on?: string | number;
        readonly group?: string;
        /** Condition de présence nommée du plan (dehors seulement), pour l'enregistrement. */
        readonly quand?: string;
      };
    }
  | {
      readonly op: 'deplacer';
      readonly fichier: string;
      readonly liste: 'objects' | 'furnished';
      /** Identifiant dans `objects`; pour `furnished` (sans identifiant), son rang. */
      readonly id: string;
      readonly index: number;
      readonly x: number;
      readonly y: number;
      readonly rotation: Quarter;
      /**
       * La place et le sens que la page montrait avant l'opération: ce qu'elle n'a pas changé
       * n'est pas réécrit, le plan peut être plus récent que la page.
       */
      readonly avant?: { readonly x: number; readonly y: number; readonly rotation: Quarter };
      /** Meuble de départ d'un logement: son type, pour le reconnaître si la liste a bougé. */
      readonly prop?: string;
      /** Meuble de départ: la page en montrait d'autres du même type. */
      readonly jumeaux?: true;
      /** Nouveau « pourquoi » (meubles de `objects` seulement). */
      readonly pourquoi?: string;
      /** Condition de présence nommée du plan (dehors seulement), pour l'enregistrement. */
      readonly quand?: string;
    }
  | {
      readonly op: 'retirer';
      readonly fichier: string;
      readonly liste: 'objects' | 'furnished';
      readonly id: string;
      readonly index: number;
      /** Meuble de départ d'un logement: son type, pour le reconnaître si la liste a bougé. */
      readonly prop?: string;
      readonly jumeaux?: true;
      /** Meuble de départ: où la page le montrait. */
      readonly avant?: { readonly x: number; readonly y: number; readonly rotation: Quarter };
    };

export interface ApplyReport {
  /** Opérations appliquées par cet appel, résolues contre la source. */
  readonly appliquees: readonly SourceOperation[];
  /** Toutes les opérations en mémoire depuis l'ouverture de la page. */
  readonly total: number;
  /** Fiches des objets touchés après l'opération (`null`: retiré). */
  readonly objets: readonly (ObjectSheet | { readonly id: string; readonly retire: true })[];
  /** Ce que le contrôle des données dit de l'ensemble après les opérations. */
  readonly alertes: readonly string[];
  /** Les places dites en relations, résolues en coordonnées (repère ouvert). */
  readonly resolutions: readonly PlacementReport[];
}

/** Ce que l'on demande à `places`: un type de meuble, ses rotations, une pièce. */
export interface PlacesOptions {
  readonly type: string;
  /** Une rotation, ou toutes (défaut). */
  readonly rotation?: Quarter | 'toutes';
  /** Nom d'une pièce du plan: seules ses places comptent. */
  readonly piece?: string;
  /** Meuble déjà posé que l'on cherche à déplacer: il ne gêne pas ses propres places. */
  readonly pour?: string;
  /** Places listées au plus (les mieux classées d'abord). */
  readonly max?: number;
}

/** Une place où le meuble tient (repère ouvert), avec ce qui la classe. */
export interface PlaceCandidate {
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly score: number;
  /** Ce qui la recommande: « dos au mur nord », « dans la pièce salle », « coin ». */
  readonly notes: readonly string[];
}

export interface PlacesReport {
  readonly type: string;
  readonly espace: string;
  readonly piece: string | null;
  readonly essais: number;
  readonly possibles: number;
  /** Raisons des refus, avec leur nombre. */
  readonly refus: Readonly<Record<string, number>>;
  readonly places: readonly PlaceCandidate[];
  readonly duree: number;
}

/** Un diagnostic du contrôle de cohérence, tel que le pilote le passe à `comparer`. */
export interface CoherenceNote {
  readonly niveau: 'erreur' | 'alerte';
  readonly message: string;
  readonly meuble?: string;
}

/** Un changement en attente, objet par objet (repère ouvert). */
export interface ChangeLine {
  readonly id: string;
  readonly genre: 'pose' | 'deplace' | 'tourne' | 'retire' | 'pourquoi';
  readonly texte: string;
  /** Intérieur où il a lieu, `null`: le dehors. */
  readonly espace: string | null;
}

export interface CompareReport {
  readonly espace: string;
  readonly changements: readonly ChangeLine[];
  readonly controle: readonly CoherenceNote[];
  readonly operations: number;
  readonly duree: number;
}

/** Réglages des calques qui en ont. */
export interface LayerParams {
  /** Calque `pose`: type de meuble essayé et sa rotation. */
  readonly poseType?: string;
  readonly poseRotation?: Quarter;
  /** Calque `echelle`: où poser les silhouettes (repère ouvert). Absent: à la cible. */
  readonly silhouettes?: readonly Point[];
  /** Calque `places`: les places trouvées (repère de la carte du lieu) et le type essayé. */
  readonly places?: { readonly type: string; readonly liste: readonly PlaceCandidate[] };
  /** Calque `changements`: objets à entourer (posés, déplacés) et emprises d'avant (repère carte). */
  readonly changements?: {
    readonly ids: readonly string[];
    readonly anciennes: readonly {
      readonly id: string;
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
    }[];
  };
}

/** Ce qu'un calque rapporte: des compteurs, des listes courtes, ses alertes. */
export interface LayerReport {
  readonly alertes?: readonly string[];
  readonly [key: string]: unknown;
}

export interface ViewOptions {
  /** Lieu ou intérieur (`aubrune`, `maison-rdc`, `aubrune/maison-rdc`). Absent: celui déjà ouvert. */
  readonly lieu?: string;
  readonly moment?: MomentOptions;
  readonly camera?: CameraOptions;
  /** Calques à afficher (les autres s'éteignent). Absent: ceux déjà allumés. */
  readonly calques?: readonly string[];
  readonly reglages?: LayerParams;
  /** Taille de l'image en points. Absente: celle en cours. */
  readonly taille?: { readonly largeur: number; readonly hauteur: number };
  /**
   * La vraie interface du jeu par-dessus (HUD, bulles des habitants, barre), vue par le témoin 0.
   * Le canevas ne la contient pas: l'image est une capture de la page (`outils/atelier/serveur.ts`).
   */
  readonly interface?: boolean;
  /**
   * L'eau, le vent et les nuages au même instant à chaque fois: deux images du même endroit se
   * comparent alors point par point. L'horloge part de zéro: la session rouvre sa page d'abord.
   */
  readonly fige?: boolean;
}

/** Un objet dans le cadre, tel que le diagnostic le liste. */
export interface FramedObject {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rot: Quarter;
}

export interface Diagnostic {
  readonly lieu: string;
  /** Intérieur ouvert, `null`: le dehors. */
  readonly interieur: string | null;
  /** Origine du repère ouvert sur la carte du lieu. */
  readonly origine: Point;
  readonly moment: MomentReport;
  readonly camera: CameraReport;
  readonly calques: Readonly<Record<string, LayerReport>>;
  /** Objets dont le centre est dans le cadre (60 au plus, les plus proches de la cible d'abord). */
  readonly objets: readonly FramedObject[];
  readonly objetsHorsListe: number;
  readonly temoins: readonly WitnessReport[];
  readonly alertes: readonly string[];
  /** Opérations en mémoire. */
  readonly operations: number;
  /** Écart maximal (points) entre le tracé des calques et la projection du moteur: 0 attendu. */
  readonly calage: number;
  /** Images rendues et durée (ms) pour stabiliser la vue. */
  readonly images: number;
  readonly duree: number;
}

export interface PlancheOptions {
  readonly lieu?: string;
  readonly moment?: MomentOptions;
  /** Dehors: centre et rayon (m) de l'endroit. Dans un intérieur: toute la pièce. */
  readonly cible?: Point;
  readonly rayon?: number;
}

export interface StateReport {
  readonly pret: boolean;
  readonly lieu: string | null;
  readonly interieur: string | null;
  readonly moment: MomentReport | null;
  readonly camera: CameraOptions;
  readonly calques: readonly string[];
  readonly taille: { readonly largeur: number; readonly hauteur: number };
  readonly operations: number;
  /** Le lieu ouvert vient d'une copie périmée (`STALE_PLACES`): ce qu'il faut savoir et lancer. */
  readonly avis: string | null;
  readonly lieux: readonly { readonly id: string; readonly interieurs: readonly string[] }[];
  readonly calquesConnus: readonly { readonly id: string; readonly titre: string }[];
}

// ---------------------------------------------------------------------------------------------
// Catalogue des meubles (outil C2): les fiches lues et mesurées sous Node
// (`outils/atelier/catalogue.ts`), puis montrées par la page à la même échelle.

export type CatalogueSide = 'front' | 'back' | 'left' | 'right';

/** Un constat du contrôle des fiches: la règle (`donnees-src/pose/mesures.json`), sa gravité. */
export interface CatalogueFinding {
  readonly regle: string;
  readonly gravite: 'erreur' | 'alerte';
  readonly message: string;
}

/** Un meuble du catalogue: sa fiche, son modèle mesuré, ses ancres et ses constats. */
export interface CatalogueEntry {
  readonly type: string;
  readonly nom: string;
  /** Famille de pose (`donnees-src/pose/familles.json`), `null`: fiche sans règle de pose. */
  readonly famille: string | null;
  readonly modele: string;
  /** Mesures du modèle livré (m: largeur le long de la façade, profondeur, hauteur); `null`: absent. */
  readonly dims: { readonly l: number; readonly p: number; readonly h: number } | null;
  /** Emprise déclarée en cases de 1 m, façade au sud (`size` de la fiche). */
  readonly emprise: { readonly l: number; readonly p: number };
  readonly solide: boolean;
  /** `placeable` de la fiche: le joueur le pose et le déplace en mode déco. */
  readonly deplacable: boolean;
  readonly briques: readonly string[];
  /** Assise réelle (dessus, bord avant depuis le milieu, places) et d'où vient sa hauteur. */
  readonly assise: {
    readonly hauteur: number;
    readonly avant: number;
    readonly places: number;
    readonly source: 'fiche' | 'modele' | 'dessus' | 'provisoire';
  } | null;
  readonly couchage: { readonly places: number } | null;
  /** Plateau résolu (m): hauteur, largeur le long de la façade, profondeur, décalage vers la façade. */
  readonly plateau: {
    readonly hauteur: number;
    readonly largeur: number;
    readonly profondeur: number;
    readonly decalage: number;
  } | null;
  readonly appui: string;
  readonly usage: readonly CatalogueSide[] | null;
  readonly degagement: Readonly<Record<CatalogueSide, number>>;
  readonly haut: boolean;
  /** Exemplaires posés dans Aubrune (carte, intérieurs, mobilier de départ des logements). */
  readonly poses: number;
  readonly constats: readonly CatalogueFinding[];
}

/** Une planche du catalogue à rendre: une famille (ou un tri), ou la fiche d'un seul meuble. */
export interface CatalogueRequest {
  readonly mode: 'planche' | 'fiche';
  readonly titre: string;
  readonly entrees: readonly CatalogueEntry[];
  /** Taille de l'humain témoin, rappelée sur l'image (m). */
  readonly humain: number;
}

/** Ce qu'une planche montre et où (points de l'image), pour la relire sans l'image. */
export interface CatalogueReport {
  readonly titre: string;
  readonly mode: 'planche' | 'fiche';
  /** Échelle commune: points par mètre au sol, en largeur (les hauteurs suivent la règle dessinée). */
  readonly pxParMetre: number;
  readonly vue: { readonly lacet: number; readonly hauteur: number };
  readonly taille: { readonly largeur: number; readonly hauteur: number };
  readonly cases: readonly {
    readonly type: string;
    readonly vue: string;
    readonly cadre: {
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
    };
    /** Boîte du modèle à l'écran (points), `null` sans modèle. */
    readonly modele: {
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
    } | null;
    readonly temoins: readonly string[];
    readonly ancres: readonly string[];
    readonly constats: number;
  }[];
  readonly alertes: readonly string[];
  readonly images: number;
  readonly duree: number;
}

/** `window.atelier`: tout ce que le pilote et le panneau savent faire. */
export interface AtelierApi {
  readonly version: 1;
  /** Ouvre un lieu ou un intérieur à un moment (sans rien dessiner: voir `pret`). */
  ouvrir(lieu: string, moment?: MomentOptions): StateReport;
  /** Change le moment sans changer d'endroit. */
  moment(options: MomentOptions): MomentReport;
  camera(options: CameraOptions): CameraOptions;
  /** Allume exactement ces calques; rend la liste en vigueur. */
  calques(names: readonly string[], reglages?: LayerParams): readonly string[];
  temoin(options: WitnessOptions): WitnessReport;
  /** Sélectionne par identifiant, ou par un point de l'image (`px`, `py`); `null`: rien. */
  selection(
    target: string | { readonly px: number; readonly py: number } | null,
  ): ObjectSheet | null;
  /** Objets de l'espace ouvert; `pres`: dans un rayon `r` autour d'un point. */
  objets(filter?: { readonly pres?: Point & { readonly r: number } }): readonly ObjectSheet[];
  appliquer(operations: readonly Operation[]): ApplyReport;
  /** Les opérations en mémoire, résolues contre la source (la liste à enregistrer). */
  operations(): readonly SourceOperation[];
  /** Oublie toutes les opérations: retour aux données du dépôt. */
  reinitialiser(): StateReport;
  /** Défait la dernière opération en attente; rend le nombre qui reste. */
  annuler(): { readonly operations: number; readonly defaite: SourceOperation | null };
  /** Toutes les places où un meuble tient dans l'intérieur ouvert, classées, et leur image. */
  places(
    options: PlacesOptions,
    format?: ImageFormat,
  ): Promise<{ readonly diagnostic: PlacesReport; readonly image: string }>;
  /** Avant et après les opérations en attente, côte à côte, avec la liste des changements. */
  comparer(
    controle?: readonly CoherenceNote[],
    format?: ImageFormat,
  ): Promise<{ readonly diagnostic: CompareReport; readonly image: string }>;
  taille(largeur: number, hauteur: number): void;
  /** Modèles chargés, tuiles construites, image stabilisée, calques tracés: le diagnostic. */
  pret(): Promise<Diagnostic>;
  /** L'image en cours (rendu et calques), adresse `data:` (PNG par défaut). À appeler après `pret`. */
  capturer(format?: ImageFormat): string;
  /** Tout d'un coup: ouvrir, cadrer, allumer, stabiliser, capturer. */
  voir(
    options: ViewOptions,
    format?: ImageFormat,
  ): Promise<{ readonly diagnostic: Diagnostic; readonly image: string }>;
  /** La planche d'un endroit: plan à l'échelle, quatre vues de trois quarts, caméra du jeu. */
  planche(
    options: PlancheOptions,
    format?: ImageFormat,
  ): Promise<{ readonly diagnostic: Diagnostic; readonly image: string }>;
  /** Une planche du catalogue des meubles (outil C2), dans une salle d'exposition éphémère. */
  catalogue(
    demande: CatalogueRequest,
    format?: ImageFormat,
  ): Promise<{ readonly diagnostic: CatalogueReport; readonly image: string }>;
  etat(): StateReport;
}

/** Format des images rendues: PNG sans perte, ou WebP léger pour les exemples versionnés. */
export type ImageFormat = 'png' | 'webp';

/** Compteurs du moteur après la dernière image, pour mesurer l'outil lui-même. */
export interface EngineReport {
  readonly appels: number;
  readonly triangles: number;
  /** Programmes compilés par le moteur (`renderer.info.programs`). */
  readonly programmes: number;
  readonly tuiles: number;
  readonly pret: boolean;
}

/**
 * Ce que le pilote (`outils/atelier/serveur.ts`) appelle en plus, hors du contrat des membres:
 * rejouer des opérations déjà résolues après un rechargement de la page, et lire le moteur.
 */
export interface AtelierPilotHooks {
  rejouer(operations: readonly SourceOperation[]): {
    /** Celles qui ne tiennent plus, entières, avec la raison; les autres restent à l'écran. */
    readonly tombees: readonly { readonly op: SourceOperation; readonly why: string }[];
  };
  mesures(): EngineReport | null;
}

declare global {
  interface Window {
    atelier?: AtelierApi;
    atelierPilote?: AtelierPilotHooks;
  }
}
