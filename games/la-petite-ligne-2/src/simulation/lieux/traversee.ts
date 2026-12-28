/**
 * Traversée des portes: d'un endroit du lieu à un autre qui n'est pas dans la même pièce (le
 * dehors, un intérieur, un étage), la suite de portes à franchir. Même règle du seuil que pour
 * les joueurs (`donnees/seuils.ts`): on vient devant une porte, on arrive devant l'autre porte de
 * la paire, à `arriveOffset` de son seuil. Pur, lu dans la carte seule: les habitants s'en
 * servent pour leurs trajets (`habitants/chemins.ts`), les scènes pour sortir un habitant de chez
 * lui, le carnet pour montrer la porte à prendre.
 */
import type { PlaceContent } from '../../donnees/charger';
import { interiorAt, sillsOf } from './portes';
import { PLACES } from './reglages';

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
const NONE: ReadonlySet<string> = new Set();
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

/**
 * Longueur à pied entre deux points d'un même endroit: à vol d'oiseau dans une pièce, par le graphe
 * des chemins au dehors (deux bouches d'un tunnel sont proches sous la colline, loin par-dessus).
 */
function walkLength(place: PlaceContent, ax: number, ay: number, bx: number, by: number): number {
  const straight = Math.hypot(bx - ax, by - ay);
  const graph = place.map.graph;
  if (graph === undefined || areaAt(place, ax, ay) !== OUTSIDE) return straight;
  const nodes = Object.entries(graph.nodes).filter(([, n]) => areaAt(place, n.x, n.y) === OUTSIDE);
  const near = (x: number, y: number): string | undefined =>
    nodes.reduce<{ id?: string; d: number }>(
      (best, [id, n]) => {
        const d = Math.hypot(n.x - x, n.y - y);
        return d < best.d ? { id, d } : best;
      },
      { d: Number.POSITIVE_INFINITY },
    ).id;
  const from = near(ax, ay);
  const to = near(bx, by);
  if (from === undefined || to === undefined || from === to) return straight;
  const at = new Map(nodes);
  const cost = new Map([[from, 0]]);
  const done = new Set<string>();
  for (;;) {
    let here: string | undefined;
    for (const [id, c] of cost)
      if (!done.has(id) && (here === undefined || c < (cost.get(here) ?? 0))) here = id;
    if (here === undefined) return Number.POSITIVE_INFINITY;
    const total = cost.get(here) ?? 0;
    if (here === to) return total;
    done.add(here);
    const n = at.get(here);
    for (const e of graph.edges) {
      const next = e.a === here ? e.b : e.b === here ? e.a : undefined;
      const m = next === undefined ? undefined : at.get(next);
      if (next === undefined || n === undefined || m === undefined) continue;
      const c = total + Math.hypot(m.x - n.x, m.y - n.y);
      if (c < (cost.get(next) ?? Number.POSITIVE_INFINITY)) cost.set(next, c);
    }
  }
}

/**
 * Les portes à franchir de (fx, fy) à (tx, ty), dans l'ordre: aucune dans la même pièce, `null`
 * si rien ne relie les deux. Le moins de portes possible; à égalité, l'ordre des identifiants, et, pour
 * sortir d'une pièce, le trajet le plus court à pied.
 * `shut`: portes qu'on ne prend pas (fermées pour cet habitant, `lieux/chemins.ts`).
 */
export function doorChain(
  place: PlaceContent,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  shut: ReadonlySet<string> = NONE,
): readonly DoorHop[] | null {
  const from = areaAt(place, fx, fy);
  const goal = areaAt(place, tx, ty);
  if (from === goal) return [];
  const all = sidesOf(place);
  const byId = new Map(all.map((s) => [s.id, s]));
  // Parcours en largeur sur les pièces; `via`: la porte par laquelle on est entré dans chacune.
  const via = new Map<string, { readonly hop: DoorHop; readonly before: string }>();
  const queue = [from];
  for (const area of queue) {
    if (area === goal) break;
    for (const side of all) {
      if (side.area !== area || shut.has(side.id)) continue;
      const other = byId.get(side.to);
      if (other === undefined || other.area === from) continue;
      const known = via.get(other.area);
      if (known !== undefined) {
        // Une pièce à deux sorties: on garde la plus proche du but. En entrant, l'ordre des portes
        // reste: d'ici on ne sait pas laquelle est verrouillée (`shut` le dit à qui le sait).
        if (known.before !== area || area === OUTSIDE) continue;
        const entry = via.get(area)?.hop;
        const [ex, ey] = entry === undefined ? [fx, fy] : [entry.toX, entry.toY];
        const length = (x0: number, y0: number, x1: number, y1: number): number =>
          walkLength(place, ex, ey, x0, y0) +
          (other.area === goal ? walkLength(place, x1, y1, tx, ty) : 0);
        const { hop } = known;
        if (
          length(hop.fromX, hop.fromY, hop.toX, hop.toY) <= length(side.x, side.y, other.x, other.y)
        )
          continue;
      }
      via.set(other.area, {
        hop: {
          door: side.id,
          to: other.id,
          fromX: side.x,
          fromY: side.y,
          toX: other.x,
          toY: other.y,
        },
        before: area,
      });
      if (known === undefined) queue.push(other.area);
    }
  }
  const chain: DoorHop[] = [];
  for (let area = goal; area !== from;) {
    const step = via.get(area);
    if (step === undefined) return null;
    chain.push(step.hop);
    area = step.before;
  }
  return chain.reverse();
}
