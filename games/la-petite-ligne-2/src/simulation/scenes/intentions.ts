/** Intentions des scènes. */
import * as v from 'valibot';
import { IdSchema } from '../../donnees/schemas/communs';

/**
 * Le temps montré à l'écran au moment de l'appui: chez l'invité, la réplique a pu changer entre
 * temps chez l'hôte, qui écarte alors l'intention.
 */
const At = v.exactOptional(
  v.strictObject({ scene: IdSchema, beat: v.pipe(v.number(), v.integer(), v.minValue(0)) }),
);

export const SCENE_INTENTS = [
  /** Réplique de scène lue: elle passe quand chaque joueur concerné l'a lue (ou au délai). */
  v.strictObject({ type: v.literal('scene_next'), at: At }),
  /** Option choisie (son rang) dans une attente à choix (`choose`), par le joueur de ce rôle. */
  v.strictObject({
    type: v.literal('scene_choose'),
    option: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3)),
    at: At,
  }),
] as const;
