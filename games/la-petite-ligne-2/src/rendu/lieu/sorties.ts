/**
 * Par où l'on sort d'une pièce: les portes du dehors les plus proches en nombre de portes à
 * passer. Le grand lieu construit d'avance les tuiles autour d'elles pendant qu'on est dedans.
 * Logique pure, lue dans la carte seule.
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import type { Spaces } from './espaces';

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Les portes du dehors où mène `room`: les siennes, sinon celles des pièces qu'elle rejoint. */
export function outdoorExits(
  map: Pick<MapDef, 'doors'> & Partial<Pick<MapDef, 'points'>>,
  spaces: Pick<Spaces, 'at'>,
  room: string,
): Spot[] {
  const doors = Object.values(map.doors ?? {});
  const seen = new Set([room]);
  let rooms = [room];
  while (rooms.length > 0) {
    const exits: Spot[] = [];
    const next: string[] = [];
    for (const door of doors) {
      const from = spaces.at(door.x, door.y);
      if (from === null || !rooms.includes(from)) continue;
      const target = map.doors?.[door.to] ?? map.points?.[door.to];
      if (target === undefined) continue;
      const to = spaces.at(target.x, target.y);
      if (to === null) exits.push({ x: target.x, y: target.y });
      else if (!seen.has(to)) {
        seen.add(to);
        next.push(to);
      }
    }
    if (exits.length > 0) return exits;
    rooms = next;
  }
  return [];
}
