/**
 * Empreinte d'un grand lieu construit: chaque maillage (nom, sommets, normales, triangles, pose,
 * ombre portée), réduit à un nombre. Deux constructions de même empreinte dessinent la même chose.
 */
import { createHash, type Hash } from 'node:crypto';
import { InstancedMesh, Mesh, type Object3D } from 'three';
import type { Content } from '../../src/donnees/charger';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { buildPlace } from './tuiles-aubrune';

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

/** Combien de maillages porte `root`. */
export function meshCount(root: Object3D): number {
  let meshes = 0;
  root.traverse((object) => {
    if (object instanceof Mesh) meshes += 1;
  });
  return meshes;
}

/** Un lieu monté comme par le moteur, toutes ses tuiles construites. */
export async function buildEverything(content: Content, id: string): Promise<TiledPlace> {
  const { place } = await buildPlace(content, id);
  const { width, height } = place.map;
  for (let i = 0; i < 4; i++)
    place.update(0.016, width / 2, height / 2, Math.hypot(width, height), 0, [], {
      x: 0,
      y: 1,
      z: 0,
    });
  if (place.stats().pending > 0) throw new Error('tuiles encore en construction');
  return place;
}

/**
 * La forme du sol seule: la hauteur rendue tous les demi-mètres et les triangles de chaque morceau.
 * Ni couleurs, ni décors, ni bâtiments: un lot d'habillage ne la change pas.
 */
export function groundFingerprint(place: TiledPlace): {
  meshes: number;
  highest: number;
  heights: string;
  triangles: string;
} {
  const heights = createHash('sha256');
  const triangles = createHash('sha256');
  const { width, height } = place.map;
  let highest = 0;
  for (let y = 0.25; y < height; y += 0.5)
    for (let x = 0.25; x < width; x += 0.5) {
      const h = place.heightAt(x, y);
      highest = Math.max(highest, Math.abs(h));
      add(heights, [h]);
    }
  let meshes = 0;
  place.root.updateMatrixWorld(true);
  place.root.traverse((object) => {
    if (!(object instanceof Mesh) || object.name !== 'sol') return;
    meshes += 1;
    const geometry = (object as Mesh).geometry;
    add(triangles, object.matrixWorld.elements);
    add(triangles, geometry.getAttribute('position').array);
    add(triangles, geometry.index?.array);
  });
  return { meshes, highest, heights: heights.digest('hex'), triangles: triangles.digest('hex') };
}
