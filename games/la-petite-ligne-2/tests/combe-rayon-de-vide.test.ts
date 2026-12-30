// Densité de Combe-Veilleuse (13-densite.md, 1.2 et CA-C16): de tout point du réseau à pied, un duo
// trouve de quoi s'occuper à moins du rayon de vide. Sur la vraie carte, avec ce qui s'atteint
// vraiment à pied, et sans compter une cueillette qui n'a rien à donner selon la saison.
import { beforeAll, describe, expect, it } from 'vitest';
import { type AltitudeField, altitudeOf } from '../src/donnees/schemas/altitude-champ';
import { type Blockers, reachableCells } from '../src/simulation/noyau/grille';
import { footprintOf } from '../src/simulation/noyau/obstacles';
import { buildCombe, type Combe } from './aides-combe';

interface Spot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

const USES: ReadonlySet<string> = new Set(['sit', 'read', 'store', 'relieve', 'gather']);
/** Rayon de vide (m) par endroit: quai, Grand-Rue et placette, escalier A, puis cour, route et chemins. */
function radiusAt(x: number, y: number): number {
  if (y >= 206 && y <= 212 && x >= 50 && x <= 94) return 7;
  if (y < 166) return 8;
  return x === 42 && y <= 183 ? 7 : 10;
}

let combe: Combe;
let field: AltitudeField;
let spots: Spot[];
/** Cases où l'on arrive à pied depuis le quai. */
let walked: ReadonlySet<number>;

/** Les interactions de toute saison qu'on atteint à pied depuis le quai, meubles solides compris. */
function reachedSpots({ content, place }: Combe): Spot[] {
  const { map } = place;
  const { width, height } = map;
  const fixed = new Uint8Array(width * height);
  const props = new Uint8Array(width * height);
  for (const r of map.blocked)
    for (let y = r.y; y < r.y + r.h; y++) fixed.fill(1, y * width + r.x, y * width + r.x + r.w);
  const cellsOf = (o: (typeof map.objects)[number]): { x: number; y: number }[] => {
    const prop = content.props[o.type];
    if (prop === undefined) throw new Error(`meuble inconnu: ${o.type}`);
    const { w, h } = footprintOf(prop, o.rotation);
    const [x0, y0] = [o.x - w / 2, o.y - h / 2];
    const cells: { x: number; y: number }[] = [];
    for (let y = Math.floor(y0); y < y0 + h; y++)
      for (let x = Math.floor(x0); x < x0 + w; x++) cells.push({ x, y });
    return cells;
  };
  for (const o of map.objects)
    if (content.props[o.type]?.solid === true)
      for (const c of cellsOf(o)) props[c.y * width + c.x] = 1;
  const blockers: Blockers = { width, height, fixed, props };
  walked = reachableCells(blockers, 73, 209);
  const useful = (type: string): boolean =>
    content.props[type]?.bricks.some((b) => {
      if (b.brick !== 'harvest') return USES.has(b.brick);
      const resource = content.resources[b.resource];
      const seasons = new Set(
        resource?.loot.flatMap((l) =>
          l.seasons.length > 0 ? l.seasons : ['spring', 'summer', 'autumn', 'winter'],
        ),
      );
      return (resource?.kind === 'pick' || resource?.kind === 'dig') && seasons.size === 4;
    }) === true;
  return map.objects.filter(
    (o) =>
      useful(o.type) &&
      cellsOf(o).some(({ x, y }) =>
        [0, 1, -1, width, -width].some((d) => walked.has(y * width + x + d)),
      ),
  );
}

/** Les interactions à `metres` de marche au plus (quatre voisins: un peu plus long que la vraie marche). */
function walkedTo(p: { x: number; y: number }, metres: number): Set<string> {
  const { width } = combe.place.map;
  const start = Math.floor(p.y) * width + Math.floor(p.x);
  const steps = new Map([[start, 0]]);
  for (const [cell, n] of steps)
    if (n < metres)
      for (const d of [1, -1, width, -width])
        if (walked.has(cell + d) && !steps.has(cell + d)) steps.set(cell + d, n + 1);
  const found = spots.filter((s) =>
    [0, 1, -1, width, -width].some((d) => steps.has(Math.floor(s.y) * width + Math.floor(s.x) + d)),
  );
  return new Set(found.map((s) => s.id));
}

/** Le réseau à pied de la zone, un point par mètre. */
function network({ place }: Combe): { x: number; y: number }[] {
  const { graph } = place.map;
  if (graph === undefined) throw new Error('carte sans graphe');
  return graph.edges.flatMap(({ a, b }) => {
    const [from, to] = [graph.nodes[a], graph.nodes[b]];
    if (from === undefined || to === undefined) throw new Error(`arête ${a}-${b} sans nœud`);
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
    return Array.from({ length: n + 1 }, (_, k) => ({
      x: from.x + ((to.x - from.x) * k) / n,
      y: from.y + ((to.y - from.y) * k) / n,
    }));
  });
}

/** Les interactions à moins de `radius` m, au même étage (2 m de dénivelé au plus). */
function near(p: { x: number; y: number }, radius: number, from: readonly Spot[]): Spot[] {
  const level = field.standAt(p.x, p.y);
  return from.filter(
    (s) =>
      Math.hypot(s.x - p.x, s.y - p.y) <= radius && Math.abs(field.standAt(s.x, s.y) - level) <= 2,
  );
}

const empty = (from: readonly Spot[]): string[] =>
  network(combe)
    .filter((p) => near(p, radiusAt(p.x, p.y), from).length === 0)
    .map((p) => `(${p.x.toFixed(0)}, ${p.y.toFixed(0)})`);

beforeAll(async () => {
  combe = await buildCombe();
  const read = altitudeOf(combe.place.map);
  if (read === null) throw new Error('carte sans altitude');
  field = read;
  spots = reachedSpots(combe);
});

describe('le rayon de vide de Combe-Veilleuse', () => {
  it('de tout point du réseau, une interaction est à moins du rayon de l’endroit', () => {
    expect(network(combe).length).toBeGreaterThan(600);
    expect(empty(spots)).toEqual([]);
  });

  it('à deux rayons de marche, chacun des deux joueurs a la sienne', () => {
    const alone = network(combe).filter((p) => walkedTo(p, 2 * radiusAt(p.x, p.y)).size < 2);
    expect(alone).toEqual([]);
  });

  it('la mesure voit un vide: sans ce qui sert sur le quai, le quai est en défaut', () => {
    const bare = spots.filter((s) => !(s.y > 200 && s.y < 219 && s.x > 48 && s.x < 100));
    expect(empty(bare).length).toBeGreaterThan(10);
  });
});
