/**
 * Les données des règles de pose (outil C1 de l'Atelier) et leur lecture, sans accès aux fichiers:
 * familles de pose (`donnees-src/pose/familles.json`), fonctions des pièces (`fonctions.json`),
 * réglages des règles du contrôle (`regles.json`), et la règle de pose résolue d'une fiche de
 * meuble (valeurs par défaut, puis famille, puis exceptions de la fiche).
 *
 * Module pur (Valibot seul): il sert sous Node et dans une page.
 */
import * as v from 'valibot';
import {
  PLACEMENT_SIDES,
  PlacementFieldsSchema,
  PlacementSchema,
  type PlacementDef,
  type PlacementFields,
  type PlacementSide,
  type PlacementSupport,
} from '../../src/donnees/schemas/placement.ts';

const Texte = v.pipe(v.string(), v.minLength(1));
const Nom = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
const Metres = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(8));
const Version = v.literal(1);

// ---- familles.json

export const FamillesSchema = v.strictObject({
  schema: Version,
  /** Ce qui vaut quand ni la famille ni la fiche ne disent rien. */
  defaut: PlacementFieldsSchema,
  /** Une famille: ce qu'elle réunit (`dit`) et sa règle de pose par défaut. */
  familles: v.record(Nom, v.strictObject({ dit: Texte, placement: PlacementFieldsSchema })),
});
export type Familles = v.InferOutput<typeof FamillesSchema>;

// ---- fonctions.json

/** Ce qu'une fonction attend d'une pièce: `nombre` meubles au moins, d'une de ces familles ou de ces fiches. */
const Attente = v.strictObject({
  dit: Texte,
  familles: v.exactOptional(v.array(Nom)),
  types: v.exactOptional(v.array(Nom)),
  nombre: v.exactOptional(v.pipe(v.number(), v.integer(), v.minValue(1))),
});

export const FonctionsSchema = v.strictObject({
  schema: Version,
  fonctions: v.record(Nom, v.strictObject({ nom: Texte, dit: Texte, attend: v.array(Attente) })),
});
export type Fonctions = v.InferOutput<typeof FonctionsSchema>;

// ---- regles.json

/** Les règles du contrôle de cohérence, dans l'ordre du relevé. */
export const REGLES = [
  'sans-regle',
  'hors-piece',
  'cloison',
  'chevauchement',
  'appui',
  'sur-plateau',
  'degagement',
  'degagement-encombre',
  'portes',
  'porte-encombree',
  'portes-reliees',
  'acces',
  'passage-etroit',
  'point',
  'recoin',
  'tourne',
  'tourne-loin',
  'face-au-mur',
  'regarde',
  'aupres',
  'fenetre',
  'piece-adaptee',
  'fonction',
  'doublon',
  'place-libre',
  'exception-inutile',
] as const;
export type Regle = (typeof REGLES)[number];

export const GRAVITES = ['erreur', 'alerte'] as const;
export type Gravite = (typeof GRAVITES)[number];

const ReglageRegle = v.strictObject({
  /** `false`: la règle est coupée. */
  active: v.boolean(),
  gravite: v.picklist(GRAVITES),
  /** Ce que la règle vérifie, en une phrase (reprise dans le relevé). */
  dit: Texte,
});

