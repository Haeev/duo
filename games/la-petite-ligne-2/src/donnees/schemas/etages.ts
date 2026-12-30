/**
 * Relief en étages d'un lieu (ADR 0028): l'altitude de base du sol, sous le relief fin du rendu.
 * Fabriqué par `pnpm lieu` depuis `dehors/etages.json`; un lieu sans étage n'a pas ce champ. La
 * simulation n'en lit rien: elle ne voit que des cases bloquées (talus, murs) ou libres.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema } from './communs';

const LineSchema = v.tuple([FiniteSchema, FiniteSchema]);

/** Un escalier droit: ses marches, de son pied (`from`, à `low` m) à son haut (`to`, à `high` m). */
export const StairSchema = v.strictObject({
  id: IdSchema,
  from: LineSchema,
  to: LineSchema,
  width: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(12)),
  low: FiniteSchema,
  high: FiniteSchema,
  steps: v.pipe(IntSchema, v.minValue(2), v.maxValue(400)),
  /** Paliers: la marche (à partir de 1) que chacun allonge de `landing` m. */
  landings: v.pipe(v.array(v.pipe(IntSchema, v.minValue(1))), v.maxLength(24)),
  landing: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(4)),
  /** Garde-corps de chaque côté. */
  rails: v.boolean(),
});
export type StairDef = v.InferOutput<typeof StairSchema>;

/** Un mur de soutènement: ses cases, et ce qui dépasse au-dessus de l'étage qu'il tient. */
export const RetainingWallSchema = v.strictObject({
  id: IdSchema,
  /** Cases du mur, en rectangles d'une case de haut: x, y, longueur. */
  rows: v.pipe(v.array(v.tuple([IntSchema, IntSchema, IntSchema])), v.minLength(1)),
  /** Parapet au-dessus du sol de l'étage (m); 0: à fleur. */
  parapet: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1.2)),
  /**
   * Au bord d'une rampe en biais: où l'on s'arrête (m), en traits x, y, x, y, le mur à leur droite.
   * Le muret s'y dessine sur un fil et non sur ses cases.
   */
  stops: v.exactOptional(
    v.pipe(
      v.array(v.tuple([FiniteSchema, FiniteSchema, FiniteSchema, FiniteSchema])),
      v.minLength(1),
      v.maxLength(16),
    ),
  ),
});
export type RetainingWallDef = v.InferOutput<typeof RetainingWallSchema>;

export const AltitudeSchema = v.strictObject({
  /**
   * Altitude (mm) du coin nord-ouest de chaque case, ligne après ligne, en écarts au voisin de
   * gauche (la première case d'une ligne: au-dessus d'elle), par plages: écart, longueur...
   */
  runs: v.pipe(v.array(IntSchema), v.minLength(2)),
  stairs: v.exactOptional(v.pipe(v.array(StairSchema), v.maxLength(32))),
  walls: v.exactOptional(v.pipe(v.array(RetainingWallSchema), v.maxLength(64))),
});
export type AltitudeDef = v.InferOutput<typeof AltitudeSchema>;
