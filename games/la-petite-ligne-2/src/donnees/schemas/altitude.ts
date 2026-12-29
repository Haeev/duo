/**
 * Lecture du relief en étages (ADR 0028): la grille d'altitude d'une carte, et le profil de ses
 * escaliers. Fonctions pures, sans Three.js: partagées par la fabrication, le rendu et les tests.
 * Tout se calcule de la carte, en entiers (mm): l'hôte et l'invité trouvent la même grille, rien ne
 * part sur le réseau. Lu aussi par Node tel quel: aucun import qui survive à l'effacement des types. Rangé avec
 * les schémas: l'empreinte de la fabrication suit ce que la chaîne importe d'ici.
 */
import type { AltitudeDef, StairDef } from './etages';

interface Sized {
  readonly width: number;
  readonly height: number;
}

/** Plages (écart, longueur) d'une grille d'altitudes en mm. */
export function encodeAltitudes(values: ArrayLike<number>, width: number): number[] {
  const runs: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const before = i % width === 0 ? (i === 0 ? 0 : (values[i - width] ?? 0)) : values[i - 1];
    const step = (values[i] ?? 0) - (before ?? 0);
    const last = runs.length - 2;
    if (last >= 0 && runs[last] === step) runs[last + 1] = (runs[last + 1] ?? 0) + 1;
    else runs.push(step, 1);
  }
  return runs;
}

/** Problème d'une grille (elle ne couvre pas la carte), `null` si elle est saine. */
export function altitudeProblem(altitude: AltitudeDef, { width, height }: Sized): string | null {
  const { runs } = altitude;
  if (runs.length % 2 !== 0) return 'altitude: nombre impair de valeurs';
  let total = 0;
  for (let i = 1; i < runs.length; i += 2) {
    if ((runs[i] ?? 0) < 1) return 'altitude: une plage vide';
    total += runs[i] ?? 0;
  }
  return total === width * height
    ? null
    : `altitude: ${String(total)} cases pour ${String(width * height)} attendues`;
}

/** Altitudes (mm) des coins nord-ouest, case par case. */
export function decodeAltitudes(altitude: AltitudeDef, { width, height }: Sized): Int32Array {
  const out = new Int32Array(width * height);
  let i = 0;
  for (let k = 0; k + 1 < altitude.runs.length; k += 2) {
    const step = altitude.runs[k] ?? 0;
    for (let n = altitude.runs[k + 1] ?? 0; n > 0 && i < out.length; n--, i++) {
      const before = i % width === 0 ? (i === 0 ? 0 : (out[i - width] ?? 0)) : (out[i - 1] ?? 0);
      out[i] = before + step;
    }
  }
  return out;
}

/** Une marche: de `from` à `to` (m le long de l'escalier, depuis son pied), et sa hauteur (m). */
export interface Tread {
  readonly from: number;
  readonly to: number;
  readonly height: number;
}

/** Longueur en plan (m), contremarche et giron d'un escalier. */
export function stairMeasures(stair: StairDef): { length: number; riser: number; going: number } {
  const length = Math.sqrt((stair.to[0] - stair.from[0]) ** 2 + (stair.to[1] - stair.from[1]) ** 2);
  return {
    length,
    riser: (stair.high - stair.low) / stair.steps,
    going: (length - stair.landings.length * stair.landing) / stair.steps,
  };
}

/** Les marches d'un escalier, du pied au haut; un palier allonge la sienne. */
export function treadsOf(stair: StairDef): Tread[] {
  const { riser, going } = stairMeasures(stair);
  const treads: Tread[] = [];
  let from = 0;
  for (let k = 1; k <= stair.steps; k++) {
    const to = from + going + (stair.landings.includes(k) ? stair.landing : 0);
    treads.push({ from, to, height: stair.low + riser * k });
    from = to;
  }
  return treads;
}

/**
 * Hauteur des pieds (m) à `along` m du pied de l'escalier: une rampe lisse, plate aux paliers, à
 * une demi-contremarche au plus de la marche dessinée.
 */
export function stairHeight(stair: StairDef, along: number): number {
  const { riser, going } = stairMeasures(stair);
  let from = 0;
  let done = 0;
  for (const end of [...stair.landings, stair.steps]) {
    const floor = stair.low + riser * done;
    const steps = end - done;
    const run = going * steps + (end === stair.steps ? 0 : stair.landing);
    if (along < from + run - going / 2 || end === stair.steps) {
      const climbed = riser * ((along - from) / going + 0.5);
      return floor + Math.min(riser * steps, Math.max(0, climbed));
    }
    from += run;
    done = end;
  }
  return stair.high;
}

