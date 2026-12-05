/**
 * Sols de ville (rendu encré des grands lieux, `RELIEF_SETTINGS.city`): bord net du trottoir,
 * bordure de pierre et caniveau le long de la chaussée, passages piétons, teinte lente de la
 * chaussée, marches au pied des quais hauts. Affaire d'affichage: la simulation marche toujours
 * sur les cases; le bord dessiné s'en écarte d'une demi-case au plus.
 *
 * Bord du trottoir: sur chaque carré de quatre cases (sommets aux milieux des cases), la ligne
 * qui passe par le milieu des côtés où le trottoir change (courbe de niveau à 0,5 d'un champ
 * qui vaut 1 sur le trottoir): une marche de grille en biais devient une droite à 45 degrés,
 * un bord droit reste au bord des cases. Logique pure et déterministe, sans Three.js.
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import type { GroundLook } from './reglages-tuiles';
import type { ReliefProfile, ReliefSettings } from './reglages-relief';
import type { Slab } from './relief';

/** Ce que le sol de ville lit du relief. */
export interface CityGroundSource {
  readonly width: number;
  readonly height: number;
  lookAt(cx: number, cy: number): GroundLook | null;
  nameAt(cx: number, cy: number): string | null;
  profileAt(cx: number, cy: number): ReliefProfile | null;
}

type CitySettings = ReliefSettings['city'];
type StepSettings = ReliefSettings['platformSteps'];

/** Un morceau du bord du trottoir: de `a` à `b`, `n` tourné vers le trottoir. */
export interface EdgeSegment {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly nx: number;
  readonly nz: number;
  /** Bordure en saillie et caniveau (chaussée), ou ligne de pierre à fleur (sol piéton). */
  readonly kind: 'kerb' | 'band';
  /** Niveau du sol de part et d'autre (m). */
  readonly level: number;
}

