/**
 * Réglages des immeubles de ville (ADR 0027, décision C: façades plates, fenêtres peintes). Un
 * bâtiment du plan qui porte un gabarit `immeuble` (champ `form` de la carte) est dessiné ainsi:
 * chaque face est coupée en lots de façade (un immeuble de rapport chacun, à la largeur d'une
 * parcelle de ville), chaque lot est un seul quadrilatère peint, répété par travée et par étage.
 * Le relief se limite à ce qui dépasse: corniche, bandeau du rez-de-chaussée, acrotère. Valeurs de
 * rendu seulement, réglables par le directeur artistique; les couleurs sont celles du nuancier de
 * la bible (`nuancier-v02.json`, `lieux.hautefonte`), ton clair (celui que la lumière assombrit).
 */
import type { FacadeStyle } from '../../donnees/schemas/immeubles';

/** Une variante de façade: teintes et proportions de sa travée, peintes dans l'atlas. */
export interface FacadeLook {
  /** Largeur visée d'une travée (m): le lot en compte un nombre entier, la plus proche possible. */
  readonly bay: number;
  /** Mur, encadrements et bandeaux, trait encré. */
  readonly wall: string;
  readonly trim: string;
  readonly line: string;
  /** Vitre de jour, volets (`null`: pas de volets), boiserie des portes. */
  readonly glass: string;
  readonly shutter: string | null;
  readonly wood: string;
  /** Bandeau d'enseigne au-dessus des vitrines. */
  readonly sign: string;
  /** Joints peints du mur: assises de pierre, rangs de brique, ou rien (enduit). */
  readonly joints: 'assises' | 'briques' | 'aucun';
  /** Fenêtre d'étage (m): largeur, hauteur, appui au-dessus du plancher. */
  readonly window: { readonly width: number; readonly height: number; readonly sill: number };
}

export const FACADE_LOOKS: Readonly<Record<FacadeStyle, FacadeLook>> = {
  'pierre-blonde': {
    bay: 3.6,
    wall: '#EADDBE',
    trim: '#F4EAD2',
    line: '#5A4E3E',
    glass: '#5F7B88',
    shutter: '#5E8A72',
    wood: '#6B4A33',
    sign: '#3F6453',
    joints: 'assises',
    window: { width: 1.25, height: 2.15, sill: 0.8 },
  },
  'pierre-grise': {
    bay: 3.3,
    wall: '#D8D3C7',
    trim: '#ECE8DE',
    line: '#4E4A44',
    glass: '#566E7C',
    shutter: null,
    wood: '#4F3B2E',
    sign: '#D4A33E',
    joints: 'assises',
    window: { width: 1.15, height: 2.05, sill: 0.85 },
  },
  brique: {
    bay: 3.4,
    wall: '#C67A5E',
    trim: '#EADDBE',
    line: '#4A2C24',
    glass: '#5A707A',
    shutter: '#8C99A3',
    wood: '#3F6453',
    sign: '#C5443D',
    joints: 'briques',
    window: { width: 1.2, height: 2.0, sill: 0.85 },
  },
  'enduit-ocre': {
    bay: 3.8,
    wall: '#E4C894',
    trim: '#F2E4C4',
    line: '#5B4630',
    glass: '#617A84',
    shutter: '#A35A44',
    wood: '#5E3F2C',
    sign: '#5E8A72',
    joints: 'aucun',
    window: { width: 1.3, height: 2.2, sill: 0.8 },
  },
};