export const ReglesSchema = v.strictObject({
  schema: Version,
  grille: v.strictObject({
    /** Pas de la grille de marche (m). */
    pas: v.pipe(v.number(), v.minValue(0.1), v.maxValue(1)),
    /** Largeur de passage exigée: un pas d'adulte (m). */
    passage: Metres,
    /** Pas des positions proposées par le contrôle (m): les bords du meuble tombent dessus. */
    pose: v.pipe(v.number(), v.minValue(0.1), v.maxValue(1)),
    /** Au dehors, une proposition se cherche à cette distance du meuble au plus (m). */
    rayon: Metres,
  }),
  appui: v.strictObject({
    /** Écart admis entre le meuble et le mur (m). */
    tolerance: Metres,
    /** Part du côté qui doit toucher le mur (0 à 1). */
    couverture: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    /** Distance aux murs d'un meuble posé « au centre » (m). */
    ecart_centre: Metres,
    /** Appuis dont le défaut n'est qu'une alerte. */
    alertes: v.array(Texte),
  }),
  portes: v.strictObject({
    /** Profondeur à garder libre devant une porte ou un escalier, après sa case (m). */
    degagement: Metres,
    /** Une ouverture dans une cloison compte comme passage jusqu'à cette largeur (cases). */
    passage: v.pipe(v.number(), v.integer(), v.minValue(0)),
  }),
  points: v.strictObject({
    /**
     * Rôles dont le point se pose sur le meuble même, s'il a l'une de ces briques (un siège sur
     * une chaise): la chaîne en déduit la case d'où l'on y vient.
     */
    sur_meuble: v.record(Texte, v.array(Texte)),
  }),
  tourne: v.strictObject({
    /** Jusqu'où l'on cherche, devant un siège, la table dont il s'est éloigné (m). */
    loin: Metres,
  }),
  fenetres: v.strictObject({
    /** Un meuble haut à moins de cette distance du mur masque la fenêtre (m). */
    profondeur: Metres,
    /** Recouvrement toléré le long du mur (m). */
    marge: Metres,
    /** Largeur d'une fenêtre que l'intérieur déclare sans cote (m). */
    largeur: Metres,
  }),
  plateau: v.strictObject({
    /** Dépassement toléré d'un objet au bord du plateau (m). */
    tolerance: Metres,
    /** Deux objets posés sur le même plateau ne sont pas plus près que cela (m, de centre à centre). */
    ecart: Metres,
  }),
  hors_piece: v.strictObject({
    /** Appuis qui peuvent s'étendre sur deux pièces sans cloison entre elles (un tapis). */
    sauf: v.array(Texte),
  }),
  place_libre: v.strictObject({
    /** Cases libres au moins dans une pièce où le joueur pose ses meubles. */
    cases: v.pipe(v.number(), v.integer(), v.minValue(0)),
    /** Part de la pièce à garder libre (0 à 1). */
    part: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    /** Le meuble qu'on doit pouvoir poser pour chaque fonction que la pièce débloque (fiche). */
    gabarits: v.record(Texte, Nom),
  }),
  regles: v.strictObject(
    Object.fromEntries(REGLES.map((id) => [id, ReglageRegle])) as Record<
      Regle,
      typeof ReglageRegle
    >,
  ),
});
export type Regles = v.InferOutput<typeof ReglesSchema>;

// ---- La fiche d'un meuble, vue par le contrôle

/** Ce que le contrôle lit d'une fiche de meuble (`donnees/commun/meubles/<id>.json`). */
export interface FichePose {
  readonly id: string;
  /** Emprise en cases, façade au sud. */
  readonly w: number;
  readonly h: number;
  readonly solid: boolean;
  /** Hauteur du plateau (m), `null`: rien ne se pose dessus. */
  readonly top: number | null;
  /** Noms de ses briques (`sit`, `store`, `cook`...). */
  readonly briques: readonly string[];
  /** Champ `placement` de la fiche; absent: la fiche n'a pas encore sa règle de pose. */
  readonly placement: PlacementDef | undefined;
}

/** Lit une fiche de meuble déjà décodée (JSON); `null` si elle n'a ni taille ni solidité lisibles. */
export function lireFichePose(id: string, data: unknown): FichePose | null {
  const Fiche = v.object({
    size: v.object({ w: v.number(), h: v.number() }),
    solid: v.boolean(),
    top: v.optional(v.number()),
    bricks: v.optional(v.array(v.object({ brick: v.string() }))),
    placement: v.optional(PlacementSchema),
  });
  const lu = v.safeParse(Fiche, data);
  if (!lu.success) return null;
  return {
    id,
    w: lu.output.size.w,
    h: lu.output.size.h,
    solid: lu.output.solid,
    top: lu.output.top ?? null,
    briques: (lu.output.bricks ?? []).map((b) => b.brick),
    placement: lu.output.placement,
  };
}

