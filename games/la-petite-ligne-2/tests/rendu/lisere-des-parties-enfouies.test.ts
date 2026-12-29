// Liseré de visée (JH01): une partie de l'objet enfouie sous la pente n'a pas de liseré. Avancé
// vers l'œil pour paraître au ras du sol, il ressortait en traits orphelins, loin de ce qu'on vise.
import type { BufferGeometry } from 'three';
import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { disposeParts, partsAboveGround } from '../../src/rendu/parties-visibles';

/** Trois tessons de 10 cm, le long de x, le dessus à ces hauteurs. */
function shards(...tops: readonly number[]): Mesh {
  const parts = tops.map((top, i) => new BoxGeometry(0.1, 0.1, 0.1).translate(i, top - 0.05, 0));
  return new Mesh(mergeGeometries(parts), new MeshBasicMaterial());
}

const xs = (geometry: BufferGeometry): number[] => {
  const seen = new Set<number>();
  const position = geometry.getAttribute('position');
  const { index } = geometry;
  for (let i = 0; i < (index?.count ?? 0); i++)
    seen.add(Math.round(position.getX(index?.getX(i) ?? 0)));
  return [...seen].sort();
};

describe('les parties d’un objet au-dessus du sol', () => {
  it('laisse de côté les morceaux enfouis, garde les autres entiers', () => {
    const mesh = shards(0.05, -0.02, 0.03);
    const kept = partsAboveGround(mesh, () => 0);
    expect(xs(kept)).toEqual([0, 2]);
    expect(kept.index?.count).toBe(2 * 36);
    // Les sommets sont partagés, pas recopiés.
    expect(kept.getAttribute('position')).toBe(mesh.geometry.getAttribute('position'));
  });

  it('suit la pente, et la place de l’objet dans le lieu', () => {
    const mesh = shards(0.05, 0.05, 0.05);
    mesh.position.set(10, 1, 0);
    mesh.updateMatrixWorld(true);
    // Le sol monte de 5 cm par mètre vers l'est: le troisième morceau est dessous.
    expect(xs(partsAboveGround(mesh, (x) => 1 + (x - 10) * 0.05))).toEqual([0]);
  });

  it('tout dehors: la géométrie même; tout enfoui: elle aussi, l’objet visé garde un liseré', () => {
    const out = shards(0.05, 0.05);
    expect(partsAboveGround(out, () => 0)).toBe(out.geometry);
    const under = shards(-0.1, -0.1);
    expect(partsAboveGround(under, () => 0)).toBe(under.geometry);
  });

  it('se libère sans emporter les sommets de l’objet', () => {
    const mesh = shards(0.05, -0.02);
    const kept = partsAboveGround(mesh, () => 0);
    let left = -1;
    kept.addEventListener('dispose', () => {
      left = Object.keys(kept.attributes).length;
    });
    disposeParts(kept);
    expect(left).toBe(0);
    expect(Object.keys(mesh.geometry.attributes)).toContain('position');
  });
});
