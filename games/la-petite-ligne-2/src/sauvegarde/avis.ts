/**
 * Séance non enregistrée: devant un Duo 0.4, une sauvegarde refusée laisse jouer une partie neuve
 * que rien n'écrit. Les deux joueurs doivent le savoir, pas seulement l'hôte: l'hôte le dit à
 * l'invité sur un canal à part, au départ puis à chaque pause. Même canal quand le jeu n'arrive pas à
 * préparer une sauvegarde: Duo, qui n'a rien reçu, ne peut le dire à personne.
 */
import type { Net } from '@duo/sdk';
import * as v from 'valibot';

/** Canal libre du jeu (0 à 9, sauf 7, sont pris: `reseau/canaux.ts`, `reseau/compatibilite.ts`). */
export const SAVE_NOTICE_CHANNEL = 10;

const SaveNoticeSchema = v.variant('kind', [
  v.strictObject({ kind: v.literal('unsaved') }),
  v.strictObject({ kind: v.literal('unprepared') }),
  /** La sauvegarde approche du mur du manifeste (`poids.ts`). */
  v.strictObject({ kind: v.literal('heavy') }),
  /** Échec d'écriture chez l'hôte. `guarded`: son Duo le dit à celui de l'invité. */
  v.strictObject({ kind: v.literal('failed'), guarded: v.boolean() }),
  /** Ce que la reprise a changé (personnage à recréer), déjà écrit par l'hôte. */
  v.strictObject({ kind: v.literal('resumed'), text: v.pipe(v.string(), v.maxLength(300)) }),
]);
export type SaveNoticeMessage = v.InferOutput<typeof SaveNoticeSchema>;
export type SaveNoticeKind = Exclude<SaveNoticeMessage['kind'], 'resumed' | 'failed'>;

export interface SaveNotice {
  /** Hôte: le dit ici et chez l'invité. */
  announce(kind: SaveNoticeKind): void;
  /** Hôte: chez l'invité seulement, l'hôte l'a lu en reprenant la partie. */
  tellGuest(text: string): void;
  /** Hôte: écriture en échec, chez l'invité seulement; `guarded`: ce que l'hôte sait de son Duo. */
  tellFailure(guarded: boolean): void;
  dispose(): void;
}

export function createSaveNotice(net: Net, show: (message: SaveNoticeMessage) => void): SaveNotice {
  const channel = net.channel(SAVE_NOTICE_CHANNEL, { mode: 'reliable', schema: SaveNoticeSchema });
  const off = channel.onMessage(show);
  return {
    announce(kind) {
      // Le bandeau d'ici peut casser: l'autre joueur l'apprend quand même.
      try {
        show({ kind });
      } finally {
        channel.send({ kind });
      }
    },
    tellGuest(text) {
      channel.send({ kind: 'resumed', text: text.slice(0, 300) });
    },
    tellFailure(guarded) {
      channel.send({ kind: 'failed', guarded });
    },
    dispose: off,
  };
}
