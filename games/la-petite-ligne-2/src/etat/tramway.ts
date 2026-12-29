/**
 * Tramway d'un lieu (`simulation/tramway/`), dans la tranche « lieu ». Les rames n'y sont pas: où
 * elles sont est une fonction pure de l'heure. Seuls y sont les joueurs à bord et les rendez-vous
 * en cours; la sauvegarde les reprend tels quels, l'heure dit où en est le trajet.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema } from '../donnees/schemas/communs';

const Day = v.pipe(IntSchema, v.minValue(1));
const Minute = v.pipe(IntSchema, v.minValue(0), v.maxValue(1439));

/** Comment le trajet a été payé: rendu tel quel à qui redescend avant le départ. */
export const FARES = ['ticket', 'cash', 'badge'] as const;

export type Fare = (typeof FARES)[number];

export const TramRideSchema = v.strictObject({
  line: IdSchema,
  service: IdSchema,
  /** La course prise: son départ du premier arrêt du parcours (minute du jour) et son jour. */
  departure: Minute,
  day: Day,
  /** Rang dans le parcours de l'arrêt où il est monté. */
  from: v.pipe(IntSchema, v.minValue(0), v.maxValue(11)),
  paid: v.picklist(FARES),
  /** Il veut que l'heure file jusqu'au prochain arrêt. */
  hurry: v.boolean(),
});
export type TramRide = v.InferOutput<typeof TramRideSchema>;

/** Un rendez-vous donné et pas encore tenu. */
export const MeetingSchema = v.strictObject({
  /** Prochain jour où il se joue. */
  day: Day,
  /** Déjà reporté au moins une fois. */
  late: v.boolean(),
});

/**
 * L'horloge s'est figée à `at` (une scène d'histoire): les rames ont fini leur mouvement pendant `ran`
 * minutes, puis elles attendent que l'heure les rattrape. Oubliée quand c'est fait.
 */
export const TramPauseSchema = v.strictObject({
  at: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1440)),
  ran: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(120)),
});
export type TramPause = v.InferOutput<typeof TramPauseSchema>;

export const TramStateSchema = v.strictObject({
  rides: v.tuple([v.nullable(TramRideSchema), v.nullable(TramRideSchema)]),
  meetings: v.record(IdSchema, MeetingSchema),
  /** Les scènes que l'heure n'a pas encore rattrapées, dans l'ordre; absent: aucune. */
  pauses: v.exactOptional(v.pipe(v.array(TramPauseSchema), v.maxLength(8))),
});
export type TramState = v.InferOutput<typeof TramStateSchema>;

export function freshTramState(): TramState {
  return { rides: [null, null], meetings: {} };
}
