/**
 * Porte du relief en étages (ADR 0028). Son code (`etages.ts`) est un lot à part, lu avant d'entrer
 * dans un lieu dont la carte a une grille d'altitudes. Ici, au démarrage, il n'y a que la porte: un
 * lieu sans étage n'en lit rien et ne change en rien.
 */
import type { BufferGeometry } from 'three';
import type { MapDef } from '../../donnees/schemas/lieu';
import type { BuildingShape } from './terrain-rendu';

interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Ce que le rendu d'un lieu en étages demande à l'altitude de base. */
export interface Storeys {
  /** Altitude (m) de ce qui est posé en (x, y), marches comprises. */
  standAt(x: number, y: number): number;
  /** Lève sur place une géométrie construite à plat. */
  lift(geometry: BufferGeometry): BufferGeometry;
  /** Escaliers et murs de soutènement d'une tuile, `null` s'il n'y en a pas. */
  parts(rect: Rect): BufferGeometry | null;
  /** Le bâtiment posé à l'altitude de sa porte. */
  raise(shape: BuildingShape): BuildingShape;
  /** Hauteur que vise la caméra au-dessus de (x, y), rattrapée en `dt` secondes. */
  focus(dt: number, x: number, y: number): number;
}

type StoreyMap = Pick<MapDef, 'altitude' | 'width' | 'height' | 'buildings'>;

let make: ((map: StoreyMap) => Storeys) | null = null;
let loading = false;
let settled = false;

/** Donne ses étages au rendu (appelé par `etages.ts` à son arrivée). */
export function useStoreys(made: (map: StoreyMap) => Storeys): void {
  make = made;
  settled = true;
}

/** Ce lieu peut-il se construire ? Sinon la lecture part. Illisible, le lieu se dessine à plat. */
export function storeysReady(map: Partial<StoreyMap> | undefined): boolean {
  if (settled || map?.altitude === undefined) return true;
  if (!loading) {
    loading = true;
    void import('./etages').catch((error: unknown) => {
      settled = true;
      // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
      console.error(`Relief en étages illisible: ${String(error)}`);
    });
  }
  return false;
}

/** Les étages d'une carte, `null` si elle est plate. */
export function storeysOf(map: Partial<StoreyMap>): Storeys | null {
  return map.altitude === undefined ? null : (make?.(map as StoreyMap) ?? null);
}
