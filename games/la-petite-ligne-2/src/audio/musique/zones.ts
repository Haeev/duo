/**
 * Zone de la carte sous un joueur, pour la musique: la même que celle des règles du jeu
 * (`simulation/lieux/zones.ts`: centre de la case, la première zone de la carte l'emporte), sans
 * les verrous ni la grille de cases qu'elle entretient, dont la musique n'a pas besoin.
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import { insidePolygon } from '../../simulation/lieux/zones';

export function zoneIn(zones: MapDef['zones'], x: number, y: number): string | null {
  const cx = Math.floor(x) + 0.5;
  const cy = Math.floor(y) + 0.5;
  for (const [id, zone] of Object.entries(zones ?? {}))
    if (insidePolygon(cx, cy, zone.polygon)) return id;
  return null;
}

/**
 * Zone retenue: une nouvelle zone ne compte qu'après `holdSeconds` passées hors de l'ancienne
 * (longer une limite ne fait pas aller et venir la musique); un autre lieu la prend tout de suite.
 */
export class ZoneFollower {
  private place: string | null = null;
  private zone: string | null = null;
  private away = 0;

  constructor(private readonly holdSeconds: number) {}

  update(dt: number, place: string, zone: string | null): string | null {
    if (zone === this.zone) this.away = 0;
    else this.away += dt;
    if (place !== this.place || this.away >= this.holdSeconds) {
      this.place = place;
      this.zone = zone;
      this.away = 0;
    }
    return this.zone;
  }
}
