/** Combien de clients viendront, et si l'on prend son tablier trop tard pour que le service compte. */
import type { ServiceDef, ServiceLevelDef } from '../../donnees/schemas/service';
import { currentSlot, type ServiceLook } from './lecture';
import { SERVICE } from './reglages';

/** Combien de clients tiennent dans ce qui reste du créneau, et l'écart entre deux (s). */
export function arrivalPlan(
  clients: number,
  seconds: number,
  pace: NonNullable<ServiceLevelDef['pace']> = SERVICE.arrivals,
): { readonly count: number; readonly every: number } {
  const { first, waveGap } = SERVICE.arrivals;
  const { every, atLeast, tail } = pace;
  const early = Math.min(clients, pace.wave ?? 1) - 1;
  const span = Math.max(0, seconds - first - tail - early * waveGap);
  let gaps = clients - 1 - early;
  while (gaps > 0 && span / gaps < atLeast) gaps -= 1;
  const count = 1 + early + gaps;
  return { count, every: gaps <= 0 ? every : Math.min(every, span / gaps) };
}

/** Clients à servir pour réussir ce niveau. */
export function neededAt(level: Pick<ServiceLevelDef, 'clients'>): number {
  return Math.ceil(SERVICE.success * level.clients);
}

/**
 * Les clients qui viendraient si le service s'ouvrait maintenant à ce niveau, quand ils sont trop peu
 * pour le réussir: c'est un entraînement. `null`: il compte.
 */
export function trainingAt(look: ServiceLook, def: ServiceDef, stars: number): number | null {
  const level = def.levels.find((l) => l.stars === stars);
  if (level === undefined) return null;
  const slot = currentSlot(look, def).session ?? def;
  const seconds =
    (Math.max(0, slot.to - look.world.minutes) * look.content.settings.clock.secondsPerHour) / 60;
  const { count } = arrivalPlan(level.clients, seconds, level.pace);
  return count < neededAt(level) ? count : null;
}
