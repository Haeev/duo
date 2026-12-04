/** Événements des courses de véhicule de voie (`index.ts`): l'interface et le son les lisent. */
import * as v from 'valibot';
import { IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';

/** Durée en centièmes de seconde. */
const Hundredths = v.pipe(IntSchema, v.minValue(0), v.maxValue(100_000));

export const RACE_EVENTS = [
  /** Course préparée par ce joueur: le chrono attend le départ. */
  v.strictObject({ type: v.literal('race_ready'), race: IdSchema, player: PlayerIndexSchema }),
  /** Le véhicule s'ébranle: le chrono part. */
  v.strictObject({ type: v.literal('race_started'), race: IdSchema }),
  /** Un point de passage franchi (`leg`: son indice dans `via`), au temps `time`. */
  v.strictObject({
    type: v.literal('race_checkpoint'),
    race: IdSchema,
    leg: v.pipe(IntSchema, v.minValue(0), v.maxValue(8)),
    time: Hundredths,
  }),
  /**
   * Arrivée au temps `time`. `best`: le record d'avant (`null`: première arrivée); `record`:
   * le record est battu; `beaten`: le temps à battre l'est pour la première fois.
   */
  v.strictObject({
    type: v.literal('race_finished'),
    race: IdSchema,
    time: Hundredths,
    best: v.nullable(Hundredths),
    record: v.boolean(),
    beaten: v.boolean(),
  }),
  /**
   * Course abandonnée sans rien coûter: annulée avant le départ (`cancel`), quelqu'un est
   * descendu (`left`), un train a fait ranger le véhicule (`train`), temps limite (`limit`).
   */
  v.strictObject({
    type: v.literal('race_abandoned'),
    race: IdSchema,
    reason: v.picklist(['cancel', 'left', 'train', 'limit']),
  }),
] as const;
