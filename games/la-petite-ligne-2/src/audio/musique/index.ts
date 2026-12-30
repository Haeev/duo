/**
 * Musique du jeu: table de données, régie à fondus, silences voulus, thème d'arrivée, couches,
 * jingles. Branchement dans `main.ts`: voir le README de ce dossier.
 */
import type { Audio } from '@duo/sdk';
import type { RandomSource } from '@duo/sdk/sim';
import type { GameView } from '../../session';
import { lotPlaces } from '../../donnees/lots';
import { soundUrl } from '../fichiers';
import { createMusicDirector, type MusicDirector } from './regie';
import { createStageAudio, type StageAudio } from './scene';
import raw from './donnees/musique.json';
import timbresRaw from './donnees/timbres.json';
import { contentFaults } from './contenu';
import { playableMusicTable, playableTimbres } from './lancement';

export interface GameMusicOptions {
  readonly audio: Audio;
  readonly view: GameView;
  readonly random: RandomSource;
  /** Heure de session commune aux deux machines (`duo.net.sessionTimeMs`): les airs s'y calent. */
  readonly sessionNow: () => number;
  /** Duo tient la partie en pause (`session.paused`): un thème d'arrivée en attente l'attend. Absent: jamais. */
  readonly paused?: () => boolean;
  /** L'image est éclairée (`renderer.lit`): le thème d'arrivée l'attend. Absent: toujours. */
  readonly lit?: () => boolean;
  /**
   * Réglages de cette machine (`plateforme/reglages-machine.ts`). `null`: rien n'est gardé (essais,
   * pages de démonstration); le jeu donne toujours le sien, sans repli muet sur la page.
   */
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly warn?: (message: string, data?: unknown) => void;
}

/** Crée la musique du jeu avec la table et les fichiers du paquet. Une faute de la table se dit au journal, sans rien arrêter. */
export function createGameMusic(options: GameMusicOptions): MusicDirector {
  const { table, problems } = playableMusicTable(raw, options.view.content, lotPlaces);
  const said = new Set<string>();
  const say = (lines: readonly string[]): void => {
    for (const line of lines) if (!said.has(line)) options.warn?.(`musique: ${line}`);
    for (const line of lines) said.add(line);
  };
  say(problems);
  return createMusicDirector({
    host: options.audio,
    view: options.view,
    table,
    assetUrl: soundUrl,
    random: options.random,
    sessionNow: options.sessionNow,
    // Un lieu à lots n'était pas là au lancement: ses fautes se disent quand il arrive.
    onPlace: (place) => {
      if (!lotPlaces.has(place)) return;
      const faults = contentFaults(table, options.view.content, lotPlaces);
      say(faults.filter((fault) => fault.unsure !== true).map((fault) => fault.text));
    },
    storage: options.storage,
    ...(options.paused === undefined ? {} : { paused: options.paused }),
    ...(options.lit === undefined ? {} : { lit: options.lit }),
    ...(options.warn === undefined ? {} : { warn: options.warn }),
  });
}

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

export type { StageAudio } from './scene';
export type { MusicDirector, MusicState } from './regie';
export type { MusicSettings } from './reglages';
export { loadMusicTable, parseMusicTable } from './table';
