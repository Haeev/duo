/** La fiche d'une manche d'audience et ses contrôles. Modèle: `donnees/_gabarits/audience.jsonc`. */
import * as v from 'valibot';
import { FileVersionSchema, IdSchema, LabelSchema } from '../../donnees/schemas/communs';
import { ROOM } from './reglages';

/** Lu debout, pendant qu'un siège attend: une ligne, jamais deux phrases. */
const Line = v.pipe(v.string(), v.minLength(2), v.maxLength(60));
const Lines = v.pipe(v.array(Line), v.minLength(1), v.maxLength(8));
/** `papier.ligne` */
const RefSchema = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/));

export const HearingSheetSchema = v.strictObject({
  schema: FileVersionSchema,
  pourquoi: v.string(),
  title: Line,
  /** Un à chaque bout de la salle, de gauche à droite. */
  seats: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        name: LabelSchema,
        /** Ses trois poses: il écoute, il se lasse, il a fermé son carnet. */
        poses: v.tuple([Line, Line, Line]),
        /** Ce qu'il dit d'un papier qui ne répond pas à sa question. */
        wrong: Lines,
        /** Ce qu'il répond quand on le fait patienter. */
        talk: Lines,
        /** Ce qu'il dit en fermant son carnet. */
        lost: Line,
      }),
    ),
    v.length(2),
  ),
  papers: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        name: LabelSchema,
        lines: v.pipe(
          v.array(v.strictObject({ id: IdSchema, text: Line })),
          v.minLength(2),
          v.maxLength(4),
        ),
      }),
    ),
    v.length(ROOM.papers.length),
  ),
  questions: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        seat: IdSchema,
        /** Entendue à la barre seulement. */
        ask: Line,
        /** Griffonnée par le siège: lue de dos, côté dossier seulement. */
        note: Line,
        /** Les lignes qui iraient à qui n'a que la question, puis à qui n'a que la note. */
        fitsAsk: v.array(RefSchema),
        fitsNote: v.array(RefSchema),
        answer: RefSchema,
        thanks: Line,
        pourquoi: v.string(),
      }),
    ),
    v.minLength(1),
  ),
});
export type HearingSheet = v.InferOutput<typeof HearingSheetSchema>;
export type Question = HearingSheet['questions'][number];

/** Ce qui rend une fiche injouable, ou jouable sans se parler. */
export function validateHearing(sheet: HearingSheet): string[] {
  const errors: string[] = [];
  const refs = new Set(sheet.papers.flatMap((p) => p.lines.map((l) => `${p.id}.${l.id}`)));
  const seats = new Set(sheet.seats.map((s) => s.id));
  for (const q of sheet.questions) {
    if (!seats.has(q.seat)) errors.push(`${q.id}: siège inconnu « ${q.seat} »`);
    for (const ref of [q.answer, ...q.fitsAsk, ...q.fitsNote])
      if (!refs.has(ref)) errors.push(`${q.id}: ligne inconnue « ${ref} »`);
    if (new Set(q.fitsAsk).size < 2) errors.push(`${q.id}: la question suffit, sans la note`);
    if (new Set(q.fitsNote).size < 2) errors.push(`${q.id}: la note suffit, sans la question`);
    const both = q.fitsAsk.filter((ref) => q.fitsNote.includes(ref));
    if (both.length !== 1 || both[0] !== q.answer)
      errors.push(`${q.id}: la question et la note ensemble doivent désigner la seule réponse`);
  }
  return errors;
}

export function parseHearing(value: unknown): HearingSheet {
  const sheet = v.parse(HearingSheetSchema, value);
  const errors = validateHearing(sheet);
  if (errors.length > 0) throw new Error(`audience: ${errors.join('; ')}`);
  return sheet;
}
