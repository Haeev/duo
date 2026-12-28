/**
 * Traversée des portes: d'un endroit du lieu à un autre qui n'est pas dans la même pièce (le
 * dehors, un intérieur, un étage), la suite de portes à franchir. Même règle du seuil que pour
 * les joueurs (`donnees/seuils.ts`): on vient devant une porte, on arrive devant l'autre porte de
 * la paire, à `arriveOffset` de son seuil. Pur, lu dans la carte seule: les habitants s'en
 * servent pour leurs trajets (`habitants/chemins.ts`), les scènes pour sortir un habitant de chez
 * lui, le carnet pour montrer la porte à prendre.
 */
import type { PlaceContent } from '../../donnees/charger';
import { closedDoorSet } from './chemins';
import { interiorAt, sillsOf } from './portes';
import { PLACES } from './reglages';
import { closedLocks, type PlaceLook } from './verrous';

/** Une porte franchie: où l'on se présente devant elle, où l'on arrive de l'autre côté. */
export interface DoorHop {
  /** Porte prise, et celle par laquelle on arrive. */
  readonly door: string;
  readonly to: string;
  /** Devant la porte prise, du côté d'où l'on vient (m). */
  readonly fromX: number;
  readonly fromY: number;
  /** Devant la porte d'arrivée, dans la pièce où l'on entre (m). */
  readonly toX: number;
  readonly toY: number;
}

interface DoorSide {
  readonly id: string;
  readonly to: string;
  /** Pièce où se tient cette porte: identifiant d'intérieur, `''` pour le dehors. */
  readonly area: string;
  readonly x: number;
  readonly y: number;
}

const OUTSIDE = '';
const sides = new WeakMap<PlaceContent, readonly DoorSide[]>();

/** Pièce d'un point: identifiant d'intérieur, `''` dehors. */
export function areaAt(place: PlaceContent, x: number, y: number): string {
  return interiorAt(place, x, y) ?? OUTSIDE;
}

/** Chaque porte avec le point où l'on se tient devant elle, par identifiant (ordre stable). */
function sidesOf(place: PlaceContent): readonly DoorSide[] {
  let list = sides.get(place);
  if (list !== undefined) return list;
  const doors = place.map.doors ?? {};
  const sills = sillsOf(place);
  const built: DoorSide[] = [];
  for (const id of Object.keys(doors).sort()) {
    const door = doors[id];
    const sill = sills[id];
    if (door === undefined || sill === undefined) continue;
    const offset = sill.kind === 'floor' ? PLACES.floorArriveOffset : PLACES.arriveOffset;
    const x = sill.x + sill.nx * offset;
    const y = sill.y + sill.ny * offset;
    built.push({ id, to: door.to, area: areaAt(place, x, y), x, y });
  }
  list = built;
  sides.set(place, list);
  return list;
}

/** Un point et le nœud du graphe des chemins d'où l'on y va (`null` dans une pièce). */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly node: string | null;
}

/** Le graphe des chemins du dehors, et les distances déjà cherchées dessus. */
interface Ground {
  readonly nodes: readonly (readonly [string, { readonly x: number; readonly y: number }])[];
  readonly links: ReadonlyMap<
    string,
    readonly { readonly to: string; readonly length: number; readonly lock: string | null }[]
  >;
  readonly locks: readonly string[];
  /** Par état des verrous, puis par nœud de départ: une recherche une seule fois. */
  readonly tables: Map<string, Map<string, ReadonlyMap<string, number>>>;
  readonly spots: Map<string, Spot>;
}

/** États de verrous gardés: celui qui les connaît (le coup d'œil) et celui qui les ignore. */
const LOCK_STATES = 3;
/** On ne coupe par une galerie que si elle réduit le chemin à cette part du trajet au dehors. */
const SHORTCUT = 0.5;
const grounds = new WeakMap<PlaceContent, Ground>();

function groundOf(place: PlaceContent): Ground {
  let ground = grounds.get(place);
  if (ground !== undefined) return ground;
  const graph = place.map.graph;
  const nodes = Object.entries(graph?.nodes ?? {}).filter(
    ([, n]) => areaAt(place, n.x, n.y) === OUTSIDE,
  );
  const at = new Map(nodes);
  const links = new Map<string, { to: string; length: number; lock: string | null }[]>();
  const locks = new Set<string>();
  for (const e of graph?.edges ?? []) {
    const [a, b] = [at.get(e.a), at.get(e.b)];
    if (a === undefined || b === undefined) continue;
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (e.lock !== null) locks.add(e.lock);
    for (const [from, to] of [
      [e.a, e.b],
      [e.b, e.a],
    ] as const)
      links.set(from, [...(links.get(from) ?? []), { to, length, lock: e.lock }]);
  }
  ground = { nodes, links, locks: [...locks].sort(), tables: new Map(), spots: new Map() };
  grounds.set(place, ground);
  return ground;
}

