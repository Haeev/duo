/**
 * Les parties d'un objet qui dépassent du sol. Un petit objet fait de morceaux séparés (des
 * tessons, des galets) se pose sur une pente: certains finissent dessous. Ce qui se dessine en
 * avant de l'objet (le liseré de visée) les laisserait voir à travers la terre.
 */
import { BufferGeometry, type Mesh, Vector3 } from 'three';

/**
 * Un morceau est enfoui quand il s'enfonce dans le sol de plus que cela (m) sans en ressortir
 * d'autant. Ce qui est posé à plat (les franges d'un tapis) ne s'enfonce pas: il compte.
 */
const DEPTH = 0.01;
/** Deux sommets plus proches (m) sont le même coin d'un morceau. */
const WELD = 1e-4;

const corner = new Vector3();

/** Le morceau de chaque sommet, par géométrie: viser à nouveau un objet ne le redécoupe pas. */
const known = new WeakMap<BufferGeometry, Uint32Array>();

/** Chaque sommet rejoint le morceau des sommets de ses triangles, et de ceux au même endroit. */
function partsOf(geometry: BufferGeometry): Uint32Array {
  const kept = known.get(geometry);
  if (kept !== undefined) return kept;
  const position = geometry.getAttribute('position');
  const corners = geometry.index;
  const count = corners?.count ?? position.count;
  const at = (i: number): number => corners?.getX(i) ?? i;
  const parent = Uint32Array.from({ length: position.count }, (_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    parent[i] = r;
    return r;
  };
  const join = (a: number, b: number): void => {
    parent[root(a)] = root(b);
  };
  const same = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map((v) => Math.round(v / WELD))
      .join(' ');
    const first = same.get(key);
    if (first === undefined) same.set(key, i);
    else join(i, first);
  }
  for (let t = 0; t + 2 < count; t += 3) {
    join(at(t), at(t + 1));
    join(at(t), at(t + 2));
  }
  const parts = parent.map((_, i) => root(i));
  known.set(geometry, parts);
  return parts;
}

/**
 * La géométrie sans ses morceaux enfouis: mêmes sommets, autre index. C'est `mesh.geometry`
 * elle-même si rien n'est enfoui, ou si tout l'est (l'objet visé garde alors son liseré).
 */
export function partsAboveGround(
  mesh: Mesh,
  groundAt: (x: number, z: number) => number,
): BufferGeometry {
  const { geometry } = mesh;
  const position = geometry.getAttribute('position');
  const corners = geometry.index;
  const count = corners?.count ?? position.count;
  const at = (i: number): number => corners?.getX(i) ?? i;
  const partOf = partsOf(geometry);

  mesh.updateWorldMatrix(true, false);
  const out = new Set<number>();
  const under = new Set<number>();
  const parts = new Set<number>();
  for (let i = 0; i < count; i++) {
    const part = partOf[at(i)] ?? 0;
    parts.add(part);
    if (out.has(part)) continue;
    corner.fromBufferAttribute(position, at(i)).applyMatrix4(mesh.matrixWorld);
    const above = corner.y - groundAt(corner.x, corner.z);
    if (above >= DEPTH) out.add(part);
    else if (above < -DEPTH) under.add(part);
  }
  const buried = (part: number): boolean => under.has(part) && !out.has(part);
  const lost = [...parts].filter(buried).length;
  if (lost === 0 || lost === parts.size) return geometry;

  const kept: number[] = [];
  for (let t = 0; t + 2 < count; t += 3)
    if (!buried(partOf[at(t)] ?? 0)) kept.push(at(t), at(t + 1), at(t + 2));
  const visible = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes))
    visible.setAttribute(name, attribute);
  visible.setIndex(kept);
  visible.boundingBox = geometry.boundingBox;
  visible.boundingSphere = geometry.boundingSphere;
  return visible;
}

/**
 * Libère une géométrie rendue par `partsAboveGround`. Ses sommets restent à l'objet: on les
 * détache d'abord, sans quoi leurs tampons s'effaceraient sous lui.
 */
export function disposeParts(parts: BufferGeometry): void {
  for (const name of Object.keys(parts.attributes)) parts.deleteAttribute(name);
  parts.dispose();
}
