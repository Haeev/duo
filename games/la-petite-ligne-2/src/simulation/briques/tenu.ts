/** Meuble tenu en mode déco: personne ne s'y installe tant qu'il n'est pas posé ou reposé. */
import { propsOnTop } from '../logement/pose';
import type { Look } from './types';

/** Le meuble `id` est-il en main d'un joueur, ou posé sur un meuble tenu ? */
export function heldInDeco(look: Look, id: string): boolean {
  const place = look.world.places[look.world.common.place];
  if (place === undefined) return false;
  for (const housing of Object.values(place.housing ?? {}))
    for (const held of housing.held) {
      const moved = held?.prop;
      if (moved === null || moved === undefined) continue;
      if (moved === id) return true;
      const base = place.placed.find((p) => p.id === moved);
      if (base && propsOnTop(look.content, place, base).some((p) => p.id === id)) return true;
    }
  return false;
}
