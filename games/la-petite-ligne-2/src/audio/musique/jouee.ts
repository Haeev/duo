/**
 * Le son de la musique jouée à l'instrument, branché sur le jeu. Hors du démarrage: `main.ts` passe par
 * `a-la-demande.ts`, qui lit ce module après la première image.
 */
import type { Audio } from '@duo/sdk';
import { lotPlaces } from '../../donnees/lots';
import { soundUrl } from '../fichiers';
import raw from './donnees/musique.json';
import timbresRaw from './donnees/timbres.json';
import { playableMusicTable } from './lancement';
import type { MusicDirector } from './regie';
import { createStageAudio, type StageAudio } from './scene';
import { playableTimbres } from './timbres';

export interface GameStageOptions {
  readonly audio: Audio;
  /** La régie: l'air joué sort à son niveau (volume de la musique) et la fait taire le temps de l'air. */
  readonly music: MusicDirector;
  /** Heure de session commune aux deux machines (`duo.net.sessionTimeMs`). */
  readonly sessionNow: () => number;
  readonly warn?: (message: string, data?: unknown) => void;
}

/** Le son de la musique jouée à l'instrument, avec la table, les timbres et les fichiers du paquet. */
export function createGameStage(options: GameStageOptions): StageAudio {
  const { table: timbres, problems } = playableTimbres(timbresRaw);
  for (const problem of problems) options.warn?.(`musique jouée: ${problem}`);
  return createStageAudio({
    context: options.audio.context,
    output: options.music.input(),
    // La régie a déjà dit au journal ce que cette table a de fautif.
    table: playableMusicTable(raw, null, lotPlaces).table,
    timbres,
    assetUrl: soundUrl,
    sessionNow: options.sessionNow,
    hush: (on) => {
      options.music.hush(on);
    },
    ...(options.warn === undefined ? {} : { warn: options.warn }),
  });
}
