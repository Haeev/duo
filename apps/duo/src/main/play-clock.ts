// Temps joué hors pauses, mesuré sur cette machine. Le capot fermé, l'horloge continue mais plus
// rien ne s'exécute: seul compte le temps entre deux battements proches (`beat`), et une veille
// s'arrête au dernier battement connu.
import { PLAY_CLOCK } from './config/delais';

export interface PlaySpan {
  /** Temps déjà joué, jusqu'à `playingSince`. */
  readonly playedMs: number;
  readonly playingSince: number | null;
  /** Dernier battement; absent: personne ne bat, tout le temps écoulé compte. */
  readonly beatAt?: number | undefined;
}

/** Temps joué à l'instant `now`. */
export function playedUntil(span: PlaySpan, now: number): number {
  if (span.playingSince === null) return span.playedMs;
  const last = span.beatAt;
  const end = last !== undefined && now - last > PLAY_CLOCK.maxGapMs ? last : now;
  return span.playedMs + Math.max(0, end - span.playingSince);
}

/** Un battement: prolonge la mesure, ou la reprend d'ici si la machine dormait. */
export function beat<T extends PlaySpan>(span: T, now: number): T {
  if (span.playingSince === null) return span;
  const slept = span.beatAt !== undefined && now - span.beatAt > PLAY_CLOCK.maxGapMs;
  return slept
    ? { ...span, playedMs: playedUntil(span, now), playingSince: now, beatAt: now }
    : { ...span, beatAt: now };
}
