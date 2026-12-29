/**
 * Files construites par le moteur (rendu encré des grands lieux): la grille de fer forgé et le
 * mur de pierre de ville, faits de boîtes d'après les mesures de `reglages-files.ts` (`built`),
 * sans modèle livré. Chaque case de la file porte deux demi-longueurs, du milieu de la case vers
 * chaque voisine de la même file (un angle, un bout, une file droite se raccordent seuls); les
 * barreaux et les piliers sont comptés sur la place (x ou z), jamais sur la case: aucun doublon
 * au raccord de deux cases ou de deux tuiles, et l'hôte et l'invité voient la même grille.
 */
import { BufferGeometry } from 'three';
import { drain, joinSteps } from './etapes';
import { LAYER, type LayerName } from '../encre/couches';
import type { RunCell, RunLayout } from './files';
import { GeometryBuilder } from './geometrie';
import type { BuiltGrille, BuiltRun, BuiltWall } from './reglages-files';
import type { Relief } from './relief';
import type { BoxItem } from './terrain-rendu';

/** Pied enfoncé sous le sol (m): rien ne flotte sur un sol en relief. */
const BURY = 0.08;

type Side = 'n' | 's' | 'e' | 'w';
const STEP: Readonly<Record<Side, readonly [number, number]>> = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
};

/** Côtés de la case qui continuent la même file. */
export function runLinks(layout: RunLayout, cell: RunCell): Side[] {
  const out: Side[] = [];
  for (const side of ['n', 's', 'e', 'w'] as const) {
    const [dx, dz] = STEP[side];
    const other = layout.cells.get((cell.y + dz) * layout.width + cell.x + dx);
    if (other?.sort === cell.sort && cell.x + dx >= 0 && cell.x + dx < layout.width) out.push(side);
  }
  return out;
}

/**
 * Un pilier se pose-t-il au milieu de cette case ? Aux bouts et aux angles de la file, et tous
 * les `every` m le long d'une file droite (compté sur la place).
 */
export function hasPillar(links: readonly Side[], x: number, y: number, every: number): boolean {
  const ew = links.includes('e') || links.includes('w');
  const ns = links.includes('n') || links.includes('s');
  if (links.length !== 2 || (ew && ns)) return true;
  const along = ew ? x : y;
  return along % Math.max(1, Math.round(every)) === 0;
}

/** Demi-longueurs de la case: du milieu vers chaque voisine (ou d'un bord à l'autre, seule). */
function halves(cell: RunCell, links: readonly Side[]): [number, number, number, number][] {
  const cx = cell.x + 0.5;
  const cz = cell.y + 0.5;
  if (links.length === 0) return [[cell.x, cz, cell.x + 1, cz]];
  return links.map((side) => {
    const [dx, dz] = STEP[side];
    return [cx, cz, cx + dx * 0.5, cz + dz * 0.5];
  });
}

/** Cases (m) qu'un pilier compté sur la place laisse avant celui d'un bout ou d'un angle. */
const PILLAR_GAP = 3;

/** Le pilier de cette case se pose-t-il ? Un pilier compté cède la place à celui d'un bout tout proche. */
export function standsPillar(layout: RunLayout, cell: RunCell, every: number): boolean {
  const links = runLinks(layout, cell);
  if (!hasPillar(links, cell.x, cell.y, every)) return false;
  if (hasPillar(links, 1, 1, Infinity)) return true;
  return links.every((side) => {
    const [dx, dz] = STEP[side];
    for (let k = 1; k < PILLAR_GAP; k++) {
      const next = layout.cells.get((cell.y + dz * k) * layout.width + cell.x + dx * k);
      if (next !== undefined && hasPillar(runLinks(layout, next), 1, 1, Infinity)) return false;
    }
    return true;
  });
}

function grilleCell(
  b: GeometryBuilder,
  g: BuiltGrille,
  cell: RunCell,
  links: readonly Side[],
  ground: number,
  piece: boolean,
): void {
  const half = piece ? g.pillar.side / 2 : 0;
  const add = (item: Omit<BoxItem, 'yaw'> & { yaw?: number }): void => {
    b.box({ yaw: 0, ...item });
  };
  for (const [ax, az, bx, bz] of halves(cell, links)) {
    const alongX = az === bz;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const length = Math.abs(alongX ? bx - ax : bz - az);
    const box = (
      base: number,
      h: number,
      across: number,
      color: string,
      layer: LayerName,
    ): void => {
      add({
        x: mx,
        z: mz,
        base: ground + base,
        h,
        w: alongX ? length : across,
        d: alongX ? across : length,
        color,
        layer,
      });
    };
    // Mur bahut, puis les deux lisses.
    box(-BURY, g.sill.height + BURY, g.sill.width, g.sill.color, 'face');
    const barTop = g.height - g.spear.height;
    box(g.sill.height + g.rail.low, g.rail.size, g.rail.size, g.iron, 'plain');
    box(barTop - g.rail.high, g.rail.size, g.rail.size, g.iron, 'plain');
    // Barreaux à lance, au pas compté sur la place; aucun dans le pilier.
    const from = Math.min(alongX ? ax : az, alongX ? bx : bz);
    const to = Math.max(alongX ? ax : az, alongX ? bx : bz);
    const centre = alongX ? cell.x + 0.5 : cell.y + 0.5;
    for (let k = Math.ceil(from / g.bar.pitch); k * g.bar.pitch < to; k++) {
      const at = k * g.bar.pitch;
      if (Math.abs(at - centre) < half + g.bar.size) continue;
      const x = alongX ? at : mx;
      const z = alongX ? mz : at;
      add({
        x,
        z,
        base: ground + g.sill.height,
        h: barTop - g.sill.height,
        w: g.bar.size,
        d: g.bar.size,
        color: g.iron,
        layer: 'plain',
      });
      add({
        x,
        z,
        base: ground + barTop,
        h: g.spear.height,
        w: g.spear.width * 0.7,
        d: g.spear.width * 0.7,
        yaw: Math.PI / 4,
        color: g.iron,
        layer: 'plain',
      });
    }
  }
  if (piece) {
    const p = g.pillar;
    const top = g.height + p.above;
    add({
      x: cell.x + 0.5,
      z: cell.y + 0.5,
      base: ground - BURY,
      h: top - p.cap.height + BURY,
      w: p.side,
      d: p.side,
      color: p.color,
      layer: 'face',
    });
    add({
      x: cell.x + 0.5,
      z: cell.y + 0.5,
      base: ground + top - p.cap.height,
      h: p.cap.height,
      w: p.side + p.cap.over * 2,
      d: p.side + p.cap.over * 2,
      color: p.cap.color,
      layer: 'face',
    });
  }
}

