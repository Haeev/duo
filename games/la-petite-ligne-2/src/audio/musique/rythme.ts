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
  /** Depuis combien de temps il peut finir (s); négatif: pas encore. */
  readonly endable: number;
}

/**
 * Le silence prévu à cet instant (s), au plus long, ou `null`: un par période, son début tiré dans
 * la période. La fin d'un silence dépend de l'air (voir `Silences`), pas le début du suivant: pour
 * que la plage de jeu entre les deux garde ses bornes, un silence ne varie jamais plus qu'elle.
 */
export function silenceAt(
  { playSeconds: [playLow, playHigh], quietSeconds: [quietLow, quietHigh] }: Rhythm,
  seed: number,
  time: number,
  timeline: Timeline = 'running',
): Silence | null {
  const trim = Math.max(0, (quietHigh - quietLow - (playHigh - playLow)) / 2);
  const shortest = quietLow + trim;
  const longest = quietHigh - trim;
  const period = (playLow + playHigh + shortest + longest) / 2;
  const slack = (playHigh - playLow - (longest - shortest)) / 2;
  // Une entrée commence juste après un silence: elle a devant elle une plage de jeu entière.
  const t = timeline === 'opening' ? time + slack + longest : time;
  const index = Math.floor(t / period);
  const draw = createRandom(deriveSeed(seed, `${timeline}:${String(index)}`)).next();
  const since = t - (index * period + draw * slack);
  return since >= 0 && since < longest ? { index, endable: since - shortest } : null;
}

/** Suit le calendrier pour une machine: dit si l'air voulu doit se taire maintenant. */
export class Silences {
  /** Silence dont l'air est déjà revenu (ou qu'on a écarté). */
  private over = '';
  private arriving = false;
  private freeUntil = Number.NEGATIVE_INFINITY;

  /** `arrivalSeconds`: ce qu'on entend au moins de la musique d'un lieu où l'on arrive. */
  constructor(
    private readonly seed: number,
    private readonly arrivalSeconds: number,
  ) {}

  /** On arrive dans un lieu (à deux): le silence en cours, ou tout proche, est écarté. */
  arrive(): void {
    this.arriving = true;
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
    if (this.arriving) this.freeUntil = time + this.arrivalSeconds;
    this.arriving = false;
    if (rhythm === null || silence === null) return false;
    const key = `${name}:${timeline}:${String(silence.index)}`;
    // La boucle a commencé il y a `position` secondes: depuis que le silence peut finir, ou avant ?
    if (time < this.freeUntil || position <= silence.endable) this.over = key;
    return this.over !== key;
  }
}
