/**
 * Rythme de la musique: elle ne joue pas en continu. Après une plage de jeu, un silence voulu où
 * seule l'ambiance reste, puis elle revient. Le calendrier des silences se déduit de l'heure commune
 * et de la graine de la partie. Seul l'hôte le suit (`simulation/ambiance/`), et l'annonce aux deux
 * machines. Tous ses temps sont en heure de session (s): l'horloge du jeu s'arrête pendant une
 * scène, un silence compté dessus ne finirait pas.
 * Logique pure (testée dans Node).
 */
import { createRandom, deriveSeed } from '@duo/sdk/sim';
import type { Pacing } from './schemas';

type Rhythm = NonNullable<Pacing>;
/** `running`: calendrier sans début; `opening`: compté depuis le début d'une plage de jeu. */
export type Timeline = 'running' | 'opening';

export interface Silence {
  /** Rang du silence dans son calendrier. */
  readonly index: number;
  /** Depuis combien de temps il peut finir (s); négatif: pas encore. */
  readonly endable: number;
  /** Dans combien de temps il finit au plus tard (s). */
  readonly left: number;
}

/** Une période de calendrier: un silence, son début tiré dans la marge `slack`. */
interface Shape {
  readonly period: number;
  readonly slack: number;
  readonly shortest: number;
  readonly longest: number;
}

/**
 * La fin d'un silence dépend de l'air (voir `Silences`), pas le début du suivant: pour que la plage
 * de jeu entre les deux garde ses bornes, un silence ne varie jamais plus qu'elle. Une plage de
 * silence plus large que celle de jeu est donc rognée des deux côtés (`trimmedQuiet`).
 */
function shapeOf({ playSeconds: [playLow, playHigh], quietSeconds }: Rhythm): Shape {
  const [quietLow, quietHigh] = quietSeconds;
  const trim = Math.max(0, (quietHigh - quietLow - (playHigh - playLow)) / 2);
  const shortest = quietLow + trim;
  const longest = quietHigh - trim;
  return {
    period: (playLow + playHigh + shortest + longest) / 2,
    slack: (playHigh - playLow - (longest - shortest)) / 2,
    shortest,
    longest,
  };
}

/** Le début des silences ne varie pas: ils battraient comme une horloge. */
export function isMechanical(rhythm: Rhythm): boolean {
  const [low, high] = rhythm.playSeconds;
  return low < high && shapeOf(rhythm).slack <= 0;
}

/** Bornes de silence vraiment tenues (s); `table.ts` refuse un rythme qui en écrit d'autres. */
export function trimmedQuiet(rhythm: Rhythm): readonly [number, number] {
  const { shortest, longest } = shapeOf(rhythm);
  return [shortest, longest];
}

function startOf({ period, slack }: Shape, seed: number, label: string, index: number): number {
  const draw = createRandom(deriveSeed(seed, `${label}:${String(index)}`)).next();
  return index * period + draw * slack;
}

/** Une ouverture commence juste après un silence: elle a devant elle une plage de jeu entière. */
const opened = ({ slack, longest }: Shape, time: number): number => time + slack + longest;

/** Le silence prévu à cet instant (s), au plus long, ou `null`: un par période. */
export function silenceAt(
  rhythm: Rhythm,
  seed: number,
  time: number,
  timeline: Timeline = 'running',
  label: string = timeline,
): Silence | null {
  const shape = shapeOf(rhythm);
  const t = timeline === 'opening' ? opened(shape, time) : time;
  const index = Math.floor(t / shape.period);
  const since = t - startOf(shape, seed, label, index);
  return since >= 0 && since < shape.longest
    ? { index, endable: since - shape.shortest, left: shape.longest - since }
    : null;
}

interface Calendar {
  readonly name: string;
  readonly rhythm: Rhythm;
  /** Heure (s) où sa première plage de jeu a commencé; `null`: calendrier sans début. */
  readonly from: number | null;
}

/** Suit le calendrier pour une machine: dit si l'air voulu doit se taire maintenant. */
export class Silences {
  private calendar: Calendar | null = null;
  /** Silence écarté, ou dont l'air est déjà revenu. */
  private over: number | null = null;
  /** Fin (s) au plus tard du silence en cours, `null`: la musique joue. */
  private quietUntil: number | null = null;
  /** Début (s) de la plage de jeu en cours, quand on l'a vue commencer. */
  private playFrom: number | null = null;
  /** Le rythme qui prendra la suite, quand le silence commencé sous l'ancien finira. */
  private following: Pick<Calendar, 'name' | 'rhythm'> | null = null;
  /** Une musique sans silence (une scène, le voyage) vient de jouer. */
  private rested = false;
  private arriving = false;
  private freeUntil = Number.NEGATIVE_INFINITY;

  /** `arrivalSeconds`: ce qu'on entend au moins de la musique d'un lieu où l'on arrive. */
  constructor(
    private readonly seed: number,
    private readonly arrivalSeconds: number,
  ) {}

  /**
   * On arrive dans un lieu (à deux): le silence en cours, ou tout proche, est écarté. Le délai court
   * de la première musique qui a des silences, donc à la descente du wagon, pas pendant le trajet.
   */
  arrive(): void {
    this.arriving = true;
  }

