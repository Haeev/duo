/** Intentions d'un joueur installé à un pupitre d'archives. S'installer passe par la touche d'action. */
import * as v from 'valibot';
import { IdSchema, IntSchema } from '../../donnees/schemas/communs';
import { RELATIONS } from '../../donnees/schemas/rapprochements';

export const ARCHIVE_INTENTS = [
  /** Lire un papier (`open`), le poser dans la chemise (`pile`) ou l'envoyer à l'autre (`tube`). */
  v.strictObject({
    type: v.literal('archive_move'),
    piece: IdSchema,
    to: v.picklist(['open', 'pile', 'tube']),
  }),
  /** Choisir un champ, ou le papier entier (`field: null`); le même encore: ne plus rien choisir. */
  v.strictObject({
    type: v.literal('archive_pick'),
    piece: IdSchema,
    field: v.nullable(IdSchema),
  }),
  /** Valider son choix; le second à valider nomme ensuite la relation. */
  v.strictObject({ type: v.literal('archive_confirm') }),
  v.strictObject({ type: v.literal('archive_relation'), relation: v.picklist(RELATIONS) }),
  /** Reprendre son choix validé, ou renoncer à nommer. */
  v.strictObject({ type: v.literal('archive_cancel') }),
  /**
   * Demander l'indice suivant, puis l'aide de l'archiviste. `links`, `level`: ce que l'écran
   * montrait; une demande périmée (deux appuis à la fois) est ignorée.
   */
  v.strictObject({
    type: v.literal('archive_hint'),
    links: v.pipe(IntSchema, v.minValue(0), v.maxValue(6)),
    level: v.pipe(IntSchema, v.minValue(0), v.maxValue(3)),
  }),
  /** Passer de l'autre côté de la même table, s'il est libre (joueur seul). */
  v.strictObject({ type: v.literal('archive_side') }),
  v.strictObject({ type: v.literal('archive_leave') }),
] as const;
