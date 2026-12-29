/**
 * Événements du tramway: reçus par les deux machines (sons, annonces). `target`: un objet de la
 * carte au bord du quai, pour placer le son. `rendezvous_met`: les deux étaient à leur place.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';
import { FARES } from '../../etat/tramway';

export const RAME_MOMENTS = [
  'approach',
  'stopped',
  'doors-open',
  'bell',
  'doors-close',
  'leaves',
  'curve',
] as const;
export type RameMoment = (typeof RAME_MOMENTS)[number];

export const TRAM_EVENTS = [
  v.strictObject({
    type: v.literal('tram_moved'),
    what: v.picklist(RAME_MOMENTS),
    line: IdSchema,
    stop: IdSchema,
    target: v.nullable(IdSchema),
  }),
  v.strictObject({
    type: v.literal('tram_boarded'),
    player: PlayerIndexSchema,
    line: IdSchema,
    stop: IdSchema,
  }),
  v.strictObject({
    type: v.literal('tram_punched'),
    player: PlayerIndexSchema,
    paid: v.picklist(FARES),
  }),
  v.strictObject({ type: v.literal('tram_alighted'), player: PlayerIndexSchema, stop: IdSchema }),
  v.strictObject({ type: v.literal('tram_board_read'), player: PlayerIndexSchema, stop: IdSchema }),
  /** Ce joueur veut que l'heure file (`on`), ou se ravise. */
  v.strictObject({ type: v.literal('tram_hurry'), player: PlayerIndexSchema, on: v.boolean() }),
  /** Un détail vu par la vitre, noté par ce joueur; `stop`: l'arrêt vers lequel on roulait. */
  v.strictObject({
    type: v.literal('tram_sight'),
    player: PlayerIndexSchema,
    line: IdSchema,
    stop: IdSchema,
  }),
  /** Il a vu tous les détails de cette ligne: son cadeau, en tickets, et en pièces faute de place. */
  v.strictObject({
    type: v.literal('tram_gift'),
    player: PlayerIndexSchema,
    line: IdSchema,
    tickets: v.pipe(IntSchema, v.minValue(0)),
    cents: v.pipe(IntSchema, v.minValue(0)),
  }),
  v.strictObject({ type: v.literal('rendezvous_opened'), id: IdSchema }),
  v.strictObject({ type: v.literal('rendezvous_met'), id: IdSchema }),
  v.strictObject({ type: v.literal('rendezvous_missed'), id: IdSchema }),
] as const;
