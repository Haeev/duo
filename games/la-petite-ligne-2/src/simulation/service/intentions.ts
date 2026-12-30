/** Intentions d'un service. Le reste passe par la touche d'action (`offres.ts`). */
import * as v from 'valibot';
import { IntSchema } from '../../donnees/schemas/communs';

export const SERVICE_INTENTS = [
  /** Geste de cuisine fini sur la machine du joueur, noté de 1 à 3 (l'hôte borne). */
  v.strictObject({
    type: v.literal('service_gesture'),
    grade: v.pipe(IntSchema, v.minValue(1), v.maxValue(3)),
  }),
  /** Quitter le geste en cours: le ticket redevient à faire. */
  v.strictObject({ type: v.literal('service_gesture_cancel') }),
  /**
   * Choisir aux flèches: le ticket à cuire en cuisine, l'assiette à prendre en salle; avant
   * l'ouverture, le nombre d'étoiles à jouer.
   */
  v.strictObject({ type: v.literal('service_pick'), step: v.picklist([-1, 1]) }),
  /** Lâcher ce qu'on porte (touche X). */
  v.strictObject({ type: v.literal('service_drop') }),
] as const;
