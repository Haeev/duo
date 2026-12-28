/** Intentions des scènes. */
import * as v from 'valibot';

export const SCENE_INTENTS = [
  /** Réplique de scène lue: elle passe quand chaque joueur concerné l'a lue (ou au délai). */
  v.strictObject({ type: v.literal('scene_next') }),
  /** Option choisie (son rang) dans une attente à choix (`choose`), par le joueur de ce rôle. */
  v.strictObject({
    type: v.literal('scene_choose'),
    option: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3)),
  }),
] as const;