function spotAt(place: PlaceContent, x: number, y: number): Spot {
  if (areaAt(place, x, y) !== OUTSIDE) return { x, y, node: null };
  let node: string | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const [id, n] of groundOf(place).nodes) {
    const d = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d < best) [node, best] = [id, d];
  }
  return { x, y, node };
}

/** Le point devant une porte: il ne bouge pas, on ne le cherche qu'une fois. */
function doorSpot(place: PlaceContent, id: string, x: number, y: number): Spot {
  const { spots } = groundOf(place);
  let spot = spots.get(id);
  if (spot === undefined) {
    spot = spotAt(place, x, y);
    spots.set(id, spot);
  }
  return spot;
}

/** Distances à pied de ce nœud à tous les autres, verrous `shut` fermés. */
function distancesFrom(
  ground: Ground,
  start: string,
  shut: ReadonlySet<string>,
): ReadonlyMap<string, number> {
  const state = ground.locks.filter((id) => shut.has(id)).join(' ');
  let tables = ground.tables.get(state);
  if (tables === undefined) {
    if (ground.tables.size >= LOCK_STATES) ground.tables.clear();
    tables = new Map();
    ground.tables.set(state, tables);
  }
  const known = tables.get(start);
  if (known !== undefined) return known;
  const cost = new Map([[start, 0]]);
  const done = new Set<string>();
  for (;;) {
    let here: string | undefined;
    let total = Number.POSITIVE_INFINITY;
    for (const [id, c] of cost) if (!done.has(id) && c < total) [here, total] = [id, c];
    if (here === undefined) break;
    done.add(here);
    for (const { to, length, lock } of ground.links.get(here) ?? []) {
      if (lock !== null && shut.has(lock)) continue;
      if (total + length < (cost.get(to) ?? Number.POSITIVE_INFINITY)) cost.set(to, total + length);
    }
  }
  tables.set(start, cost);
  return cost;
}

/**
 * Longueur à pied entre deux points d'un même endroit: à vol d'oiseau dans une pièce, par le graphe
 * des chemins au dehors (deux bouches d'un tunnel sont proches sous la colline, loin par-dessus).
 */
function walkLength(place: PlaceContent, a: Spot, b: Spot, shut: ReadonlySet<string>): number {
  if (a.node === null || b.node === null || a.node === b.node)
    return Math.hypot(b.x - a.x, b.y - a.y);
  const stub = (s: Spot): number => {
    const n = place.map.graph?.nodes[s.node ?? ''];
    return n === undefined ? 0 : Math.hypot(n.x - s.x, n.y - s.y);
  };
  const between = distancesFrom(groundOf(place), a.node, shut).get(b.node);
  return between === undefined ? Number.POSITIVE_INFINITY : stub(a) + between + stub(b);
}

/** Portes et verrous fermés, relevés sur le monde: qui a cet ensemble sait par où l'on passe. */
export class ClosedWays extends Set<string> {}

/**
 * Portes et verrous fermés du lieu en ce moment, pour un joueur: ce que `doorChain` reçoit en
 * `shut` quand il montre un chemin (coup d'œil, carte du carnet).
 */
export function closedWays(look: PlaceLook, place: PlaceContent): ClosedWays {
  return new ClosedWays([...closedDoorSet(look, place, ''), ...closedLocks(look)]);
}

/**
 * Les portes à franchir de (fx, fy) à (tx, ty), dans l'ordre: aucune dans la même pièce, `null`
 * si rien ne relie les deux. Le moins de portes possible. `shut`: portes qu'on ne prend pas (et,
 * par `closedWays`, verrous fermés). Qui le donne sait ce qui s'ouvre: à nombre de portes égal, il
 * a le trajet le plus court de bout en bout, et au dehors une galerie qui coupe au moins de moitié.
 * Sans lui, à égalité, l'ordre des identifiants: on ne sait pas laquelle est verrouillée.
 */
