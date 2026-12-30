/**
 * Relief en étages (ADR 0028), côté image: le sol d'une tuile, construit à plat par le relief fin,
 * se lève sur l'altitude de base; marches, garde-corps et murs de soutènement font un maillage de
 * plus par tuile qui en a. Un lieu sans étage n'appelle rien d'ici.
 */
import type { BufferGeometry, Color } from 'three';
import {
  AltitudeField,
  stairMeasures,
  treadsOf,
  WALL_BATTER,
} from '../../donnees/schemas/altitude-champ';
import type { StairDef } from '../../donnees/schemas/etages';
import { FocusRise } from '../hauteur-visee';
import { inkCode, KEEP_INK, LAYER } from '../encre/couches';
import type { GeometryBuilder } from './geometrie';
import type { EdgeField, EdgeSource } from './lisieres';
import type { SmoothRoads, StoreyMap, Storeys } from './porte-etages';
import type { Slab } from './relief';
import { STOREY_LOOK } from './reglages-etages';
import type { BoxItem, BuildingShape, FacadeQuad } from './terrain-rendu';

type Point3 = readonly [number, number, number];

export interface CellRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * Lève une géométrie construite à plat (repère du lieu) sur l'altitude de base: chaque sommet
 * monte de l'altitude sous lui, et les normales suivent la pente. Les bosses, joints et bordures du
 * relief fin gardent leur forme.
 */
