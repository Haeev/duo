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

const SaveNoticeSchema = v.strictObject({ kind: v.picklist(['unsaved', 'unprepared']) });
export type SaveNoticeKind = v.InferOutput<typeof SaveNoticeSchema>['kind'];

export interface SaveNotice {
  /** Hôte: le dit ici et chez l'invité. */
  announce(kind: SaveNoticeKind): void;
  dispose(): void;
}

export function createSaveNotice(net: Net, show: (kind: SaveNoticeKind) => void): SaveNotice {
  const channel = net.channel(SAVE_NOTICE_CHANNEL, { mode: 'reliable', schema: SaveNoticeSchema });
  const off = channel.onMessage((message) => {
    show(message.kind);
  });
  return {
    announce(kind) {
      show(kind);
      channel.send({ kind });
    },
    dispose: off,
  };
}
