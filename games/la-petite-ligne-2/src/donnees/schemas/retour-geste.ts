/**
 * Retour d'un geste (`donnees/commun/gestes/retours/<clip>.json`, gabarit
 * `_gabarits/retour-de-geste.jsonc`): ce que fait l'objet touché quand le geste porte (une secousse,
 * un tassement) et les quelques particules qui en partent (feuilles, copeaux, mottes, gouttes).
 * Une fiche par clip de geste; une ressource ou un meuble peut la retoucher par son champ
 * `feedback` (`GestureFeedbackOverrideSchema`). Purement visuel: lu par le rendu
 * (`src/rendu/gestes/`) sur les événements déjà répliqués, rien dans l'état simulé.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema, TextSchema } from './communs';
import { SEASONS } from './prise';

const ColorSchema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i, 'couleur #rrggbb attendue'));

const range = (min: number, max: number) =>
  v.pipe(
    v.tuple([
      v.pipe(FiniteSchema, v.minValue(min), v.maxValue(max)),
      v.pipe(FiniteSchema, v.minValue(min), v.maxValue(max)),
    ]),
    v.check(([a, b]) => a <= b, 'intervalle [min, max] attendu'),
  );

/**
 * Réaction de l'objet touché: il penche autour de son pied (`tilt`, en degrés, à l'opposé du
 * joueur) en `cycles` allers-retours amortis, et s'enfonce de `dip` mètres puis remonte.
 * `cycles` 0,5: une seule poussée; 2 à 3: un tremblement.
 */
export const GestureReactionSchema = v.strictObject({
  seconds: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(0.6)),
  tilt: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(12)),
  cycles: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(5)),
  dip: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(0.1)),
});
export type GestureReaction = v.InferOutput<typeof GestureReactionSchema>;

/** Formes des particules, dessinées à bord net avec un liseré d'encre (aucune texture). */
export const PARTICLE_SHAPES = ['leaf', 'chip', 'clod', 'drop'] as const;
export type ParticleShape = (typeof PARTICLE_SHAPES)[number];

/**
 * Particules: `count` éclats tirés d'un même départ, sans hasard (même image chez les deux
 * joueurs). `from`: au pied de l'objet touché (`target`) ou devant les mains du joueur (`player`,
 * à `ahead` mètres), à `height` mètres du sol, dans un disque de `spread` mètres. Chaque éclat
 * part vers l'extérieur à `speed` m/s, monte à `rise` m/s, retombe à `gravity` m/s², flotte de
 * `flutter` mètres (une feuille), et s'efface sur `seconds`.
 */
export const GestureParticlesSchema = v.strictObject({
  count: v.pipe(IntSchema, v.minValue(1), v.maxValue(12)),
  shape: v.picklist(PARTICLE_SHAPES),
  colors: v.pipe(v.array(ColorSchema), v.minLength(1), v.maxLength(4)),
  size: range(0.01, 0.3),
  from: v.picklist(['target', 'player']),
  ahead: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
  height: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(4)),
  spread: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(2)),
  speed: range(0, 5),
  rise: v.pipe(FiniteSchema, v.minValue(-3), v.maxValue(5)),
  gravity: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(20)),
  flutter: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(0.5)),
  seconds: v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(1.5)),
});
export type GestureParticles = v.InferOutput<typeof GestureParticlesSchema>;

export const GestureFeedbackSchema = v.strictObject({
  schema: v.literal(1),
  /** Le clip du geste (`chop`, `dig`...) = nom du fichier. */
  id: IdSchema,
  /** Pourquoi cette réaction et ces particules (règle de cohérence du studio). */
  pourquoi: TextSchema,
  /** Événement qui déclenche: la fin du geste (le coup porté) ou son début (les mains dans l'eau). */
  moment: v.optional(v.picklist(['done', 'start']), 'done'),
  /** `null`: l'objet ne bouge pas (une baignoire, une terre dont les cases sont dessinées à part). */
  reaction: v.nullable(GestureReactionSchema),
  particles: v.nullable(GestureParticlesSchema),
});
export type GestureFeedbackDef = v.InferOutput<typeof GestureFeedbackSchema>;

/**
 * Retouche par ressource ou par meuble (champ `feedback` de sa fiche), valable pour tous ses
 * gestes: chaque champ donné remplace celui de la fiche du clip; `null` coupe la réaction ou les
 * particules (une baignoire ne tremble pas). `seasons` limite la retouche à ces saisons (feuilles
 * rousses du pommier: l'automne); hors saison, la fiche du clip s'applique telle quelle. Absent ou
 * vide: toutes les saisons.
 */
export const GestureFeedbackOverrideSchema = v.strictObject({
  seasons: v.exactOptional(v.array(v.picklist(SEASONS))),
  reaction: v.exactOptional(v.nullable(v.partial(GestureReactionSchema))),
  particles: v.exactOptional(v.nullable(v.partial(GestureParticlesSchema))),
});
export type GestureFeedbackOverride = v.InferOutput<typeof GestureFeedbackOverrideSchema>;
