/**
 * Ce que la foule lit de la carte (ADR 0026): la chaussée, les murs, les meubles solides, les
 * voies ferrées et le graphe des chemins. Les couloirs de `foule.json` ne donnent que des noms de
 * nœuds du plan; le tracé des trottoirs se calcule ici, à la fabrication (contrôle) comme au
 * chargement (passants), de la même carte: un plan qui bouge emporte ses trottoirs avec lui.
 *
 * Deux sortes de rails: la voie ferrée, posée sur son ballast (nature `voie` sous le rail), qu'on
 * ne longe ni ne traverse jamais à pied; la voie du tram noyée dans la chaussée (une autre nature
 * sous le rail), qu'on ne longe pas mais qu'on traverse sur un passage piéton (une case de chemin
 * posée sur la chaussée, là où le plan trace une traversée).
 */
import { decodeTerrain } from '../../donnees/carte';
import { drain, type Steps } from '../../donnees/etapes';
import type { MapDef } from '../../donnees/schemas/lieu';

/** Emprise au sol d'un meuble solide (m). */
export interface CrowdBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Taille et solidité d'un modèle de meuble (`commun/meubles/<id>.json`). */
export interface CrowdPropSize {
  readonly w: number;
  readonly h: number;
  readonly solid: boolean;
}

/** Les meubles solides posés sur la carte: ceux que la foule contourne (fontaine, bancs, arbres). */
export function crowdSolids(
  map: Pick<MapDef, 'objects'>,
  sizeOf: (type: string) => CrowdPropSize | undefined,
): CrowdBox[] {
  const boxes: CrowdBox[] = [];
  for (const object of map.objects) {
    const size = sizeOf(object.type);
    if (size?.solid !== true) continue;
    const turned = object.rotation % 2 === 1;
    const w = turned ? size.h : size.w;
    const h = turned ? size.w : size.h;
    boxes.push({ x: object.x - w / 2, y: object.y - h / 2, w, h });
  }
  return boxes;
}

/** Nature de terrain de la chaussée (arêtes `route` du plan). */
const ROAD_NATURE = 'route';
/** Natures du ballast: le rail qui y est posé est une voie ferrée. */
const BALLAST_NATURES: ReadonlySet<string> = new Set(['voie']);

/** Pas de la grille d'analyse (m): quatre cases par mètre, assez fin pour un tronc ou un poteau. */
export const GROUND_STEP = 0.25;
const SUB = Math.round(1 / GROUND_STEP);

/** Bits d'une case de la grille d'analyse. */
export const GROUND = { road: 1, ballast: 2, wall: 4, solid: 8 } as const;

/** Un rail, et s'il est une voie ferrée (ballast) ou une voie de tram noyée dans la chaussée. */
export interface CrowdRail {
  readonly id: string;
  readonly points: readonly (readonly [number, number])[];
  readonly railway: boolean;
}

/** La carte vue par la foule: une grille fine de bits, et les rails classés. */
export interface CrowdGround {
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;
  /** Vrai si la carte a un terrain dessiné (sans lui, pas de chaussée connue). */
  readonly terrain: boolean;
  readonly rails: readonly CrowdRail[];
}

const ROWS_PER_STEP = 16;

const CACHE = new WeakMap<MapDef, WeakMap<readonly CrowdBox[], CrowdGround>>();

function mark(cells: Uint8Array, cols: number, rows: number, r: CrowdBox, bit: number): void {
  // Toute case fine que le rectangle touche (bord exclu) prend le bit: on reste prudent.
  const x0 = Math.max(0, Math.floor(r.x * SUB + 1e-9));
  const y0 = Math.max(0, Math.floor(r.y * SUB + 1e-9));
  const x1 = Math.min(cols, Math.ceil((r.x + r.w) * SUB - 1e-9));
  const y1 = Math.min(rows, Math.ceil((r.y + r.h) * SUB - 1e-9));
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) cells[y * cols + x] = (cells[y * cols + x] ?? 0) | bit;
}

/**
 * La grille d'analyse d'une carte et de ses meubles solides (gardée pour la paire: le contrôle et
 * les passants la demandent plusieurs fois).
 */
export function crowdGround(map: MapDef, solids: readonly CrowdBox[]): CrowdGround {
  return drain(groundSteps(map, solids));
}

