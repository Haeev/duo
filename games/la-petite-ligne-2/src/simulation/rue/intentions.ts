/**
 * Intentions des briques de la rue. La touche d'action ouvre la vitrine (`browse`); noter ou
 * rayer un article de la liste d'envies passe par `wish_note`, que l'hôte contrôle (vitrine à
 * portée, article vendu par ce commerce).
 */
import * as v from 'valibot';
import { IdSchema } from '../../donnees/schemas/communs';

export const STREET_INTENTS = [
  v.strictObject({ type: v.literal('wish_note'), target: IdSchema, item: IdSchema }),
] as const;