/** La règle de pose d'un meuble, tout champ rempli. */
export interface PoseResolue {
  /** Sa famille; `null`: la fiche n'a pas de règle de pose (valeurs par défaut). */
  readonly famille: string | null;
  readonly appui: PlacementSupport;
  /** Profondeur à garder libre de chaque côté (m; 0: rien). */
  readonly degagement: Readonly<Record<PlacementSide, number>>;
  /** Côtés d'où l'on s'en sert; `tous`: chacun doit s'atteindre. `null`: on ne s'en sert pas. */
  readonly usage: { readonly cotes: readonly PlacementSide[]; readonly tous: boolean } | null;
  readonly tourne: { readonly familles: readonly string[]; readonly portee: number } | null;
  readonly aupres: { readonly familles: readonly string[]; readonly portee: number } | null;
  /**
   * Son plateau (m): hauteur, largeur le long de la façade, profondeur, décalage du milieu vers
   * la façade. `null`: pas de plateau.
   */
  readonly plateau: {
    readonly hauteur: number;
    readonly largeur: number;
    readonly profondeur: number;
    readonly decalage: number;
  } | null;
  /** Encombrement réel d'un objet posé (m): sa largeur le long de sa façade, sa profondeur. */
  readonly encombrement: number;
  readonly profondeur: number;
  /** Fonctions des pièces où il a du sens; vide: partout. */
  readonly pieces: readonly string[];
  readonly haut: boolean;
  readonly max: number | null;
}

/** Les valeurs de dernier recours, quand `defaut` de `familles.json` ne dit rien non plus. */
const SOCLE = {
  support: 'free',
  extent: 0.3,
  tall: false,
} as const;

/** Tous les côtés: l'usage d'un meuble à briques dont la famille ne dit pas d'où l'on s'en sert. */
const TOUS_COTES = PLACEMENT_SIDES;

/**
 * Résout la règle de pose d'une fiche: `defaut`, puis sa famille, puis ses exceptions. Une
 * famille inconnue est une faute de données (elle lève). Un meuble à briques dont rien ne dit le
 * côté d'usage s'utilise de n'importe quel côté.
 */
export function resoudrePose(fiche: FichePose, familles: Familles): PoseResolue {
  const propre = fiche.placement;
  let famille: PlacementFields = {};
  if (propre !== undefined) {
    const trouvee = Object.hasOwn(familles.familles, propre.family)
      ? familles.familles[propre.family]
      : undefined;
    if (trouvee === undefined)
      throw new Error(
        `donnees/commun/meubles/${fiche.id}.json: famille de pose inconnue « ${propre.family} » (donnees-src/pose/familles.json)`,
      );
    famille = trouvee.placement;
  }
  const d = familles.defaut;
  const choisir = <K extends keyof PlacementFields>(cle: K): PlacementFields[K] => {
    if (propre?.[cle] !== undefined) return propre[cle];
    if (famille[cle] !== undefined) return famille[cle];
    return d[cle];
  };
  const marge = { ...d.clearance, ...famille.clearance, ...propre?.clearance };
  const use = choisir('use');
  const usage =
    use === undefined
      ? fiche.briques.length > 0
        ? { cotes: TOUS_COTES, tous: false }
        : null
      : use === null
        ? null
        : { cotes: use.sides, tous: use.all === true };
  const faces = choisir('faces');
  const near = choisir('near');
  const table = { ...d.tabletop, ...famille.tabletop, ...propre?.tabletop };
  const retrait = table.inset ?? 0;
  const encombrement = choisir('extent') ?? SOCLE.extent;
  return {
    famille: propre?.family ?? null,
    appui: choisir('support') ?? SOCLE.support,
    degagement: {
      front: marge.front ?? 0,
      back: marge.back ?? 0,
      left: marge.left ?? 0,
      right: marge.right ?? 0,
    },
    usage,
    tourne:
      faces === undefined || faces === null
        ? null
        : { familles: faces.families, portee: faces.reach },
    aupres:
      near === undefined || near === null ? null : { familles: near.families, portee: near.reach },
    plateau:
      fiche.top === null
        ? null
        : {
            hauteur: fiche.top,
            largeur: table.width ?? Math.max(0, fiche.w - 2 * retrait),
            profondeur: table.depth ?? Math.max(0, fiche.h - 2 * retrait),
            decalage: table.shift ?? 0,
          },
    encombrement,
    profondeur: choisir('depth') ?? encombrement,
    pieces: choisir('rooms') ?? [],
    haut: choisir('tall') ?? SOCLE.tall,
    max: choisir('max') ?? null,
  };
}

