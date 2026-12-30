/**
 * Fusion d'exemplaires posés (arbres semés, meubles fixes) en une seule géométrie, un appel de
 * dessin pour tous. Positions et normales sont recopiées à leur place; chaque sommet porte la pose
 * de son exemplaire (`aPose`: pied, cap décalé de `FUSED_TURN`; `aPoseScale`: échelle), dont le
 * nuanceur tire ce qu'il tirerait de la matrice d'un objet à part: vent, numéro de contour, hauteur
 * au pied. Une échelle négative cache l'exemplaire sans rien reconstruire.
 */
import { Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three';
import { FUSED_TURN } from '../encre/matiere';
import { boundsSteps, drain } from './etapes';
import type { FusedPiece } from './tri-exemplaires';

const TAU = Math.PI * 2;
const point = new Vector3();

/** Où se pose un exemplaire: debout, un cap et une taille. */
export interface FusedPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

/** La plage de sommets d'un exemplaire: ce qui le cache et le remontre. */
export interface FusedRange {
  readonly flags: BufferAttribute;
  readonly start: number;
  readonly count: number;
  readonly scale: number;
}

/** Montre ou cache un exemplaire; seule sa plage est renvoyée au processeur graphique. */
export function showFused(range: FusedRange, shown: boolean): void {
  const { flags, start, count, scale } = range;
  (flags.array as Float32Array).fill(shown ? scale : -scale, start, start + count);
  flags.addUpdateRange(start, count);
  flags.needsUpdate = true;
}

export class FusedBuilder {
  /** Un exemplaire par ajout, dans l'ordre: ce que trie `trimFused`. */
  readonly pieces: FusedPiece[] = [];
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  private readonly inks: Float32Array;
  private readonly poses: Float32Array;
  private readonly flags: BufferAttribute;
  private readonly faces: Uint16Array | Uint32Array;
  private vertex = 0;
  private face = 0;

  /** Les géométries à venir (une par exemplaire): indexées, attributs en flottants 32 bits. */
  constructor(geometries: Iterable<BufferGeometry>) {
    let vertices = 0;
    let indices = 0;
    for (const geometry of geometries) {
      vertices += geometry.getAttribute('position').count;
      indices += geometry.index?.count ?? 0;
    }
    this.positions = new Float32Array(vertices * 3);
    this.normals = new Float32Array(vertices * 3);
    this.colors = new Float32Array(vertices * 3);
    this.inks = new Float32Array(vertices * 4);
    this.poses = new Float32Array(vertices * 4);
    this.faces = vertices > 65_535 ? new Uint32Array(indices) : new Uint16Array(indices);
    this.flags = new BufferAttribute(new Float32Array(vertices), 1).setUsage(DynamicDrawUsage);
  }

  get triangles(): number {
    return this.face / 3;
  }

  add(geometry: BufferGeometry, pose: FusedPose): FusedRange {
    const { positions, normals, poses, faces, vertex: v, face: f } = this;
    const p = geometry.getAttribute('position').array as Float32Array;
    const q = geometry.getAttribute('normal').array as Float32Array;
    const count = p.length / 3;
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    const k = pose.scale;
    const turn = (((pose.yaw % TAU) + TAU) % TAU) + FUSED_TURN;
    const box = new Box3();
    // Même rotation que l'instance (`setFromAxisAngle` autour de y): x' = x c + z s, z' = z c - x s.
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const o = (v + i) * 3;
      const lx = p[a] ?? 0;
      const ly = p[a + 1] ?? 0;
      const lz = p[a + 2] ?? 0;
      positions[o] = pose.x + k * (lx * c + lz * s);
      positions[o + 1] = pose.y + k * ly;
      positions[o + 2] = pose.z + k * (lz * c - lx * s);
      box.expandByPoint(point.fromArray(positions, o));
      const nx = q[a] ?? 0;
      const nz = q[a + 2] ?? 0;
      normals[o] = nx * c + nz * s;
      normals[o + 1] = q[a + 1] ?? 0;
      normals[o + 2] = nz * c - nx * s;
      const w = (v + i) * 4;
      poses[w] = pose.x;
      poses[w + 1] = pose.y;
      poses[w + 2] = pose.z;
      poses[w + 3] = turn;
    }
    this.colors.set(geometry.getAttribute('color').array, v * 3);
    this.inks.set(geometry.getAttribute('aInk').array, v * 4);
    (this.flags.array as Float32Array).fill(k, v, v + count);
    const index = geometry.index?.array ?? [];
    for (let j = 0; j < index.length; j++) faces[f + j] = (index[j] ?? 0) + v;
    box.getCenter(point);
    let round = 0;
    let ball = 0;
    for (let i = v * 3; i < (v + count) * 3; i += 3) {
      const dx = (positions[i] ?? 0) - point.x;
      const dy = (positions[i + 1] ?? 0) - point.y;
      const dz = (positions[i + 2] ?? 0) - point.z;
      const flat = dx * dx + dz * dz;
      round = Math.max(round, flat);
      ball = Math.max(ball, flat + dy * dy);
    }
    this.pieces.push({
      start: f,
      count: index.length,
      box,
      round: Math.sqrt(round),
      ball: Math.sqrt(ball),
    });
    this.vertex += count;
    this.face += index.length;
    return { flags: this.flags, start: v, count, scale: k };
  }

  build(): BufferGeometry {
    return drain(this.steps());
  }

  /** La géométrie finie, par étapes (`etapes.ts`). */
  *steps(): Generator<void, BufferGeometry> {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    geometry.setAttribute('aInk', new BufferAttribute(this.inks, 4));
    geometry.setAttribute('aPose', new BufferAttribute(this.poses, 4));
    geometry.setAttribute('aPoseScale', this.flags);
    geometry.setIndex(new BufferAttribute(this.faces, 1));
    const box = new Box3();
    for (const piece of this.pieces) box.union(piece.box);
    yield* boundsSteps(geometry, box);
    return geometry;
  }
}
