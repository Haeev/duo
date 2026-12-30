/**
 * Lire un fichier sonore sans jamais laisser une machine muette pour une lecture ratée: l'autre
 * joueur, à côté, l'entendrait. Un échec se redemande après `retrySeconds` (`donnees/ecoute.json`);
 * une lecture sans réponse au bout de `answerSeconds` compte comme un échec, et sert encore si elle
 * finit par répondre. Après le dernier essai, le journal dit le fichier perdu. Commun aux effets et à
 * la musique; le temps se compte par les images (`frame`).
 */
import { LISTENING } from './musique/contexte';

export interface SoundReaderOptions {
  /** Début des lignes du journal: `audio` ou `musique`. */
  readonly family: string;
  readonly assetUrl: (file: string) => string | null;
  readonly load: (url: string) => Promise<AudioBuffer>;
  readonly warn: (message: string) => void;
  /** Un fichier d'abord raté est là. */
  readonly recovered: (file: string, buffer: AudioBuffer) => void;
}

export interface SoundReader {
  /** Premier essai; `null`: raté, la suite passe par `recovered`. */
  read(file: string): Promise<AudioBuffer | null>;
  frame(dt: number): void;
  /** N'en veut plus: ni nouvel essai, ni réponse d'un essai en route. */
  abandon(file: string): void;
  /** Fichiers absents, illisibles ou perdus. */
  missing(): readonly string[];
}

interface Reading {
  readonly url: string;
  failures: number;
  /** Prochain essai (s), `null`: un essai est en route depuis `since`. */
  retryAt: number | null;
  since: number;
  /** Numéro de l'essai en route: l'échec d'un essai déjà compté ne compte pas deux fois. */
  turn: number;
  /** Rend le premier essai à qui l'attend. */
  settle: ((buffer: AudioBuffer | null) => void) | null;
}

export function createSoundReader(options: SoundReaderOptions): SoundReader {
  const { family, warn } = options;
  const { retrySeconds, answerSeconds } = LISTENING.table;
  const readings = new Map<string, Reading>();
  const missing = new Set<string>();
  let clock = 0;

  function attempt(file: string, reading: Reading): void {
    reading.retryAt = null;
    reading.since = clock;
    const turn = (reading.turn += 1);
    options.load(reading.url).then(
      (buffer) => {
        if (readings.get(file) !== reading) return;
        readings.delete(file);
        missing.delete(file);
        if (reading.settle === null) options.recovered(file, buffer);
        else reading.settle(buffer);
      },
      (error: unknown) => {
        if (readings.get(file) === reading && reading.turn === turn)
          failed(file, reading, String(error));
      },
    );
  }

  function failed(file: string, reading: Reading, reason: string): void {
    missing.add(file);
    reading.turn += 1;
    reading.failures += 1;
    if (reading.failures === 1) warn(`${family}: fichier illisible: ${file} (${reason})`);
    reading.settle?.(null);
    reading.settle = null;
    const wait = retrySeconds[reading.failures - 1];
    if (wait !== undefined) {
      reading.retryAt = clock + wait;
      return;
    }
    readings.delete(file);
    warn(`${family}: fichier perdu après ${String(reading.failures)} essais: ${file}`);
  }

  function abandon(file: string): void {
    const reading = readings.get(file);
    readings.delete(file);
    missing.delete(file);
    reading?.settle?.(null);
  }

  return {
    read(file) {
      const url = options.assetUrl(file);
      if (url === null) {
        missing.add(file);
        warn(`${family}: fichier absent: ${file}`);
        return Promise.resolve(null);
      }
      abandon(file);
      return new Promise((settle) => {
        const reading = { url, failures: 0, retryAt: null, since: clock, turn: 0, settle };
        readings.set(file, reading);
        attempt(file, reading);
      });
    },
    frame(dt) {
      clock += dt;
      for (const [file, reading] of readings) {
        if (reading.retryAt === null) {
          if (clock - reading.since > answerSeconds)
            failed(file, reading, `sans réponse après ${String(answerSeconds)} s`);
        } else if (clock >= reading.retryAt) attempt(file, reading);
      }
    },
    abandon,
    missing: () => [...missing],
  };
}
