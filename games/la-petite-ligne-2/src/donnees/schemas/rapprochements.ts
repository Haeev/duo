/**
 * Enquêtes dans les archives, « les Rapprochements » (hautefonte/02, section 6):
 * `donnees/lieux/<lieu>/archives/<id>.json`, un fichier par fiche, de deux types: une `piece` (un
 * papier et ses champs soulignés) ou un `dossier` (une question, ses deux pupitres, ses papiers et
 * les rapprochements qui y répondent). Moteur et recette d'ajout: `src/simulation/rapprochements/`.
 */
import * as v from 'valibot';
import { FileVersionSchema, IdSchema, IntSchema, LabelSchema } from './communs';
import { ConditionSchema, EffectSchema } from './regles';

const text = (
  max: number,
): v.SchemaWithPipe<
  readonly [
    v.StringSchema<undefined>,
    v.MinLengthAction<string, 1, undefined>,
    v.MaxLengthAction<string, number, undefined>,
  ]
> => v.pipe(v.string(), v.minLength(1), v.maxLength(max));

/** Ce qu'un champ souligné est: deux champs « concordent » par leur nature et leur valeur. */
export const FIELD_KINDS = [
  'name',
  'date',
  'number',
  'stamp',
  'hand',
  'address',
  'amount',
  'hour',
  'mention',
] as const;

/** Relations que nomme le second pupitre: même valeur, valeurs incompatibles, absence. */
export const RELATIONS = ['agree', 'contradict', 'lack'] as const;
export type Relation = (typeof RELATIONS)[number];

/** Allure du papier: machine à écrire, tableau imprimé, carnet, fiche cartonnée, lettre, formulaire. */
export const PAPER_LOOKS = ['typed', 'printed', 'notebook', 'card', 'letter', 'form'] as const;
export const STAMP_INKS = ['red', 'violet', 'blue'] as const;

export const ArchiveFieldSchema = v.strictObject({
  id: IdSchema,
  kind: v.picklist(FIELD_KINDS),
  /** Ce que lit le joueur, souligné, à la place de `{id}` dans les lignes. */
  text: text(60),
  /** Valeur comparée (« 05:12 »), jamais montrée. */
  value: text(40),
  /** Ce que la loupe montre en plus (la boucle d'un L), `null`: rien de plus. */
  zoom: v.nullable(text(160)),
});
export type ArchiveField = v.InferOutput<typeof ArchiveFieldSchema>;

export const ArchivePieceSchema = v.strictObject({
  schema: FileVersionSchema,
  type: v.literal('piece'),
  id: IdSchema,
  title: text(48),
  look: v.picklist(PAPER_LOOKS),
  /** Service ou personne d'où vient le papier, en tête. */
  from: text(60),
  date: text(48),
  /** Trois à huit lignes; `{champ}` y pose un champ souligné, chacun une seule fois. */
  lines: v.pipe(v.array(text(170)), v.minLength(3), v.maxLength(8)),
  fields: v.pipe(v.array(ArchiveFieldSchema), v.minLength(2), v.maxLength(6)),
  stamp: v.nullable(v.strictObject({ text: text(28), ink: v.picklist(STAMP_INKS) })),
  /** Marginale au crayon, de la main de l'archiviste. */
  note: v.nullable(text(110)),
  /** Consultation sur place: ne part pas par le tube. */
  onSite: v.boolean(),
  /** Papier trompeur: un rapprochement « contredit » le démasque (contrôlé au chargement). */
  misleading: v.boolean(),
});
export type ArchivePieceDef = v.InferOutput<typeof ArchivePieceSchema>;

/** Un champ d'un papier, ou le papier entier (`field: null`). */
export const ArchiveRefSchema = v.strictObject({ piece: IdSchema, field: v.nullable(IdSchema) });
export type ArchiveRef = v.InferOutput<typeof ArchiveRefSchema>;

/** Une paire qui établit le rapprochement. */
const WaySchema = v.strictObject({ a: ArchiveRefSchema, b: ArchiveRefSchema });
export type ArchiveWay = v.InferOutput<typeof WaySchema>;

