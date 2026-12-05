/**
 * Événements des briques de la rue: nés chez l'hôte, lus par l'interface (carte de lecture,
 * vitrine, avis), le son et le rendu des deux machines. Le texte n'y voyage pas: il est dans les
 * données, l'événement dit seulement laquelle des variantes.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';

export const STREET_EVENTS = [
  /**
   * Brique `read`: ce joueur lit; son interface ouvre la carte de lecture du meuble `prop` à la
   * variante `variant`. `noted`: la lecture vient d'inscrire quelque chose au carnet commun.
   */
  v.strictObject({
    type: v.literal('read_opened'),
    player: PlayerIndexSchema,
    target: IdSchema,
    prop: IdSchema,
    variant: v.pipe(IntSchema, v.minValue(0)),
    noted: v.boolean(),
  }),
  /** Brique `listen`: ce joueur écoute l'air `entry`; `fresh`: il ne l'avait jamais entendu. */
  v.strictObject({
    type: v.literal('listened'),
    player: PlayerIndexSchema,
    target: IdSchema,
    entry: IdSchema,
    fresh: v.boolean(),
  }),
  /**
   * Brique `feed`: ce joueur a donné `item` au groupe `flock`; `together`: l'autre vient de le
   * faire aussi (le groupe est plus grand, la photo « envol » devient possible); `bond`: jours
   * nourris de l'animal nommé, `null` sans lien.
   */
  v.strictObject({
    type: v.literal('fed'),
    player: PlayerIndexSchema,
    target: IdSchema,
    item: IdSchema,
    flock: IdSchema,
    together: v.boolean(),
    bond: v.nullable(v.pipe(IntSchema, v.minValue(0))),
  }),
  /** Brique `wait`: ce joueur attend le passage de la minute `at` (minute du jour). */
  v.strictObject({
    type: v.literal('wait_started'),
    player: PlayerIndexSchema,
    target: IdSchema,
    at: v.pipe(IntSchema, v.minValue(0), v.maxValue(1440)),
  }),
  /** Fin d'une attente: le passage est arrivé (`arrived`), ou le joueur est reparti. */
  v.strictObject({
    type: v.literal('wait_ended'),
    player: PlayerIndexSchema,
    target: IdSchema,
    arrived: v.boolean(),
  }),
  /** Brique `browse`: ce joueur regarde la vitrine du commerce `shop`; son interface l'ouvre. */
  v.strictObject({
    type: v.literal('browse_opened'),
    player: PlayerIndexSchema,
    target: IdSchema,
    shop: IdSchema,
  }),
  /** Une envie notée (`on`) ou rayée de la liste du carnet par ce joueur. */
  v.strictObject({
    type: v.literal('wish_noted'),
    player: PlayerIndexSchema,
    item: IdSchema,
    on: v.boolean(),
  }),
] as const;