/** La même grille, qui cède la main toutes les `ROWS_PER_STEP` rangées (un lieu qui arrive). */
export function* groundSteps(map: MapDef, solids: readonly CrowdBox[]): Steps<CrowdGround> {
  let bySolids = CACHE.get(map);
  const known = bySolids?.get(solids);
  if (known !== undefined) return known;
  const outdoor = map.outdoor ?? { x: 0, y: 0, w: map.width, h: map.height };
  const cols = map.width * SUB;
  const rows = map.height * SUB;
  const cells = new Uint8Array(cols * rows);
  const terrain = decodeTerrain(map);
  const legend = map.terrain?.legend ?? [];
  const road = legend.indexOf(ROAD_NATURE);
  const ballast = legend.map((name) => BALLAST_NATURES.has(name));
  if (terrain !== null)
    for (let y = 0; y < map.height; y++) {
      if (y % ROWS_PER_STEP === 0) yield;
      for (let x = 0; x < map.width; x++) {
        const code = terrain[y * map.width + x] ?? 0;
        const bit = code === road ? GROUND.road : ballast[code] === true ? GROUND.ballast : 0;
        if (bit === 0) continue;
        for (let sy = 0; sy < SUB; sy++)
          for (let sx = 0; sx < SUB; sx++) cells[(y * SUB + sy) * cols + x * SUB + sx] = bit;
      }
    }
  yield;
  for (const r of map.blocked) mark(cells, cols, rows, r, GROUND.wall);
  // Hors du dehors (les intérieurs, l'annexe): mur.
  for (let y = 0; y < rows; y++) {
    if (y % ROWS_PER_STEP === 0) yield;
    for (let x = 0; x < cols; x++) {
      const mx = (x + 0.5) / SUB;
      const my = (y + 0.5) / SUB;
      if (
        mx < outdoor.x ||
        my < outdoor.y ||
        mx >= outdoor.x + outdoor.w ||
        my >= outdoor.y + outdoor.h
      )
        cells[y * cols + x] = (cells[y * cols + x] ?? 0) | GROUND.wall;
    }
  }
  for (const s of solids) mark(cells, cols, rows, s, GROUND.solid);
  const at = (x: number, y: number): number => {
    const cx = Math.floor(x * SUB);
    const cy = Math.floor(y * SUB);
    return cx < 0 || cy < 0 || cx >= cols || cy >= rows
      ? GROUND.wall
      : (cells[cy * cols + cx] ?? 0);
  };
  const rails: CrowdRail[] = [];
  for (const rail of map.rails ?? []) {
    if (rail.tunnel === true) continue;
    // Ce qu'il y a sous le rail, tous les 0,5 m: le ballast fait la voie ferrée.
    let onBallast = 0;
    let samples = 0;
    for (let i = 1; i < rail.points.length; i++) {
      const [ax, ay] = rail.points[i - 1] ?? [0, 0];
      const [bx, by] = rail.points[i] ?? [0, 0];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5));
      for (let k = 0; k <= n; k++) {
        const bits = at(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
        samples++;
        if ((bits & GROUND.ballast) !== 0) onBallast++;
      }
    }
    // Sans terrain, on ne sait rien de ce qui est sous le rail: voie ferrée, par prudence.
    const railway = terrain === null || onBallast * 2 >= samples;
    rails.push({ id: rail.id, points: rail.points, railway });
  }
  const ground: CrowdGround = { cols, rows, cells, terrain: terrain !== null, rails };
  if (bySolids === undefined) {
    bySolids = new WeakMap();
    CACHE.set(map, bySolids);
  }
  bySolids.set(solids, ground);
  return ground;
}

/** Les bits de la case fine sous (x, y); hors de la carte: mur. */
export function groundAt(ground: CrowdGround, x: number, y: number): number {
  const cx = Math.floor(x * SUB);
  const cy = Math.floor(y * SUB);
  if (cx < 0 || cy < 0 || cx >= ground.cols || cy >= ground.rows) return GROUND.wall;
  return ground.cells[cy * ground.cols + cx] ?? 0;
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const span = dx * dx + dy * dy;
  const t = span === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / span));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** Distance (m) de (x, y) au rail le plus proche de la sorte demandée (`railway`). */
export function railGap(ground: CrowdGround, x: number, y: number, railway: boolean): number {
  let best = Infinity;
  for (const rail of ground.rails) {
    if (rail.railway !== railway) continue;
    for (let i = 1; i < rail.points.length; i++) {
      const a = rail.points[i - 1];
      const b = rail.points[i];
      if (a === undefined || b === undefined) continue;
      // Déjà plus loin que le meilleur d'un seul côté: inutile de mesurer (cent mille points à placer).
      if (Math.max(Math.min(a[0], b[0]) - x, x - Math.max(a[0], b[0])) >= best) continue;
      if (Math.max(Math.min(a[1], b[1]) - y, y - Math.max(a[1], b[1])) >= best) continue;
      best = Math.min(best, segmentDistance(x, y, a[0], a[1], b[0], b[1]));
    }
  }
  return best;
}

