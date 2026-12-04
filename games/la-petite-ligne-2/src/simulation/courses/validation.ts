/**
 * Contrôles d'une course que le schéma ne peut pas faire seul (appelés par `donnees/valider.ts`):
 * véhicule du lieu, arrêts connus, parcours qui avance, temps à battre sous la limite.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { RailRaceDef } from '../../donnees/schemas/course';
import { legsOf } from './lecture';

export function raceProblems(place: PlaceContent, race: RailRaceDef): string[] {
  const problems: string[] = [];
  const vehicle = place.vehicles[race.vehicle];
  if (vehicle === undefined) return [`véhicule inconnu « ${race.vehicle} »`];
  const stops = new Set(vehicle.stops.map((stop) => stop.id));
  for (const id of [race.start, ...race.via])
    if (!stops.has(id)) problems.push(`arrêt « ${id} » absent de la fiche de ${race.vehicle}`);
  const path = [race.start, ...race.via];
  for (let i = 1; i < path.length; i++)
    if (path[i] === path[i - 1]) problems.push(`deux fois de suite l'arrêt « ${path[i] ?? ''} »`);
  if (race.target.seconds >= race.limit)
    problems.push(`temps à battre (${String(race.target.seconds)} s) au-delà de la limite`);
  if (problems.length === 0 && legsOf(place, race) === null)
    problems.push('un arrêt du parcours ne se pose pas sur la voie');
  return problems;
}
