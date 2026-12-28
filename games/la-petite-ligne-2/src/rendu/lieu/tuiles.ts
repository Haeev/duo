/**
 * Anneau de tuiles autour du joueur local (ADR 0022): ce que chaque machine construit et libère.
 * Logique pure, sans Three.js: chargement des tuiles qui touchent le disque (rayon de vue + marge),
 * déchargement seulement au-delà d'un rayon plus grand (hystérésis: pas d'aller-retour au bord).
 */
import { TILE_SIZE, tileGrid, tilesAround } from '../../donnees/carte';
import type { MapDef } from '../../donnees/schemas/lieu';
import { TILE_SETTINGS } from './reglages-tuiles';

type MapSize = Pick<MapDef, 'width' | 'height'>;

/** Distance (m) du point (x, y) au rectangle de la tuile, 0 dedans. */
export function tileDistance(map: MapSize, tile: number, x: number, y: number): number {
  const { cols } = tileGrid(map);
  const col = tile % cols;
  const row = Math.floor(tile / cols);
  const dx = Math.max(col * TILE_SIZE - x, 0, x - (col + 1) * TILE_SIZE);
  const dy = Math.max(row * TILE_SIZE - y, 0, y - (row + 1) * TILE_SIZE);
  return Math.hypot(dx, dy);
}

/** Rectangle de la tuile en mètres (borné à la carte). */
export function tileRect(
  map: MapSize,
  tile: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const { cols } = tileGrid(map);
  const x0 = (tile % cols) * TILE_SIZE;
  const y0 = Math.floor(tile / cols) * TILE_SIZE;
  return {
    x0,
    y0,
    x1: Math.min(map.width, x0 + TILE_SIZE),
    y1: Math.min(map.height, y0 + TILE_SIZE),
  };
}

export interface RingChange {
  /** Tuiles à construire, la plus proche d'abord. */
  readonly load: readonly number[];
  readonly unload: readonly number[];
}

type RingSettings = typeof TILE_SETTINGS.ring;

/** Emprise au sol d'un bâtiment et hauteur de son sommet (m). */
export interface TileExtent {
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export class TileRing {
  private readonly held = new Set<number>();
  /** Mètres de sol couverts à l'écran par mètre de hauteur, à la plongée affichée (`tilt`). */
  private lean: number;
  /** Direction de la caméra vue de dessus (vecteur unité), pour savoir de quel côté un toit penche. */
  private towardX = 0;
  private towardY = 0;

  constructor(
    private readonly map: MapSize,
    private readonly settings: RingSettings = TILE_SETTINGS.ring,
    /**
     * Bâtiments rangés dans chaque tuile: un bâtiment n'est que dans une tuile (celle de son
     * centre) mais peut en déborder de trente mètres. La tuile compte alors jusqu'où il va: elle
     * se charge dès que son emprise approche, pas quand on arrive à son milieu. Et un immeuble
     * planté devant la vue y montre son toit avant son pied: sa hauteur couchée au sol compte.
     */
    private readonly extents: ReadonlyMap<number, readonly TileExtent[]> = new Map(),
  ) {
    this.lean = settings.lean;
  }

  /** Plongée et cap de la caméra: `toCamera`, direction vers elle (y vers le haut). */
  tilt(toCamera: { readonly x: number; readonly y: number; readonly z: number }): void {
    const flat = Math.hypot(toCamera.x, toCamera.z);
    this.lean = flat / Math.max(0.05, toCamera.y);
    this.towardX = flat < 1e-6 ? 0 : toCamera.x / flat;
    this.towardY = flat < 1e-6 ? 0 : toCamera.z / flat;
  }

  /**
   * La tuile montre-t-elle quelque chose dans le disque de la vue ? Un toit se dessine plus haut
   * que son pied, donc à l'opposé de la caméra: seuls les immeubles plantés entre elle et la vue
   * y entrent par leur hauteur. `distance`, elle, compte la hauteur de tous les côtés: la caméra
   * tourne, et ce qui est demandé d'avance doit déjà être là.
   */
  sees(tile: number, x: number, y: number, radius: number): boolean {
    if (tileDistance(this.map, tile, x, y) <= radius) return true;
    return (this.extents.get(tile) ?? []).some((r) => {
      const gap = (s: number): number => {
        const px = x + this.towardX * s;
        const py = y + this.towardY * s;
        return Math.hypot(
          Math.max(r.x - px, 0, px - r.x - r.w),
          Math.max(r.y - py, 0, py - r.y - r.h),
        );
      };
      // Le point le plus proche de l'emprise sur le segment que couvre la hauteur (une seule pente
      // de part et d'autre): on resserre l'intervalle par tiers.
      let from = 0;
      let to = r.height * this.lean;
      for (let k = 0; k < 16; k++) {
        const third = (to - from) / 3;
        if (gap(from + third) <= gap(to - third)) to -= third;
        else from += third;
      }
      return Math.min(gap(0), gap((from + to) / 2)) <= radius;
    });
  }

  /** Distance (m) du point (x, y) à la tuile et à ce qui est rangé dedans, 0 dedans. */
  distance(tile: number, x: number, y: number): number {
    let gap = tileDistance(this.map, tile, x, y);
    for (const r of this.extents.get(tile) ?? []) {
      const dx = Math.max(r.x - x, 0, x - r.x - r.w);
      const dy = Math.max(r.y - y, 0, y - r.y - r.h);
      const lean = r.height * this.lean;
      gap = Math.min(gap, Math.max(0, Math.hypot(dx, dy) - lean));
    }
    return gap;
  }

  /** Tuiles à moins de `radius` (m) du point, débords des bâtiments compris. */
  around(x: number, y: number, radius: number): Set<number> {
    const out = new Set(tilesAround(this.map, x, y, radius));
    for (const tile of this.extents.keys())
      if (!out.has(tile) && this.distance(tile, x, y) <= radius) out.add(tile);
    return out;
  }

  /** Nouvelle position du joueur local et rayon de vue (m): ce qui entre et ce qui sort. */
  update(x: number, y: number, viewRadius: number): RingChange {
    const wanted = this.around(x, y, viewRadius + this.settings.loadMargin);
    const keep = this.around(x, y, viewRadius + this.settings.unloadMargin);
    const load: number[] = [];
    for (const tile of wanted) {
      if (this.held.has(tile)) continue;
      this.held.add(tile);
      load.push(tile);
    }
    const unload: number[] = [];
    for (const tile of this.held) {
      if (keep.has(tile)) continue;
      unload.push(tile);
    }
    for (const tile of unload) this.held.delete(tile);
    load.sort((a, b) => this.distance(a, x, y) - this.distance(b, x, y));
    return { load, unload };
  }

  has(tile: number): boolean {
    return this.held.has(tile);
  }

  /** Tuiles tenues, dans l'ordre des index. */
  tiles(): number[] {
    return [...this.held].sort((a, b) => a - b);
  }

  get size(): number {
    return this.held.size;
  }

  clear(): void {
    this.held.clear();
  }
}
