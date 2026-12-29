/** Ce que la scène du voyage montre à cette image, à l'heure affichée (`horloge-affichee.ts`). */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { absoluteMinutes, meetsRame, rideNow } from '../../simulation/tramway/lecture';
import { stopOpen } from '../../simulation/tramway/liaisons';
import { rideOf, sameRide } from '../../simulation/tramway/places';
import { rameOfTrip, secondsPerMinute, type RamePose } from '../../simulation/tramway/rames';
import { TRAMWAY } from '../../simulation/tramway/reglages';
import { castOf } from './equipage';
import type { RideMoment, StopLook } from './voyage-scene';

/** Les rames affichées, et l'heure où elles le sont (`TramLayer`). */
export interface ShownRames {
  readonly minutes: number;
  current(): readonly RamePose[];
}

/**
 * Ce que montre la scène du voyage de ce joueur, `null` quand il se voit dans la rue (à pied, à quai,
 * au départ). L'entrée en gare se vit à bord: la rue ne revient qu'à l'arrêt, avant les portes.
 */
export function rideMoment(
  content: Content,
  world: ReadonlyWorld,
  layer: ShownRames,
  local: PlayerIndex,
): (RideMoment & { readonly line: string }) | null {
  // L'état n'avance qu'à chaque pas de simulation: la ville défile à l'heure affichée. À l'aube, où
  // le jour change, les deux heures se lisent de part et d'autre: celle de l'état fait foi.
  const { day } = world.common;
  const near =
    Math.abs(
      absoluteMinutes(content, day, layer.minutes) - absoluteMinutes(content, day, world.minutes),
    ) < 60;
  const minutes = near ? layer.minutes : world.minutes;
  const trip = rideOf(world.places[world.common.place], local);
  const rame = trip === null ? null : rameOfTrip(layer.current(), trip);
  if (rame?.phase === 'stopped') return null;
  if (rame?.phase === 'leaving' && minutes - rame.visit.depart < TRAMWAY.followMinutes) return null;
  // Une scène d'histoire a pu figer l'heure pendant qu'elle entre en gare: elle est à la sienne.
  const hour = rame?.phase === 'arriving' ? rame.time : minutes;
  const now = rideNow({ content, world: { ...world, minutes: hour } }, local);
  if (now === null || now.view.phase === 'waiting' || now.view.phase === 'terminus') return null;
  const { ride, view } = now;
  const together = sameRide(world.places[world.common.place]);
  const { calls } = view.service;
  const network = content.time.trams[world.common.place];
  const endOf = (rank: number): StopLook => {
    const stop = network?.stops[calls[rank]?.stop ?? ''];
    return { scenery: stop?.scenery ?? 'rue', name: stop?.name ?? view.stop.name };
  };
  return {
    line: ride.line,
    leg: `${ride.line}-${ride.service}-${String(view.rank)}`,
    scenery: calls[view.rank]?.leg?.scenery ?? ['rue'],
    progress: view.progress,
    seconds: Math.max(1, view.minutes) * secondsPerMinute(content),
    stopped: view.phase === 'stopped',
    // La ville descend à tous les arrêts; seuls les joueurs y sont retenus (`closed`).
    doorsOpen: view.phase === 'stopped',
    stopName: view.stop.name,
    ends: [endOf(view.rank - 1), endOf(view.rank)],
    crosses: network !== undefined && meetsRame(network, view.service, ride.departure, view.rank),
    seed: world.seed,
    cast: castOf(
      content,
      world.common.place,
      view.line,
      { service: view.service, departure: ride.departure },
      // Arrêtée, elle a déjà ceux du tronçon suivant: personne ne change en route.
      view.phase === 'stopped' ? view.rank + 1 : view.rank,
    ),
    aboard: [local === 0 || together, local === 1 || together],
  };
}

/**
 * Où ce voyageur reparaîtra dans la rue: le quai du prochain arrêt ouvert. La ville s'y construit
 * pendant la scène du voyage, qui cache le chargement; à défaut, là où il est.
 */
export function rideAhead(
  content: Content,
  world: ReadonlyWorld,
  local: PlayerIndex,
): { readonly x: number; readonly y: number } {
  const id = world.common.place;
  const now = rideNow({ content, world }, local);
  const network = content.time.trams[id];
  const calls = now?.view.service.calls.slice(now.view.rank) ?? [];
  for (const call of calls) {
    const stop = network?.stops[call.stop];
    const point = content.places[id]?.map.points[stop?.platform?.point ?? ''];
    if (stopOpen(stop) && point !== undefined) return point;
  }
  return world.players[local].body;
}