/** Un côté d'une marginale: n'importe lequel de ces champs ou papiers. */
const Side = v.pipe(v.array(ArchiveRefSchema), v.minLength(1), v.maxLength(16));

export const ArchiveLinkSchema = v.strictObject({
  id: IdSchema,
  /** Les paires admises: toute paire qui prouve la même chose. La première est celle des indices. */
  ways: v.pipe(v.array(WaySchema), v.minLength(1), v.maxLength(10)),
  relation: v.picklist(RELATIONS),
  /** Premier indice: dans quelle direction chercher, sans nommer de papier. */
  hint: text(200),
  /** Ce que le Tableau écrit sur la ficelle. */
  thread: text(48),
  /** Ce que l'on a compris, en une phrase. */
  fact: text(220),
});
export type ArchiveLinkDef = v.InferOutput<typeof ArchiveLinkSchema>;

const DeskSchema = v.strictObject({
  /** Meuble de la carte où l'on s'installe. Le même pour les deux: une table, deux côtés. */
  object: IdSchema,
  name: LabelSchema,
});

const Lines = v.pipe(v.array(text(150)), v.minLength(1), v.maxLength(8));

export const ArchiveCaseSchema = v.strictObject({
  schema: FileVersionSchema,
  type: v.literal('dossier'),
  id: IdSchema,
  title: text(48),
  question: text(110),
  /** L'habitant qui commente en marge et donne les indices. */
  keeper: IdSchema,
  desks: v.strictTuple([DeskSchema, DeskSchema]),
  /** Ce qui l'ouvre (toutes vraies); fini, il ne se rouvre pas. */
  when: v.array(ConditionSchema),
  /** Vrai: l'écran guide chaque geste (le tout premier dossier). */
  lesson: v.boolean(),
  /** Ce qui porte un papier d'un pupitre à l'autre, et son trajet en secondes. */
  carrier: v.strictObject({
    name: LabelSchema,
    seconds: v.pipe(IntSchema, v.minValue(1), v.maxValue(20)),
  }),
  /** `arrives`: nombre de rapprochements établis qui fait venir le papier (0: dès l'ouverture). */
  pieces: v.pipe(
    v.array(
      v.strictObject({
        piece: IdSchema,
        desk: v.picklist([0, 1]),
        arrives: v.pipe(IntSchema, v.minValue(0), v.maxValue(5)),
      }),
    ),
    v.minLength(2),
    v.maxLength(16),
  ),
  links: v.pipe(v.array(ArchiveLinkSchema), v.minLength(1), v.maxLength(6)),
  /**
   * Paires justes mais pas attendues: chacune sa marginale, qui reconnaît la trouvaille. La première
   * qui convient l'emporte, quelle que soit la relation nommée: une paire précise avant un groupe.
   */
  asides: v.pipe(v.array(v.strictObject({ a: Side, b: Side, text: text(160) })), v.maxLength(48)),
  /**
   * Marginales d'un essai pour rien: `unrelated` rien à voir, `relation` bons papiers mais mauvais
   * mot, `whole` il fallait montrer le papier entier, `idle` exact mais inutile, `known` déjà fait.
   */
  margins: v.strictObject({
    unrelated: Lines,
    relation: Lines,
    whole: Lines,
    idle: Lines,
    known: Lines,
  }),
  /** Conclusion écrite au Tableau. */
  conclusion: v.pipe(v.array(text(220)), v.minLength(1), v.maxLength(4)),
  effects: v.array(EffectSchema),
});
export type ArchiveCaseDef = v.InferOutput<typeof ArchiveCaseSchema>;

export const ArchiveFileSchema = v.variant('type', [ArchivePieceSchema, ArchiveCaseSchema]);

/** Les archives d'un lieu: ses dossiers et ses pièces, par identifiant. */
export interface ArchiveContent {
  readonly cases: Readonly<Record<string, ArchiveCaseDef>>;
  readonly pieces: Readonly<Record<string, ArchivePieceDef>>;
}