/** Un passage piéton: axe de marche de `a` à `b` sur la chaussée. */
interface Crossing {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

/** Une volée de marches au pied d'un quai haut: rectangles posés, du plus haut au plus bas. */
interface Flight {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  /** Direction de la descente (du quai vers le bas), sur un axe. */
  readonly dx: number;
  readonly dz: number;
  /** Bord du quai (x ou z selon l'axe), niveau du bas et du haut. */
  readonly face: number;
  readonly low: number;
  readonly high: number;
  readonly count: number;
}

/** Bruit de valeurs lisse (de -1 à 1) sur une grille de `span` m, tiré de la place. */
function smoothNoise(x: number, z: number, span: number): number {
  const gx = x / span;
  const gz = z / span;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const h = (a: number, b: number): number => {
    const s = Math.sin(a * 127.1 + b * 311.7 + 17.0) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const top = h(ix, iz) + (h(ix + 1, iz) - h(ix, iz)) * sx;
  const bottom = h(ix, iz + 1) + (h(ix + 1, iz + 1) - h(ix, iz + 1)) * sx;
  return top + (bottom - top) * sz;
}

export class CityGround {
  private readonly crossings: Crossing[] = [];
  private readonly flights: Flight[] = [];
  /** Volées par case (index `y * width + x`), pour la hauteur sous les pieds. */
  private readonly flightCells = new Map<number, number[]>();

  constructor(
    private readonly source: CityGroundSource,
    map: Pick<MapDef, 'graph'>,
    readonly settings: CitySettings,
    readonly steps: StepSettings,
  ) {
    this.findCrossings(map);
    this.findFlights(map);
  }

  /** Le lieu a-t-il un sol de ville ? (une case d'une nature de `settings.natures`) */
  static present(source: CityGroundSource, natures: readonly string[]): boolean {
    for (let y = 0; y < source.height; y++)
      for (let x = 0; x < source.width; x++)
        if (natures.includes(source.nameAt(x, y) ?? '')) return true;
    return false;
  }

  private walk(cx: number, cy: number): boolean {
    return this.settings.natures.includes(this.source.nameAt(cx, cy) ?? '');
  }

  private paved(cx: number, cy: number): boolean {
    return this.source.profileAt(cx, cy)?.paving !== undefined;
  }

  /**
   * Le point (x, z) est-il du côté trottoir du bord lissé ? Dans le carré de quatre cases qui le
   * contient: un coin seul de son espèce garde le triangle |u| + |v| < 0,5 autour de lui; deux
   * coins voisins, la moitié du carré.
   */
  onWalk(x: number, z: number): boolean {
    const i = Math.floor(x - 0.5);
    const j = Math.floor(z - 0.5);
    const u = x - 0.5 - i;
    const v = z - 0.5 - j;
    const c = [this.walk(i, j), this.walk(i + 1, j), this.walk(i, j + 1), this.walk(i + 1, j + 1)];
    const ones = c.filter(Boolean).length;
    if (ones === 0) return false;
    if (ones === 4) return true;
    const near = (k: number): boolean =>
      Math.abs(u - (k % 2)) + Math.abs(v - Math.floor(k / 2)) < 0.5;
    if (ones === 1) return c.some((on, k) => on && near(k));
    if (ones === 3) return !c.some((on, k) => !on && near(k));
    // Deux coins: voisins, la moitié du carré; en diagonale, deux triangles (rien ne se touche
    // par un coin).
    if (c[0] === c[1]) return v < 0.5 ? c[0] === true : c[2] === true;
    if (c[0] === c[2]) return u < 0.5 ? c[0] === true : c[1] === true;
    return c.some((on, k) => on && near(k));
  }

  /**
   * Nature montrée par un pavé dont le milieu est en (x, z): celle du côté du bord lissé où il
   * tombe. Hors d'un carré qui touche le trottoir, celle de sa case (rien ne change).
   */
  lookAt(x: number, z: number): GroundLook | null {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    const own = this.source.lookAt(cx, cz);
    const i = Math.floor(x - 0.5);
    const j = Math.floor(z - 0.5);
    const corners: [number, number][] = [
      [i, j],
      [i + 1, j],
      [i, j + 1],
      [i + 1, j + 1],
    ];
    if (!corners.some(([a, b]) => this.walk(a, b))) return own;
    const walk = this.onWalk(x, z);
    if (walk === this.walk(cx, cz)) return own;
    // L'autre côté: la case la plus proche de cette espèce parmi les quatre, pavée.
    let best: GroundLook | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const [a, b] of corners) {
      if (this.walk(a, b) !== walk || !this.paved(a, b)) continue;
      const d = Math.hypot(a + 0.5 - x, b + 0.5 - z);
      if (d < bestD) {
        bestD = d;
        best = this.source.lookAt(a, b);
      }
    }
    return best ?? own;
  }

  /** Morceaux du bord du trottoir dont le milieu tombe dans `rect` (une tuile). */
  segments(rect: { x0: number; y0: number; x1: number; y1: number }): EdgeSegment[] {
    const out: EdgeSegment[] = [];
    const against = this.settings.kerb.against;
    for (let j = rect.y0 - 1; j < rect.y1; j++)
      for (let i = rect.x0 - 1; i < rect.x1; i++) {
        const cells: [number, number][] = [
          [i, j],
          [i + 1, j],
          [i, j + 1],
          [i + 1, j + 1],
        ];
        const on = cells.map(([a, b]) => this.walk(a, b));
        const ones = on.filter(Boolean).length;
        if (ones === 0 || ones === 4) continue;
        // Le bord ne se dessine qu'entre deux sols pavés au même niveau.
        if (!cells.every(([a, b]) => this.paved(a, b))) continue;
        const level = this.source.profileAt(i, j)?.level ?? 0;
        if (cells.some(([a, b]) => (this.source.profileAt(a, b)?.level ?? 0) !== level)) continue;
        const kerb = cells.some(
          ([a, b], k) => on[k] === false && against.includes(this.source.nameAt(a, b) ?? ''),
        );
        // Milieux des côtés du carré (repère du monde) où le trottoir change.
        const mids: [number, number][] = [];
        const ox = i + 0.5;
        const oz = j + 0.5;
        if (on[0] !== on[1]) mids.push([ox + 0.5, oz]);
        if (on[2] !== on[3]) mids.push([ox + 0.5, oz + 1]);
        if (on[0] !== on[2]) mids.push([ox, oz + 0.5]);
        if (on[1] !== on[3]) mids.push([ox + 1, oz + 0.5]);
        const pairs: [[number, number], [number, number]][] = [];
        if (mids.length === 2) {
          const [p, q] = mids;
          if (p !== undefined && q !== undefined) pairs.push([p, q]);
        } else if (mids.length === 4) {
          // En diagonale: on coupe les deux coins du trottoir.
          for (let k = 0; k < 4; k++) {
            if (on[k] !== true) continue;
            const cx = ox + (k % 2);
            const cz = oz + Math.floor(k / 2);
            const sx = k % 2 === 0 ? 0.5 : -0.5;
            const sz = k < 2 ? 0.5 : -0.5;
            pairs.push([
              [cx + sx, cz],
              [cx, cz + sz],
            ]);
          }
        }
        for (const [p, q] of pairs) {
          const mx = (p[0] + q[0]) / 2;
          const mz = (p[1] + q[1]) / 2;
          if (mx < rect.x0 || mx >= rect.x1 || mz < rect.y0 || mz >= rect.y1) continue;
          const lx = q[0] - p[0];
          const lz = q[1] - p[1];
          const length = Math.hypot(lx, lz) || 1;
          let nx = -lz / length;
          let nz = lx / length;
          if (!this.onWalk(mx + nx * 0.05, mz + nz * 0.05)) {
            nx = -nx;
            nz = -nz;
          }
          out.push({
            ax: p[0],
            az: p[1],
            bx: q[0],
            bz: q[1],
            nx,
            nz,
            kind: kerb ? 'kerb' : 'band',
            level,
          });
        }
      }
    return out;
  }

  /**
   * Pierres d'une tuile: bordures, caniveaux, lignes de pierre, bandes des passages piétons
   * (pierres en plan quelconque: leur `outline`), et la teinte de chacune.
   */
  stones(
    rect: { x0: number; y0: number; x1: number; y1: number },
    bury: number,
  ): { slab: Slab; color: string }[] {
    const s = this.settings;
    const out: { slab: Slab; color: string }[] = [];
    const lay = (
      seg: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number },
      from: number,
      to: number,
      top: number,
      bottom: number,
      color: string,
    ): void => {
      // Coins dans l'ordre d'une dalle: le dessus tourne dans le même sens que (x0, z0),
      // (x0, z1), (x1, z1), (x1, z0).
      let pts: [number, number][] = [
        [seg.ax + seg.nx * from, seg.az + seg.nz * from],
        [seg.ax + seg.nx * to, seg.az + seg.nz * to],
        [seg.bx + seg.nx * to, seg.bz + seg.nz * to],
        [seg.bx + seg.nx * from, seg.bz + seg.nz * from],
      ];
      const [p0, p1, p2] = pts;
      if (p0 === undefined || p1 === undefined || p2 === undefined) return;
      const cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
      if (cross > 0) pts = [pts[0], pts[3], pts[2], pts[1]] as [number, number][];
      const xs = pts.map((p) => p[0]);
      const zs = pts.map((p) => p[1]);
      out.push({
        slab: {
          x0: Math.min(...xs),
          z0: Math.min(...zs),
          x1: Math.max(...xs),
          z1: Math.max(...zs),
          tops: [top, top, top, top],
          outline: pts.flat() as unknown as NonNullable<Slab['outline']>,
          bottom,
          tone: 1,
        },
        color,
      });
    };
    for (const seg of this.segments(rect)) {
      const base = seg.level - bury;
      if (seg.kind === 'kerb') {
        lay(seg, 0, s.kerb.width, seg.level + s.kerb.height, base, s.kerb.color);
        lay(seg, -s.gutter.width, 0, seg.level + s.gutter.lift, base, s.gutter.color);
      } else lay(seg, 0, s.band.width, seg.level + s.band.lift, base, s.band.color);
    }
    // Passages piétons: bandes claires en travers de la marche, comptées depuis le bout `a`.
    const c = s.crossing;
    for (const crossing of this.crossings) {
      const lx = crossing.bx - crossing.ax;
      const lz = crossing.bz - crossing.az;
      const length = Math.hypot(lx, lz);
      if (length <= 0) continue;
      const tx = lx / length;
      const tz = lz / length;
      // Les bandes commencent après le caniveau, de part et d'autre.
      const margin = s.gutter.width + 0.1;
      for (let k = 0; ; k++) {
        const s0 = margin + 2 * k * c.pitch;
        const s1 = s0 + c.pitch;
        if (s1 > length - margin) break;
        const mx = crossing.ax + (tx * (s0 + s1)) / 2;
        const mz = crossing.az + (tz * (s0 + s1)) / 2;
        if (mx < rect.x0 || mx >= rect.x1 || mz < rect.y0 || mz >= rect.y1) continue;
        const level = this.source.profileAt(Math.floor(mx), Math.floor(mz))?.level ?? 0;
        // Une bande: de s0 à s1 le long de la marche, `width` en travers (le long de la rue).
        const seg = {
          ax: crossing.ax + tx * s0 - tz * (c.width / 2),
          az: crossing.az + tz * s0 + tx * (c.width / 2),
          bx: crossing.ax + tx * s0 + tz * (c.width / 2),
          bz: crossing.az + tz * s0 - tx * (c.width / 2),
          nx: tx,
          nz: tz,
        };
        lay(seg, 0, c.pitch, level + c.lift, level - bury, c.color);
      }
    }
    // Marches des quais hauts.
    for (const f of this.flights) {
      const mx = (f.x0 + f.x1) / 2;
      const mz = (f.z0 + f.z1) / 2;
      if (mx < rect.x0 || mx >= rect.x1 || mz < rect.y0 || mz >= rect.y1) continue;
      for (let k = 1; k < f.count; k++) {
        const top = f.low + ((f.high - f.low) * k) / f.count;
        // La marche k s'avance de (count - k) girons depuis le quai.
        const reach = (f.count - k) * this.steps.tread;
        const near = f.face;
        const far = f.face + reach * (f.dx + f.dz);
        const a = Math.min(near, far);
        const b = Math.max(near, far);
        const alongX = f.dx === 0;
        out.push({
          slab: {
            x0: alongX ? f.x0 : a,
            z0: alongX ? a : f.z0,
            x1: alongX ? f.x1 : b,
            z1: alongX ? b : f.z1,
            tops: [top, top, top, top],
            bottom: f.low - bury,
            tone: 1 - k * 0.02,
          },
          color: this.steps.color,
        });
      }
    }
    return out;
  }

