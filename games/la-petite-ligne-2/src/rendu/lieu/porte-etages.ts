/**
 * Porte du relief en étages (ADR 0028). Son code (`etages.ts`) est un lot à part, lu avant d'entrer
 * dans un lieu dont la carte a une grille d'altitudes. Ici, au démarrage, il n'y a que la porte: un
 * lieu sans étage n'en lit rien et ne change en rien.
 */
import type { BufferGeometry, Color } from 'three';
import type { MapDef } from '../../donnees/schemas/lieu';
import type { GeometryBuilder } from './geometrie';
import type { EdgeField, EdgeSource } from './lisieres';
import type { EdgeSettings } from './reglages-lisieres';
import type { Slab } from './relief';
import type { BuildingShape } from './terrain-rendu';

interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Le bord lissé des routes, et leur dallage qui déborde dessous. */
export interface SmoothRoads {
  readonly field: EdgeField;
  /** Case dallée, et la case de route qu'elle prolonge (elle-même sur la route). */
  readonly spread: ReadonlyMap<number, number>;
  /** Le pavé tel que le bord dessiné le taille; `null`: tout entier dehors. */
  trim(slab: Slab): Slab | null;
}

/** Ce que le rendu d'un lieu en étages demande à l'altitude de base. */
export interface Storeys {
  /** Altitude (m) de ce qui est posé en (x, y), marches comprises. */
  standAt(x: number, y: number): number;
  /** Le sol de cette case se plie-t-il ? Un carré d'un seul tenant n'en suivrait pas l'altitude. */
  bent(cx: number, cy: number): boolean;
  /** Ce point est-il dans un mur de soutènement ? Rien n'y pousse. */
  walled(x: number, y: number): boolean;
  /** Lève sur place une géométrie construite à plat. */
  lift(geometry: BufferGeometry): void;
  /** Escaliers et murs de soutènement d'une tuile, dans un constructeur vide; `null`: aucun. */
  parts(builder: GeometryBuilder, tint: Color, rect: Rect): BufferGeometry | null;
  /**
   * Bords lissés des routes en biais et de leurs murs: le champ que lit la teinte du sol, et que
   * suivent les sommets levés. `build` est `EdgeField`, resté au démarrage.
   */
  roads(
    source: EdgeSource,
    paved: (index: number) => boolean,
    build: (s: EdgeSource, e: EdgeSettings) => EdgeField,
  ): SmoothRoads;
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
