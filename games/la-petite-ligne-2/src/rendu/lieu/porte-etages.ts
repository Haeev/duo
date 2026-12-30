/**
 * Porte du relief en étages (ADR 0028). Son code (`etages.ts`) est un lot à part, lu avant d'entrer
 * dans un lieu dont la carte a une grille d'altitudes. Ici, au démarrage, il n'y a que la porte: un
 * lieu sans étage n'en lit rien et ne change en rien.
 */
import type { BufferGeometry, Color } from 'three';
import type { MapDef } from '../../donnees/schemas/lieu';
import type { GeometryBuilder } from './geometrie';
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
  /** Ce point est-il dans un mur de soutènement ? Rien n'y pousse. */
  walled(x: number, y: number): boolean;
  /** Lève sur place une géométrie construite à plat. */
  lift(geometry: BufferGeometry): void;
  /** Escaliers et murs de soutènement d'une tuile, dans un constructeur vide; `null`: aucun. */
  parts(builder: GeometryBuilder, tint: Color, rect: Rect): BufferGeometry | null;
  /** Altitude (m) de la porte d'un bâtiment: son sol, et celui de son modèle livré. */
  seat(id: string): number;
  /** Le bâtiment posé à l'altitude de sa porte. */
  raise(shape: BuildingShape): BuildingShape;
  /** Hauteur que vise la caméra au-dessus de (x, y), rattrapée en `dt` secondes. */
  focus(dt: number, x: number, y: number): number;
}

export type StoreyMap = Pick<MapDef, 'altitude' | 'width' | 'height' | 'buildings'>;

let make: ((map: StoreyMap) => Storeys) | null = null;
let loading: Promise<void> | null = null;
let settled = false;

/** Lit le code des étages, une fois. Illisible, la partie continue: le lieu se dessine à plat. */
export function loadStoreys(): Promise<void> {
  return (loading ??= import('./etages')
    .then((lot) => {
      make = lot.storeysFor;
    })
    // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
    .catch(console.error)
    .then(() => {
      settled = true;
    }));
}

/** Ce lieu peut-il se construire ? Sinon la lecture part. */
export function storeysReady(map: Partial<StoreyMap> | undefined): boolean {
  if (settled || map?.altitude === undefined) return true;
  void loadStoreys();
  return false;
}

/** Les étages d'une carte, `null` si elle est plate. */
export function storeysOf(map: Partial<StoreyMap>): Storeys | null {
  return map.altitude === undefined ? null : (make?.(map as StoreyMap) ?? null);
}