  /**
   * Le pavé est-il tout entier sous une bordure ou un caniveau ? (on ne le pose pas; un pavé
   * qui n'y est qu'à moitié reste dessous, sans trou au bord de la bande)
   */
  buried(slab: Slab, segments: readonly EdgeSegment[]): boolean {
    const cx = (slab.x0 + slab.x1) / 2;
    const cz = (slab.z0 + slab.z1) / 2;
    const hw = (slab.x1 - slab.x0) / 2;
    const hd = (slab.z1 - slab.z0) / 2;
    for (const seg of segments) {
      if (seg.kind !== 'kerb') continue;
      const lx = seg.bx - seg.ax;
      const lz = seg.bz - seg.az;
      const length = Math.hypot(lx, lz) || 1;
      const t = ((cx - seg.ax) * lx + (cz - seg.az) * lz) / length;
      if (t < 0 || t > length) continue;
      const d = (cx - seg.ax) * seg.nx + (cz - seg.az) * seg.nz;
      const r = Math.abs(seg.nx) * hw + Math.abs(seg.nz) * hd;
      if (d - r >= -this.settings.gutter.width && d + r <= this.settings.kerb.width) return true;
    }
    return false;
  }

  /** Teinte lente de la chaussée au point (part multiplicatrice), 1 hors de la chaussée. */
  roadTone(x: number, z: number, nature: string | null): number {
    const r = this.settings.roadway;
    if (nature === null || !r.natures.includes(nature)) return 1;
    return (
      1 +
      r.tone * (0.7 * smoothNoise(x, z, r.span) + 0.3 * smoothNoise(x + 37, z - 11, r.span * 0.37))
    );
  }

