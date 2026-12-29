/**
 * Qui est à bord d'une rame: lecture seule de l'état transmis, sans autre dépendance (déplacement,
 * visée, prédiction de l'invité et rendu s'en servent).
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { PlaceState } from '../../etat/lieu';
import type { DeepReadonly } from '../../etat/monde';
import type { TramRide } from '../../etat/tramway';
import { riddenBy } from '../vehicules/places';

type ReadPlace = DeepReadonly<PlaceState>;

/** Le trajet en cours de ce joueur, `null` s'il est à pied. */
export function rideOf(
  place: ReadPlace | undefined,
  player: PlayerIndex,
): DeepReadonly<TramRide> | null {
  return place?.tramway?.rides[player] ?? null;
}

/** Les deux joueurs font la même course, dans la même rame. */
export function sameRide(place: ReadPlace | undefined): boolean {
  const [a, b] = [rideOf(place, 0), rideOf(place, 1)];
  return (
    a !== null &&
    b !== null &&
    a.line === b.line &&
    a.service === b.service &&
    a.departure === b.departure &&
    a.day === b.day
  );
}

/** À bord d'un véhicule de voie ou d'une rame: il ne marche pas et ne vise rien. */
export function isAboard(place: ReadPlace, player: PlayerIndex): boolean {
  return riddenBy(place, player) !== null || rideOf(place, player) !== null;
}
