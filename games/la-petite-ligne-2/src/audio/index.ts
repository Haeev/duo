/**
 * Son du jeu (lot L9): moteur Web Audio piloté par des tables de données.
 * Branchement dans `main.ts`: voir le README de ce dossier.
 */
import type { Audio } from '@duo/sdk';
import type { RandomSource } from '@duo/sdk/sim';
import type { GameView } from '../session';
import { soundUrl } from './fichiers';
import { createAudioEngine, type AudioEngine } from './moteur';
import { playableTables } from './lancement';
import { LISTENING } from './musique/contexte';
import { RAW_TABLES } from './table';

export interface GameAudioOptions {
  readonly audio: Audio;
  readonly view: GameView;
  readonly random: RandomSource;
  readonly cameraYaw: () => number;
  /** Heure de session commune (`duo.net.sessionTimeMs`): les silences annoncés s'y calent. */
  readonly sessionNow?: () => number;
  readonly surfaceAt?: (x: number, y: number) => string | null;
  /**
   * Réglages de cette machine (`plateforme/reglages-machine.ts`). `null`: rien n'est gardé (essais,
   * pages de démonstration); le jeu donne toujours le sien, sans repli muet sur la page.
   */
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly warn?: (message: string, data?: unknown) => void;
}

/** Crée le son du jeu avec les tables et les fichiers du paquet. Une faute se dit au journal, sans rien arrêter. */
export function createGameAudio(options: GameAudioOptions): AudioEngine {
  const { tables, problems } = playableTables(RAW_TABLES);
  for (const problem of [...problems, ...LISTENING.problems]) options.warn?.(`son: ${problem}`);
  return createAudioEngine({
    host: options.audio,
    view: options.view,
    tables,
    assetUrl: soundUrl,
    random: options.random,
    cameraYaw: options.cameraYaw,
    storage: options.storage,
    ...(options.surfaceAt === undefined ? {} : { surfaceAt: options.surfaceAt }),
    ...(options.sessionNow === undefined ? {} : { sessionNow: options.sessionNow }),
    ...(options.warn === undefined ? {} : { warn: options.warn }),
  });
}

export type { AudioEngine } from './moteur';
export type { AudioSettings } from './reglages';
export { loadTables, parseTables } from './table';
