/**
 * Rythme de la musique: elle ne joue pas en continu. Après une plage de jeu, un silence voulu où
 * seule l'ambiance reste, puis elle revient. Les deux joueurs sont dans la même pièce: le
 * calendrier des silences se déduit de l'heure commune et de la graine de la partie, sans rien
 * échanger, et les deux machines se taisent ensemble, quel que soit l'air que chacune joue.
 * Logique pure (testée dans Node).
 */
import { createRandom, deriveSeed } from '@duo/sdk/sim';
import type { Pacing } from './schemas';

type Rhythm = NonNullable<Pacing>;
/** `running`: calendrier sans début, à l'heure de session; `opening`: compté depuis une entrée. */
export type Timeline = 'running' | 'opening';

export interface Silence {
  /** Rang du silence dans son calendrier. */
  readonly index: number;
  /** Depuis combien de temps il dure (s). */
  readonly since: number;
}

/**
 * Le silence prévu à cet instant (s), au plus long de sa plage, ou `null`. Un silence par période;
 * son début est tiré dans la période, d'autant plus que les plages de jeu ont le droit de varier.
 */
export function silenceAt(
  { playSeconds, quietSeconds }: Rhythm,
  seed: number,
  time: number,
  timeline: Timeline = 'running',
): Silence | null {
  const [playLow, playHigh] = playSeconds;
  const [quietLow, quietHigh] = quietSeconds;
  const period = (playLow + playHigh + quietLow + quietHigh) / 2;
  const slack = Math.max(0, (playHigh - playLow + quietLow - quietHigh) / 2);
  // Une entrée commence juste après un silence: elle a devant elle une plage de jeu entière.
  const t = timeline === 'opening' ? time + slack + quietHigh : time;
  const index = Math.floor(t / period);
  const draw = createRandom(deriveSeed(seed, `${timeline}:${String(index)}`)).next();
  const since = t - (index * period + draw * slack);
  return since >= 0 && since < quietHigh ? { index, since } : null;
}

/** Suit le calendrier pour une machine: dit si l'air voulu doit se taire maintenant. */
export class Silences {
  /** Silence dont l'air est déjà revenu (ou qu'on a écarté). */
  private over = '';
  private skipping = false;

  constructor(private readonly seed: number) {}

  /** Écarte le silence en cours, s'il y en a un: on arrive dans un lieu, sa musique s'entend. */
  skip(): void {
    this.skipping = true;
  }

  /**
   * `position`: où en est l'air voulu dans sa boucle (s). Passé le plus court de sa plage, le
   * silence finit au premier début de boucle, pour ne pas revenir au milieu d'une phrase; à défaut
   * il finit au plus long de sa plage.
   */
  quiet(
    name: string,
    rhythm: Pacing,
    time: number,
    position: number,
    timeline: Timeline = 'running',
  ): boolean {
    const silence = rhythm === null ? null : silenceAt(rhythm, this.seed, time, timeline);
    const skipping = this.skipping;
    this.skipping = false;
    if (rhythm === null || silence === null) return false;
    const key = `${name}:${timeline}:${String(silence.index)}`;
    // La boucle a commencé il y a `position` secondes: depuis que le silence peut finir, ou avant ?
    if (skipping || position <= silence.since - rhythm.quietSeconds[0]) this.over = key;
    return this.over !== key;
  }
}
