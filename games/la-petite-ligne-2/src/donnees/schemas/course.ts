/**
 * Course de véhicule de voie (`lieux/<lieu>/courses/<id>.json`): un départ à un arrêt du
 * véhicule, des points de passage dans l'ordre, un temps à battre et un record gardé dans la
 * mémoire de la partie. La course d'Aubrune (draisine, halte, portail et retour) en est une. Le
 * moteur (`simulation/courses/`) ne connaît aucune course par son nom. Règle:
 * `docs/jeux/jeu-1/refonte/draisine-et-rayon.md`.
 */
import * as v from 'valibot';
import { FileVersionSchema, IdSchema, IntSchema, LabelSchema, TextSchema } from './communs';
import { ConditionSchema, EffectSchema } from './regles';

const Seconds = v.pipe(IntSchema, v.minValue(10), v.maxValue(900));
const Line = v.pipe(v.string(), v.minLength(1), v.maxLength(160));

export const RailRaceSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  /** Nom montré à bord (« la course du portail »), sans majuscule. */
  name: LabelSchema,
  /** Pourquoi cette course, ce parcours, ce temps. Ignoré du moteur. */
  pourquoi: TextSchema,
  /** Le véhicule de voie du lieu (`vehicules/<id>.json`). */
  vehicle: IdSchema,
  /** Arrêt du véhicule où la course se prépare (véhicule arrêté, les deux à bord). */
  start: IdSchema,
  /** Arrêts du véhicule à franchir dans l'ordre; le dernier est l'arrivée. */
  via: v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(6)),
  /** Temps à battre (s), et son nom affiché (« le temps d'Émile »). */
  target: v.strictObject({ seconds: Seconds, name: LabelSchema }),
  /** Au-delà (s), la course est abandonnée sans rien coûter. */
  limit: Seconds,
  /** Conditions d'histoire pour la proposer (vide: dès que le véhicule sort). */
  when: v.array(ConditionSchema),
  /** Effets joués une fois, la première fois que le temps à battre est battu. */
  beaten: v.pipe(v.array(EffectSchema), v.maxLength(8)),
  /** Textes (tutoiement, phrases courtes). */
  lines: v.strictObject({
    /** La règle en une phrase, montrée à bord avant le départ. */
    rule: Line,
    /** Verbe du bouton qui prépare la course. */
    ready: LabelSchema,
    /** Course préparée: ce qui fait partir le chrono. */
    set: Line,
    /** Arrivée sous le temps à battre, la première fois (`{temps}`: le temps fait). */
    beaten: Line,
  }),
});
export type RailRaceDef = v.InferOutput<typeof RailRaceSchema>;
