/**
 * État d'un dossier d'archives ouvert (`simulation/rapprochements/`), dans la tranche « lieu ». Il
 * ne porte que des identifiants, jamais le texte d'un papier: ce que chaque pupitre a le droit de
 * lire sort de `simulation/rapprochements/lecture.ts`. Les pupitres appartiennent au dossier et non
 * aux joueurs: on s'en va, on revient, ou l'on passe seul de l'un à l'autre, tout y est resté.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema, PlayerIndexSchema, TickSchema } from '../donnees/schemas/communs';

const Desk = v.picklist([0, 1]);
export type DeskIndex = 0 | 1;

export const ArchiveDeskSchema = v.strictObject({
  /** Qui y est installé, `null`: personne. */
  player: v.nullable(PlayerIndexSchema),
  /** Le champ choisi, ou le papier entier (`field: null`). */
  pick: v.nullable(v.strictObject({ piece: IdSchema, field: v.nullable(IdSchema) })),
  /** Le choix est validé: ce pupitre attend l'autre. */
  ready: v.boolean(),
  /** Pas du dernier geste à ce pupitre (l'aide compte l'hésitation à partir de là). */
  since: TickSchema,
});
export type ArchiveDesk = v.InferOutput<typeof ArchiveDeskSchema>;

export const ArchivePaperSchema = v.strictObject({
  id: IdSchema,
  /** Pupitre qui l'a, ou vers lequel le tube le porte. */
  desk: Desk,
  at: v.picklist(['pile', 'open', 'tube']),
  /** Dans le tube: pas de son arrivée. */
  until: TickSchema,
});
export type ArchivePaper = v.InferOutput<typeof ArchivePaperSchema>;

export const ArchiveStateSchema = v.strictObject({
  desks: v.strictTuple([ArchiveDeskSchema, ArchiveDeskSchema]),
  papers: v.pipe(v.array(ArchivePaperSchema), v.maxLength(16)),
  /** Rapprochements établis, dans l'ordre, et la paire qui l'a fait (rang dans `ways`). */
  links: v.pipe(
    v.array(v.strictObject({ id: IdSchema, way: v.pipe(IntSchema, v.minValue(0), v.maxValue(9)) })),
    v.maxLength(6),
  ),
  /** Pupitre qui doit nommer la relation. */
  naming: v.nullable(Desk),
  /** Indice en cours sur le prochain rapprochement: niveau donné, et pas où il l'a été. */
  hint: v.strictObject({
    level: v.pipe(IntSchema, v.minValue(0), v.maxValue(3)),
    since: TickSchema,
    /** Pupitre qui veut laisser faire l'archiviste, et attend l'accord de l'autre. */
    rescue: v.nullable(Desk),
  }),
});
export type ArchiveState = v.InferOutput<typeof ArchiveStateSchema>;

/** Dossiers ouverts du lieu, par identifiant; un dossier conclu en sort (son fait reste). */
export const ArchiveStatesSchema = v.record(IdSchema, ArchiveStateSchema);
