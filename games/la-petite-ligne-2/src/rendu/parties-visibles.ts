/**
 * Les parties d'un objet qui dépassent du sol. Un petit objet fait de morceaux séparés (des
 * tessons, des galets) se pose sur une pente: certains finissent dessous. Ce qui se dessine en
 * avant de l'objet (le liseré de visée) les laisserait voir à travers la terre.
 */
import { BufferGeometry, type Mesh, Vector3 } from 'three';

/** Un morceau compte s'il dépasse d'au moins autant (m). */
const SHOWN_ABOVE = 0.01;
/** Deux sommets plus proches (m) sont le même coin d'un morceau. */
const WELD = 1e-4;

const corner = new Vector3();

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

  // Chaque sommet rejoint le morceau des sommets de ses triangles, et de ceux au même endroit.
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

  mesh.updateWorldMatrix(true, false);
  const shown = new Set<number>();
  const parts = new Set<number>();
  for (let i = 0; i < count; i++) {
    const part = root(at(i));
    parts.add(part);
    if (shown.has(part)) continue;
    corner.fromBufferAttribute(position, at(i)).applyMatrix4(mesh.matrixWorld);
    if (corner.y - groundAt(corner.x, corner.z) >= SHOWN_ABOVE) shown.add(part);
  }
  if (shown.size === 0 || shown.size === parts.size) return geometry;

  const kept: number[] = [];
  for (let t = 0; t + 2 < count; t += 3)
    if (shown.has(root(at(t)))) kept.push(at(t), at(t + 1), at(t + 2));
  const out = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes))
    out.setAttribute(name, attribute);
  out.setIndex(kept);
  out.boundingBox = geometry.boundingBox;
  out.boundingSphere = geometry.boundingSphere;
  return out;
}

/**
 * Libère une géométrie rendue par `partsAboveGround`. Ses sommets restent à l'objet: on les
 * détache d'abord, sans quoi leurs tampons s'effaceraient sous lui.
 */
export function disposeParts(parts: BufferGeometry): void {
  for (const name of Object.keys(parts.attributes)) parts.deleteAttribute(name);
  parts.dispose();
}
