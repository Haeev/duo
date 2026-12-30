/**
 * Empreinte d'un grand lieu construit: chaque maillage (nom, sommets, normales, triangles, pose,
 * ombre portée), réduit à un nombre. Deux constructions de même empreinte dessinent la même chose.
 */
import { createHash, type Hash } from 'node:crypto';
import { InstancedMesh, Mesh, type Object3D } from 'three';

function add(hash: Hash, values: ArrayLike<number> | undefined): void {
  hash.update(values === undefined ? 'rien' : Float64Array.from(values));
}

/** Empreinte de tout ce que porte `root`, dans l'ordre du graphe, et le compte des maillages. */
export function sceneFingerprint(root: Object3D): { meshes: number; hash: string } {
  const hash = createHash('sha256');
  let meshes = 0;
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    meshes += 1;
    const geometry = (object as Mesh).geometry;
    hash.update(`${object.name}|${String(object.castShadow)}|${String(object.renderOrder)}`);
    add(hash, object.matrixWorld.elements);
    for (const name of Object.keys(geometry.attributes).sort()) {
      hash.update(name);
      add(hash, geometry.getAttribute(name).array);
    }
    add(hash, geometry.index?.array);
    if (object instanceof InstancedMesh) add(hash, object.instanceMatrix.array);
  });
  return { meshes, hash: hash.digest('hex') };
}