export const CITY_SETTINGS = {
  /** Hauteur du rez-de-chaussée commercial (m), `10-ressenti-metropole.md` 1.1. */
  groundFloor: 4.2,
  /** Hauteur d'étage admise (m): au-delà, le gabarit est incohérent et l'étage est borné. */
  floorRange: [2.6, 5.2] as const,
  /** Lot de façade: largeur visée et plus petite largeur (m); une face plus courte fait un lot. */
  lot: { target: 14, min: 8 },
  /** Corniche en saillie (m), au sommet de chaque face. */
  cornice: { height: 0.55, depth: 0.4, color: '#F2E8D2' },
  /** Bandeau en saillie au-dessus du rez-de-chaussée (m). */
  band: { height: 0.24, depth: 0.14 },
  /**
   * Toit de zinc à faible pente, en croupe (quatre pans, ni pignon ni mur au-dessus de la
   * corniche): faîtage en part du petit côté, borné (m), débord, teinte. Le reste est peint par le
   * programme des façades, sans lecture de texture: joints debout dans le sens de la pente tous
   * les `seam` m, rive sombre au bas du pan, tabatières (part des bandes qui en ont une, place
   * en part de la pente, taille en m). Faîtage, souches et mitrons sont des volumes.
   */
  zinc: {
    ridgeShare: 0.12,
    ridgeMax: 3.2,
    overhang: 0.45,
    color: '#8C99A3',
    seam: 0.58,
    /** Bandes de zinc: d'une feuille à l'autre la teinte varie à peine (pas de taches). */
    sheetTone: 0.035,
    /** Encre d'un joint (0 à 1) et largeur à l'écran (points); rive: hauteur (m), encre. */
    seamInk: 0.6,
    seamPx: 1.4,
    eave: { height: 0.16, ink: 0.85 },
    skylight: { share: 0.07, from: 0.34, to: 0.56, width: 0.62, glass: '#3E4C55' },
    /** Faîtage: un boudin de zinc (largeur, hauteur, teinte plus sombre). */
    ridgeRoll: { width: 0.22, height: 0.12, color: '#6F7B84' },
  },
  /**
   * Souches de cheminée en brique, posées à cheval sur le faîtage au droit des murs mitoyens
   * (limites de lots), et aux deux bouts du faîtage d'un corps d'un seul lot: c'est là que
   * montent les conduits des logements. Dimensions (m) en travers et le long du faîtage, hauteur
   * au-dessus du faîtage; mitrons de terre cuite sur le dessus.
   */
  chimney: {
    across: 2.1,
    along: 0.62,
    above: 1.15,
    color: '#A8523C',
    cap: { height: 0.12, grow: 0.08, color: '#E3D6BC' },
    pot: { size: 0.18, height: 0.34, step: 0.36, color: '#C9704A' },
  },
  /**
   * Toit-terrasse: dalle et acrotère (m), gravillon peint (taille d'un grain, part sombre), et ses
   * deux volumes d'usage: l'édicule de l'escalier (accès au toit) et un lanterneau vitré au-dessus
   * de la cage d'escalier ou de la cour couverte.
   */
  terrace: {
    parapet: 0.9,
    thickness: 0.3,
    color: '#BDB5A8',
    parapetColor: '#CDBB96',
    gravel: { grain: 0.07, dark: 0.42, tone: 0.12 },
    kiosk: { w: 2.4, d: 3.2, h: 2.5, color: '#D8CDB6', slab: '#9A9184' },
    lantern: { w: 1.8, d: 3.0, h: 0.55, frame: '#4E5A52' },
  },
  /**
   * Fond d'un immeuble effacé devant le joueur: son emprise en pierre sombre hachurée, comme un
   * plan d'architecte, et le pied de ses murs (hauteur, épaisseur, retrait derrière le nu de la
   * façade, largeur laissée ouverte à une porte où l'on entre, m). Le tout est caché tant que l'immeuble est plein. Le fondu montre ce fond plutôt
   * que le dallage de la rue, qui laissait croire à une coque vide. `hatch`: pas des hachures (m)
   * et leur encre.
   */
  hollow: {
    color: '#7A7265',
    top: 0.12,
    foot: { height: 0.5, thickness: 0.42, inset: 0.06, door: 1.6, color: '#CDBFA4' },
    hatch: { step: 0.62, ink: 0.5 },
  },
  /**
   * Part des hachures et des noirs de l'ombre gardée sur les façades peintes (l'atlas porte déjà
   * ses traits), et sur le zinc, vu en biais: ses pans à l'ombre se couvraient de points noirs.
   */
  inkShare: 0.5,
  roofInkShare: 0.3,
  /**
   * Part des fenêtres allumées selon l'heure (minutes depuis minuit, part), droite entre deux
   * repères: la ville se couche peu à peu, jamais tout entière. Chaque fenêtre a son tirage: elle
   * s'éteint à son heure et reste éteinte. Avant le soir et après l'aube, l'ambiance les tient.
   */
  litHours: [
    [0, 0.42],
    [60, 0.26],
    [240, 0.12],
    [330, 0.16],
    [450, 0.5],
    [1140, 0.78],
    [1260, 0.74],
    [1350, 0.62],
    [1440, 0.42],
  ],
  /** Atlas peint: côté d'une case (points), une colonne par variante, une rangée par sorte de case. */
  atlas: { cell: 320 },
  /**
   * Façade de gare (rez-de-chaussée `gare` du gabarit): arcades vitrées en plein cintre, porche
   * vitré à la travée de la porte, étages à hautes baies sans balcons (rangées de l'atlas), et
   * deux volumes devant la porte.
   * - `fronton`: au-dessus de la corniche, centré sur la porte, large de `width` m: un attique
   *   (hauteur, m) qui porte le nom peint de la gare (`enseigne` du gabarit) sur un bandeau
   *   sombre, puis un fronton triangulaire (hauteur) à horloge (rayon en part de la hauteur,
   *   centre en part de la hauteur). Épaisseur en pierre derrière (m). Sans enseigne: pas de
   *   fronton (une aile de gare n'a pas d'horloge à elle).
   * - `marquise`: auvent de fer et de verre en saillie devant le porche (largeur en travées,
   *   avancée, hauteur du dessous, épaisseur du verre et des fers, fers à vitrage, lambrequin,
   *   deux colonnes de fonte devant).
   * - `sign`: bandeau et lettres du nom, peints dans l'atlas (une colonne par nom du lieu, le nom
   *   rangé en `strips` bandes d'une case).
   */
  station: {
    fronton: {
      width: 10,
      attic: 2.3,
      pediment: 2.8,
      depth: 0.7,
      dial: { radius: 0.3, center: 0.4 },
      band: { margin: 0.55, inset: 0.4 },
      course: 0.5,
      trim: '#F2E8D2',
    },
    marquise: {
      bays: 1.6,
      depth: 3.2,
      under: 3.25,
      glass: '#A9C1C7',
      iron: '#2F4A3C',
      thickness: 0.08,
      beam: 0.18,
      /** Écart des fers à vitrage (m), hauteur et teinte du lambrequin. */
      rib: 0.75,
      valance: 0.34,
      valanceColor: '#D4A33E',
      column: 0.12,
    },
    sign: { band: '#2F3B36', letters: '#F2E4C4', strips: 4 },
  },
} as const;

