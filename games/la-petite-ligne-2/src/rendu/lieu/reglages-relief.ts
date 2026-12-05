/**
 * Relief du sol des grands lieux (règle « éviter le plat absolu »): un profil par nature de sol.
 * Affaire d'affichage seulement: la simulation reste en 2D et ne lit rien d'ici. Toutes les
 * hauteurs sont en mètres au-dessus du plan de la simulation (y = 0), où restent les sols posés
 * par l'homme (rues, routes, seuils des bâtiments, voie): on entre partout de plain-pied, et les
 * rails ne font aucune marche en croisant une route. L'herbe est donc un peu plus basse, les
 * chemins de terre encore un peu plus (ils sont creusés), l'eau au fond.
 *
 * Ajouter une nature de sol: une entrée dans `profiles` (recette dans le README du dossier).
 */
import type { SurfaceKind } from './reglages-tuiles';

/** Dalles ou pavés posés en volume, en rangs le long de l'axe est-ouest. */
export interface PavingProfile {
  /** Longueur moyenne d'une dalle (m) et part dont elle varie d'une dalle à l'autre (0 à 0,4). */
  readonly length: number;
  readonly jitter: number;
  /**
   * Rangs par case de 1 m (1 à 8), répartis à parts égales entre les bordures de la case: la
   * largeur d'une dalle est 1 / `rows` (un peu moins dans une case bordée).
   */
  readonly rows: number;
  /**
   * Taille nominale d'une dalle pour son trait (m, diagonale): elle choisit le rang du joint
   * dessiné à l'encre (`sizeClass`). Sous 0,4 le joint n'est tracé qu'au zoom serré; de 0,4 à 1
   * il est fin et à demi-teinte à la vue de jeu (pavés lisibles sans gribouillis).
   */
  readonly stroke: number;
  /**
   * Couche de traits du dessus: `face` (éclats, fissures et taches d'une grande pierre) ou
   * `tile` (quelques piqûres, sans tache: une tache à cheval sur dix pavés ferait un rond sale).
   */
  readonly layer: 'face' | 'tile';
  /**
   * Joints tracés à mi-encre, plus clairs que les contours des bâtiments (pavés des rues): le
   * dallage prend alors la pièce `PAVING_PIECE`. Absent: trait plein (dalles du quai, du gué).
   */
  readonly halfInk?: boolean;
  /** Joint: largeur et profondeur (m). */
  readonly joint: number;
  readonly depth: number;
  /** Dalles inégales: écart de hauteur d'une dalle à l'autre et d'un coin à l'autre (m). */
  readonly uneven: number;
  /** Écart de teinte d'une dalle à l'autre (part de la teinte de la nature). */
  readonly tone: number;
  /** Arête abattue: retrait du dessus par rapport au pied de la dalle (m). */
  readonly chamfer: number;
  /**
   * Pierres brutes: chaque coin d'une dalle rentre d'un tirage jusqu'à tant (m, 0,25 au plus) le
   * long de chaque axe; le dessus devient un quadrilatère irrégulier, sans un triangle de plus.
   */
  readonly rough?: number;
  /**
   * Pierres posées à la main, pas en dallage (le gué): chaque pierre perd jusqu'à `shrink` de la
   * profondeur de son rang, partagée au hasard entre ses deux bords (rangs décalés, tailles
   * variées), et manque avec la chance `missing` (l'eau passe par le trou). Tirages fixés par la
   * place de la pierre: l'hôte et l'invité voient les mêmes.
   */
  readonly scatter?: { readonly shrink: number; readonly missing: number };
  // `missing` vaut moins de 0,2, ou 1 exactement: plus aucune pierre (le gué emporté d'un verrou).
  /**
   * Dalles posées sur un fond (un gué): le sol de la case est le fond des joints, et le bord
   * du dallage n'a pas de marche, ce sont les flancs des dalles qui la font. Sans cela, un mur
   * droit relierait le dessus des dalles au sol voisin et fermerait l'eau qui passe entre elles.
   */
  readonly open?: boolean;
}

/** Bordure de pierre posée au bord d'un sol rigide, dans sa propre case. */
export interface KerbProfile {
  /** Largeur (m, moins qu'un rang de dalles), longueur d'une pierre (m), dépassement au-dessus du sol (m). */
  readonly width: number;
  readonly length: number;
  readonly height: number;
  /** Teinte de la pierre; absente: celle de la nature, un peu éclaircie. */
  readonly color?: string;
}

