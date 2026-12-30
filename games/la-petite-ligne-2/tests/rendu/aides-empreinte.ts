/**
 * Empreinte d'un grand lieu construit: chaque maillage (nom, sommets, normales, triangles, pose,
 * ombres, visibilité, matière, exemplaires dessinés et leur teinte), réduit à un nombre. Deux constructions de même empreinte dessinent la même chose.
 */
import { createHash, type Hash } from 'node:crypto';
import { type Color, InstancedMesh, type Material, Mesh, type Object3D } from 'three';
import type { Content } from '../../src/donnees/charger';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { buildPlace } from './tuiles-aubrune';

function add(hash: Hash, values: ArrayLike<number> | undefined): void {
  hash.update(values === undefined ? 'rien' : Float64Array.from(values));
}

/** Ce qu'une matière change au dessin; pas son identifiant, qui change à chaque construction. */
function look(material: Material): string {
  const { color, emissive } = material as { color?: Color; emissive?: Color };
  return [
    material.type,
    material.name,
    material.visible,
    material.transparent,
    material.opacity,
    material.alphaTest,
    material.side,
    material.depthTest,
    material.depthWrite,
    material.vertexColors,
    color?.getHexString() ?? 'rien',
    emissive?.getHexString() ?? 'rien',
  ].join('|');
}

/** Visible pour de bon: lui et tous ceux qui le portent, jusqu'à `root` compris. */
function shown(object: Object3D, root: Object3D): boolean {
  for (let at: Object3D | null = object; at !== null; at = at === root ? null : at.parent)
    if (!at.visible) return false;
  return true;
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
    const { name, castShadow, receiveShadow, renderOrder } = object;
    hash.update([name, castShadow, receiveShadow, renderOrder, shown(object, root)].join('|'));
    const { material } = object as Mesh;
    for (const each of [material].flat()) hash.update(look(each));
    const { start, count } = geometry.drawRange;
    add(hash, [start, count === Infinity ? -1 : count]);
    add(hash, object.matrixWorld.elements);
    for (const name of Object.keys(geometry.attributes).sort()) {
      hash.update(name);
      add(hash, geometry.getAttribute(name).array);
    }
    add(hash, geometry.index?.array);
    if (object instanceof InstancedMesh) {
      add(hash, [object.count]);
      add(hash, object.instanceMatrix.array);
      add(hash, object.instanceColor?.array);
    }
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