/**
 * Repères de ville (`LandmarkForm`): formes de prototype en attendant leurs modèles. Hauteurs en
 * mètres, couleurs du nuancier de la bible.
 */
export const LANDMARK_SETTINGS = {
  /**
   * Tour d'horloge: fût carré centré dans l'emprise (côté borné), posé sur un socle d'un niveau
   * quand l'emprise est plus longue que le fût (le hall du pied de la tour); étage des cadrans
   * sous la corniche, toit en pavillon de zinc et épi. Les cadrans sont peints par le programme
   * des façades (sans lecture de texture), éclairés la nuit.
   */
  tower: {
    side: { min: 5, max: 8.5 },
    plinth: { height: 5.2, color: '#D8D3C7', roof: '#8C99A3' },
    wall: '#E2D8C2',
    trim: '#F2E8D2',
    line: '#4E4A44',
    /** Hauteur du toit en part de la hauteur totale; corniche (m). */
    roofShare: 0.16,
    cornice: { height: 0.6, depth: 0.45 },
    /** Cadran: rayon en part du côté, centre sous la corniche (m); teintes. */
    dial: { radius: 0.3, below: 3.4, face: '#F4EAD2', ring: '#2F3B36', hands: '#1F2622' },
    roofColor: '#7F8D96',
    finial: { height: 2.2, width: 0.16, color: '#25392F' },
    /** Assises de pierre peintes (m). */
    course: 0.55,
    /**
     * Pied, sur la face de la porte: soubassement, petit avant-corps qui porte la porte de service
     * (marche, encadrement), la plaque au nom de la tour et une horloge basse que la caméra voit
     * quand les cadrans du haut sont hors du cadre. Meurtrières de l'escalier. En mètres.
     */
    foot: {
      base: { height: 0.9, proud: 0.12, color: '#A79E8E' },
      front: { width: 3.4, height: 6.7, proud: 0.3 },
      step: { width: 1.9, depth: 0.28, height: 0.16 },
      door: { width: 1.2, height: 2.2, frame: 0.2, color: '#3F6453', iron: '#25392F' },
      plaque: { y: 2.72, width: 2.9, height: 0.5, band: '#25392F', letters: '#F2E4C4' },
      dial: { y: 4.9, radius: 0.95 },
      slit: { width: 0.24, height: 1.3, rows: [2.1, 7.6, 11.4], color: '#3A3530' },
    },
  },
  /**
   * Kiosque à journaux: caisse vert sombre, frise d'enseigne, affiches sur les faces, toit en
   * pavillon débordant et épi.
   */
  kiosk: {
    body: { height: 2.45, inset: 0.3, color: '#3F6453' },
    frieze: { height: 0.4, color: '#D4A33E' },
    posters: ['#EADDBE', '#C5443D', '#F2C55C', '#5F7B88'],
    roof: { overhang: 0.35, color: '#4F6B5C' },
    finial: { height: 0.35, width: 0.12, color: '#25392F' },
  },
  /** Quai: plate-forme de pierre à bordure claire sur les deux grands côtés, sans toit. */
  platform: {
    color: '#CFC4B0',
    coping: { width: 0.42, proud: 0.03, color: '#E6DFCF' },
  },
} as const;

export type CitySettings = typeof CITY_SETTINGS;