  /** Ce qui précède est clos (une nuit dormie): la musique reprend sur une plage de jeu entière. */
  renew(): void {
    this.rested = true;
  }

  /**
   * `time`: heure de session (s). `position`: où en est l'air de référence dans sa boucle (s). Passé
   * le plus court de sa plage, le silence finit au premier début de boucle, pour ne pas revenir au
   * milieu d'une phrase; à défaut il finit au plus long de sa plage. `openSince`: une soirée a son
   * propre calendrier, ouvert depuis tant de secondes.
   */
  quiet(
    name: string,
    rhythm: Pacing,
    time: number,
    position: number,
    openSince: number | null = null,
  ): boolean {
    if (rhythm === null) {
      this.rested = true;
      this.quietUntil = null;
      return false;
    }
    if (this.calendar?.name !== name || this.rested) {
      // Un silence commencé va à son terme, sauf pour une soirée ou une scène, qui s'entendent tout de suite.
      const cut = openSince !== null || this.rested;
      if (!cut && this.quietUntil !== null && this.silent(time, position)) {
        this.following = { name, rhythm };
        return true;
      }
      this.calendar = this.next(name, rhythm, time, openSince);
      this.over = null;
      this.quietUntil = null;
    }
    this.rested = false;
    this.following = null;
    if (this.arriving) this.freeUntil = time + this.arrivalSeconds;
    this.arriving = false;
    return this.silent(time, position);
  }

  /**
   * Le silence en cours et les suivants, si rien ne change d'ici là: leur début et leur fin (heure
   * de session, s). `loopSeconds`: durée de l'air de référence, sur un début de laquelle ils finissent.
   */
  upcoming(
    time: number,
    loopSeconds: number,
    count: number,
  ): readonly (readonly [number, number])[] {
    if (this.calendar === null || this.rested || count === 0) return [];
    if (this.following === null)
      return this.listed(this.calendar, this.over, time, loopSeconds, count);
    // Du calendrier quitté ne reste que le silence commencé: le suivant s'ouvre à sa fin.
    const [current] = this.listed(this.calendar, this.over, time, loopSeconds, 1);
    if (current === undefined) return [];
    const next = { ...this.following, from: current[1] };
    return [current, ...this.listed(next, null, current[1], loopSeconds, count - 1)];
  }

  private listed(
    { name, rhythm, from }: Calendar,
    over: number | null,
    time: number,
    loopSeconds: number,
    count: number,
  ): readonly (readonly [number, number])[] {
    const shape = shapeOf(rhythm);
    const label = from === null ? 'running' : `opening:${name}`;
    // Heure de session où commencerait la période 0.
    const origin = from === null ? 0 : from - opened(shape, 0);
    const now = Math.floor((time - origin) / shape.period);
    const found: (readonly [number, number])[] = [];
    // Deux de plus: celui d'avant peut être passé, celui d'après écarté par l'arrivée.
    for (let index = now; index < now + count + 2 && found.length < count; index++) {
      if (index === over) continue;
      const start = origin + startOf(shape, this.seed, label, index);
      const endable = start + shape.shortest;
      const back = loopSeconds > 0 ? Math.ceil(endable / loopSeconds) * loopSeconds : endable;
      const end = Math.min(back, start + shape.longest);
      if (end > time && start >= this.freeUntil) found.push([start, end]);
    }
    return found;
  }

  private planned(time: number): Silence | null {
    if (this.calendar === null) return null;
    const { name, rhythm, from } = this.calendar;
    return from === null
      ? silenceAt(rhythm, this.seed, time)
      : silenceAt(rhythm, this.seed, time - from, 'opening', `opening:${name}`);
  }

  private silent(time: number, position: number): boolean {
    const silence = this.planned(time);
    if (silence === null) {
      if (this.quietUntil !== null) this.playFrom = this.quietUntil;
      this.quietUntil = null;
      return false;
    }
    if (silence.index === this.over) return false;
    // La boucle a commencé il y a `position` secondes: depuis que le silence peut finir, ou avant ?
    const back = position <= silence.endable;
    if (back || time < this.freeUntil) {
      this.over = silence.index;
      if (this.quietUntil !== null || this.playFrom === null)
        this.playFrom = back ? time - position : time;
      this.quietUntil = null;
      return false;
    }
    this.quietUntil = time + silence.left;
    return true;
  }

  /**
   * Le calendrier qui prend la suite. Au changement de rythme, il compte depuis le début de la plage
   * de jeu en cours: ni double silence, ni quelques secondes d'air entre deux, ni plage sans fin.
   */
  private next(name: string, rhythm: Rhythm, time: number, openSince: number | null): Calendar {
    if (this.rested) return this.open(name, rhythm, time);
    if (openSince !== null) return this.open(name, rhythm, time - openSince);
    if (this.calendar === null) return { name, rhythm, from: null };
    const shape = shapeOf(rhythm);
    // Début du premier silence d'une ouverture, compté depuis elle.
    const first = startOf(shape, this.seed, `opening:${name}`, 1) - opened(shape, 0);
    const from = this.playFrom ?? time;
    // Il aurait déjà dû se taire: le silence commence maintenant.
    return { name, rhythm, from: Math.max(from, time - first) };
  }

  private open(name: string, rhythm: Rhythm, from: number): Calendar {
    this.playFrom = from;
    return { name, rhythm, from };
  }
}
