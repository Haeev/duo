/** La part de clients servis par un duo, graine par graine: ce qui garde la difficulté de Midi pile. */
import type { Content } from '../src/donnees/charger';
import { brasserieAt, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { playService } from './aides-service';
import type { RobotSettings } from './robots-service';

export function shareServed(
  content: Content,
  stars: Stars,
  seed: number,
  duo: RobotSettings,
): number {
  const sim = brasserieAt(content, 720, { seed, wins: STARS_AT[stars], day: 9 });
  takeAprons(sim);
  const end = playService(sim, duo).events.find((e) => e.type === 'service_ended');
  if (end?.type !== 'service_ended') throw new Error('service sans fin');
  if (end.stars !== stars) throw new Error(`${String(end.stars)} étoiles`);
  return end.served / end.expected;
}

export const mean = (all: readonly number[]): number =>
  all.reduce((sum, share) => sum + share, 0) / Math.max(1, all.length);
