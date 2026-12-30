/**
 * Les oreilles d'une bête, couchées ou dressées sans pièce de plus: elles restent dans le maillage
 * de la tête, et le geste qui la calme tourne leurs sommets, comme `circulation/allure.ts` plie les
 * jambes. Aucun appel de dessin en plus, aucun modèle nommé.
 *
 * Elles se reconnaissent à leur place: de chaque côté, le morceau d'un seul tenant qui va le plus
 * loin est l'oreille; elle tourne autour de son sommet le plus proche du crâne. Repère de la tête:
 * +z vers le mufle, y vers le haut (m).
 */
import type { BufferGeometry } from 'three';
import { connectedParts } from '../encre/conversion';

/** Oreilles couchées (rad): plus loin en arrière, elles rentreraient dans la tête. */
export const EAR_BACK = Math.PI / 4;

export interface EarRig {
  /** Sommets des oreilles, et leur côté (1 à gauche de la bête, x positif; -1 à droite). */
  readonly moving: Uint32Array;
  readonly sides: Int8Array;
  /** Racine de l'oreille de chaque sommet: x puis z. */
  readonly roots: Float32Array;
}

/** Les deux oreilles d'une tête. Une fois par modèle: rien n'est cherché pendant le geste. */
export function earRig(head: BufferGeometry): EarRig {
  const position = head.getAttribute('position');
  const { part } = connectedParts(position, head.getIndex());
  const moving: number[] = [];
  const sides: number[] = [];
  const roots: number[] = [];
  for (const side of [1, -1]) {
    let tip = 0;
    for (let i = 0; i < position.count; i++)
      if (position.getX(i) * side > position.getX(tip) * side) tip = i;
    const own: number[] = [];
    for (let i = 0; i < position.count; i++) if (part[i] === part[tip]) own.push(i);
    let root = tip;
    for (const i of own) if (position.getX(i) * side < position.getX(root) * side) root = i;
    // Un morceau qui passe de l'autre côté est le crâne: cette tête n'a pas d'oreille ici.
    if (position.getX(root) * side <= 0) continue;
    for (const i of own) {
      moving.push(i);
      sides.push(side);
      roots.push(position.getX(root), position.getZ(root));
    }
  }
  return {
    moving: Uint32Array.from(moving),
    sides: Int8Array.from(sides),
    roots: Float32Array.from(roots),
  };
}

/**
 * Écrit dans `out` et `outNormals` les oreilles tournées de `angle` (rad) autour de la verticale de
 * leur racine: 0 dressées, positif vers l'arrière. Les autres sommets ne sont jamais relus.
 */
export function writeEars(
  rest: { readonly positions: Float32Array; readonly normals: Float32Array },
  rig: EarRig,
  angle: number,
  out: Float32Array,
  outNormals: Float32Array,
): void {
  const c = Math.cos(angle);
  for (let k = 0; k < rig.moving.length; k++) {
    const at = (rig.moving[k] ?? 0) * 3;
    const s = Math.sin(angle) * (rig.sides[k] ?? 1);
    const rootX = rig.roots[k * 2] ?? 0;
    const rootZ = rig.roots[k * 2 + 1] ?? 0;
    const x = (rest.positions[at] ?? 0) - rootX;
    const z = (rest.positions[at + 2] ?? 0) - rootZ;
    out[at] = rootX + x * c + z * s;
    out[at + 2] = rootZ - x * s + z * c;
    const nx = rest.normals[at] ?? 0;
    const nz = rest.normals[at + 2] ?? 0;
    outNormals[at] = nx * c + nz * s;
    outNormals[at + 2] = -nx * s + nz * c;
  }
}
