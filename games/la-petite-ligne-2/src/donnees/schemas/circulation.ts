/**
 * Circulation d'un lieu (`lieux/<lieu>/circulation.json`): des tours fermés que des véhicules
 * parcourent selon l'heure. Comme la foule (ADR 0026), rien n'est sauvegardé ni transmis: chaque
 * machine calcule où est chaque véhicule (`simulation/circulation/`). Un lieu sans ce fichier n'a
 * pas de véhicules et n'en paie rien. Le fichier vient du plan, personne n'en tape les coordonnées.
 */
import * as v from 'valibot';
import {
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  PropIdSchema,
  TextSchema,
} from './communs';

const Metres = v.pipe(FiniteSchema, v.minValue(-12), v.maxValue(12));

/** Un véhicule: le modèle d'un meuble, son gabarit (m, attelage ou pousseur compris), son allure. */
export const TrafficCarSchema = v.strictObject({
  prop: PropIdSchema,
  length: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(12)),
  width: v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(3)),
  /** Allure prévue (m/s réelles). */
  speed: v.pipe(FiniteSchema, v.minValue(0.3), v.maxValue(5)),
  /** Quelqu'un le pousse, à pied derrière lui. */
  pushed: v.exactOptional(v.boolean()),
  pourquoi: TextSchema,
});
export type TrafficCarDef = v.InferOutput<typeof TrafficCarSchema>;

/** Un carrefour du tour (m), et le côté tenu jusqu'au suivant: tant de mètres à droite de l'axe. */
const CornerSchema = v.strictObject({ x: FiniteSchema, y: FiniteSchema, side: Metres });

/** Un endroit du tour: tant de mètres après un carrefour, rangé de `aside` mètres vers la droite. */
const Spot = {
  corner: v.pipe(IntSchema, v.minValue(0), v.maxValue(23)),
  shift: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(200)),
  aside: v.exactOptional(Metres),
  pourquoi: TextSchema,
};

export const TrafficStopSchema = v.strictObject({
  ...Spot,
  /** Part du temps d'arrêt du tour passée ici (poids relatif aux autres arrêts). */
  share: v.pipe(FiniteSchema, v.minValue(0.05), v.maxValue(10)),
});

/** La place d'un véhicule hors service: on l'y voit à l'arrêt, il en part et il y revient. */
export const TrafficRestSchema = v.strictObject(Spot);

export const TrafficTourSchema = v.strictObject({
  car: IdSchema,
  corners: v.pipe(v.array(CornerSchema), v.minLength(2), v.maxLength(24)),
  /** Rayon des virages (m). */
  turn: v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(12)),
  /** Décalage du tour dans le cycle (s réelles). */
  start: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(3600)),
  stops: v.pipe(v.array(TrafficStopSchema), v.minLength(1), v.maxLength(12)),
  /** Une place par véhicule du tour, dans l'ordre où ils prennent leur service. */
  rests: v.pipe(v.array(TrafficRestSchema), v.minLength(1), v.maxLength(8)),
  /** Combien roulent, à partir de cette minute du jour; en boucle sur minuit. */
  hours: v.pipe(
    v.array(
      v.strictObject({
        minute: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1439)),
        cars: v.pipe(IntSchema, v.minValue(0), v.maxValue(8)),
      }),
    ),
    v.minLength(1),
    v.maxLength(24),
    v.check(
      (hours) => hours.every((h, i) => i === 0 || h.minute > (hours[i - 1]?.minute ?? -1)),
      'heures: minutes strictement croissantes',
    ),
  ),
  pourquoi: TextSchema,
});
export type TrafficTourDef = v.InferOutput<typeof TrafficTourSchema>;

export const TrafficSchema = v.strictObject({
  schema: FileVersionSchema,
  pourquoi: TextSchema,
  /**
   * Durée d'un tour, arrêts compris (s réelles), la même pour tous: deux files qui se croisent le
   * font alors toujours au même endroit, et le contrôle d'un cycle vaut pour toute la journée.
   */
  cycle: v.pipe(FiniteSchema, v.minValue(20), v.maxValue(3600)),
  cars: v.record(IdSchema, TrafficCarSchema),
  tours: v.record(IdSchema, TrafficTourSchema),
});
export type TrafficDef = v.InferOutput<typeof TrafficSchema>;
