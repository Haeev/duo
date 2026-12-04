/** Intentions des courses de véhicule de voie (`index.ts`). */
import * as v from 'valibot';

export const RACE_INTENTS = [
  /**
   * À bord, à l'arrêt de départ d'une course: la prépare (le chrono part au premier coup qui fait
   * rouler le véhicule). Course préparée: l'annule. En course: rien.
   */
  v.strictObject({ type: v.literal('race_toggle') }),
] as const;
