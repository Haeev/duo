/**
 * Voies posées par le rendu, branchements compris. Le plan trace chaque voie en ligne brisée;
 * là où une voie part d'une autre (son premier ou son dernier point posé sur elle, loin de ses
 * bouts), le rendu en fait un branchement simple, comme on le pose sur le terrain:
 *
 * - la voie déviée quitte la voie mère en tangente: chaque coude de son tracé est arrondi par un
 *   arc (`turnout.radius`, raccourci si le tracé n'a pas la place), y compris le coude virtuel du
 *   point de jonction; la pointe des lames recule donc un peu en amont du point du plan, et le
 *   tracé posé ne s'écarte du plan que de quelques décimètres au coude;
 * - deux lames effilées contre les rails extérieurs, un cœur en V à la croisée des deux files
 *   intérieures, ses deux pattes de lièvre, un contre-rail en face du cœur sur chaque file
 *   extérieure;
 * - des traverses longues communes sous les deux voies, perpendiculaires à la voie mère, jusqu'à
 *   ce que la voie déviée ait la place de ses propres traverses.
 *
 * Tout est en boîtes rangées avec les rails et les traverses (`terrain-rendu.ts`): aucun appel de
 * dessin ni coût par pixel de plus. La simulation (trains, draisine) garde le tracé du plan.
 * Pur, sans Three.js.
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import { TILE_SETTINGS, type TileSettings } from './reglages-tuiles';
import type { BoxItem } from './terrain-rendu';

type Pt = readonly [number, number];

/** Une voie telle que le rendu la pose (le tracé du plan, arrondi aux branchements). */
export interface LaidTrack {
  readonly id: string;
  readonly tunnel: boolean;
  /** Noyée dans la chaussée: ni traverses ni ballast, rails à fleur du pavé. */
  readonly embedded: boolean;
  readonly points: readonly Pt[];
}

interface Vec {
  x: number;
  y: number;
}

/** Une ligne brisée parcourue en mètres; normale propre `(-dy, dx)` (côté +1 des rails). */
export class TrackPath {
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly at: Float64Array;
  readonly length: number;

  constructor(points: readonly Pt[]) {
    const n = points.length;
    this.xs = new Float64Array(n);
    this.ys = new Float64Array(n);
    this.at = new Float64Array(n);
    points.forEach(([x, y], i) => {
      this.xs[i] = x;
      this.ys[i] = y;
      if (i > 0)
        this.at[i] =
          (this.at[i - 1] ?? 0) + Math.hypot(x - (this.xs[i - 1] ?? 0), y - (this.ys[i - 1] ?? 0));
    });
    this.length = this.at[n - 1] ?? 0;
  }

  /** La voie passe-t-elle à moins de `reach` m de ce point ? */
  within(at: { readonly x: number; readonly y: number }, reach: number): boolean {
    for (let i = 0; i + 1 < this.xs.length; i++) {
      const ax = this.xs[i] ?? 0;
      const ay = this.ys[i] ?? 0;
      const dx = (this.xs[i + 1] ?? ax) - ax;
      const dy = (this.ys[i + 1] ?? ay) - ay;
      const t = ((at.x - ax) * dx + (at.y - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy);
      const k = Math.min(1, Math.max(0, t));
      if (Math.hypot(ax + dx * k - at.x, ay + dy * k - at.y) < reach) return true;
    }
    return false;
  }

  /** Segment qui porte `s` (le dernier pour `s` au bout). */
  segmentAt(s: number): number {
    let lo = 0;
    let hi = this.xs.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((this.at[mid] ?? 0) <= s) lo = mid;
      else hi = mid - 1;
    }
    return Math.max(0, lo);
  }

  point(s: number, out: Vec): Vec {
    const i = this.segmentAt(s);
    const a = this.at[i] ?? 0;
    const span = (this.at[i + 1] ?? a) - a;
    const t = span > 0 ? (s - a) / span : 0;
    const x0 = this.xs[i] ?? 0;
    const y0 = this.ys[i] ?? 0;
    out.x = x0 + ((this.xs[i + 1] ?? x0) - x0) * t;
    out.y = y0 + ((this.ys[i + 1] ?? y0) - y0) * t;
    return out;
  }

