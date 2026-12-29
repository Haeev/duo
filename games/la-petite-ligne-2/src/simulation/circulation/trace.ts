/** Le tracé d'un tour: ses carrefours reliés en ligne fermée, coins arrondis, échantillonnée. */
import type { TrafficTourDef } from '../../donnees/schemas/circulation';

/** Une ligne fermée: points, sens unitaire et longueur. `marks`: où est chaque carrefour (m). */
export interface TrafficPath {
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly length: number;
  /** Écart entre deux points (m). */
  readonly step: number;
  readonly marks: readonly number[];
}

type Vec = readonly [number, number];
const ARC = 8;

/** Le `i`-ième élément d'une liste qui boucle (jamais vide ici). */
function loop<T>(list: readonly T[], i: number): T {
  const item = list[((i % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error('liste vide');
  return item;
}

/** Points du virage au carrefour `j`: un demi-tour en arc, sinon un coin arrondi. */
function corner(tour: TrafficTourDef, dirs: readonly Vec[], j: number): Vec[] {
  const at = loop(tour.corners, j);
  const [ux, uy] = loop(dirs, j - 1);
  const [vx, vy] = loop(dirs, j);
  const before = loop(tour.corners, j - 1).side;
  const after = at.side;
  const points: Vec[] = [];
  if (ux * vx + uy * vy < -0.9) {
    // Demi-tour: un demi-cercle, du côté tenu à l'aller au côté tenu au retour.
    for (let k = 0; k <= ARC; k++) {
      const a = (Math.PI * k) / ARC;
      const side = Math.cos(a) * (k * 2 <= ARC ? before : after);
      const out = Math.sin(a) * ((before + after) / 2);
      points.push([at.x - uy * side + ux * out, at.y + ux * side + uy * out]);
    }
    return points;
  }
  const cx = at.x - uy * before - vy * after;
  const cy = at.y + ux * before + vx * after;
  const r = tour.turn;
  for (let k = 0; k <= ARC; k++) {
    const t = k / ARC;
    const a = (1 - t) ** 2;
    const b = 2 * t * (1 - t);
    const c = t * t;
    points.push([
      a * (cx - ux * r) + b * cx + c * (cx + vx * r),
      a * (cy - uy * r) + b * cy + c * (cy + vy * r),
    ]);
  }
  return points;
}

/** La ligne du tour, dont l'origine est la sortie du premier carrefour. */
export function tracePath(tour: TrafficTourDef, step: number): TrafficPath {
  const dirs = tour.corners.map((a, i): Vec => {
    const b = loop(tour.corners, i + 1);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1e-6) throw new Error('deux carrefours au même endroit');
    return [(b.x - a.x) / d, (b.y - a.y) / d];
  });
  const line: Vec[] = [];
  const exits: number[] = [];
  for (let j = 0; j < tour.corners.length; j++) {
    const arc = corner(tour, dirs, j);
    line.push(...arc);
    exits.push(line.length - 1);
  }
  const cum = [0];
  for (let i = 1; i <= line.length; i++) {
    const [ax, ay] = loop(line, i - 1);
    const [bx, by] = loop(line, i);
    cum.push((cum[i - 1] ?? 0) + Math.hypot(bx - ax, by - ay));
  }
  const length = cum[line.length] ?? 0;
  const origin = cum[exits[0] ?? 0] ?? 0;
  const count = Math.max(8, Math.round(length / step));
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const s = (origin + (i * length) / count) % length;
    if (s < (cum[seg] ?? 0)) seg = 0;
    while (seg < line.length - 1 && (cum[seg + 1] ?? 0) <= s) seg++;
    const [ax, ay] = loop(line, seg);
    const [bx, by] = loop(line, seg + 1);
    const span = (cum[seg + 1] ?? 0) - (cum[seg] ?? 0);
    const t = span < 1e-9 ? 0 : (s - (cum[seg] ?? 0)) / span;
    xs[i] = ax + (bx - ax) * t;
    ys[i] = ay + (by - ay) * t;
  }
  const marks = exits.map((i) => ((cum[i] ?? 0) - origin + length) % length);
  return { xs, ys, length, step: length / count, marks };
}

/** Un endroit et un sens: ce que l'on dessine et ce que l'on heurte. */
export interface TrafficPose {
  x: number;
  y: number;
  /** Sens de marche (unitaire). */
  ux: number;
  uy: number;
}

/** Le point de la ligne à `s` mètres, décalé de `aside` vers la droite; écrit `out`. */
export function pointAt(path: TrafficPath, s: number, aside: number, out: TrafficPose): void {
  const n = path.xs.length;
  const f = ((((s / path.length) % 1) + 1) % 1) * n;
  const i = Math.floor(f) % n;
  const j = (i + 1) % n;
  const t = f - Math.floor(f);
  const ax = path.xs[i] ?? 0;
  const ay = path.ys[i] ?? 0;
  const bx = path.xs[j] ?? 0;
  const by = path.ys[j] ?? 0;
  // Sens pris sur un mètre de part et d'autre: le véhicule tourne sans à-coup.
  const reach = Math.max(1, Math.round(1 / path.step));
  const p = (i - reach + n) % n;
  const q = (j + reach) % n;
  const dx = (path.xs[q] ?? 0) - (path.xs[p] ?? 0);
  const dy = (path.ys[q] ?? 0) - (path.ys[p] ?? 0);
  const d = Math.hypot(dx, dy) || 1;
  out.ux = dx / d;
  out.uy = dy / d;
  out.x = ax + (bx - ax) * t - out.uy * aside;
  out.y = ay + (by - ay) * t + out.ux * aside;
}