/** Fruit d'un mur: part de sa case que prend sa face inclinée, du pied à la crête. */
export const WALL_BATTER = 0.7;

/**
 * Dessus d'un mur de soutènement au point (fx, fy) de sa case, d'après l'altitude de ses quatre
 * coins (nord-ouest, nord-est, sud-ouest, sud-est): la crête à fleur de l'étage qu'il tient, puis
 * sa face, en fruit, jusqu'au sol d'en bas.
 */
export function wallSurface(
  corners: readonly [number, number, number, number],
  fx: number,
  fy: number,
): number {
  const low = Math.min(...corners);
  const high = Math.max(...corners);
  const middle = (low + high) / 2;
  const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
  let share = 0;
  let top = 0;
  let foot = 0;
  corners.forEach((h, k) => {
    const w = weights[k] ?? 0;
    if (h > middle) {
      share += w;
      top += w * h;
    } else foot += w * h;
  });
  const crest = share > 0 ? top / share : high;
  const base = share < 1 ? foot / (1 - share) : crest;
  return base + (crest - base) * Math.min(1, share / WALL_BATTER);
}

interface Placed {
  readonly def: StairDef;
  readonly ux: number;
  readonly uy: number;
  readonly length: number;
  /** Une demi-marche avant le pied, où la rampe des pieds commence. */
  readonly lead: number;
}

/** L'altitude de base d'un lieu; `null` se lit « altitude 0 partout » (`altitudeOf`). */
export class AltitudeField {
  readonly width: number;
  readonly height: number;
  readonly def: AltitudeDef;
  private readonly values: Int32Array;
  private readonly placed: readonly Placed[];

  constructor(def: AltitudeDef, size: Sized) {
    this.def = def;
    this.width = size.width;
    this.height = size.height;
    this.values = decodeAltitudes(def, size);
    this.placed = (def.stairs ?? []).map((stair) => {
      const { length, going } = stairMeasures(stair);
      return {
        def: stair,
        ux: (stair.to[0] - stair.from[0]) / length,
        uy: (stair.to[1] - stair.from[1]) / length,
        length,
        lead: going / 2,
      };
    });
  }

  /** Altitude (m) du coin (cx, cy) de la grille, tenue au bord de la carte. */
  corner(cx: number, cy: number): number {
    const x = Math.min(this.width - 1, Math.max(0, cx));
    const y = Math.min(this.height - 1, Math.max(0, cy));
    return (this.values[y * this.width + x] ?? 0) / 1000;
  }

  /** Altitude (m) du sol sous le point (x, y), sans les marches. */
  groundAt(x: number, y: number): number {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const fx = x - cx;
    const fy = y - cy;
    const north = this.corner(cx, cy) * (1 - fx) + this.corner(cx + 1, cy) * fx;
    if (fy === 0) return north;
    const south = this.corner(cx, cy + 1) * (1 - fx) + this.corner(cx + 1, cy + 1) * fx;
    return north * (1 - fy) + south * fy;
  }

  /** Altitude (m) des pieds en (x, y): la rampe des marches sur un escalier, le sol ailleurs. */
  standAt(x: number, y: number): number {
    for (const stair of this.placed) {
      const dx = x - stair.def.from[0];
      const dy = y - stair.def.from[1];
      const along = dx * stair.ux + dy * stair.uy;
      if (along < -stair.lead || along > stair.length) continue;
      if (Math.abs(dx * stair.uy - dy * stair.ux) <= stair.def.width / 2)
        return stairHeight(stair.def, along);
    }
    return this.groundAt(x, y);
  }

  /** Empreinte de la grille: égale chez l'hôte et chez l'invité (critère 8). */
  fingerprint(): number {
    let h = 0x811c9dc5;
    for (const value of this.values) h = Math.imul(h ^ value, 0x01000193) >>> 0;
    return h;
  }
}

/** L'altitude de base d'une carte, `null` sans étage: le lieu se dessine comme avant. */
export function altitudeOf(
  map: Sized & { readonly altitude?: AltitudeDef | undefined },
): AltitudeField | null {
  return map.altitude === undefined ? null : new AltitudeField(map.altitude, map);
}