/** Un point du graphe des chemins. */
interface GraphPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Le chemin du graphe entre deux nœuds voisins d'un couloir: les nœuds par où passer, bouts
 * compris. Arête directe s'il y en a une, sinon le plus court chemin du graphe (un nœud ajouté au
 * plan au milieu d'une rue ne casse pas le couloir). `null`: aucun chemin alors que le graphe a
 * des arêtes. Un graphe sans arêtes (carte d'essai) relie les deux nœuds en droite ligne.
 */
export function graphLeg(
  graph: MapDef['graph'],
  from: string,
  to: string,
): readonly string[] | null {
  const nodes = graph?.nodes ?? {};
  const edges = graph?.edges ?? [];
  if (edges.length === 0) return [from, to];
  const start = nodes[from];
  const goal = nodes[to];
  if (start === undefined || goal === undefined) return null;
  const links = new Map<string, string[]>();
  for (const e of edges) {
    if (e.kind === 'voie') continue;
    if ((e.a === from && e.b === to) || (e.a === to && e.b === from)) return [from, to];
    links.set(e.a, [...(links.get(e.a) ?? []), e.b]);
    links.set(e.b, [...(links.get(e.b) ?? []), e.a]);
  }
  // Dijkstra sur les longueurs; à longueur égale, l'ordre des noms départage (déterministe).
  const dist = new Map<string, number>([[from, 0]]);
  const back = new Map<string, string>();
  const done = new Set<string>();
  const length = (a: GraphPoint, b: GraphPoint): number => Math.hypot(b.x - a.x, b.y - a.y);
  for (;;) {
    let current: string | null = null;
    let best = Infinity;
    for (const [id, d] of dist)
      if (!done.has(id) && (d < best || (d === best && current !== null && id < current))) {
        best = d;
        current = id;
      }
    if (current === null) return null;
    if (current === to) break;
    done.add(current);
    const here = nodes[current];
    if (here === undefined) continue;
    for (const next of [...(links.get(current) ?? [])].sort()) {
      const there = nodes[next];
      if (there === undefined || done.has(next)) continue;
      const d = best + length(here, there);
      if (d < (dist.get(next) ?? Infinity) - 1e-9) {
        dist.set(next, d);
        back.set(next, current);
      }
    }
  }
  const path = [to];
  let at = to;
  while (at !== from) {
    const prev = back.get(at);
    if (prev === undefined) return null;
    path.push(prev);
    at = prev;
  }
  return path.reverse();
}

/** Le couloir déplié sur le graphe: ses nœuds, et pour chacun le tronçon déclaré d'où il vient. */
export interface CorridorPath {
  readonly nodes: readonly string[];
  readonly points: readonly GraphPoint[];
  /** Tronçon déclaré (entre deux nœuds de `foule.json`) de chaque tronçon déplié. */
  readonly legOf: readonly number[];
  /**
   * Sorte de l'arête du graphe sous chaque tronçon déplié (`route`, `rue`...), `null` sans arête.
   * Une arête piétonne posée sur la chaussée est une traversée: un passage piéton.
   */
  readonly kinds: readonly (string | null)[];
}

/** Déplie les nœuds déclarés d'un couloir sur le graphe; une faute par nœud absent ou tronçon coupé. */
export function corridorPath(
  graph: MapDef['graph'],
  declared: readonly string[],
): { readonly path: CorridorPath | null; readonly faults: readonly string[] } {
  const nodes = graph?.nodes ?? {};
  const faults: string[] = [];
  for (const node of declared)
    if (nodes[node] === undefined) faults.push(`nœud « ${node} » absent du graphe`);
  if (faults.length > 0) return { path: null, faults };
  const names: string[] = [declared[0] ?? ''];
  const legOf: number[] = [];
  for (let i = 1; i < declared.length; i++) {
    const a = declared[i - 1] ?? '';
    const b = declared[i] ?? '';
    const leg = graphLeg(graph, a, b);
    if (leg === null) {
      faults.push(`aucun chemin du graphe de « ${a} » à « ${b} »`);
      continue;
    }
    for (let k = 1; k < leg.length; k++) {
      names.push(leg[k] ?? '');
      legOf.push(i - 1);
    }
  }
  if (faults.length > 0) return { path: null, faults };
  const points = names.map((name) => nodes[name] ?? { x: 0, y: 0 });
  const kinds = legOf.map((_, i) => {
    const a = names[i];
    const b = names[i + 1];
    const edge = (graph?.edges ?? []).find(
      (e) => (e.a === a && e.b === b) || (e.a === b && e.b === a),
    );
    return edge?.kind ?? null;
  });
  return { path: { nodes: names, points, legOf, kinds }, faults };
}
