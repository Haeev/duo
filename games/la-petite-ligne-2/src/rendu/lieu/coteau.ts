/**
 * Le coteau qui borde une tranchée (tête d'un tunnel): là où l'on ne va pas (`over`), le sol affiché
 * monte depuis le bord du sol praticable, en talus de terre, jusqu'à une crête qui descend en
 * s'éloignant de l'ouvrage. Le relief seul le sait: les cases où l'on marche, et leur hauteur, ne
 * changent pas. Réglages: `slope` d'un repère (`LANDMARK_LOOKS`).
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import { wallTest } from '../../donnees/seuils';
import { LANDMARK_LOOKS } from './reglages-files';
import type { GroundField } from './terrain-rendu';

/** Talus d'un repère: où il se dresse, et sa forme. */
export interface HillSlope {
  readonly pourquoi: string;
  /** Natures de sol où l'on ne va pas, qu'il soulève. */
  readonly over: readonly string[];
  /** Hauteur de la crête contre l'ouvrage (m), et distance où elle revient au sol (m). */
  readonly height: number;
  readonly reach: number;
  /**
   * Côté où s'ouvre la tranchée (est, sud), et de combien le talus passe derrière l'ouvrage (m):
   * il s'y éteint, l'autre versant n'est pas entaillé.
   */
  readonly toward: readonly [number, number];
  readonly behind: number;
  /**
   * Pente de la terre (mètres de hauteur par mètre), et recul de son pied (m): au moins le
   * décalage des limites adoucies (`reglages-lisieres.ts`), que le bord praticable lit au-delà de lui.
   */
  readonly pitch: number;
  readonly toe: number;
  /** Rayon sur lequel les marches de la grille s'effacent dans la ligne du pied (m). */
  readonly smooth: number;
}

/** Noeuds par mètre du champ des hauteurs. */
const STEPS = 2;
/** La terre est nue du pied du talus jusqu'à la crête, là où elle dépasse cette hauteur (m). */
const BARE_CREST = 0.7;

interface Slope {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly heights: Float32Array;
  /** 1 au milieu de la face de terre, 0 sur l'herbe. */
  readonly bare: Float32Array;
}

export class Hillsides {
  private constructor(private readonly slopes: readonly Slope[]) {}

  /** Les talus d'un lieu, `null` si aucun de ses repères n'en a. */
  static of(
    field: GroundField,
    map: Partial<Pick<MapDef, 'landmarks' | 'blocked'>>,
    slopeOf: (kind: string) => HillSlope | undefined = (kind) => LANDMARK_LOOKS[kind]?.slope,
  ): Hillsides | null {
    const { width, height } = field;
    // Une nature où l'on ne va pas peut porter un sentier: les murs de la carte ont le dernier mot.
    const isWall = wallTest({ width, height, blocked: map.blocked ?? [] });
    const slopes: Slope[] = [];
    for (const mark of Object.values(map.landmarks ?? {})) {
      const slope = slopeOf(mark.kind ?? '');
      if (slope !== undefined) slopes.push(raise(field, isWall, mark, slope));
    }
    return slopes.length === 0 ? null : new Hillsides(slopes);
  }

  /** De combien le sol monte au point (x, y) (m). */
  heightAt(x: number, y: number): number {
    return this.read(x, y, 'heights');
  }

  /** Part de terre nue au point (x, y): 1 sur la face du talus, 0 sur l'herbe. */
  bareAt(x: number, y: number): number {
    return this.read(x, y, 'bare');
  }

  private read(x: number, y: number, what: 'heights' | 'bare'): number {
    for (const s of this.slopes) {
      const u = (x - s.x0) * STEPS;
      const v = (y - s.y0) * STEPS;
      const i = Math.floor(u);
      const j = Math.floor(v);
      if (i < 0 || j < 0 || i >= s.w - 1 || j >= s.h - 1) continue;
      const at = (a: number, b: number): number => s[what][b * s.w + a] ?? 0;
      const fu = u - i;
      const fv = v - j;
      const top = at(i, j) * (1 - fu) + at(i + 1, j) * fu;
      return top * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
    }
    return 0;
  }
}

function raise(
  field: GroundField,
  isWall: (cx: number, cy: number) => boolean,
  mark: { readonly x: number; readonly y: number },
  slope: HillSlope,
): Slope {
  const codes = new Set(slope.over.map((name) => field.names.indexOf(name)));
  const { width, height, cells } = field;
  const x0 = Math.max(0, Math.floor(mark.x - slope.reach));
  const y0 = Math.max(0, Math.floor(mark.y - slope.reach));
  const w = (Math.min(width, Math.ceil(mark.x + slope.reach)) - x0) * STEPS + 1;
  const h = (Math.min(height, Math.ceil(mark.y + slope.reach)) - y0) * STEPS + 1;
  // Au-delà, la crête est atteinte: inutile de chercher plus loin le bord du sol praticable.
  const far = slope.height / slope.pitch + slope.toe + slope.smooth;
  const ring = Math.ceil(far);
  const inHill = (cx: number, cy: number): boolean =>
    cx < 0 ||
    cy < 0 ||
    cx >= width ||
    cy >= height ||
    (codes.has(cells[cy * width + cx] ?? -1) && isWall(cx, cy));
  const away = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i / STEPS;
      const y = y0 + j / STEPS;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      if (!inHill(cx, cy)) continue;
      // Par anneaux de cases: on s'arrête dès qu'aucune ne peut être plus près.
      let best = far * far;
      for (let r = 1; r <= ring && (r - 1) * (r - 1) < best; r++)
        for (let ny = cy - r; ny <= cy + r; ny++) {
          const step = Math.abs(ny - cy) === r ? 1 : 2 * r;
          for (let nx = cx - r; nx <= cx + r; nx += step) {
            if (inHill(nx, ny)) continue;
            const dx = Math.max(nx - x, 0, x - nx - 1);
            const dy = Math.max(ny - y, 0, y - ny - 1);
            best = Math.min(best, dx * dx + dy * dy);
          }
        }
      away[j * w + i] = Math.sqrt(best);
    }
  const heights = new Float32Array(w * h);
  const bare = new Float32Array(w * h);
  const reach = Math.round(slope.smooth * STEPS);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i / STEPS;
      const y = y0 + j / STEPS;
      const from = Math.hypot(x - mark.x, y - mark.y) / slope.reach;
      const front = (x - mark.x) * slope.toward[0] + (y - mark.y) * slope.toward[1];
      const side = Math.min(1, Math.max(0, 1 + front / slope.behind));
      const crest = slope.height * Math.max(0, 1 - from) * side;
      if (crest === 0) continue;
      const own = away[j * w + i] ?? 0;
      let sum = 0;
      let count = 0;
      for (let b = Math.max(0, j - reach); b <= Math.min(h - 1, j + reach); b++)
        for (let a = Math.max(0, i - reach); a <= Math.min(w - 1, i + reach); a++) {
          if ((a - i) ** 2 + (b - j) ** 2 > reach * reach) continue;
          sum += away[b * w + a] ?? 0;
          count += 1;
        }
      const face = slope.pitch * Math.max(0, Math.min(sum / count, own) - slope.toe);
      const top = Math.min(face, crest);
      heights[j * w + i] = top;
      if (crest > BARE_CREST && face < crest + BARE_CREST / 2) bare[j * w + i] = 1;
    }
  return { x0, y0, w, h, heights, bare };
}
