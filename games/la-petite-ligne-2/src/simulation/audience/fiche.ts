/** La fiche d'un conseil à deux postes et ses contrôles. Modèle: `donnees/_gabarits/audience.jsonc`. */
import * as v from 'valibot';
import { FileVersionSchema, IdSchema, LabelSchema } from '../../donnees/schemas/communs';
import { ROOM } from './reglages';

const Line = v.pipe(v.string(), v.minLength(2), v.maxLength(120));
/** Trois choix, le juste d'abord; le moteur les mélange. */
const Three = v.tuple([Line, Line, Line]);

/** Une chose à apporter, et ce qu'on lit dessus une fois en main. */
const Thing = v.strictObject({ name: Line, read: Line });

export const CouncilSheetSchema = v.strictObject({
  schema: FileVersionSchema,
  pourquoi: v.string(),
  seats: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        name: LabelSchema,
        /** Entendu dans son cornet, vu de près sur sa feuille, quand il n'a rien demandé. */
        idleHorn: Line,
        idleNote: Line,
        /** Questions qui font sa voix; `null`: il vote contre quoi qu'il arrive. */
        wants: v.nullable(v.array(IdSchema)),
      }),
    ),
    v.length(ROOM.seats.length),
  ),
  /** Le siège du dernier tour de cornet de l'ouverture, et ce qu'on y entend. */
  opening: v.strictObject({ last: IdSchema, heard: Line }),
  questions: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        seat: IdSchema,
        /** Dit tout haut, aux deux. */
        loud: Line,
        /** Au cornet, pour le pupitre seul: quoi apporter. Puis la même chose, autrement. */
        horn: v.tuple([Line, Line]),
        /** Sur sa feuille, pour la salle seule: quoi répondre. Puis la même chose, autrement. */
        note: v.tuple([Line, Line]),
        lines: Three,
        things: v.tuple([Thing, Thing, Thing]),
        /** Des papiers sur la table, ou des gens sur le banc. */
        from: v.picklist(['table', 'bench']),
        /** Paire juste; l'apport manque; la phrase manque. Les deux manquent: l'apport, puis la phrase. */
        replies: v.strictObject({ both: Line, noThing: Line, noLine: Line }),
      }),
    ),
    v.length(4),
  ),
  /** La question qui se rattrape à part, sans compter dans les autres. */
  always: IdSchema,
  /** Variante `paire`: la seule réplique d'une réponse qui ne va pas, quelle que soit la moitié. */
  mismatch: Line,
});
export type CouncilSheet = v.InferOutput<typeof CouncilSheetSchema>;
export type Question = CouncilSheet['questions'][number];

/** Un choix bien plus long ou plus court que les autres se remarque: il se condamne seul. */
const SPREAD = 2.2;

export function validateCouncil(sheet: CouncilSheet): string[] {
  const errors: string[] = [];
  const seats = new Set(sheet.seats.map((s) => s.id));
  const questions = new Set(sheet.questions.map((q) => q.id));
  if (!seats.has(sheet.opening.last)) errors.push(`ouverture: siège inconnu`);
  if (!questions.has(sheet.always)) errors.push(`always: question inconnue`);
  for (const seat of sheet.seats)
    for (const id of seat.wants ?? [])
      if (!questions.has(id)) errors.push(`${seat.id}: question inconnue « ${id} »`);
  for (const q of sheet.questions) {
    if (!seats.has(q.seat)) errors.push(`${q.id}: siège inconnu « ${q.seat} »`);
    for (const three of [q.lines, q.things.map((t) => t.name)]) {
      if (new Set(three).size < 3) errors.push(`${q.id}: deux choix identiques`);
      const sizes = three.map((t) => t.length);
      if (three === q.lines && Math.max(...sizes) > SPREAD * Math.min(...sizes))
        errors.push(`${q.id}: une phrase se voit à sa longueur`);
    }
  }
  return errors;
}

export function parseCouncil(value: unknown): CouncilSheet {
  const sheet = v.parse(CouncilSheetSchema, value);
  const errors = validateCouncil(sheet);
  if (errors.length > 0) throw new Error(`audience: ${errors.join('; ')}`);
  return sheet;
}