export function doorChain(
  place: PlaceContent,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  shut?: ReadonlySet<string>,
): readonly DoorHop[] | null {
  const from = areaAt(place, fx, fy);
  const goal = areaAt(place, tx, ty);
  if (from === goal)
    return !(shut instanceof ClosedWays) || from !== OUTSIDE
      ? []
      : gallery(place, fx, fy, tx, ty, shut);
  const all = sidesOf(place);
  const byId = new Map(all.map((s) => [s.id, s]));
  const start = shut === undefined ? null : spotAt(place, fx, fy);
  /** Une façon d'être dans une pièce: la dernière porte prise, et la longueur faite jusque-là. */
  interface Step {
    readonly hop: DoorHop;
    readonly before: Step | null;
    readonly length: number;
    readonly spot: Spot | null;
  }
  // Parcours en largeur, une épaisseur de portes à la fois. `null`: on part de cette pièce.
  let rooms = new Map<string, readonly (Step | null)[]>([[from, [null]]]);
  const seen = new Set([from]);
  while (rooms.size > 0) {
    const next = new Map<string, Step[]>();
    for (const [area, steps] of rooms)
      for (const side of all) {
        if (side.area !== area || shut?.has(side.id) === true) continue;
        const other = byId.get(side.to);
        if (other === undefined || seen.has(other.area)) continue;
        const list = next.get(other.area) ?? [];
        next.set(other.area, list);
        const hop = hopOf(side, other);
        if (shut === undefined) {
          list.push({ hop, before: steps[0] ?? null, length: 0, spot: null });
          continue;
        }
        const door = doorSpot(place, side.id, side.x, side.y);
        let best: Step | null = null;
        for (const step of steps) {
          const here = step === null ? start : step.spot;
          const length =
            (step?.length ?? 0) + (here === null ? 0 : walkLength(place, door, here, shut));
          if (best === null || length < best.length)
            best = {
              hop,
              before: step,
              length,
              spot: doorSpot(place, other.id, other.x, other.y),
            };
        }
        if (best !== null) list.push(best);
      }
    const ends = next.get(goal);
    if (ends !== undefined) {
      const target = shut === undefined ? null : spotAt(place, tx, ty);
      let last: Step | undefined;
      let shortest = Number.POSITIVE_INFINITY;
      for (const step of ends) {
        const length =
          shut === undefined || target === null || step.spot === null
            ? 0
            : step.length + walkLength(place, step.spot, target, shut);
        if (last === undefined || length < shortest) [last, shortest] = [step, length];
      }
      const chain: DoorHop[] = [];
      for (let step: Step | null = last ?? null; step !== null; step = step.before)
        chain.push(step.hop);
      return chain.reverse();
    }
    for (const area of next.keys()) seen.add(area);
    rooms = next;
  }
  return null;
}

function hopOf(side: DoorSide, other: DoorSide): DoorHop {
  return {
    door: side.id,
    to: other.id,
    fromX: side.x,
    fromY: side.y,
    toX: other.x,
    toY: other.y,
  };
}

/** Du dehors au dehors: les deux portes d'une pièce qu'on traverse, si elle coupe assez court. */
function gallery(
  place: PlaceContent,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  shut: ReadonlySet<string>,
): readonly DoorHop[] {
  const mouths = galleriesOf(place);
  if (mouths.length === 0) return [];
  const start = spotAt(place, fx, fy);
  const target = spotAt(place, tx, ty);
  let shortest = walkLength(place, target, start, shut) * SHORTCUT;
  let best: readonly DoorHop[] = [];
  for (const room of mouths)
    for (const enter of room)
      for (const exit of room) {
        if (enter === exit || shut.has(enter.out.id) || shut.has(exit.inside.id)) continue;
        const length =
          walkLength(place, doorSpot(place, enter.out.id, enter.out.x, enter.out.y), start, shut) +
          Math.hypot(exit.inside.x - enter.inside.x, exit.inside.y - enter.inside.y) +
          walkLength(place, doorSpot(place, exit.out.id, exit.out.x, exit.out.y), target, shut);
        if (length >= shortest) continue;
        shortest = length;
        best = [hopOf(enter.out, enter.inside), hopOf(exit.inside, exit.out)];
      }
  return best;
}

interface Mouth {
  readonly out: DoorSide;
  readonly inside: DoorSide;
}
const galleries = new WeakMap<PlaceContent, readonly (readonly Mouth[])[]>();

/** Les pièces qui ont au moins deux portes sur le dehors, avec ces portes. */
function galleriesOf(place: PlaceContent): readonly (readonly Mouth[])[] {
  let list = galleries.get(place);
  if (list !== undefined) return list;
  const all = sidesOf(place);
  const byId = new Map(all.map((s) => [s.id, s]));
  const rooms = new Map<string, Mouth[]>();
  for (const out of all) {
    const inside = byId.get(out.to);
    if (out.area !== OUTSIDE || inside === undefined || inside.area === OUTSIDE) continue;
    rooms.set(inside.area, [...(rooms.get(inside.area) ?? []), { out, inside }]);
  }
  list = [...rooms.values()].filter((mouths) => mouths.length > 1);
  galleries.set(place, list);
  return list;
}
