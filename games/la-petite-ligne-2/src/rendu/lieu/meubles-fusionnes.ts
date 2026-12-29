/**
 * Meubles fixes du dehors réunis par carré de la carte: un appel de dessin par carré au lieu d'un
 * par meuble (audit du 2026-12-28, C71). Un meuble réuni garde son objet à lui, caché: dès qu'il
 * lui faut un sort à part (visé, effacé devant le joueur, animé par une couche), son exemplaire
 * s'éteint dans le carré et son objet paraît à la même place; il y rentre ensuite.
 *
 * Restent à part: ce qui a des parties mobiles, sa propre lumière (le nuanceur la lit par objet),
 * une pose autre que debout, ou un matériau à lui.
 */
import {
  BufferAttribute,
  type BufferGeometry,
  type Material,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { TILE_SIZE } from '../../donnees/carte';
import { INK_INNER, INK_SEASONLESS } from '../encre/matiere';
import { isMesh } from '../fondu';
import type { ResourceTracker } from '../ressources';
import { FusedBuilder, type FusedPose, type FusedRange } from './fusion';
import { LIVE_GEOMETRY } from './aiguilles';
import { type Eye, trimFused } from './tri-exemplaires';

/** Attributs que recopie la fusion, et leur taille. */
const LAYOUT = { position: 3, normal: 3, color: 3, aInk: 4 } as const;
const UPRIGHT = 1e-4;

const at = new Vector3();
const turn = new Quaternion();
const size = new Vector3();

/** Ce qu'il faut d'un meuble pour le réunir: une forme et une pose. */
export interface Shape {
  readonly geometry: BufferGeometry;
  readonly pose: FusedPose;
}

/** La forme et la pose de `object` s'il peut être réuni, sinon `null`. */
export function fusableShape(object: Object3D, material: Material): Shape | null {
  const meshes: Mesh[] = [];
  object.traverse((child) => {
    if (isMesh(child)) meshes.push(child);
  });
  const mesh = meshes[0];
  if (mesh === undefined || meshes.length > 1 || mesh.material !== material) return null;
  if (!mesh.castShadow || !mesh.receiveShadow) return null;
  if (mesh.userData[INK_INNER] !== undefined || mesh.userData[INK_SEASONLESS] === true) return null;
  const { geometry } = mesh;
  if (geometry.index === null || geometry.drawRange.count !== Infinity) return null;
  if (geometry.userData[LIVE_GEOMETRY] === true) return null;
  for (const [name, items] of Object.entries(LAYOUT)) {
    const attribute = geometry.attributes[name];
    if (!(attribute instanceof BufferAttribute) || attribute.itemSize !== items) return null;
    if (attribute.normalized || !(attribute.array instanceof Float32Array)) return null;
  }
  object.updateWorldMatrix(true, true);
  mesh.matrixWorld.decompose(at, turn, size);
  const upright = Math.abs(turn.x) < UPRIGHT && Math.abs(turn.z) < UPRIGHT;
  const even = Math.abs(size.x - size.y) < UPRIGHT && Math.abs(size.x - size.z) < UPRIGHT;
  if (!upright || !even || size.x <= 0) return null;
  const yaw = 2 * Math.atan2(turn.y, turn.w);
  return { geometry, pose: { x: at.x, y: at.y, z: at.z, yaw, scale: size.x } };
}

/** Carré de la carte où tombe un meuble. */
export function squareOf(x: number, y: number): string {
  return `${String(Math.floor(x / TILE_SIZE))}:${String(Math.floor(y / TILE_SIZE))}`;
}

/** Réunit ces meubles en un maillage; rend la plage de chacun, dans le même ordre. */
export function fuseShapes(
  shapes: readonly Shape[],
  material: Material,
  eye: Eye,
  tracker: ResourceTracker,
): { readonly mesh: Mesh; readonly ranges: readonly FusedRange[] } {
  const builder = new FusedBuilder(shapes.map((shape) => shape.geometry));
  const ranges = shapes.map((shape) => builder.add(shape.geometry, shape.pose));
  const mesh = new Mesh(tracker.track(builder.build()), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  trimFused(mesh, builder.pieces, eye, { view: true, sun: true, others: true });
  return { mesh, ranges };
}