export function liftGround(
  geometry: BufferGeometry,
  field: AltitudeField,
  roads: EdgeField | null = null,
): BufferGeometry {
  clearWalls(geometry, field);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const e = STOREY_LOOK.slopeSpan;
  const ink = roads === null ? undefined : geometry.getAttribute('aInk');
  for (let i = 0; i < position.count; i++) {
    let x = position.getX(i);
    let z = position.getZ(i);
    // Un pavé reste où il est posé: il prend l'altitude du point de la grille que montre le sol.
    if (ink !== undefined && ink.getX(i) >= KEEP_INK && roads?.sample(x, z) === true) {
      x += roads.sx;
      z += roads.sy;
    }
    position.setY(i, position.getY(i) + field.groundAt(x, z));
    const gx = (field.groundAt(x + e, z) - field.groundAt(x - e, z)) / (2 * e);
    const gz = (field.groundAt(x, z + e) - field.groundAt(x, z - e)) / (2 * e);
    if (gx === 0 && gz === 0) continue;
    const ny = normal.getY(i);
    const nx = normal.getX(i) - gx * ny;
    const nz = normal.getZ(i) - gz * ny;
    const k = 1 / (Math.hypot(nx, ny, nz) || 1);
    normal.setXYZ(i, nx * k, ny * k, nz * k);
  }
  // Levés d'abord: la chaussée garde l'altitude de ses cases, elle ne monte pas sur le talus.
  if (roads !== null) slideAlong(geometry, roads);
  position.needsUpdate = true;
  normal.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Ôte du sol les cases de mur: elles y montent en pente d'un étage à l'autre, et perceraient le pied
 * du mur qui les recouvre.
 */
function clearWalls(geometry: BufferGeometry, field: AltitudeField): void {
  const { index } = geometry;
  const walls = wallCells(field);
  if (index === null || walls.size === 0) return;
  const position = geometry.getAttribute('position');
  const ink = geometry.getAttribute('aInk');
  const kept: number[] = [];
  for (let i = 0; i + 2 < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const x = Math.floor((position.getX(a) + position.getX(b) + position.getX(c)) / 3);
    const z = Math.floor((position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3);
    // Un pavé est déjà taillé au bord du mur.
    if (ink.getX(a) >= KEEP_INK || !walls.has(z * field.width + x)) kept.push(a, b, c);
  }
  if (kept.length < index.count) geometry.setIndex(kept);
}

const wallSets = new WeakMap<AltitudeField, ReadonlySet<number>>();

/** Cases de mur d'un lieu (y * largeur + x). */
function wallCells(field: AltitudeField): ReadonlySet<number> {
  const known = wallSets.get(field);
  if (known !== undefined) return known;
  const cells = new Set<number>();
  for (const wall of field.def.walls ?? [])
    for (const [x0, y, n] of wall.rows)
      for (let x = x0; x < x0 + n; x++) cells.add(y * field.width + x);
  wallSets.set(field, cells);
  return cells;
}

/**
 * Ce que lisse le champ des routes: la chaussée, et les murs qui la bordent, dont le pied se
 * redresse aussi. Une case d'herbe prise entre le mur et la route compte avec le mur: sinon le bord
 * y resterait figé. Les autres murs sont droits et ne bougent pas.
 */
export function roadSource(source: EdgeSource, field: AltitudeField): EdgeSource {
  const { natures, along, gap } = STOREY_LOOK.roads;
  const w = source.width;
  const cells = source.cells.map((code) => (natures.includes(source.names[code] ?? '') ? 1 : 0));
  const around = (i: number): number[] => [i - w, i + w, i - 1, i + 1];
  const besideRoad = (i: number): boolean => around(i).some((k) => cells[k] === 1);
  const still = new Set<number>();
  const walls = new Set<number>();
  for (const { rows } of field.def.walls ?? []) {
    const wall = rows.flatMap(([x0, y, n]) => Array.from({ length: n }, (_, k) => y * w + x0 + k));
    const follows = wall.filter(besideRoad).length >= along * wall.length;
    for (const i of wall) (follows ? walls : still).add(i);
  }
  const verge = new Set<number>();
  for (const i of walls)
    for (let dy = -gap; dy <= gap; dy++)
      for (let dx = -gap; dx <= gap; dx++) {
        const k = i + dy * w + dx;
        if (cells[k] === 0 && !still.has(k) && !source.straight(k) && besideRoad(k)) verge.add(k);
      }
  // Le coin entre cette herbe et le mur: quatre natures s'y croiseraient.
  for (const i of [...verge])
    for (const k of around(i))
      if (
        cells[k] === 0 &&
        !still.has(k) &&
        !source.straight(k) &&
        around(k).some((n) => walls.has(n))
      )
        verge.add(k);
  for (const i of [...walls, ...verge]) cells[i] = 2;
  return {
    ...source,
    names: ['', 'route', 'mur'],
    cells,
    straight: (i) => still.has(i) || (cells[i] === 0 && source.straight(i)),
  };
}

/**
 * Dallage des routes sous leur bord lissé: il déborde d'une case, à motif droit, et chaque pavé à
 * cheval est taillé au bord dessiné. Le bord glisse, pas les pavés.
 */
export function roadPaving(
  road: EdgeSource,
  field: EdgeField,
  paved: (index: number) => boolean,
): Pick<SmoothRoads, 'spread' | 'trim'> {
  const w = road.width;
  const spread = new Map<number, number>();
  road.cells.forEach((code, i) => {
    if (code !== 1) return;
    spread.set(i, i);
    for (const dy of [-w, 0, w])
      for (const dx of [-1, 0, 1]) {
        const k = i + dy + dx;
        if (road.cells[k] !== 1 && !road.straight(k)) spread.set(k, i);
      }
  });
  const inside = (x: number, z: number): boolean => {
    field.sample(x, z);
    return paved(Math.floor(z + field.sy) * w + Math.floor(x + field.sx));
  };
  const trim = (slab: Slab): Slab | null => {
    const { x0, z0, x1, z1 } = slab;
    const corners = [
      [x0, z0],
      [x0, z1],
      [x1, z1],
      [x1, z0],
    ] as const;
    const within = corners.map(([x, z]) => inside(x, z));
    if (within.every((yes) => yes)) return slab;
    const cut: [number, number][] = [];
    corners.forEach(([x, z], k) => {
      const [nx, nz] = corners[(k + 1) % 4] ?? corners[0];
      const here = within[k] === true;
      if (here) cut.push([x, z]);
      if (here === within[(k + 1) % 4]) return;
      // Où le bord coupe ce côté, à un demi-centimètre près.
      let [a, b] = [0, 1];
      for (let n = 0; n < 6; n++) {
        const t = (a + b) / 2;
        if (inside(x + (nx - x) * t, z + (nz - z) * t) === here) a = t;
        else b = t;
      }
      const t = here ? a : b;
      cut.push([x + (nx - x) * t, z + (nz - z) * t]);
    });
    return cut.length < 3 ? null : { ...slab, cut };
  };
  return { spread, trim };
}

/** Fait glisser les sommets avec le bord lissé des routes: sol, bordures et murs, sauf les pavés. */
function slideAlong(geometry: BufferGeometry, roads: EdgeField): void {
  const position = geometry.getAttribute('position');
  const ink = geometry.getAttribute('aInk');
  for (let i = 0; i < position.count; i++) {
    if (ink.getX(i) >= KEEP_INK) continue;
    const x = position.getX(i);
    const z = position.getZ(i);
    if (roads.sample(x, z)) position.setXYZ(i, x - roads.sx, position.getY(i), z - roads.sy);
  }
}

/** Normale d'une face plane, d'après trois de ses points (sens trigonométrique vu de la face). */
function faceNormal(a: Point3, b: Point3, c: Point3): Point3 {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [wx, wy, wz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx] as const;
  const k = 1 / (Math.hypot(...n) || 1);
  return [n[0] * k, n[1] * k, n[2] * k];
}

/** Polygone convexe plan, en éventail; rien s'il est vide. */
function polygon(builder: GeometryBuilder, points: readonly Point3[], tint: Color): void {
  const [a] = points;
  if (a === undefined) return;
  for (let k = 1; k + 1 < points.length; k++) {
    const b = points[k];
    const c = points[k + 1];
    if (b === undefined || c === undefined) continue;
    builder.triangle([a, b, c], faceNormal(a, b, c), tint);
  }
}

/** Repère d'un escalier: `along` depuis son pied, `aside` vers la droite de qui monte. */
function frameOf(stair: StairDef): (along: number, aside: number, y: number) => Point3 {
  const { length } = stairMeasures(stair);
  const ux = (stair.to[0] - stair.from[0]) / length;
  const uz = (stair.to[1] - stair.from[1]) / length;
  return (along, aside, y) => [
    stair.from[0] + ux * along - uz * aside,
    y,
    stair.from[1] + uz * along + ux * aside,
  ];
}

/** Barre droite de section carrée entre deux points de l'axe d'un côté (limon, main courante). */
function bar(
  builder: GeometryBuilder,
  color: Color,
  at: (along: number, aside: number, y: number) => Point3,
  [from, to]: readonly [number, number],
  [low, high]: readonly [number, number],
  aside: number,
  width: number,
  /** Hauteur de la barre, sous la ligne `low` à `high`. */
  depth: number,
): void {
  const [l, r] = [aside - width / 2, aside + width / 2];
  const top = [at(from, l, low), at(from, r, low), at(to, r, high), at(to, l, high)] as const;
  const under = [
    at(from, l, low - depth),
    at(from, r, low - depth),
    at(to, r, high - depth),
    at(to, l, high - depth),
  ] as const;
  polygon(builder, [top[0], top[1], top[2], top[3]], color);
  polygon(builder, [top[1], under[1], under[2], top[2]], color);
  polygon(builder, [top[3], under[3], under[0], top[0]], color);
  polygon(builder, [top[0], under[0], under[1], top[1]], color);
  polygon(builder, [top[2], under[2], under[3], top[3]], color);
}

/** Marches, limons et garde-corps d'un escalier: une seule pièce, une marche par morceau. */
export function stairGeometry(
  builder: GeometryBuilder,
  color: Color,
  stair: StairDef,
  field: AltitudeField,
): void {
  const s = STOREY_LOOK.stairs;
  const at = frameOf(stair);
  const half = stair.width / 2;
  const treads = treadsOf(stair);
  const ground = (along: number, aside: number): number => {
    const [x, , z] = at(along, aside, 0);
    return field.groundAt(x, z);
  };
  builder.piece(inkCode(7, 4));
  builder.setInk(LAYER.face);
  let below = stair.low;
  for (const tread of treads) {
    const y = tread.height;
    const front = tread.from - s.nosing;
    builder.part(stair.width);
    color.set(s.color);
    polygon(
      builder,
      [at(front, -half, y), at(front, half, y), at(tread.to, half, y), at(tread.to, -half, y)],
      color,
    );
    color.set(s.riserColor);
    polygon(
      builder,
      [
        at(front, half, y),
        at(front, -half, y),
        at(front, -half, below - s.skirt),
        at(front, half, below - s.skirt),
      ],
      color,
    );
    below = y;
  }
  // Limons: un muret de pierre par volée et par palier, qui descend jusqu'au sol de son côté.
  color.set(s.stringer.color);
  builder.part(4);
  const runs = flightsOf(stair);
  for (const side of [-1, 1])
    for (const run of runs) {
      const aside = side * (half - s.stringer.width / 2);
      const lift = s.stringer.height;
      const low = Math.min(
        ground(run.from, side * half),
        ground(run.to, side * half),
        run.low - s.skirt,
      );
      bar(
        builder,
        color,
        at,
        [run.from, run.to],
        [run.low + lift, run.high + lift],
        aside,
        s.stringer.width,
        run.low + lift - low + s.skirt,
      );
    }
  if (stair.rails) railGeometry(builder, color, stair, at);
  builder.part(null);
  builder.piece(0);
}

/**
 * Les volées et les paliers d'un escalier: lignes du nez des marches, d'un seul tenant (une volée
 * part de la hauteur de son palier: limon et main courante n'ont pas de cassure).
 */
function flightsOf(stair: StairDef): { from: number; to: number; low: number; high: number }[] {
  const { riser, going } = stairMeasures(stair);
  const out: { from: number; to: number; low: number; high: number }[] = [];
  let from = 0;
  let done = 0;
  for (const end of [...stair.landings, stair.steps]) {
    const steps = end - done;
    const run = going * (steps - 1);
    out.push({
      from,
      to: from + run,
      low: stair.low + riser * Math.max(1, done),
      high: stair.low + riser * end,
    });
    const flat = going + (end === stair.steps ? 0 : stair.landing);
    const level = stair.low + riser * end;
    out.push({ from: from + run, to: from + run + flat, low: level, high: level });
    from += run + flat;
    done = end;
  }
  return out;
}

function railGeometry(
  builder: GeometryBuilder,
  color: Color,
  stair: StairDef,
  at: (along: number, aside: number, y: number) => Point3,
): void {
  const r = STOREY_LOOK.rail;
  const aside = stair.width / 2 - STOREY_LOOK.stairs.stringer.width / 2;
  builder.setInk(LAYER.plain);
  color.set(r.color);
  const runs = flightsOf(stair);
  for (const side of [-1, 1])
    for (const run of runs) {
      builder.part(r.step);
      bar(
        builder,
        color,
        at,
        [run.from, run.to],
        [run.low + r.height, run.high + r.height],
        side * aside,
        r.bar,
        r.bar,
      );
      const length = run.to - run.from;
      const count = Math.max(1, Math.round(length / r.step));
      // Un poteau à chaque bout: la main courante ne finit jamais dans le vide.
      const last = run === runs.at(-1) ? count : count - 1;
      for (let k = 0; k <= last; k++) {
        const along = Math.min(
          run.to - r.post / 2,
          Math.max(run.from + r.post / 2, run.from + (length * k) / count),
        );
        const foot = run.low + ((run.high - run.low) * (along - run.from)) / length;
        builder.part(0.5);
        bar(
          builder,
          color,
          at,
          [along - r.post / 2, along + r.post / 2],
          [foot + r.height - r.bar, foot + r.height - r.bar],
          side * aside,
          r.post,
          r.height - r.bar,
        );
      }
    }
}

/** Un coin ou un point de crête du tour d'une case de mur. */
interface RingPoint {
  readonly x: number;
  readonly z: number;
  /** Hauteur sur le mur, et sur le sol du même point. */
  readonly y: number;
  readonly ground: number;
  readonly high: boolean;
}

/**
 * Une case de mur: la crête à fleur de l'étage (couronnement ou parapet), la face en fruit jusqu'au
 * sol d'en bas, et les joues là où la case voisine n'est pas du mur. La crête passe à la même place
 * sur un côté commun à deux cases: un mur en biais est d'un seul trait, sans marche.
 */
function wallCell(
  builder: GeometryBuilder,
  color: Color,
  field: AltitudeField,
  cx: number,
  cy: number,
  parapet: number,
  isWall: (x: number, y: number) => boolean,
): void {
  const w = STOREY_LOOK.wall;
  const spots = [
    [cx, cy, cx - 1, cy],
    [cx, cy + 1, cx, cy + 1],
    [cx + 1, cy + 1, cx + 1, cy],
    [cx + 1, cy, cx, cy - 1],
  ] as const;
  const heights = spots.map(([x, z]) => field.corner(x, z));
  const middle = (Math.min(...heights) + Math.max(...heights)) / 2;
  const ring: (RingPoint & { readonly outer: boolean })[] = [];
  spots.forEach(([x, z, nx, ny], k) => {
    const h = heights[k] ?? 0;
    const next = spots[(k + 1) % 4] ?? spots[0];
    const h2 = heights[(k + 1) % 4] ?? 0;
    const high = h > middle;
    // Le côté qui part de ce coin borde-t-il une case hors du mur ?
    const outer = !isWall(nx, ny);
    ring.push({ x, z, y: h, ground: h, high, outer });
    if (high === h2 > middle || Math.abs(h - h2) < w.flat) return;
    const t = high ? 1 - WALL_BATTER : WALL_BATTER;
    ring.push({
      x: x + (next[0] - x) * t,
      z: z + (next[1] - z) * t,
      y: Math.max(h, h2),
      ground: h + (h2 - h) * t,
      high: true,
      outer,
    });
  });
  const lift = Math.max(w.coping, parapet);
  const top: readonly RingPoint[] = ring.filter((p) => p.high);
  // Face: les coins bas et les points de crête, dans l'ordre du tour.
  const crest = ring.filter((p, k) => {
    const before = ring[(k + ring.length - 1) % ring.length];
    const after = ring[(k + 1) % ring.length];
    return !p.high || before?.high === false || after?.high === false;
  });
  color.set(w.color);
  builder.setInk(LAYER.wall);
  builder.part(null);
  polygon(
    builder,
    crest.map((p) => [p.x, p.y, p.z] as const),
    color,
  );
  color.set(w.copingColor);
  builder.setInk(LAYER.face);
  polygon(
    builder,
    top.map((p) => [p.x, p.y + lift, p.z] as const),
    color,
  );
  // Chant du couronnement: sur la crête, et au bord de ce qui n'est pas du mur.
  const edge = (p: RingPoint, q: RingPoint, below: number, beyond: number): void => {
    builder.setInk(LAYER.face);
    color.set(w.copingColor);
    polygon(
      builder,
      [
        [p.x, p.y + lift, p.z],
        [p.x, below, p.z],
        [q.x, beyond, q.z],
        [q.x, q.y + lift, q.z],
      ],
      color,
    );
  };
  top.forEach((p, k) => {
    const q = top[(k + 1) % top.length];
    if (q !== undefined && ring[(ring.findIndex((r) => r === p) + 1) % ring.length] !== q)
      edge(p, q, p.y, q.y);
  });
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    if (q === undefined) return;
    if (!p.outer) return;
    if (p.high && q.high) {
      edge(p, q, p.ground - w.bury, q.ground - w.bury);
      return;
    }
    // Joue: entre la face en fruit et la pente du sol voisin.
    builder.setInk(LAYER.wall);
    color.set(w.color);
    polygon(
      builder,
      [
        [p.x, p.y, p.z],
        [p.x, p.ground - w.bury, p.z],
        [q.x, q.ground - w.bury, q.z],
        [q.x, q.y, q.z],
      ],
      color,
    );
  });
}