export interface ReliefProfile {
  /** La raison d'être de ce profil (règle du studio: tout élément a son pourquoi). */
  readonly pourquoi: string;
  /** Hauteur de la surface (m) par rapport au plan de la simulation. */
  readonly level: number;
  /**
   * `souple`: terre, herbe, ballast, fond de l'eau; se raccorde en pente douce à ses voisins
   * souples. `rigide`: sol posé par l'homme, plat, au bord franc (une marche, une bordure).
   */
  readonly edge: 'souple' | 'rigide';
  /** Souple: amplitude des bosses (m), et portée du raccord avec les voisins (m, 1 au plus). */
  readonly bumps?: number;
  readonly spread?: number;
  /**
   * Souple: forme de la pente que ce sol impose à ses voisins sur `spread`. 2 (défaut): elle se
   * creuse près du bord commun (un talus de chemin); 1: pente régulière sur toute la portée (une
   * berge qui montre sa terre de face comme de dos).
   */
  readonly curve?: 1 | 2;
  /**
   * Bourrelet (hauteur positive) ou fossé (négative) que cette nature pose sur le sol souple qui
   * la borde: le petit talus d'herbe au bord d'un chemin, le fossé au pied du ballast. `width`:
   * 1 m au plus.
   */
  readonly rim?: { readonly height: number; readonly width: number };
  /** Rigide: le sol souple voisin remonte à son niveau sur cette distance (m, 1 au plus). */
  readonly apron?: number;
  /**
   * Souple: natures rigides que ce sol rejoint de plain-pied (un chemin qui débouche sur la rue):
   * il monte à leur niveau sur `joinReach`, et elles ne posent pas de bordure en travers.
   */
  readonly joins?: readonly string[];
  readonly paving?: PavingProfile;
  /**
   * Dallage: rangs de cases vidés de leurs pierres au milieu de chaque étendue de cette nature,
   * en travers de son grand axe (le gué emporté), tant que le verrou qui la couvre est fermé
   * (`Relief.openBreach`). De 1 à 8.
   */
  readonly breach?: number;
  readonly kerb?: KerbProfile;
  /**
   * Souple: sillons en vrai relief (un labour). `height`: demi-écart entre crête et creux (m);
   * `pitch`: d'une crête à la suivante (m, 0,5 au moins); `axis`: l'axe que suivent les crêtes
   * (`y`: nord-sud); `crest`: place d'une crête dans la case (0,5: sous un rang de culture posé
   * au milieu de sa case).
   */
  readonly furrows?: {
    readonly height: number;
    readonly pitch: number;
    readonly axis: 'x' | 'y';
    readonly crest: number;
  };
}

/** Rive arrondie: réglages de `bank.round` (voir là). */
export interface BankRound {
  readonly steps: number;
  readonly blur: number;
  readonly reach: number;
  readonly fade: readonly [number, number];
  readonly floor: number;
  readonly under: number;
  readonly sink: number;
  readonly blend: number;
}

const GRASS: ReliefProfile = {
  pourquoi: 'un pré n’est jamais plan: bosses douces, un peu sous les seuils des maisons',
  level: -0.05,
  edge: 'souple',
  bumps: 0.03,
  spread: 0.45,
};

const SOIL: ReliefProfile = {
  pourquoi: 'terre battue ou travaillée: un rien sous l’herbe, presque lisse',
  level: -0.065,
  edge: 'souple',
  bumps: 0.012,
  spread: 0.45,
};

const WATER: ReliefProfile = {
  pourquoi:
    'le fond: la berge y descend en pente régulière sur un mètre, assez pour montrer sa terre au-dessus de l’eau, et un ourlet d’herbe la couronne',
  level: -0.62,
  edge: 'souple',
  bumps: 0.02,
  spread: 1,
  curve: 1,
  rim: { height: 0.035, width: 1 },
};

const BUILT: ReliefProfile = {
  pourquoi: 'sol posé par l’homme: plat, au niveau des seuils',
  level: 0,
  edge: 'rigide',
};

