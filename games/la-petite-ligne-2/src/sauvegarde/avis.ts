/**
 * Séance non enregistrée: devant un Duo 0.4, une sauvegarde refusée laisse jouer une partie neuve
 * que rien n'écrit. Les deux joueurs doivent le savoir, pas seulement l'hôte: l'hôte le dit à
 * l'invité sur un canal à part, au départ puis à chaque pause.
 */
import type { Net } from '@duo/sdk';
import * as v from 'valibot';

/** Canal libre du jeu (0 à 9, sauf 7, sont pris: `reseau/canaux.ts`, `reseau/compatibilite.ts`). */
export const SAVE_NOTICE_CHANNEL = 10;

const SaveNoticeSchema = v.strictObject({ kind: v.literal('unsaved') });

export interface SaveNotice {
  /** Hôte: le dit ici et chez l'invité. */
  announce(): void;
  dispose(): void;
}

export function createSaveNotice(net: Net, show: () => void): SaveNotice {
  const channel = net.channel(SAVE_NOTICE_CHANNEL, { mode: 'reliable', schema: SaveNoticeSchema });
  const off = channel.onMessage(show);
  return {
    announce() {
      show();
      channel.send({ kind: 'unsaved' });
    },
    dispose: off,
  };
}
