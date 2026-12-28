/**
 * Événements d'un dossier d'archives, reçus par les deux machines. Aucun ne porte le texte d'un
 * papier ni le choix d'un joueur: l'interface lit `archiveView`, qui filtre par pupitre.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';

/** Pourquoi un essai n'a rien donné (listes `margins` du dossier; `aside`: une paire à marginale). */
export const MISSES = ['unrelated', 'relation', 'whole', 'idle', 'known', 'aside'] as const;
export type ArchiveMiss = (typeof MISSES)[number];

const Line = v.pipe(IntSchema, v.minValue(0), v.maxValue(47));

export const ARCHIVE_EVENTS = [
  v.strictObject({ type: v.literal('archive_seated'), case: IdSchema, player: PlayerIndexSchema }),
  /** Un papier part dans le tube vers l'autre pupitre. */
  v.strictObject({ type: v.literal('archive_sent'), case: IdSchema, player: PlayerIndexSchema }),
  /** Un choix est validé: l'autre pupitre voit son voyant s'allumer. */
  v.strictObject({ type: v.literal('archive_ready'), case: IdSchema, player: PlayerIndexSchema }),
  /** `helped`: l'archiviste l'a fait à leur place. */
  v.strictObject({
    type: v.literal('archive_linked'),
    case: IdSchema,
    link: IdSchema,
    /** La paire qui l'a établi: rang dans `ways`. */
    way: v.pipe(IntSchema, v.minValue(0), v.maxValue(9)),
    helped: v.boolean(),
  }),
  /** Essai pour rien: `line`, l'indice de la marginale dans sa liste. */
  v.strictObject({
    type: v.literal('archive_missed'),
    case: IdSchema,
    why: v.picklist(MISSES),
    line: Line,
  }),
  v.strictObject({
    type: v.literal('archive_hinted'),
    case: IdSchema,
    level: v.pipe(IntSchema, v.minValue(1), v.maxValue(3)),
  }),
  /** Ce joueur veut laisser faire l'archiviste: l'autre doit être d'accord. */
  v.strictObject({ type: v.literal('archive_rescue'), case: IdSchema, player: PlayerIndexSchema }),
  /** Dossier conclu: chacun lit la conclusion. */
  v.strictObject({ type: v.literal('archive_closed'), case: IdSchema }),
] as const;