/**
 * Escaliers et murs des cases de `rect` (une tuile), `null` s'il n'y en a pas. Le constructeur vide
 * et la teinte de travail viennent de l'appelant: importer `geometrie.ts` ou Three.js ici les
 * sortirait du lot principal.
 */
export function storeyGeometry(
  builder: GeometryBuilder,
  color: Color,
  field: AltitudeField,
  rect: CellRect,
): BufferGeometry | null {
  const inside = (x: number, y: number): boolean =>
    x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1;
  // Un escalier entier va dans la tuile de son milieu.
  for (const stair of field.def.stairs ?? [])
    if (inside((stair.from[0] + stair.to[0]) / 2, (stair.from[1] + stair.to[1]) / 2))
      stairGeometry(builder, color, stair, field);
  (field.def.walls ?? []).forEach((wall, k) => {
    const cells = new Set<number>();
    for (const [x0, y, n] of wall.rows)
      for (let x = x0; x < x0 + n; x++) cells.add(y * field.width + x);
    builder.piece(inkCode(11 + k, 4));
    for (const i of cells) {
      const x = i % field.width;
      const y = (i - x) / field.width;
      if (inside(x, y))
        wallCell(builder, color, field, x, y, wall.parapet, (nx, ny) =>
          cells.has(ny * field.width + nx),
        );
    }
  });
  builder.piece(0);
  return builder.build();
}