  dir(s: number, out: Vec): Vec {
    const i = this.segmentAt(s);
    const dx = (this.xs[i + 1] ?? 0) - (this.xs[i] ?? 0);
    const dy = (this.ys[i + 1] ?? 0) - (this.ys[i] ?? 0);
    const l = Math.hypot(dx, dy) || 1;
    out.x = dx / l;
    out.y = dy / l;
    return out;
  }

  /** Point d'une file de rails: à `offset` m du milieu, du côté de la normale propre. */
  offsetPoint(s: number, offset: number, out: Vec): Vec {
    this.dir(s, scratch);
    const ux = scratch.x;
    const uy = scratch.y;
    this.point(s, out);
    out.x -= uy * offset;
    out.y += ux * offset;
    return out;
  }

  /** Abscisse du point le plus proche et écart signé (côté de la normale propre). */
  project(x: number, y: number): { s: number; lat: number } {
    let best = Number.POSITIVE_INFINITY;
    let bestS = 0;
    let bestLat = 0;
    for (let i = 0; i + 1 < this.xs.length; i++) {
      const ax = this.xs[i] ?? 0;
      const ay = this.ys[i] ?? 0;
      const dx = (this.xs[i + 1] ?? ax) - ax;
      const dy = (this.ys[i + 1] ?? ay) - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      const px = ax + dx * t;
      const py = ay + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < best) {
        best = d;
        const len = Math.sqrt(len2);
        bestS = (this.at[i] ?? 0) + t * len;
        bestLat = ((x - ax) * -dy + (y - ay) * dx) / len;
      }
    }
    return { s: bestS, lat: bestLat };
  }
}

const scratch: Vec = { x: 0, y: 0 };

/**
 * Arrondit chaque coude intérieur d'une ligne brisée par un arc de rayon `radius` (plus petit si
 * deux coudes voisins se partagent un segment trop court), posé par cordes de `chord` m au plus.
 */
export function fillet(pts: readonly Pt[], radius: number, chord: number): Pt[] {
  const n = pts.length;
  if (n < 3) return [...pts];
  const lens: number[] = [];
  const units: Vec[] = [];
  for (let i = 0; i + 1 < n; i++) {
    const a = pts[i] ?? [0, 0];
    const b = pts[i + 1] ?? a;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(l);
    units.push(l > 0 ? { x: (b[0] - a[0]) / l, y: (b[1] - a[1]) / l } : { x: 1, y: 0 });
  }
  const theta = new Array<number>(n).fill(0);
  const want = new Array<number>(n).fill(0);
  for (let i = 1; i + 1 < n; i++) {
    const a = units[i - 1] ?? { x: 1, y: 0 };
    const b = units[i] ?? a;
    const t = Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y)));
    theta[i] = t;
    want[i] = t > 1e-4 ? radius * Math.tan(t / 2) : 0;
  }
  const out: Pt[] = [pts[0] ?? [0, 0]];
  for (let i = 1; i + 1 < n; i++) {
    const V = pts[i] ?? [0, 0];
    const d = want[i] ?? 0;
    if (d === 0) {
      out.push(V);
      continue;
    }
    // Un segment trop court pour ses deux arcs est partagé au prorata de ce qu'ils demandent.
    const before = ((lens[i - 1] ?? 0) * d) / (d + (want[i - 1] ?? 0));
    const after = ((lens[i] ?? 0) * d) / (d + (want[i + 1] ?? 0));
    const T = Math.min(d, before, after);
    const t = theta[i] ?? 0;
    const R = T / Math.tan(t / 2);
    const a = units[i - 1] ?? { x: 1, y: 0 };
    const b = units[i] ?? a;
    const cross = a.x * b.y - a.y * b.x;
    const px = cross > 0 ? -a.y : a.y;
    const py = cross > 0 ? a.x : -a.x;
    const ax = V[0] - a.x * T;
    const ay = V[1] - a.y * T;
    const steps = Math.max(1, Math.ceil((R * t) / chord));
    for (let k = 0; k <= steps; k++) {
      const phi = (t * k) / steps;
      const along = R * Math.sin(phi);
      const side = R * (1 - Math.cos(phi));
      out.push([ax + a.x * along + px * side, ay + a.y * along + py * side]);
    }
  }
  out.push(pts[n - 1] ?? [0, 0]);
  return out.filter((p, i) => {
    const q = out[i - 1];
    return q === undefined || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6;
  });
}