function wallCell(
  b: GeometryBuilder,
  m: BuiltWall,
  cell: RunCell,
  links: readonly Side[],
  ground: number,
  pier: boolean,
): void {
  const t = m.thickness;
  for (const [ax, az, bx, bz] of halves(cell, links)) {
    const alongX = az === bz;
    // Le mur passe le milieu de la case d'une demi-épaisseur: les angles se ferment.
    const reach = (alongX ? bx - ax : bz - az) >= 0 ? t / 2 : -t / 2;
    const x0 = alongX ? ax - reach : ax;
    const z0 = alongX ? az : az - reach;
    const length = Math.abs(alongX ? bx - x0 : bz - z0);
    const mx = alongX ? (x0 + bx) / 2 : ax;
    const mz = alongX ? az : (z0 + bz) / 2;
    const body = m.height - m.coping.height;
    b.box({
      x: mx,
      z: mz,
      base: ground - BURY,
      h: body + BURY,
      w: alongX ? length : t,
      d: alongX ? t : length,
      yaw: 0,
      color: m.color,
      layer: 'wall',
    });
    b.box({
      x: mx,
      z: mz,
      base: ground + body,
      h: m.coping.height,
      w: alongX ? length : t + m.coping.over * 2,
      d: alongX ? t + m.coping.over * 2 : length,
      yaw: 0,
      color: m.coping.color,
      layer: 'face',
    });
  }
  if (pier) {
    const side = t + m.pier.proud * 2;
    b.box({
      x: cell.x + 0.5,
      z: cell.y + 0.5,
      base: ground - BURY,
      h: m.height - m.coping.height + BURY + 0.02,
      w: side,
      d: side,
      yaw: 0,
      color: m.pier.color,
      layer: 'face',
    });
  }
}

/** Cases construites entre deux pauses. */
const CELLS_PER_STEP = 8;

/**
 * Géométrie des cases d'une file construite dans une tuile, posée à l'origine du lieu. Chaque
 * case est une partie à elle, puis prend le numéro de pièce de sa file (`RunCell.piece`): aucun
 * trait au raccord de deux cases ni de deux tuiles. `null` si rien n'est à dessiner.
 */
export function builtRunGeometry(
  cells: readonly RunCell[],
  layout: RunLayout,
  built: BuiltRun,
  relief: Relief | null,
): BufferGeometry | null {
  return drain(builtRunSteps(cells, layout, built, relief));
}

/** La même géométrie, par étapes (`etapes.ts`). */
export function* builtRunSteps(
  cells: readonly RunCell[],
  layout: RunLayout,
  built: BuiltRun,
  relief: Relief | null,
): Generator<void, BufferGeometry | null> {
  const parts: BufferGeometry[] = [];
  for (const cell of cells) {
    const b = new GeometryBuilder();
    b.setInk(LAYER.plain);
    b.begin('file');
    const links = runLinks(layout, cell);
    const ground = relief === null ? 0 : relief.heightAt(cell.x + 0.5, cell.y + 0.5);
    if (built.kind === 'grille')
      grilleCell(b, built, cell, links, ground, standsPillar(layout, cell, built.pillar.every));
    else wallCell(b, built, cell, links, ground, standsPillar(layout, cell, built.pier.every));
    b.end();
    const geometry = b.build();
    if (geometry === null) continue;
    const ink = geometry.getAttribute('aInk');
    for (let i = 0; i < ink.count; i++) {
      const size = Math.floor(ink.getY(i) / 64);
      ink.setY(i, size * 64 + cell.piece);
    }
    parts.push(geometry);
    if (parts.length % CELLS_PER_STEP === 0) yield;
  }
  if (parts.length === 0) return null;
  const merged = new BufferGeometry();
  yield* joinSteps(parts, merged);
  return merged;
}