/** Altitude (m) du sol d'un bâtiment: celle de sa porte, ou de son milieu s'il n'en a pas. */
function seatOf(
  building: {
    readonly rect: {
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
    };
    readonly door: { readonly x: number; readonly y: number } | null;
  },
  field: AltitudeField,
): number {
  const { rect, door } = building;
  return field.groundAt(door?.x ?? rect.x + rect.w / 2, door?.y ?? rect.y + rect.h / 2);
}

/**
 * Une maison du plan posée à son étage: tout monte à l'altitude de sa porte, et un soubassement
 * descend jusqu'au plus bas du sol de son emprise (sa rue est en pente).
 */
export function raiseBuilding(
  shape: BuildingShape,
  door: { readonly x: number; readonly y: number } | null,
  field: AltitudeField,
): BuildingShape {
  const { rect } = shape;
  const x1 = rect.x + rect.w;
  const y1 = rect.y + rect.h;
  let foot = Number.POSITIVE_INFINITY;
  for (let y = Math.floor(rect.y); y <= Math.ceil(y1); y++)
    for (let x = Math.floor(rect.x); x <= Math.ceil(x1); x++)
      foot = Math.min(foot, field.corner(x, y));
  const base = seatOf({ rect, door }, field);
  if (base === 0 && foot === 0) return shape;
  const up = (box: BoxItem): BoxItem => ({ ...box, base: box.base + base });
  // Une façade peinte compte ses étages depuis l'altitude 0: `pnpm lieu` refuse un immeuble plus
  // haut; ses faces montent quand même avec la maison, plutôt que de rester au fond de la combe.
  const lift = (face: FacadeQuad): FacadeQuad => ({
    ...face,
    top: face.top + base,
    bottom: (face.bottom ?? 0) + base,
  });
  const p = STOREY_LOOK.plinth;
  const walls = shape.walls.map(up);
  if (base - foot > p.bury)
    walls.push({
      x: rect.x + rect.w / 2,
      z: rect.y + rect.h / 2,
      base: foot - p.bury,
      w: rect.w + p.out * 2,
      h: base - foot + p.bury,
      d: rect.h + p.out * 2,
      yaw: 0,
      color: p.color,
    });
  return {
    ...shape,
    walls,
    glass: shape.glass.map(up),
    roof: shape.roof === null ? null : { ...shape.roof, base: shape.roof.base + base },
    ...(shape.roofBoxes === undefined ? {} : { roofBoxes: shape.roofBoxes.map(up) }),
    ...(shape.facades === undefined ? {} : { facades: shape.facades.map(lift) }),
    ...(shape.plates === undefined ? {} : { plates: shape.plates.map(lift) }),
    wallHeight: shape.wallHeight + base,
    lamps: shape.lamps.map((lamp) => ({ ...lamp, y: lamp.y + base })),
    windows: shape.windows.map((pane) => ({ ...pane, sill: pane.sill + base })),
  };
}