/** Devantures des boutiques (`devantures.ts`, `devantures-peintes.ts`). */
export const SHOP_SETTINGS = {
  /** Part des travées marchandes laissées en porte d'immeuble. */
  entryShare: 0.18,
  /** Un genre ne revient pas à moins de ce nombre de travées sur une face. */
  apart: 5,
  /** Ni, autant que possible, à moins de ces mètres sur une autre face (coin, rue d'en face). */
  again: 18,
  /**
   * Mobilier qui annonce un commerce: écart (m) entre un meuble et celui qui l'accompagne,
   * distance à la façade (une terrasse se pose jusqu'à l'autre bord d'une contre-allée).
   */
  pairReach: 1.8,
  hintReach: 12.5,
  /** Deux indices du même genre à moins de ces mètres annoncent la même boutique. */
  shop: 6,
  /** Largeur d'une travée type (m), celle où la case se peint. */
  bay: 3.6,
  line: '#2E2622',
  /**
   * Devanture d'un commerce tenu (il a une fiche): un seul bandeau par face à la place des
   * enseignes répétées (pied et hauteur, m; largeur du nom peint; saillie), et une entrée en
   * volume dans la travée de porte (piédroits, vantaux vitrés).
   */
  tenant: {
    base: 3.18,
    height: 0.66,
    name: 9.6,
    proud: 0.09,
    pier: 0.5,
    door: 1.9,
    glass: '#5A4636',
  },
  /**
   * Le soir: les vitrines s'éclairent avec l'ambiance, jusqu'à l'heure de la fiche du commerce
   * tenu là (`tradingHouses`), sinon `closes` (minutes, décision du 2026-12-28: 21 h); ensuite
   * et jusqu'à `opens` (à `spread` minutes de jeu près, un écart propre à chaque boutique: une rue
   * ne s'éteint pas d'un coup), une part `late` seulement (veilleuses). `tint` et `warmth`: la lumière du
   * dedans sur l'étalage, et la part de la lueur unie des fenêtres ajoutée par-dessus.
   */
  night: {
    spread: 20,
    opens: 360,
    closes: 1260,
    late: 0.12,
    tint: [1.16, 1.02, 0.74],
    warmth: 0.2,
  },
} as const;

/** Bandeau de l'enseigne dans la case d'une vitrine (`paintShop`), en part de sa hauteur. */
export const SHOP_SIGN = [0.755, 0.915] as const;

/**
 * Rangées de l'atlas: vitrines (une colonne par genre de commerce, pas par variante; les genres
 * au-delà de quatre ont leurs rangées au bout, `atlasRows` de `devantures.ts`), porte, étage courant, premier étage (balcon filant), puis le
 * rez-de-chaussée d'un édifice: grande baie, porte monumentale; puis la gare: arcade vitrée,
 * porche, étage de gare (hautes baies sans balcons), et le nom peint d'une gare (`sign`: une
 * colonne par nom du lieu, pas par variante).
 */
export const FACADE_ROWS = {
  shop: 0,
  entry: 1,
  floor: 2,
  balcony: 3,
  hall: 4,
  portal: 5,
  arcade: 6,
  porch: 7,
  station: 8,
  sign: 9,
} as const;
export const FACADE_ROW_COUNT = 10;

/**
 * Natures peintes par le programme des façades autres qu'un lot de façade (premier nombre de
 * `aFacade`, négatif): pan de zinc, dalle de gravillon, face d'une tour à cadran, aplat, fronton
 * de gare (attique au nom peint et horloge), plaque (un nom peint, ou une vitre qui suit les heures
 * du commerce), fond d'un immeuble effacé. Ajouté à la colonne d'un lot: rez-de-chaussée
 * d'édifice.
 */
export const PAINTED_KIND = {
  zinc: -1,
  gravel: -2,
  tower: -3,
  plain: -4,
  fronton: -5,
  plaque: -6,
  hollow: -7,
} as const;
export const EDIFICE_SHIFT = 16;
/** Ajouté à la colonne d'un lot: façade de gare (au-delà de celui d'un édifice). */
export const STATION_SHIFT = 32;
/** Ajouté à la colonne d'un lot où un commerce est tenu: ses enseignes peintes sont sous un bandeau. */
export const HOUSE_SHIFT = 64;
/** Commerces tenus éclairés par lieu (les quatre nombres d'un uniforme), et rang de ce qui ne s'allume pas. */
export const HOUSE_SLOTS = 4;
export const NEVER_LIT = HOUSE_SLOTS + 1;

/** Ordre des variantes dans l'atlas (une colonne chacune). */
export const FACADE_ORDER: readonly FacadeStyle[] = Object.keys(FACADE_LOOKS) as FacadeStyle[];