/** Le gué de dalles et son appareil, partagés avec le gué emporté (`gue-emporte`). */
const FORD: ReliefProfile = {
  pourquoi:
    'gué de dalles: de grosses pierres plates et brutes posées au fond de la rivière, leur dessus 4 cm au-dessus de l’eau, l’eau passe entre elles; on y marche de pierre en pierre. Posées une à une (revue n° 2 du 2026-12-04, défaut N13): de 0,4 à 0,9 m, rangs décalés, quelques manques, tons variés',
  level: -0.26,
  edge: 'rigide',
  paving: {
    length: 0.78,
    jitter: 0.22,
    rows: 1,
    stroke: 0.9,
    layer: 'face',
    joint: 0.09,
    depth: 0.22,
    uneven: 0.012,
    tone: 0.28,
    chamfer: 0.035,
    rough: 0.13,
    scatter: { shrink: 0.45, missing: 0.035 },
    open: true,
  },
};

/**
 * Pavés de grès de la rue, de la route, de la place et du parvis: un seul appareil pour tout le
 * bourg (revue n° 2 du 2026-12-04, défauts N1 et N12, décision du directeur artistique). 4 rangs
 * par mètre (25 cm, une vingtaine de points par rang à la caméra du jeu sur le PC): le sol porte
 * moins de traits que les toits de lauzes et ne brouille plus les personnages. Le même objet
 * partout: une suite de cases de ces natures se pave d'un seul tenant, sans joint droit à leur
 * frontière (`Relief.slabs`). Joints à mi-encre: `INK_SETTINGS.outline.jointInk`.
 */
const STREET_PAVING: PavingProfile = {
  length: 0.32,
  jitter: 0.25,
  rows: 4,
  stroke: 0.45,
  layer: 'tile',
  halfInk: true,
  joint: 0.02,
  depth: 0.02,
  uneven: 0.006,
  tone: 0.09,
  chamfer: 0.008,
};

