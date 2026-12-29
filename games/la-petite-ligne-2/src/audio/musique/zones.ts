/**
 * Où se tient un joueur, pour la musique: l'intérieur où il est, sinon la zone de la carte. La zone
 * est celle des règles du jeu (`simulation/lieux/zones.ts`: centre de la case, la première zone de
 * la carte l'emporte), sans les verrous ni la grille de cases qu'elle entretient, dont la musique
 * n'a pas besoin.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { MapDef } from '../../donnees/schemas/lieu';
import { insidePolygon } from '../../simulation/lieux/zones';

export function zoneIn(zones: MapDef['zones'], x: number, y: number): string | null {
  const cx = Math.floor(x) + 0.5;
  const cy = Math.floor(y) + 0.5;
  for (const [id, zone] of Object.entries(zones ?? {}))
    if (insidePolygon(cx, cy, zone.polygon)) return id;
  return null;
}

/** Identifiant de l'intérieur ou de la zone sous (x, y), `null` ailleurs. */
export function areaIn(
  place: Pick<PlaceContent, 'map' | 'interiors'>,
  x: number,
  y: number,
): { readonly id: string | null; readonly indoor: boolean } {
  for (const { id, at, width, height } of place.interiors)
    if (x >= at.x && y >= at.y && x <= at.x + width && y <= at.y + height)
      return { id, indoor: true };
  return { id: zoneIn(place.map.zones, x, y), indoor: false };
}

export interface HeardZone {
  /** Nom que la table donne à cet endroit, `null`: aucun. */
  readonly zone: string | null;
  readonly indoor: boolean;
}

/**
 * Zone retenue: une nouvelle zone ne compte qu'après `zoneSeconds` passées hors de l'ancienne (ni
 * une simple traversée, ni longer une limite ne changent la musique), `doorSeconds` seulement quand
 * une porte les sépare; un autre lieu la prend tout de suite.
 */
export class ZoneFollower {
  private place: string | null = null;
  private heard: HeardZone = { zone: null, indoor: false };
  private away = 0;

  constructor(
    private readonly zoneSeconds: number,
    private readonly doorSeconds: number,
  ) {}

  update(dt: number, place: string, now: HeardZone): string | null {
    const door = now.indoor !== this.heard.indoor;
    if (now.zone === this.heard.zone && !door) this.away = 0;
    else this.away += dt;
    const hold = door || now.indoor ? this.doorSeconds : this.zoneSeconds;
    if (place !== this.place || this.away >= hold) {
      this.place = place;
      this.heard = now;
      this.away = 0;
    }
    return this.heard.zone;
  }
}
