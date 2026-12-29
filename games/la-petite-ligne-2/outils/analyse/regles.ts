/**
 * Les règles de l'analyse des quêtes et leurs réglages (`donnees-src/analyse/regles.json`):
 * chaque règle a un identifiant, une gravité pour l'histoire principale (`gravite`) et une pour le
 * reste (`secondaire`: suites secondaires, dialogues, scènes), et sa phrase pour le relevé.
 */
import * as v from 'valibot';

export const REGLES = [
  'obtenable',
  'saison',
  'saison-variable',
  'outil',
  'cible',
  'habitant',
  'place',
  'fait-orphelin',
  'porte-fermee',
  'a-deux',
  'avis-muet',
] as const;
export type Regle = (typeof REGLES)[number];

export const GRAVITES = ['erreur', 'alerte', 'info'] as const;
export type Gravite = (typeof GRAVITES)[number];

const Texte = v.pipe(v.string(), v.minLength(1), v.maxLength(400));

const ReglageRegle = v.strictObject({
  /** `false`: la règle est coupée. */
  active: v.boolean(),
  /** Gravité d'un constat sur la suite principale du lieu. */
  gravite: v.picklist(GRAVITES),
  /** Gravité ailleurs: suite secondaire ou petite demande, dialogue, scène. */
  secondaire: v.picklist(GRAVITES),
  /** Ce que la règle vérifie, en une phrase (reprise dans le relevé). */
  dit: Texte,
});

export const ReglagesSchema = v.strictObject({
  schema: v.literal(1),
  horizon: v.strictObject({
    /** Jours de jeu au-delà desquels une étape compte pour infranchissable. */
    jours: v.pipe(v.number(), v.integer(), v.minValue(14), v.maxValue(560)),
    pourquoi: Texte,
  }),
  repere: v.strictObject({
    /** Distance (m) au-delà de laquelle un repère ne mène pas où l'étape se fait. */
    distance: v.pipe(v.number(), v.minValue(1), v.maxValue(100)),
    /** Distance (m) d'un repère au meuble qu'un besoin vise (lit, pompe). */
    meuble: v.pipe(v.number(), v.minValue(0.5), v.maxValue(20)),
    pourquoi: Texte,
  }),
  regles: v.strictObject(
    Object.fromEntries(REGLES.map((r) => [r, ReglageRegle])) as Record<Regle, typeof ReglageRegle>,
  ),
});
export type Reglages = v.InferOutput<typeof ReglagesSchema>;

/** Valide les réglages lus (fichier JSON): lève une erreur lisible au premier défaut. */
export function lireReglages(brut: unknown, chemin: string): Reglages {
  const lu = v.safeParse(ReglagesSchema, brut);
  if (lu.success) return lu.output;
  const fautes = lu.issues.map((i) => `${chemin}, ${v.getDotPath(i) ?? ''}: ${i.message}`);
  throw new Error(`réglages de l'analyse invalides:\n- ${fautes.join('\n- ')}`);
}