export const RELIEF_SETTINGS = {
  /**
   * Profil d'une nature de sol, par son nom (légende de la carte ou nature déduite par le rendu).
   * Une nature absente prend le profil de sa surface (`bySurface`).
   */
  profiles: {
    'hors-jeu': {
      pourquoi: 'le bois hors des zones: sol plus bosselé que le pré',
      level: -0.05,
      edge: 'souple',
      bumps: 0.06,
      spread: 0.45,
    },
    'sous-bois': {
      pourquoi:
        'le sol d’un bois de coteau: racines, souches et feuilles le bossellent plus qu’un pré',
      level: -0.05,
      edge: 'souple',
      bumps: 0.055,
      spread: 0.45,
    },
    'friche-rocheuse': {
      pourquoi: 'la roche affleure sous l’herbe sèche: des bosses franches, à peine creusées',
      level: -0.04,
      edge: 'souple',
      bumps: 0.05,
      spread: 0.4,
    },
    lande: {
      pourquoi: 'la crête: touradons de bruyère et de myrtilliers, un sol bosselé mais bas',
      level: -0.05,
      edge: 'souple',
      bumps: 0.04,
      spread: 0.45,
    },
    'prairie-humide': {
      pourquoi: 'la prairie de la rivière: plus basse que le pré, presque plane (l’eau la nivelle)',
      level: -0.08,
      edge: 'souple',
      bumps: 0.015,
      spread: 0.6,
    },
    place: {
      pourquoi:
        'la place et le parvis: les pavés de la rue qui les traverse (un pavage posé à la main n’a qu’un appareil: revue n° 2 du 2026-12-04, défaut N1)',
      level: 0,
      edge: 'rigide',
      paving: STREET_PAVING,
      kerb: { width: 0.14, length: 0.5, height: 0.025 },
    },
    chemin: {
      pourquoi: 'chemin de terre creusé par les passages, un petit talus d’herbe sur ses bords',
      level: -0.125,
      edge: 'souple',
      bumps: 0.012,
      spread: 0.4,
      rim: { height: 0.045, width: 0.6 },
      joins: ['route', 'rue', 'place'],
    },
    sentier: {
      pourquoi: 'sentier: moins passant que le chemin, donc moins creusé',
      level: -0.095,
      edge: 'souple',
      bumps: 0.015,
      spread: 0.35,
      rim: { height: 0.02, width: 0.45 },
      joins: ['route', 'rue', 'place'],
    },
    voie: {
      pourquoi: 'ballast: un lit de cailloux tenu à niveau sous les rails, un fossé le draine',
      level: 0,
      edge: 'souple',
      bumps: 0,
      spread: 0.5,
      rim: { height: -0.07, width: 0.9 },
    },
    labour: {
      pourquoi:
        'champ labouré: billons nord-sud d’un mètre, un rang de culture sur une crête, le passage dans le creux',
      level: -0.065,
      edge: 'souple',
      bumps: 0.012,
      spread: 0.45,
      furrows: { height: 0.06, pitch: 1, axis: 'y', crest: 0.5 },
    },
    greve: {
      pourquoi: 'la grève descend vers l’eau',
      level: -0.11,
      edge: 'souple',
      bumps: 0.012,
      spread: 0.5,
    },
    route: {
      pourquoi:
        'la Grand-Route dans le bourg: les pavés de la rue, d’un grès plus gris, bordée de pierres qui retiennent la terre',
      level: 0,
      edge: 'rigide',
      paving: STREET_PAVING,
      kerb: { width: 0.15, length: 0.5, height: 0.03 },
    },
    rue: {
      pourquoi: 'la rue du bourg: pavés de grès de 25 cm de large, même bordure que la route',
      level: 0,
      edge: 'rigide',
      paving: STREET_PAVING,
      kerb: { width: 0.14, length: 0.5, height: 0.025 },
    },
    quai: {
      pourquoi:
        'le quai: une marche au-dessus de la rue et de la voie, dalles de 60 cm, nez de quai en pierre claire',
      level: 0.12,
      edge: 'rigide',
      paving: {
        length: 0.6,
        jitter: 0.2,
        rows: 2,
        stroke: 0.8,
        layer: 'face',
        joint: 0.018,
        depth: 0.02,
        uneven: 0.004,
        tone: 0.05,
        chamfer: 0.01,
      },
      kerb: { width: 0.3, length: 1, height: 0, color: '#ece6d6' },
    },
    trottoir: {
      pourquoi:
        'le trottoir de ville: les pavés de la rue, d’un grès plus clair, posés du même appareil (les rangs continuent de la chaussée au trottoir); bordure et caniveau sont posés le long de son bord lissé (`city`)',
      level: 0,
      edge: 'rigide',
      paving: STREET_PAVING,
    },
    batiment: {
      pourquoi: 'l’assise d’un bâtiment: plane, et la terre remonte contre le pied de ses murs',
      level: 0,
      edge: 'rigide',
      apron: 0.6,
    },
    ouvrage: {
      pourquoi: 'tablier d’un pont ou d’une passerelle: plan, la terre monte jusqu’à lui',
      level: 0,
      edge: 'rigide',
      apron: 0.7,
    },
    gue: FORD,
    // Sous le verrou V3 (`sous` du verrou, dehors/chemins.json, sans modèle): c'est le même gué,
    // mêmes pierres au même endroit (le dallage est le même objet, ses rangs continuent d'une
    // nature à l'autre), avec une brèche franche tant que le verrou est fermé. Levé, les pierres
    // reviennent (`Relief.openBreach`): c'est le gué (nature `gue`), il n'y en a qu'un à l'image.
    'gue-emporte': {
      ...FORD,
      pourquoi:
        'le gué après la crue (verrou V3, revue visuelle 7, N18): les mêmes pierres, mais trois rangs du milieu emportés, d’une rive de l’ouvrage à l’autre: trois mètres d’eau vive qu’on ne saute pas; la levée les remet',
      breach: 3,
    },
    'passerelle-nue': {
      pourquoi:
        'la passerelle sans tablier (verrou V9): l’eau passe sous les poutres du modèle; une fois les planches posées (modèle levé), on marche au niveau du tablier',
      level: 0,
      edge: 'rigide',
      paving: {
        length: 0.78,
        jitter: 0.22,
        rows: 1,
        stroke: 0.9,
        layer: 'face',
        joint: 0.09,
        depth: 0.62,
        uneven: 0,
        tone: 0,
        chamfer: 0.035,
        scatter: { shrink: 0, missing: 1 },
        open: true,
      },
    },
    'rampe-de-gue': {
      pourquoi:
        'la route quitte ses pavés et descend au gué en terre battue: 26 cm sur deux mètres, sans marche ni pavé qui tombe dans l’eau',
      level: -0.13,
      edge: 'souple',
      bumps: 0.008,
      spread: 0.5,
      joins: ['route', 'rue', 'gue'],
    },
  } as Readonly<Record<string, ReliefProfile>>,

  /** Profil par défaut d'une nature, d'après ce qu'on entend sous ses pas. */
  bySurface: {
    herbe: GRASS,
    terre: SOIL,
    sable: SOIL,
    gravier: SOIL,
    eau: WATER,
    pave: BUILT,
    bois: BUILT,
    tapis: BUILT,
  } as Readonly<Record<SurfaceKind, ReliefProfile>>,

  /** Profil des natures qu'on ne dessine pas (annexe des pièces): plan, au niveau de la simulation. */
  hidden: BUILT,

  /** Nature que prend l'emprise d'un bâtiment sans porte (une plateforme: le quai). */
  platformNature: 'quai',
  /** Profil que prend l'emprise de tout autre bâtiment: son assise reste plane. */
  buildingNature: 'batiment',

  /** Bosses: deux bruits lisses superposés, longueur d'onde (m) et poids de chacun. */
  noise: [
    { span: 7.3, weight: 0.75 },
    { span: 2.6, weight: 0.25 },
  ] as const,

  /**
   * Emprises tenues à niveau dans le sol souple: devant chaque porte (on entre de plain-pied) et
   * sous chaque voie ferrée (le lit des rails, même là où la carte n'a pas de ballast, et le
   * passage à niveau d'un chemin). `radius`: plat jusque-là (m); `fade`: raccord au-delà (m).
   */
  flats: {
    door: { level: 0, radius: 0.8, fade: 0.7 },
    rail: { level: 0, radius: 1.3, fade: 0.8 },
  },

  mesh: {
    /** Subdivision d'une case de sol souple là où le relief change (talus, berge, fossé). */
    fine: 4,
    /**
     * Côté d'un morceau de sol (m, diviseur de 32): la carte graphique écarte ceux hors du champ.
     * 32, un morceau par tuile: écarter un quart de tuile épargnait quelques milliers de triangles
     * pour trois appels de dessin de plus (budget de 12 appels par tuile, technique 3.10).
     */
    chunk: 32,
    /** Écart de hauteur en dessous duquel deux sols sont de plain-pied: pas de marche dessinée (m). */
    flush: 0.004,
    /** Ce qui est posé sur un sol souple s'y enfonce d'autant (m): rien ne flotte sur une pente. */
    bury: 0.06,
    /** Teinte du flanc d'une marche de pierre, et d'une marche de terre. */
    stoneSide: '#8c8478',
    soilSide: '#6e5a42',
    /** Fond des joints, en part de la teinte de la dalle. */
    jointShade: 0.6,
    /** Flanc d'une dalle ou d'une bordure, en part de sa teinte. */
    sideShade: 0.8,
    /**
     * Une dalle dont le petit côté est sous cette taille (m) n'a que son dessus: ses flancs de
     * 2 cm feraient moins d'un point et demi à l'écran, le fond sombre du joint suffit à la
     * détacher. Huit triangles de moins par pavé.
     */
    flankFrom: 0.35,
  },

  /**
   * Eau: niveau de la surface (m), un peu sous le pré. La ligne d'eau est là où le sol passe
   * dessous: elle suit la berge du relief, pas les cases.
   */
  water: { level: -0.3 },

  /**
   * Berge: ce que le relief pose sur la pente entre l'herbe et l'eau. À moins de `earth` m de
   * l'eau, l'herbe laisse voir la terre (le nuanceur la peint, bord tremblé de `earthNoise`);
   * plus haut reste l'ourlet d'herbe. Pierres à demi enterrées et racines qui sortent de la
   * terre, tirées de la place.
   */
  bank: {
    earth: 0.8,
    earthNoise: 0.1,
    /** Teinte de la terre sèche de la berge. */
    color: '#8a6a47',
    /** Terre mouillée sur cette hauteur au-dessus de l'eau (m), et sa teinte (part). */
    wet: 0.085,
    wetShade: 0.7,
    /** Liseré d'eau claire au pied de la berge: hauteur (m) et battement (m). */
    foam: 0.022,
    lap: 0.014,
    /** Pierres: tirages par case de berge (un sur quatre environ tombe sur la pente), tailles (m), teintes. */
    stones: 1.6,
    stoneSize: [0.12, 0.3] as const,
    stoneColors: ['#b9b2a0', '#9c9484', '#cfc8b4', '#8f8a7c'] as const,
    /**
     * Racines: une par case de berge avec cette chance, là seulement où des arbres ou une haie
     * les expliquent (`rootNatures`); longueur (m), épaisseur au départ (m), saillie hors de la
     * terre (m), teinte.
     */
    roots: 0.45,
    rootNatures: ['lisiere', 'sous-bois', 'hors-jeu', 'verger'] as readonly string[],
    rootLength: [0.6, 0.95] as const,
    rootWidth: 0.045,
    rootLift: 0.05,
    rootColor: '#5a4330',
    /**
     * Rive arrondie (`rives.ts`): la grille dessine des marches le long d'une eau en biais ou
     * ronde; le relief pose la berge sur la distance à l'eau floutée de `blur` m, à `reach` m au
     * plus du bord des cases (la simulation n'en sait rien: on ne marche toujours que sur les
     * cases de terre). `steps`: noeuds par mètre; `fade`: distance au bord (m) où l'effet
     * s'éteint (assez lentement pour que le sol ne se replie pas). Relief et teinte restent
     * d'accord: le fond ne descend à plus de `floor` sous l'eau que sous une teinte d'eau, et une
     * teinte d'eau sur une case de terre reste `under` sous la surface; au-delà, ces bornes
     * s'écartent de `sink` m par mètre (aucune marche, l'eau cache ces pentes), et ne valent
     * pleinement que là où la rive a bougé d'au moins `blend` m. La frange claire de l'eau suit la même rive (`Relief.shoreDistance`).
     */
    round: {
      steps: 2,
      blur: 0.6,
      reach: 0.45,
      fade: [0.8, 1.5],
      floor: 0.105,
      under: 0.002,
      sink: 2,
      blend: 0.05,
    } as BankRound,
  },

  /** Distance sur laquelle un chemin monte au niveau du sol rigide qu'il rejoint (m, 1 au plus). */
  joinReach: 0.9,

  /** Dehors, la table du moteur (sol hors des tuiles) passe sous tout le relief (m). */
  tableDrop: 0.7,

  /** Les pieds montent une marche en douceur: demi-vie du rattrapage de hauteur (s). */
  stepHalfLife: 0.05,

  /**
   * Sols de ville (rendu seulement: on marche toujours sur les cases). Un lieu est une ville
   * s'il a au moins une case d'une nature de `natures` (le trottoir): Aubrune n'en a pas, rien
   * n'y change. Le bord d'un trottoir ne suit plus les marches de la grille: c'est la ligne
   * droite qui passe par le milieu des côtés de cases (carrés de quatre cases, comme une courbe
   * de niveau), et les pavés prennent la nature du côté de cette ligne où tombe leur milieu.
   * Le long de la chaussée (`kerb.against`), une bordure de pierre en saillie et un caniveau;
   * contre un autre sol pavé (la place, une rue piétonne), une ligne de pierre à fleur.
   */
  city: {
    pourquoi:
      'en ville, le trottoir est tenu par une bordure de granit et longé d’un caniveau; une marche de grille d’un mètre le long d’une rue en biais se lisait comme une scie (défaut du manager, captures h0e)',
    natures: ['trottoir'] as readonly string[],
    kerb: {
      against: ['route'] as readonly string[],
      /** Largeur (m), saillie au-dessus de la chaussée (m), teinte. */
      width: 0.24,
      height: 0.07,
      color: '#D6D0C4',
    },
    gutter: { width: 0.32, lift: 0.012, color: '#8D877C' },
    band: { width: 0.2, lift: 0.013, color: '#D9D1C0' },
    /**
     * Pierres posées à plat (caniveau, ligne, bandes): leur dessus `lift` m au-dessus du sol,
     * assez pour couvrir les pavés inégaux (6 mm) sans marche visible.
     *
     * Chaussée et place: lente variation de teinte (part, et pas du bruit en m), sans quoi une grande
     * étendue de pavés tourne à l'aplat.
     */
    roadway: { natures: ['route', 'rue', 'place'] as readonly string[], tone: 0.07, span: 9 },
    /**
     * Passage piéton: là où une arête du graphe à pied traverse au moins `minRun` m de chaussée,
     * des bandes claires de `pitch` m (une sur deux) sur `width` m de large, posées à fleur.
     */
    crossing: { minRun: 3, width: 3, pitch: 0.5, lift: 0.014, color: '#E4DED0' },
  },

  /**
   * Accès d'un quai haut (`quai-ville-<cm>`, plus haut que `minRise` au-dessus du sol voisin):
   * là où une arête du graphe à pied y entre, des marches de pierre posées au pied du quai,
   * dans la case basse, aussi larges que `width` m. `tread`: giron d'une marche (m).
   */
  platformSteps: {
    pourquoi:
      'un quai de 55 cm ne se monte pas d’un pas: trois marches de pierre de 18 cm là où le chemin y entre (défaut du level designer)',
    minRise: 0.3,
    tread: 0.3,
    riser: 0.2,
    width: 3,
    color: '#CEC5B2',
  },
} as const;

export type ReliefSettings = typeof RELIEF_SETTINGS;
