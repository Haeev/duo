/**
 * Rendu du tramway. `TramLayer` pose les rames dans la rue; `RideScene` montre la ville par les
 * vitres entre deux quartiers, avec les morceaux de ville de `loadTown`: un lot à part, chargé à
 * l'entrée d'un lieu qui a un réseau.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { rideNow } from '../../simulation/tramway/lecture';
import { rideOf } from '../../simulation/tramway/places';
import { secondsPerMinute, serves } from '../../simulation/tramway/rames';
import { TRAMWAY } from '../../simulation/tramway/reglages';
import type { TramLayer } from './rames';
import type { RideMoment, RideTown } from './voyage-scene';

export { CrowdYield } from './passants';
export { TramLayer, type TramStats } from './rames';
export { RideScene, type RideTown } from './voyage-scene';

/** Charge la ville du voyage. */
export function loadTown(): Promise<RideTown> {
  return import('./voyage-ville');
}

/**
 * Ce que montre la scène du voyage de ce joueur, `null` quand il se voit dans la rue (à pied, à
 * quai, au départ, à l'entrée en gare).
 */
export function rideMoment(
  content: Content,
  world: ReadonlyWorld,
  layer: TramLayer,
  local: PlayerIndex,
): (RideMoment & { readonly line: string }) | null {
  const now = rideNow({ content, world }, local);
  if (now === null || now.view.phase === 'waiting' || now.view.phase === 'terminus') return null;
  const { ride, view } = now;
  const rame = layer
    .current()
    .find(
      (r) =>
        r.line === ride.line &&
        (serves(r.visit.arriving, ride.service, ride.departure) ||
          serves(r.visit.leaving, ride.service, ride.departure)),
    );
  if (rame !== undefined) {
    const gone = rame.phase === 'leaving' ? world.minutes - rame.visit.depart : -1;
    if (gone < TRAMWAY.followMinutes) return null;
  }
  const other = rideOf(world.places[world.common.place], local === 0 ? 1 : 0);
  const together =
    other?.line === ride.line &&
    other.service === ride.service &&
    other.departure === ride.departure &&
    other.day === ride.day;
  return {
    line: ride.line,
    leg: `${ride.line}-${ride.service}-${String(view.rank)}`,
    scenery: view.service.calls[view.rank]?.leg?.scenery ?? ['rue'],
    progress: view.progress,
    seconds: Math.max(1, view.minutes) * secondsPerMinute(content),
    stopped: view.phase === 'stopped',
    doorsOpen: view.phase === 'stopped' && view.stop.closed === null,
    stopName: view.stop.name,
    seed: world.seed,
    aboard: [local === 0 || together, local === 1 || together],
  };
}
