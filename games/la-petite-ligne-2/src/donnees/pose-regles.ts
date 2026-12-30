/**
 * Règle de pose résolue d'une fiche de meuble (valeurs par défaut de `familles.json`, puis sa
 * famille, puis ses exceptions). Partagée par le contrôle de cohérence (`outils/lieu/pose.ts`,
 * qui la réexporte) et par le mode déco du jeu (`simulation/logement/pose.ts`): mêmes mots, mêmes
 * côtés, une seule logique.
 *
 * Module pur (Valibot seul), imports relatifs avec leur extension: les outils le lancent sous Node.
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
} from './schemas/placement.ts';

const Texte = v.pipe(v.string(), v.minLength(1));
const Nom = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{0,39}$/));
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

/**
 * Le même fichier vu par le jeu: sans les phrases (`dit`), que la fabrication lui ôte
 * (`outils/notes-de-production.ts`). Les outils, eux, l'exigent en entier (`FamillesSchema`).
 */
export const FamillesDuJeuSchema = v.object({
  defaut: PlacementFieldsSchema,
  familles: v.record(Nom, v.object({ placement: PlacementFieldsSchema })),
});
export type FamillesDuJeu = v.InferOutput<typeof FamillesDuJeuSchema>;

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
  /** Posé sur une case d'eau, il est rendu à la surface de l'eau (champ `floats`). */
  readonly flotte: boolean;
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
export function resoudrePose(fiche: FichePose, familles: FamillesDuJeu): PoseResolue {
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
    flotte: choisir('floats') ?? false,
  };
}
