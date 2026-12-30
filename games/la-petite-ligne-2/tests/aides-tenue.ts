/** La part de clients servis par un duo, graine par graine: ce qui garde la difficulté de Midi pile. */
import type { Content } from '../src/donnees/charger';
import { brasserieAt, STARS_AT, takeAprons, type Stars } from './aides-midi';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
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

/** Pas plus de dix secondes sans rien d'utile à faire, à aucun poste (s). */
export const MAX_IDLE = 10;
/** Part servie attendue en moyenne d'un duo attentif, et tickets par minute, de deux à cinq étoiles. */
export const EXPECTED: Readonly<Record<Exclude<Stars, 1>, { share: number; tickets: number }>> = {
  2: { share: 0.9, tickets: 3 },
  3: { share: 0.8, tickets: 3.7 },
  4: { share: 0.8, tickets: 4.6 },
  5: { share: 0.75, tickets: 4.9 },
};

/**
 * Tranche de service de la suite rapide: les 80 premières secondes, du premier client au premier
 * coup de feu. Le service entier (250 s, dix secondes d'essai) est dans `tests/longues`.
 */
export const SLICE = 80;
export const sliced = (sim: Sim): boolean => {
  const state = serviceOf(sim)?.state;
  return state !== undefined && sim.world.tick - state.start >= SLICE * SIM_HZ;
};