/** Une voie qui part d'une autre: indices dans `laidTracks`, et le bout posé sur la voie mère. */
interface Junction {
  readonly parent: number;
  readonly branch: number;
  readonly atEnd: boolean;
}

/** Traverses longues d'une voie mère: de `s0` à `s1`, élargies du côté `side` de `offset(s)` m. */
interface LongSleepers {
  readonly s0: number;
  readonly s1: number;
  readonly side: number;
  offset(s: number): number;
}

/** Ce que les branchements changent à la pose ordinaire des rails et des traverses. */
export interface TrackWork {
  /** Rails ordinaires à ne pas poser, par `voie:côté` (côté propre: -1 ou 1), en abscisses. */
  readonly gaps: ReadonlyMap<string, readonly (readonly [number, number])[]>;
  /** Traverses ordinaires à ne pas poser, par voie. */
  readonly skip: ReadonlyMap<number, readonly (readonly [number, number])[]>;
  readonly long: ReadonlyMap<number, readonly LongSleepers[]>;
  /** Lames, contre-aiguilles, pattes de lièvre, contre-rails: boîtes dans le repère du lieu. */
  readonly pieces: readonly BoxItem[];
}

/** Les voies posées d'un lieu et leurs branchements. */
export interface TrackLayout {
  readonly tracks: readonly LaidTrack[];
  readonly paths: readonly TrackPath[];
  readonly junctions: readonly Junction[];
  readonly work: TrackWork;
}

const layouts = new WeakMap<object, { settings: TileSettings; layout: TrackLayout }>();

/** Les voies posées (tunnels compris) et leurs branchements, calculés une fois par carte. */
export function trackLayout(
  map: Pick<MapDef, 'rails'>,
  settings: TileSettings = TILE_SETTINGS,
): TrackLayout {
  const rails = map.rails ?? [];
  const known = layouts.get(rails);
  if (known?.settings === settings) return known.layout;
  const layout = buildLayout(rails, settings);
  layouts.set(rails, { settings, layout });
  return layout;
}

/** Les voies telles que le rendu les pose (même forme que `rails` de la carte). */
export function laidTracks(
  map: Pick<MapDef, 'rails'>,
  settings: TileSettings = TILE_SETTINGS,
): readonly LaidTrack[] {
  return trackLayout(map, settings).tracks;
}

function buildLayout(rails: NonNullable<MapDef['rails']>, settings: TileSettings): TrackLayout {
  const turnout = settings.rail.turnout;
  const raw = rails.map((r) => new TrackPath(r.points));
  const tracks: LaidTrack[] = [];
  const junctions: Junction[] = [];
  rails.forEach((rail, b) => {
    let points: Pt[] = rail.points.map(([x, y]) => [x, y] as const);
    const tunnel = rail.tunnel === true;
    if (!tunnel)
      for (const atEnd of [false, true]) {
        const ordered = atEnd ? [...points].reverse() : points;
        const end = ordered[0];
        const next = ordered[1];
        if (end === undefined || next === undefined) continue;
        const parent = rails.findIndex((other, p) => {
          const path = raw[p];
          if (p === b || other.tunnel === true || path === undefined) return false;
          const { s, lat } = path.project(end[0], end[1]);
          return Math.abs(lat) < turnout.join && s > 0.5 && s < path.length - 0.5;
        });
        const path = raw[parent];
        if (parent < 0 || path === undefined) continue;
        const { s } = path.project(end[0], end[1]);
        const d = path.dir(s, { x: 0, y: 0 });
        const sign = d.x * (next[0] - end[0]) + d.y * (next[1] - end[1]) < 0 ? -1 : 1;
        // Coude virtuel au point de jonction: la voie arrive le long de la voie mère.
        const far: Pt = [end[0] - d.x * sign * 100, end[1] - d.y * sign * 100];
        const smooth = fillet([far, ...ordered], turnout.radius, turnout.chord).slice(1);
        points = atEnd ? smooth.reverse() : smooth;
        junctions.push({ parent, branch: b, atEnd });
      }
    tracks.push({ id: rail.id, tunnel, embedded: rail.embedded === true, points });
  });
  const paths = tracks.map((t) => new TrackPath(t.points));
  const work = turnoutWork(paths, junctions, settings);
  return { tracks, paths, junctions, work };
}

