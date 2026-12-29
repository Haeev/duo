/**
 * Marche d'une horloge du décor. Sans rien écrire, elle suit l'heure du monde. Arrêtée ou
 * capricieuse, elle le dit dans sa donnée: la pièce `pendule` de la fiche d'un bâtiment (`heure`,
 * `repart`), ou le champ `clock` d'un meuble. Le moteur ne nomme aucune horloge.
 */
import * as v from 'valibot';
import { FactKeySchema } from './regles';

/** Une heure de cadran, `h:mm`. */
export const ClockTimeSchema = v.pipe(v.string(), v.regex(/^([01]?\d|2[0-3]):[0-5]\d$/));

export const ClockPaceSchema = v.variant('pace', [
  /** Arrêtée sur `at` tant que le fait `until` n'est pas vrai (absent: pour toujours). */
  v.strictObject({
    pace: v.literal('stopped'),
    at: ClockTimeSchema,
    until: v.exactOptional(FactKeySchema),
  }),
  /** Elle hésite: l'aiguille des minutes avance, puis revient d'une minute. */
  v.strictObject({ pace: v.literal('hesitant') }),
]);
export type ClockPace = v.InferOutput<typeof ClockPaceSchema>;
