/**
 * Où se tient un joueur, pour la musique: l'intérieur où il est, sinon la zone de la carte. La zone
 * est celle des règles du jeu (`simulation/lieux/zones.ts`: centre de la case, la première zone de
 * la carte l'emporte), sans les verrous ni la grille de cases qu'elle entretient, dont la musique
 * n'a pas besoin.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { MapDef } from '../../donnees/schemas/lieu';
import { insidePolygon } from '../../simulation/lieux/zones';
import type { MusicTable } from './schemas';

export function zoneIn(zones: MapDef['zones'], x: number, y: number): string | null {
  const cx = Math.floor(x) + 0.5;
  const cy = Math.floor(y) + 0.5;
  for (const [id, zone] of Object.entries(zones ?? {}))
    if (insidePolygon(cx, cy, zone.polygon)) return id;
  return null;
}

export interface HeardZone {
  /** Nom que la table donne à cet endroit, `null`: aucun. */
  readonly zone: string | null;
  readonly indoor: boolean;
}

/**
 * Ce qu'on entend sous (x, y): l'intérieur, sinon la première zone de musique du plan, sinon la
 * zone du jeu. `names`: les noms que la table donne aux intérieurs et aux zones du jeu de ce lieu.
 */
export function heardAt(
  place: Pick<PlaceContent, 'map' | 'interiors'>,
  names: Readonly<Record<string, string>>,
  x: number,
  y: number,
): HeardZone {
  for (const { id, at, width, height } of place.interiors)
    if (x >= at.x && y >= at.y && x <= at.x + width && y <= at.y + height)
      return { zone: names[id] ?? null, indoor: true };
  const cx = Math.floor(x) + 0.5;
  const cy = Math.floor(y) + 0.5;
  const drawn = place.map.musicZones?.find((zone) => insidePolygon(cx, cy, zone.polygon));
  if (drawn !== undefined) return { zone: drawn.name, indoor: false };
  const id = zoneIn(place.map.zones, x, y);
  return { zone: id === null ? null : (names[id] ?? null), indoor: false };
}

/**
 * Zone retenue: une nouvelle zone ne compte qu'après `zoneHoldSeconds` passées hors de l'ancienne
 * (ni une simple traversée, ni longer une limite ne changent la musique), `stillHoldSeconds` pour
 * qui s'y arrête, `doorHoldSeconds` quand une porte les sépare; un autre lieu la prend tout de suite.
 */
export class ZoneFollower {
  private place: string | null = null;
  private heard: HeardZone = { zone: null, indoor: false };
  private away = 0;
  private still = 0;

  constructor(
    private readonly timing: Pick<
      MusicTable['timing'],
      'zoneHoldSeconds' | 'doorHoldSeconds' | 'stillHoldSeconds' | 'stillSpeed'
    >,
  ) {}

  update(dt: number, place: string, now: HeardZone, speed: number): string | null {
    const { timing } = this;
    const door = now.indoor !== this.heard.indoor;
    const gone = door || now.zone !== this.heard.zone;
    this.away = gone ? this.away + dt : 0;
    this.still = gone && speed < timing.stillSpeed ? this.still + dt : 0;
    const settled =
      this.away >= (door || now.indoor ? timing.doorHoldSeconds : timing.zoneHoldSeconds) ||
      this.still >= timing.stillHoldSeconds;
    if (place !== this.place || (gone && settled)) {
      this.place = place;
      this.heard = now;
      this.away = 0;
      this.still = 0;
    }
    return this.heard.zone;
  }
}