/** Tout ce dont le contrôle a besoin, hors du plan: fiches, familles, fonctions, réglages. */
export interface DonneesPose {
  readonly fiches: ReadonlyMap<string, FichePose>;
  readonly familles: Familles;
  readonly fonctions: Fonctions;
  readonly regles: Regles;
}

/** Fautes de cohérence entre les données de pose elles-mêmes (familles et fiches citées, gabarits). */
export function fautesDonneesPose(donnees: DonneesPose): string[] {
  const fautes: string[] = [];
  const familles = new Set(Object.keys(donnees.familles.familles));
  const citer = (ou: string, noms: readonly string[] | undefined): void => {
    for (const nom of noms ?? [])
      if (!familles.has(nom)) fautes.push(`${ou}: famille de pose inconnue « ${nom} »`);
  };
  const fonctions = new Set(Object.keys(donnees.fonctions.fonctions));
  const pieces = (ou: string, noms: readonly string[] | undefined): void => {
    for (const nom of noms ?? [])
      if (!fonctions.has(nom)) fautes.push(`${ou}: fonction de pièce inconnue « ${nom} »`);
  };
  const champs = (ou: string, p: PlacementFields): void => {
    citer(`${ou}, faces`, p.faces?.families);
    citer(`${ou}, near`, p.near?.families);
    pieces(`${ou}, rooms`, p.rooms);
  };
  champs('pose/familles.json: defaut', donnees.familles.defaut);
  for (const [nom, famille] of Object.entries(donnees.familles.familles))
    champs(`pose/familles.json: ${nom}`, famille.placement);
  for (const fiche of donnees.fiches.values()) {
    if (fiche.placement === undefined) continue;
    const ou = `donnees/commun/meubles/${fiche.id}.json: placement`;
    citer(ou, [fiche.placement.family]);
    champs(ou, fiche.placement);
  }
  for (const [nom, fonction] of Object.entries(donnees.fonctions.fonctions))
    for (const attente of fonction.attend) {
      citer(`pose/fonctions.json: ${nom} (${attente.dit})`, attente.familles);
      for (const type of attente.types ?? [])
        if (!donnees.fiches.has(type))
          fautes.push(`pose/fonctions.json: ${nom} (${attente.dit}): fiche inconnue « ${type} »`);
      if ((attente.familles ?? []).length + (attente.types ?? []).length === 0)
        fautes.push(`pose/fonctions.json: ${nom} (${attente.dit}): ni famille ni fiche attendue`);
    }
  for (const [fonction, type] of Object.entries(donnees.regles.place_libre.gabarits))
    if (!donnees.fiches.has(type))
      fautes.push(`pose/regles.json: place_libre.gabarits.${fonction}: fiche inconnue « ${type} »`);
  return fautes;
}