/** Un tronçon de file de rails, en boîte posée sur les traverses. */
function railBox(a: Vec, b: Vec, width: number, settings: TileSettings, extra = 0.02): BoxItem {
  const rail = settings.rail;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  return {
    x: (a.x + b.x) / 2,
    z: (a.y + b.y) / 2,
    base: rail.sleeper.h,
    w: length + extra,
    h: rail.railHeight,
    d: width,
    yaw: Math.atan2(-dy, dx),
    color: rail.railColor,
  };
}

/** Premier `s` de [a, b] où `f` devient positif (pas de 0,1 m puis dichotomie); `b` sinon. */
function firstPositive(f: (s: number) => number, a: number, b: number): number {
  let lo = a;
  for (let s = a; s <= b; s += 0.1) {
    if (f(s) >= 0) {
      let hi = s;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2;
        if (f(mid) >= 0) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    lo = s;
  }
  return b;
}

function turnoutWork(
  paths: readonly TrackPath[],
  junctions: readonly Junction[],
  settings: TileSettings,
): TrackWork {
  const rail = settings.rail;
  const t = rail.turnout;
  const hg = rail.halfGauge;
  const rw = rail.railWidth;
  const gap = rw + t.flangeway;
  const gaps = new Map<string, [number, number][]>();
  const skip = new Map<number, [number, number][]>();
  const long = new Map<number, LongSleepers[]>();
  const pieces: BoxItem[] = [];
  const addGap = (track: number, side: number, a: number, b: number): void => {
    const key = `${String(track)}:${String(side)}`;
    const list = gaps.get(key) ?? [];
    list.push([Math.min(a, b), Math.max(a, b)]);
    gaps.set(key, list);
  };

  for (const j of junctions) {
    const P = paths[j.parent];
    const own = paths[j.branch];
    if (P === undefined || own === undefined) continue;
    // La voie déviée parcourue depuis la pointe des lames.
    const B = j.atEnd ? new TrackPath(reversedPoints(own)) : own;
    const toBranchS = (s: number): number => (j.atEnd ? own.length - s : s);
    const toe = B.point(0, { x: 0, y: 0 });
    const sP0 = P.project(toe.x, toe.y).s;
    const dP0 = P.dir(sP0, { x: 0, y: 0 });
    const dB0 = B.dir(0, { x: 0, y: 0 });
    const eps = dP0.x * dB0.x + dP0.y * dB0.y < 0 ? -1 : 1;
    const probe = B.point(Math.min(5, B.length), { x: 0, y: 0 });
    const sigmaP = P.project(probe.x, probe.y).lat < 0 ? -1 : 1;
    // Repère de la voie mère: u le long d'elle depuis la pointe, lat vers la voie déviée.
    const frame = (x: number, y: number): { u: number; lat: number } => {
      const pr = P.project(x, y);
      return { u: (pr.s - sP0) * eps, lat: pr.lat * sigmaP };
    };
    const at = (u: number, lat: number): Vec =>
      P.offsetPoint(sP0 + eps * u, lat * sigmaP, { x: 0, y: 0 });
    // Côté propre de la voie déviée tourné vers le dehors (sa file qui ne croise rien).
    const nB = B.offsetPoint(0.5, 1, { x: 0, y: 0 });
    const c0 = B.point(0.5, { x: 0, y: 0 });
    const sigmaB = frame(nB.x, nB.y).lat > frame(c0.x, c0.y).lat ? 1 : -1;
    const inner = -sigmaB;
    const innerAt = (s: number): Vec => B.offsetPoint(s, hg * inner, { x: 0, y: 0 });

    // Cœur: la file intérieure de la voie déviée croise la file de la voie mère de son côté.
    const sX = firstPositive(
      (s) => {
        const p = innerAt(s);
        return frame(p.x, p.y).lat - hg;
      },
      0,
      B.length,
    );
    const X = innerAt(sX);
    const uX = frame(X.x, X.y).u;
    const vB = B.dir(sX, { x: 0, y: 0 });
    const dP = P.dir(sP0 + eps * uX, { x: 0, y: 0 });
    dP.x *= eps;
    dP.y *= eps;
    const sinA = Math.max(0.02, Math.abs(dP.x * vB.y - dP.y * vB.x));
    const reach = gap / sinA;
    // Fin des traverses communes: la voie déviée a la place des siennes.
    const sEnd = firstPositive(
      (s) => {
        const p = B.point(s, { x: 0, y: 0 });
        return frame(p.x, p.y).lat - (rail.sleeper.w + 0.05);
      },
      0,
      B.length,
    );
    const endPoint = B.point(sEnd, { x: 0, y: 0 });
    // Les traverses de la voie déviée sont de biais: leur bout extérieur revient vers la pointe.
    // La dernière traverse longue s'arrête avant lui, d'une largeur de traverse.
    const dEnd = B.dir(sEnd, { x: 0, y: 0 });
    const sinEnd = Math.abs(dP0.x * dEnd.y - dP0.y * dEnd.x);
    const uEnd = frame(endPoint.x, endPoint.y).u - (rail.sleeper.w / 2) * sinEnd - rail.sleeper.d;

    // Écart de la voie déviée selon u, pour les traverses longues.
    const us: number[] = [];
    const lats: number[] = [];
    for (let s = 0; s <= sEnd + 1e-9; s += 0.25) {
      const p = B.point(Math.min(s, sEnd), { x: 0, y: 0 });
      const f = frame(p.x, p.y);
      us.push(f.u);
      lats.push(Math.max(0, f.lat));
    }
    const offsetAtU = (u: number): number => {
      if (u <= (us[0] ?? 0)) return lats[0] ?? 0;
      for (let i = 1; i < us.length; i++) {
        const u1 = us[i] ?? 0;
        if (u <= u1) {
          const u0 = us[i - 1] ?? 0;
          const k = u1 > u0 ? (u - u0) / (u1 - u0) : 0;
          return (lats[i - 1] ?? 0) + ((lats[i] ?? 0) - (lats[i - 1] ?? 0)) * k;
        }
      }
      return lats[lats.length - 1] ?? 0;
    };
    const list = long.get(j.parent) ?? [];
    list.push({
      s0: Math.min(sP0, sP0 + eps * uEnd),
      s1: Math.max(sP0, sP0 + eps * uEnd),
      side: sigmaP,
      offset: (s) => offsetAtU((s - sP0) * eps),
    });
    long.set(j.parent, list);
    const skipped = skip.get(j.branch) ?? [];
    skipped.push([
      Math.min(toBranchS(0), toBranchS(sEnd)),
      Math.max(toBranchS(0), toBranchS(sEnd)),
    ]);
    skip.set(j.branch, skipped);

    // Rails ordinaires retirés: la file de la voie mère côté déviation jusqu'au cœur, la file
    // intérieure de la voie déviée jusqu'au cœur (les deux branches du V repartent de X).
    addGap(j.parent, sigmaP, sP0, sP0 + eps * uX);
    addGap(j.branch, j.atEnd ? -inner : inner, toBranchS(0), toBranchS(sX));

    const taper = (d: number): number => {
      const k = Math.min(1, Math.max(0, d / (t.blade * 0.7)));
      return t.bladeTip + (rw - t.bladeTip) * k * k * (3 - 2 * k);
    };
    const step = 0.25;
    const bladeEnd = Math.min(t.blade, Math.max(0, uX - reach));
    // Lame droite: contre la file extérieure de la voie déviée, qui s'en écarte.
    for (let u = 0; u < bladeEnd - 1e-9; u += step) {
      const u1 = Math.min(bladeEnd, u + step);
      const w = taper((u + u1) / 2);
      const lat = (uu: number): number => {
        const stock = B.offsetPoint(Math.max(0, uu), hg * sigmaB, { x: 0, y: 0 });
        return Math.min(hg, frame(stock.x, stock.y).lat - (rw + w) / 2 - 0.004);
      };
      pieces.push(railBox(at(u, lat(u)), at(u1, lat(u1)), w, settings));
    }
    const uK = uX - reach;
    if (uK > bladeEnd) pieces.push(railBox(at(bladeEnd, hg), at(uK, hg), rw, settings));
    const K = at(uK, hg);
    pieces.push(
      railBox(
        K,
        { x: K.x + vB.x * (reach + t.wing), y: K.y + vB.y * (reach + t.wing) },
        rw,
        settings,
      ),
    );
    // Lame courbe: contre la file de la voie mère qui ne quitte pas sa ligne.
    const sBlade = Math.min(t.blade, Math.max(0, sX - reach));
    for (let s = 0; s < sBlade - 1e-9; s += step) {
      const s1 = Math.min(sBlade, s + step);
      const w = taper((s + s1) / 2);
      const pointAt = (ss: number): Vec => {
        const p = innerAt(ss);
        const f = frame(p.x, p.y);
        return at(f.u, Math.max(f.lat, -hg + (rw + w) / 2 + 0.004));
      };
      pieces.push(railBox(pointAt(s), pointAt(s1), w, settings));
    }
    const sK = sX - reach;
    for (let s = sBlade; s < sK - 1e-9;) {
      const s1 = Math.min(sK, s + t.chord);
      pieces.push(railBox(innerAt(s), innerAt(s1), rw, settings));
      s = s1;
    }
    const K2 = innerAt(sK);
    pieces.push(
      railBox(
        K2,
        { x: K2.x + dP.x * (reach + t.wing), y: K2.y + dP.y * (reach + t.wing) },
        rw,
        settings,
      ),
    );
    // Contre-rails en face du cœur, à une ornière de la file extérieure, côté voie.
    pieces.push(
      railBox(at(uX - t.check / 2, -hg + gap), at(uX + t.check / 2, -hg + gap), rw, settings),
    );
    for (let s = sX - t.check / 2; s < sX + t.check / 2 - 1e-9;) {
      const s1 = Math.min(sX + t.check / 2, s + t.chord);
      pieces.push(
        railBox(
          B.offsetPoint(Math.max(0, s), (hg - gap) * sigmaB, { x: 0, y: 0 }),
          B.offsetPoint(s1, (hg - gap) * sigmaB, { x: 0, y: 0 }),
          rw,
          settings,
        ),
      );
      s = s1;
    }
  }
  return { gaps, skip, long, pieces };
}

function reversedPoints(path: TrackPath): Pt[] {
  const out: Pt[] = [];
  for (let i = path.xs.length - 1; i >= 0; i--) out.push([path.xs[i] ?? 0, path.ys[i] ?? 0]);
  return out;
}

/** Retire de [a, b] les intervalles `cut`: les morceaux qui restent, dans l'ordre. */
export function subtract(
  a: number,
  b: number,
  cut: readonly (readonly [number, number])[] | undefined,
): [number, number][] {
  let parts: [number, number][] = [[a, b]];
  for (const [c0, c1] of cut ?? []) {
    const next: [number, number][] = [];
    for (const [p0, p1] of parts) {
      if (c1 <= p0 || c0 >= p1) {
        next.push([p0, p1]);
        continue;
      }
      if (c0 > p0) next.push([p0, c0]);
      if (c1 < p1) next.push([c1, p1]);
    }
    parts = next;
  }
  return parts.filter(([p0, p1]) => p1 - p0 > 0.01);
}
