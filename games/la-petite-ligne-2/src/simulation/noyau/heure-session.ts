/**
 * Heure de session commune chez l'hôte (`net.sessionTimeMs`, branchée par `session.ts`): la seule
 * façon, pour un système de simulation, de juger un geste joué sur l'écran d'une machine.
 *
 * Pourquoi: la boucle du SDK ne rattrape jamais plus de 8 pas par image (267 ms à 30 Hz). Une
 * image plus longue (un air ou un combat qui se met en place, une machine lente) fait perdre aux
 * pas de l'hôte du temps pour de bon, alors que l'écran et le son de chaque machine suivent
 * l'horloge murale ou l'heure de session. Juger sur les pas refusait alors ce que l'écran avait
 * montré réussi (note « envolée », poisson « invalide », boule ignorée).
 *
 * Sans horloge branchée (tests, outils), tout se compte en pas, comme avant.
 */
import type { DeepReadonly, WorldState } from '../../etat/monde';
import { SIM_DT } from './constantes';

/** Heure de session de l'hôte, par monde simulé. */
const clocks = new WeakMap<DeepReadonly<WorldState>, () => number>();

/** Branche l'heure de session commune sur ce monde (hôte seulement, `session.ts`). */
export function bindSessionClock(world: DeepReadonly<WorldState>, clock: () => number): void {
  clocks.set(world, clock);
}

/** Heure de session (ms) de l'hôte, `null` sans horloge branchée. */
export function sessionNowOf(world: DeepReadonly<WorldState>): number | null {
  const clock = clocks.get(world);
  return clock === undefined ? null : clock();
}

/** Un instant chez l'hôte: le pas, et l'heure de session si elle est branchée. */
export interface HostMoment {
  readonly tick: number;
  readonly atMs: number | null;
}

export function hostMoment(world: DeepReadonly<WorldState>): HostMoment {
  return { tick: world.tick, atMs: sessionNowOf(world) };
}

/**
 * Secondes écoulées depuis `from` chez l'hôte. Les pas ne vont jamais plus vite que l'heure de
 * session (ils ne font que perdre du temps): on garde la plus grande des deux mesures, donc
 * l'heure de session dès qu'elle est branchée, et les pas sinon. Un joueur ne peut rien y gagner:
 * l'heure de session est celle de l'hôte, l'invité n'y touche pas.
 */
export function hostSecondsSince(world: DeepReadonly<WorldState>, from: HostMoment): number {
  const steps = (world.tick - from.tick) * SIM_DT;
  const now = sessionNowOf(world);
  if (now === null || from.atMs === null) return steps;
  return Math.max(steps, (now - from.atMs) / 1000);
}
