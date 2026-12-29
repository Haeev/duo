/**
 * La lumière du dehors qui entre dans une pièce par un passage ouvert (bouche de tunnel, porche,
 * soupirail): une nappe au sol, à la couleur du dehors à cette heure. Le passage le dit par la
 * donnée de son meuble (`daylight` de `schemas/meuble.ts`); aucun nom de lieu ici. Un passage que
 * garde une condition (`opens`) est une porte close: rien n'y entre.
 */
import type { DoorDef } from '../../donnees/schemas/lieu';
import type { PropDef } from '../../donnees/schemas/meuble';
import type { WindowLight } from '../encre/index';

interface Rooms {
  readonly map: {
    readonly doors?: Readonly<Record<string, DoorDef>> | undefined;
    readonly objects: readonly { readonly id: string; readonly type: string }[];
  };
  readonly interiors: readonly {
    readonly id: string;
    readonly at: { readonly x: number; readonly y: number };
    readonly width: number;
    readonly height: number;
  }[];
}

/** Vers où regarde qui entre, par quart de tour (0 sud, 1 est, 2 nord, 3 ouest). */
const INWARD = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

export function passageDaylight(
  place: Rooms,
  props: Readonly<Record<string, PropDef>>,
  room: string,
): WindowLight[] {
  const rect = place.interiors.find((r) => r.id === room);
  if (rect === undefined) return [];
  const out: WindowLight[] = [];
  for (const door of Object.values(place.map.doors ?? {})) {
    const { x, y } = door;
    if (x < rect.at.x || x > rect.at.x + rect.width) continue;
    if (y < rect.at.y || y > rect.at.y + rect.height) continue;
    if (door.object === undefined || (door.opens?.length ?? 0) > 0) continue;
    const type = place.map.objects.find((o) => o.id === door.object)?.type;
    const prop = type === undefined ? undefined : props[type];
    if (prop?.daylight === undefined) continue;
    const [nx, nz] = INWARD[door.facing];
    out.push({
      // Du milieu de la case au nu du mur, derrière qui entre.
      x: x - nx / 2,
      z: y - nz / 2,
      sill: prop.daylight.height,
      height: prop.daylight.height,
      width: door.width ?? prop.size.w,
      nx,
      nz,
      reach: prop.daylight.reach,
    });
  }
  return out;
}