  /** Hauteur des marches au point (m), `null` hors d'une volée. */
  stepAt(x: number, z: number): number | null {
    const list = this.flightCells.get(Math.floor(z) * this.source.width + Math.floor(x));
    if (list === undefined) return null;
    let best: number | null = null;
    for (const k of list) {
      const f = this.flights[k];
      if (f === undefined || x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
      const out = (f.dx !== 0 ? x - f.face : z - f.face) * (f.dx + f.dz);
      if (out < 0) continue;
      const step = Math.floor(out / this.steps.tread);
      const k2 = f.count - 1 - step;
      if (k2 < 1) continue;
      const top = f.low + ((f.high - f.low) * k2) / f.count;
      best = Math.max(best ?? top, top);
    }
    return best;
  }

  private levelAt(cx: number, cy: number): number {
    return this.source.profileAt(cx, cy)?.level ?? 0;
  }

  /** Bouts de chaque arête du graphe à pied. */
  private static *samples(map: Pick<MapDef, 'graph'>): Generator<[number, number, number, number]> {
    const graph = map.graph;
    if (graph === undefined) return;
    for (const edge of graph.edges) {
      const a = graph.nodes[edge.a];
      const b = graph.nodes[edge.b];
      if (a === undefined || b === undefined) continue;
      yield [a.x, a.y, b.x, b.y];
    }
  }

  private findCrossings(map: Pick<MapDef, 'graph'>): void {
    const against = this.settings.kerb.against;
    const road = (x: number, z: number): boolean =>
      against.includes(this.source.nameAt(Math.floor(x), Math.floor(z)) ?? '');
    for (const [ax, az, bx, bz] of CityGround.samples(map)) {
      const length = Math.hypot(bx - ax, bz - az);
      if (length <= 0) continue;
      const n = Math.ceil(length / 0.1);
      let start: number | null = null;
      const close = (end: number): void => {
        if (start === null) return;
        const s0 = (start / n) * length;
        const s1 = (end / n) * length;
        // Une traversée: entrée et sortie hors de la chaussée, assez longue. On traverse
        // d'équerre à la rue: depuis le milieu du trajet sur la chaussée, le long de l'axe
        // principal de l'arête, jusqu'aux bords de la chaussée.
        if (start > 0 && end < n && s1 - s0 >= this.settings.crossing.minRun) {
          const mid = (start + end) / 2 / n;
          const mx = ax + (bx - ax) * mid;
          const mz = az + (bz - az) * mid;
          const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
          let lo = 0;
          let hi = 0;
          while (lo < 40 && road(mx - (alongX ? lo + 0.1 : 0), mz - (alongX ? 0 : lo + 0.1)))
            lo += 0.1;
          while (hi < 40 && road(mx + (alongX ? hi + 0.1 : 0), mz + (alongX ? 0 : hi + 0.1)))
            hi += 0.1;
          // Une arête qui court dans la longueur de la chaussée (la voie du tram dans le
          // boulevard) n'est pas une traversée: la chaussée y est plus large le long de l'arête
          // qu'en travers. Sans ce garde, des bandes blanches couraient tout le long des rails.
          let left = 0;
          let right = 0;
          while (left < 40 && road(mx - (alongX ? 0 : left + 0.1), mz - (alongX ? left + 0.1 : 0)))
            left += 0.1;
          while (
            right < 40 &&
            road(mx + (alongX ? 0 : right + 0.1), mz + (alongX ? right + 0.1 : 0))
          )
            right += 0.1;
          if (lo + hi > left + right) {
            start = null;
            return;
          }
          this.crossings.push({
            ax: alongX ? mx - lo : mx,
            az: alongX ? mz : mz - lo,
            bx: alongX ? mx + hi : mx,
            bz: alongX ? mz : mz + hi,
          });
        }
        start = null;
      };
      for (let k = 0; k <= n; k++) {
        const on = road(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
        if (on && start === null) start = k;
        if (!on && start !== null) close(k);
      }
      if (start !== null) start = null;
    }
  }

  private findFlights(map: Pick<MapDef, 'graph'>): void {
    const st = this.steps;
    const seen = new Set<string>();
    for (const [ax, az, bx, bz] of CityGround.samples(map)) {
      const length = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(length / 0.1));
      for (let k = 0; k < n; k++) {
        const x0 = ax + ((bx - ax) * k) / n;
        const z0 = az + ((bz - az) * k) / n;
        const x1 = ax + ((bx - ax) * (k + 1)) / n;
        const z1 = az + ((bz - az) * (k + 1)) / n;
        const c0x = Math.floor(x0);
        const c0z = Math.floor(z0);
        const c1x = Math.floor(x1);
        const c1z = Math.floor(z1);
        if (c0x === c1x && c0z === c1z) continue;
        if (c0x !== c1x && c0z !== c1z) continue;
        const l0 = this.levelAt(c0x, c0z);
        const l1 = this.levelAt(c1x, c1z);
        if (Math.abs(l1 - l0) < st.minRise) continue;
        // Haut et bas, direction de la descente (du haut vers le bas).
        const [hx, hz, lx, lz] = l0 > l1 ? [c0x, c0z, c1x, c1z] : [c1x, c1z, c0x, c0z];
        const dx = lx - hx;
        const dz = lz - hz;
        const key = `${String(hx)},${String(hz)},${String(dx)},${String(dz)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const high = Math.max(l0, l1);
        const low = Math.min(l0, l1);
        const count = Math.max(2, Math.ceil((high - low) / st.riser));
        // Largeur le long de la face, bornée aux cases dont le haut et le bas se suivent.
        const along = dx === 0;
        const at = along ? (x0 + x1) / 2 : (z0 + z1) / 2;
        let from = at - st.width / 2;
        let to = at + st.width / 2;
        const fits = (p: number): boolean => {
          const hx2 = along ? Math.floor(p) : hx;
          const hz2 = along ? hz : Math.floor(p);
          return (
            Math.abs(this.levelAt(hx2, hz2) - high) < 0.01 &&
            Math.abs(this.levelAt(hx2 + dx, hz2 + dz) - low) < 0.01
          );
        };
        while (from < at - 0.5 && !fits(from + 0.01)) from += 0.5;
        while (to > at + 0.5 && !fits(to - 0.01)) to -= 0.5;
        const face = along ? (dz > 0 ? hz + 1 : hz) : dx > 0 ? hx + 1 : hx;
        const depth = (count - 1) * st.tread;
        const flight: Flight = along
          ? {
              x0: from,
              x1: to,
              z0: dz > 0 ? face : face - depth,
              z1: dz > 0 ? face + depth : face,
              dx: 0,
              dz,
              face,
              low,
              high,
              count,
            }
          : {
              x0: dx > 0 ? face : face - depth,
              x1: dx > 0 ? face + depth : face,
              z0: from,
              z1: to,
              dx,
              dz: 0,
              face,
              low,
              high,
              count,
            };
        const index = this.flights.length;
        this.flights.push(flight);
        for (let y = Math.floor(flight.z0); y <= Math.floor(flight.z1); y++)
          for (let x = Math.floor(flight.x0); x <= Math.floor(flight.x1); x++) {
            const i = y * this.source.width + x;
            const list = this.flightCells.get(i) ?? [];
            list.push(index);
            this.flightCells.set(i, list);
          }
      }
    }
  }
}