/** Les étages d'une carte, pour le rendu (`porte-etages.ts` les demande une fois ce lot lu). */
export function storeysFor(map: StoreyMap): Storeys {
  if (map.altitude === undefined) throw new Error('carte sans altitude');
  const field = new AltitudeField(map.altitude, map);
  const rise = new FocusRise();
  let roads: EdgeField | null = null;
  // Ce qui est posé lit le point de la grille que montre le sol à cet endroit.
  const shown = <T>(read: (x: number, y: number) => T, x: number, y: number): T =>
    roads?.sample(x, y) === true ? read(x + roads.sx, y + roads.sy) : read(x, y);
  const standAt = (x: number, y: number): number => shown((u, v) => field.standAt(u, v), x, y);
  return {
    standAt,
    bent: (x, y) =>
      Math.abs(
        field.corner(x, y) +
          field.corner(x + 1, y + 1) -
          field.corner(x + 1, y) -
          field.corner(x, y + 1),
      ) > STOREY_LOOK.roads.bent,
    walled: (x, y) =>
      shown((u, v) => wallCells(field).has(Math.floor(v) * field.width + Math.floor(u)), x, y),
    roads: (source, paved, build) => {
      const road = roadSource(source, field);
      const edges = build(road, STOREY_LOOK.roads.edges);
      roads = edges;
      return { field: edges, ...roadPaving(road, edges, paved) };
    },
    lift: (geometry) => void liftGround(geometry, field, roads),
    parts: (builder, tint, rect) => {
      const parts = storeyGeometry(builder, tint, field, rect);
      if (parts !== null && roads !== null) slideAlong(parts, roads);
      return parts;
    },
    seat: (id) => {
      const building = map.buildings?.[id];
      return building === undefined ? 0 : seatOf(building, field);
    },
    raise: (shape) => raiseBuilding(shape, map.buildings?.[shape.id]?.door ?? null, field),
    focus: (dt, x, y) => rise.update(dt, standAt(x, y)),
  };
}
